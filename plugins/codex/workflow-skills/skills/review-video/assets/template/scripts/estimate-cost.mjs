// Estimates the cost of the voice-over before any synthesis. Reads only the script and the
// public Azure price list (no key, no charge).
// Usage: node scripts/estimate-cost.mjs [--live] [--passes 3]
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { config, narration, root, spoken } from "./config.mjs";

const args = process.argv.slice(2);
const passes = args.includes("--passes") ? Number(args[args.indexOf("--passes") + 1]) : 3;
const live = args.includes("--live");
const v = config.voix;

async function price() {
  if (!live) return v.eurParMillion;
  const filter = `serviceName eq 'Foundry Tools' and armRegionName eq '${v.region}' and contains(productName,'Speech')`;
  const url = `https://prices.azure.com/api/retail/prices?currencyCode='EUR'&$filter=${encodeURIComponent(filter)}`;
  const items = (await (await fetch(url)).json()).Items ?? [];
  const hit = items.find((i) => i.meterName === v.compteur && i.unitOfMeasure === "1M");
  if (!hit) throw new Error(`Compteur introuvable dans ${v.region} : ${v.compteur}`);
  return hit.retailPrice;
}

const WPM = { lent: 140, moyen: 168, rapide: 185 }; // 168 : débit mesuré de la voix HD française
const PAUSE = 1.2;
const { scenes } = narration();
const rows = scenes.map((s) => {
  const mots = s.texte.trim().split(/\s+/).length;
  return { id: s.id, titre: s.titre, mots, car: spoken(s.texte).length, sec: (mots / WPM.moyen) * 60 };
});
const sum = (k) => rows.reduce((t, r) => t + r[k], 0);
const dur = (wpm) => (sum("mots") / wpm) * 60 + PAUSE * rows.length;
const mmss = (s) => `${Math.floor(s / 60)} min ${String(Math.round(s % 60)).padStart(2, "0")} s`;
const eur = (n) => n.toLocaleString("fr-FR", { minimumFractionDigits: 4, maximumFractionDigits: 4 }) + " €";
const perMillion = await price();
const cost = (n = 1) => (sum("car") * n * perMillion) / 1e6;

const L = [
  `# Estimation du coût de la voix off`,
  ``,
  `Voix ${v.nom}, ${perMillion} € HT par million de caractères (${live ? "prix relu en direct" : "prix du fichier de configuration"}).`,
  ``,
  `| Scène | Mots | Caractères facturés | Durée estimée |`,
  `|---|---:|---:|---:|`,
];
for (const r of rows) L.push(`| ${r.id} ${r.titre} | ${r.mots} | ${r.car} | ${Math.round(r.sec)} s |`);
L.push(`| **Total (${rows.length} scènes)** | **${sum("mots")}** | **${sum("car")}** | **${mmss(dur(WPM.moyen))}** |`, ``);
L.push(`Durée de la vidéo : entre ${mmss(dur(WPM.rapide))} et ${mmss(dur(WPM.lent))} selon le débit, pauses comprises.`, ``);
L.push(`| | Coût HT |`, `|---|---:|`, `| 1 synthèse complète | ${eur(cost())} |`, `| ${passes} synthèses (reprises comprises) | ${eur(cost(passes))} |`);
const report = L.join("\n") + "\n";
writeFileSync(join(root, "script", "cout-estime.md"), report, "utf8");
console.log(report);
