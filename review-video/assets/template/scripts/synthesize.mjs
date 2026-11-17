// Generates the voice-over, one Azure Speech request per scene. Only scenes whose text changed
// are synthesized. Without --yes it only prints what the run would cost.
// Usage: node scripts/synthesize.mjs [--yes] [--only id1,id2] [--force]
import { execSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { config, narration, root, spoken } from "./config.mjs";

const args = process.argv.slice(2);
const only = args.includes("--only") ? args[args.indexOf("--only") + 1].split(",") : null;
const force = args.includes("--force");
const v = config.voix;
const outDir = join(root, "public", "voix");
mkdirSync(outDir, { recursive: true });
const manifestPath = join(root, "src", "voix.json");
const manifest = existsSync(manifestPath) ? JSON.parse(readFileSync(manifestPath, "utf8")) : {};
const hash = (s) => createHash("sha1").update([v.nom, s.texte].join("|")).digest("hex").slice(0, 12);

const todo = narration().scenes.filter((s) => {
  if (only && !only.includes(s.id)) return false;
  return force || manifest[s.id]?.hash !== hash(s) || !existsSync(join(outDir, `${s.id}.wav`));
});
const chars = todo.reduce((t, s) => t + spoken(s.texte).length, 0);
const cost = ((chars * v.eurParMillion) / 1e6).toFixed(4);
console.log(`${todo.length} scène(s) à synthétiser, ${chars} caractères, environ ${cost} € HT (${v.nom}).`);
if (!todo.length) process.exit(0);
if (!args.includes("--yes")) {
  console.log("Rien n'a été envoyé. Relancer avec --yes après accord sur ce coût.");
  process.exit(0);
}

// Entra token of the signed-in Azure CLI user: no key is read. The token is accepted on the
// regional endpoint in the form aad#<resource id>#<token> (not on the resource's own endpoint).
const az = (cmd) => execSync(`az ${cmd}`, { encoding: "utf8", env: { ...process.env, MSYS_NO_PATHCONV: "1" } }).trim();
const resourceId = az(`cognitiveservices account show -n ${v.ressource} -g ${v.groupe} --query id -o tsv`);
const token = az(`account get-access-token --resource https://cognitiveservices.azure.com --query accessToken -o tsv`);

for (const s of todo) {
  const ssml = `<speak version="1.0" xml:lang="${v.langue}"><voice name="${v.nom}">${spoken(s.texte)}</voice></speak>`;
  const res = await fetch(`https://${v.region}.tts.speech.microsoft.com/cognitiveservices/v1`, {
    method: "POST",
    headers: {
      Authorization: `Bearer aad#${resourceId}#${token}`,
      "Content-Type": "application/ssml+xml",
      "X-Microsoft-OutputFormat": "riff-48khz-16bit-mono-pcm",
      "User-Agent": "review-video",
    },
    body: ssml,
  });
  if (!res.ok) throw new Error(`${s.id} : HTTP ${res.status} ${await res.text()}`);
  const buf = Buffer.from(await res.arrayBuffer());
  writeFileSync(join(outDir, `${s.id}.wav`), buf);
  const secondes = Math.round(((buf.length - 44) / 96000) * 100) / 100;
  manifest[s.id] = { fichier: `voix/${s.id}.wav`, secondes, caracteres: spoken(s.texte).length, hash: hash(s) };
  writeFileSync(manifestPath, JSON.stringify(manifest, null, 2), "utf8");
  console.log(`+ ${s.id} ${secondes.toFixed(1)} s`);
}
const total = Object.values(manifest).reduce((t, m) => t + m.secondes, 0);
console.log(`\nFacturé : ${chars} caractères, ${cost} € HT · voix totale ${Math.floor(total / 60)} min ${Math.round(total % 60)} s`);
