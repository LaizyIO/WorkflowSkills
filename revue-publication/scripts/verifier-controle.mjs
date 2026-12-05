#!/usr/bin/env node
// Checks `.revue/<dossier>/controle.json` against `a-relire.json` before the person answers: the
// publication script only checks a version once its point is answered, so a missing or dirty
// version would surface too late. Prints the errors (the review is to fix) and the remarks (to say
// to the person), exits 1 when there is an error. Writes nothing.
//
//   node verifier-controle.mjs [--projet .] [--dossier <id>]
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { parseArgs } from "node:util";

const { values: v } = parseArgs({ options: { projet: { type: "string" }, dossier: { type: "string" } } });
const projet = path.resolve(v.projet ?? process.cwd());
const revue = path.join(projet, ".revue");
const dossier =
  v.dossier ??
  readdirSync(revue)
    .filter((d) => existsSync(path.join(revue, d, "a-relire.json")))
    .sort((a, b) => statSync(path.join(revue, b, "a-relire.json")).mtimeMs - statSync(path.join(revue, a, "a-relire.json")).mtimeMs)[0];
const json = (f) => JSON.parse(readFileSync(f, "utf8").replace(/^﻿/, ""));
const aRelire = json(path.join(revue, dossier, "a-relire.json"));
const fichierControle = path.join(revue, dossier, "controle.json");

const erreurs = [];
const remarques = [];
if (!existsSync(fichierControle)) {
  console.log(JSON.stringify({ dossier, erreurs: ["controle.json n'existe pas"], remarques }, null, 2));
  process.exit(1);
}
const controle = json(fichierControle);

