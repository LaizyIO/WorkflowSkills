// Films the scenes of the mockup, each as long as its voice-over.
// Usage: node scripts/record.mjs [sceneId ...] [--force] [--jobs 3]   (3 at a time by default)
// Only scenes whose voice, gestures, window size or recorder changed are filmed again, unless --force.
import fs from "node:fs/promises";
import path from "node:path";
import { createHash } from "node:crypto";
import { DESKTOP, root, start, stop } from "./recorder.mjs";
import { J } from "./journeys.mjs";

const args = process.argv.slice(2);
const force = args.includes("--force");
const jobs = args.includes("--jobs") ? Number(args[args.indexOf("--jobs") + 1]) : 3;
const named = args.filter((a, i) => !a.startsWith("--") && args[i - 1] !== "--jobs");
const wanted = named.length ? named : Object.keys(J);
const unknown = wanted.filter((id) => !J[id]);
if (unknown.length) throw Error(`Scènes inconnues : ${unknown.join(", ")}`);
const voix = JSON.parse(await fs.readFile(path.resolve(root, "src/voix.json"), "utf8"));
const silent = wanted.filter((id) => !voix[id]);
if (silent.length) throw Error(`Voix manquante (lancer scripts/synthesize.mjs) : ${silent.join(", ")}`);

const manifestFile = path.resolve(root, "src/clips.json");
let manifest = {};
try {
  manifest = JSON.parse(await fs.readFile(manifestFile, "utf8"));
} catch {}
const engine = (await Promise.all(["recorder.mjs", "scene.mjs"].map((f) => fs.readFile(path.resolve(root, "scripts", f), "utf8")))).join("");
const hashOf = (id) => createHash("sha1").update([engine, JSON.stringify(DESKTOP), J[id].source, voix[id].secondes].join("\n")).digest("hex").slice(0, 12);
const exists = (f) => fs.access(path.resolve(root, "public", f)).then(() => true, () => false);

const todo = [];
for (const id of wanted) {
  const fresh = !force && manifest[id]?.hash === hashOf(id) && manifest[id].ok && (await exists(manifest[id].file));
  if (fresh) console.log("=", id, "inchangée");
  else todo.push(id);
}
const t0 = Date.now();
/** Films the given scenes, `n` at a time; encodings run in the background. */
const pass = async (ids, n) => {
  const pending = [];
  const queue = [...ids];
  const worker = async () => {
    for (let id; (id = queue.shift()); ) {
      const { encoded, ...meta } = await J[id](voix[id].secondes);
      pending.push(
        encoded.then(async ({ codec }) => {
          manifest[id] = { ...meta, codec, hash: hashOf(id) };
          await fs.writeFile(manifestFile, JSON.stringify(manifest, null, 2));
        }),
      );
    }
  };
  await Promise.all(Array.from({ length: Math.min(n, ids.length) }, worker));
  await Promise.all(pending);
};
const isJerky = (id) => manifest[id]?.worst > 100;
let retried = [];
if (todo.length) {
  await start();
  try {
    await pass(todo, jobs);
    // A busy machine drops images: film those scenes again, alone.
    retried = jobs > 1 ? todo.filter(isJerky) : [];
    if (retried.length) {
      console.log(`↻ reprise seule : ${retried.join(", ")}`);
      await pass(retried, 1);
    }
  } finally {
    await stop();
  }
}
const filmed = todo.reduce((t, id) => t + (manifest[id]?.duration ?? 0), 0);
const jerky = todo.filter(isJerky);
console.log(`\n${todo.length} scène(s) filmée(s), ${wanted.length - todo.length} inchangée(s) · ${Math.round(filmed)} s de film en ${Math.round((Date.now() - t0) / 1000)} s · ${jobs} en parallèle${retried.length ? `, ${retried.length} reprise(s)` : ""}`);
if (jerky.length) console.log(`⚠ mouvements saccadés (plus de 100 ms sans image) : ${jerky.join(", ")}`);