// The same detection as the publication script (packages/revue-publication, montants.ts).
const MOTIFS_LAIZY = [/\bTJM\b/g, /\btaux\s+journaliers?\b/gi, /\bjours?[\s-]+hommes?\b/gi, /\bj\/h\b/gi, /\bhonoraires?\b/gi];
const MONTANT = /(?:\d[\d   .,']*\s?(?:k|K|M)?\s?(?:€|euros?\b|EUR\b))|(?:€\s?\d)/;
const LAIZY_ET_MONTANT = /\b(?:laizy|chiffrage)\b/i;
function vocabulaireDeLaizy(texte) {
  const trouves = new Set();
  for (const ligne of texte.split(/\r?\n/)) {
    for (const m of MOTIFS_LAIZY) {
      m.lastIndex = 0;
      for (const x of ligne.matchAll(m)) trouves.add(x[0].trim());
    }
    const nom = LAIZY_ET_MONTANT.exec(ligne);
    const montant = MONTANT.exec(ligne);
    if (nom && montant) trouves.add(`${nom[0]} ${montant[0].trim()}`);
  }
  return [...trouves];
}

const SORTES = new Set(["prix", "aparte", "secret", "autre-client", "donnee-personnelle", "jugement", "debrief", "autre"]);
const PROPOSE = new Set(["ecarter", "garder", "version-client"]);
const parChemin = new Map(aRelire.fichiers.map((f) => [f.chemin, f]));
const debriefs = new Map((aRelire.debriefs ?? []).map((d) => [d.source, d]));
const dossierDuProjet = `.revue/${dossier}/dossier.json`;
const joues = new Set([dossierDuProjet, ".revue/carte.json"]);
const normaliser = (t) => t.replace(/\s+/g, " ").trim();

if (controle.version !== 1) erreurs.push("version : 1 attendu");
if (controle.empreinte !== aRelire.empreinte) erreurs.push("l'empreinte n'est pas celle de a-relire.json : la relecture porte sur autre chose que ce qui part");
if (controle.etat !== "fini" && controle.etat !== "echec") erreurs.push("etat : « fini » ou « echec »");
if (controle.etat === "echec" && !controle.erreur) erreurs.push("un échec dit pourquoi (erreur)");
const points = Array.isArray(controle.points) ? controle.points : [];
const ids = new Set();

for (const p of points) {
  const nom = `${p.id ?? "?"} (${p.fichier ?? "?"})`;
  if (!p.id || ids.has(p.id)) erreurs.push(`${nom} : id absent ou en double`);
  ids.add(p.id);
  if (!SORTES.has(p.sorte)) erreurs.push(`${nom} : sorte inconnue « ${p.sorte} »`);
  if (!PROPOSE.has(p.propose)) erreurs.push(`${nom} : propose « ecarter », « garder » ou « version-client »`);
  if (p.sorte === "prix" && p.propose === "garder") erreurs.push(`${nom} : un prix de Laizy ne se propose pas « garder »`);
  if (typeof p.passage !== "string" || !p.passage.trim()) erreurs.push(`${nom} : passage vide`);
  if (p.passage && p.passage.length > 300) remarques.push(`${nom} : passage de plus de 300 caractères`);
  if (typeof p.pourquoi !== "string" || !p.pourquoi.trim()) remarques.push(`${nom} : pas de « pourquoi »`);
  if (p.decision) remarques.push(`${nom} : porte déjà une décision (${p.decision}) : seule la personne répond, sauf décision reprise d'une relecture précédente`);
  const f = parChemin.get(p.fichier);
  const d = debriefs.get(p.fichier);
  if (!f && !d) {
    erreurs.push(`${nom} : ce fichier ne part pas (ni dans « fichiers » ni dans « debriefs » de a-relire.json)`);
    continue;
  }
  if (d && p.sorte !== "debrief") erreurs.push(`${nom} : un point sur un débrief est de sorte « debrief »`);
  if (joues.has(p.fichier) && p.propose === "ecarter") erreurs.push(`${nom} : le dossier de revue et la carte ne s'écartent pas (ils sont joués chez le client) : propose une version`);
  // The passage is quoted from the file as it will be read (a transcript: its readable form).
  if (f && p.passage) {
    let texte = "";
    try {
      texte = readFileSync(path.join(projet, f.source), "utf8");
    } catch {}
    if (f.sorte === "transcription") texte = texte.split(/\r?\n/).map((l) => { try { return JSON.parse(l).text ?? ""; } catch { return ""; } }).join("\n");
    if (f.chemin.endsWith(".json")) texte = `${texte}\n${(() => { try { return JSON.stringify(JSON.parse(texte)); } catch { return ""; } })()}`;
    const debut = normaliser(p.passage).replace(/^…|…$/g, "").slice(0, 60);
    if (debut && !normaliser(texte).includes(debut)) remarques.push(`${nom} : le passage n'est pas retrouvé tel quel dans le fichier`);
  }
  if (p.propose === "version-client") {
    const attendu = d ? d.version : `.revue/${dossier}/versions-client/${p.fichier}`;
    if (p.version !== attendu) erreurs.push(`${nom} : la version doit être à ${attendu}`);
    const chemin = path.join(projet, p.version ?? attendu);
    if (!existsSync(chemin)) erreurs.push(`${nom} : la version ${p.version ?? attendu} n'existe pas`);
    else {
      const texte = readFileSync(chemin, "utf8");
      const reste = vocabulaireDeLaizy(texte);
      if (reste.length) erreurs.push(`${nom} : la version porte encore le vocabulaire du chiffrage de Laizy (${reste.join(", ")})`);
      if (chemin.endsWith(".json")) {
        try {
          JSON.parse(texte.replace(/^﻿/, ""));
        } catch {
          erreurs.push(`${nom} : la version ne se lit pas en JSON`);
        }
      }
      if (/^﻿/.test(texte)) remarques.push(`${nom} : la version commence par une marque d'ordre des octets`);
    }
  } else if (p.version) remarques.push(`${nom} : une version est donnée alors que la proposition est « ${p.propose} »`);
  // A point on a source of the mockup does not change the built mockup.
  if (/^maquette\/(?!dist\/)/.test(p.fichier) && p.propose !== "garder") remarques.push(`${nom} : source de la maquette : la maquette construite reste bâtie depuis l'original ; le passage est à corriger dans le projet par la personne`);
}

for (const [source, d] of debriefs) if (!points.some((p) => p.fichier === source && p.sorte === "debrief")) erreurs.push(`débrief ${d.reunion} : pas de point « debrief »`);

const propositions = new Map();
for (const p of points) propositions.set(p.fichier, new Set([...(propositions.get(p.fichier) ?? []), p.propose]));
for (const [f, s] of propositions) if (s.has("ecarter") && s.size > 1) remarques.push(`${f} : propositions différentes (${[...s].join(", ")}) : si un point est écarté, tout le fichier sort`);

console.log(JSON.stringify({ dossier, points: points.length, erreurs, remarques }, null, 2));
process.exit(erreurs.length ? 1 : 0);
