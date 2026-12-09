#!/usr/bin/env node
// Publier une revue d'application (skill revue-publication ; Laizy Revue, SPEC-001 §9.3, API-Envois
// « La revue d'application ») : la revue se pose sur l'application réelle du client, il n'y a pas de
// maquette à construire. L'archive porte le dossier, la carte, la copie du projet (dont .revue/,
// donc actions.json) et son index ; le manifeste porte `application` et jamais `maquette`.
//
// Pont, en attendant que le script de Slipstream (packages/revue-publication) sache le faire : tout le
// travail — choix, relecture, versions pour le client, index, assemblage, envoi — est celui de
// revue-publication.mjs, chargé tel quel ; seule la ligne du manifeste qui décrit la maquette est
// remplacée par `application: {}, maquette: null`. Si cette ligne a changé dans Slipstream, le pont
// le dit et s'arrête au lieu de deviner.
//
//   node revue-application.mjs verifier [--projet <dossier>] [--dossier <id>]
//       ce qui doit être vrai avant de publier : dossier déclaré comme revue d'application, actions.json
//       d'accord avec le code, origine attendue au back-office, code du serveur coché, traces de
//       données réelles dans le dossier, la carte et actions.json
//   node revue-application.mjs publier [--projet <dossier>] [--dossier <id>] [--public client|laizy|tous]
//       [--sans-lecture-profonde] [--passer-outre "<raison>"] [--a-blanc <archive.zip>] [--service <url>]
//       comme « revue-publication.mjs publier », sans maquette. La clé vient de LAIZY_REVUE_CLE
//       (publier.ps1 --application la lit dans le Gestionnaire d'identifiants de Windows).
//
// « liste » et « choisir » sont ceux de revue-publication.mjs, inchangés.
import { spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { parseArgs } from "node:util";

const ici = path.dirname(fileURLToPath(import.meta.url));
const SCRIPT = path.join(ici, "revue-publication.mjs");
const ACTIONS = path.join(ici, "..", "..", "revue-dossier", "scripts", "actions-serveur.mjs");
const LIGNE_MAQUETTE = '    maquette: { entree: "index.html", connexion: o.maquette.connexion, largeur: prep.dossier.lancement.largeur, commande: o.maquette.commande, retires: o.maquette.retires },';
const LIGNE_APPLICATION = '    ...o.application ? { application: {}, maquette: null } : { maquette: { entree: "index.html", connexion: o.maquette.connexion, largeur: prep.dossier.lancement.largeur, commande: o.maquette.commande, retires: o.maquette.retires } },';
const INTERNES = ["preparer", "assembler", "envoyer", "ceQuiEstRemplace", "cheminsVus", "ecrireChoixDuProjet", "octetsLisibles", "SERVICE_PAR_DEFAUT", "PUBLICS"];

/** Charge revue-publication.mjs avec ses fonctions internes exportées, la ligne du manifeste remplacée. */
async function chargerScript() {
  const texte = readFileSync(SCRIPT, "utf8");
  if (texte.split(LIGNE_MAQUETTE).length !== 2) throw new Error("revue-publication.mjs a changé dans Slipstream : la ligne du manifeste qui décrit la maquette n'est plus celle que ce pont remplace. Rien n'est publié ; le pont est à revoir (ou le script de Slipstream sait désormais publier une revue d'application).");
  const manque = INTERNES.filter((n) => !new RegExp(`(^|\\n)(async )?function ${n}\\(|(^|\\n)var ${n} =`).test(texte));
  if (manque.length) throw new Error(`revue-publication.mjs n'a plus ${manque.join(", ")} : il a changé dans Slipstream, le pont est à revoir. Rien n'est publié.`);
  const dir = mkdtempSync(path.join(tmpdir(), "revue-application-"));
  const f = path.join(dir, "publication.mjs");
  writeFileSync(f, `${texte.replace(/^#!.*\n/, "").replace(LIGNE_MAQUETTE, LIGNE_APPLICATION)}\nexport { ${INTERNES.join(", ")} };\n`);
  try {
    return await import(pathToFileURL(f).href);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

const lireJson = (f) => {
  try {
    return JSON.parse(readFileSync(f, "utf8").replace(/^﻿/, ""));
  } catch {
    return null;
  }
};

/** Le dossier de revue visé : --dossier, sinon le seul que la déclaration liste. */
function dossierVise(projet, declaration, demande) {
  if (demande) return demande;
  const liste = declaration?.dossiers ?? [];
  if (liste.length === 1) return liste[0];
  throw new Error(liste.length ? `la déclaration liste plusieurs dossiers (${liste.join(", ")}) : choisis-en un avec --dossier` : "la déclaration ne liste aucun dossier");
}

// Ce qui ressemble à une donnée réelle entrée dans un fichier de revue par un relevé ou une capture.
const TRACES = [
  ["une adresse e-mail", /[\w.+-]+@[\w-]+(\.[\w-]+)+/g, (m) => !/\.(test|example|invalid|localhost)$/i.test(m) && !/@(example|exemple)\./i.test(m)],
  ["un numéro de téléphone", /(?:\+33\s?|0)[1-9](?:[\s.-]?\d{2}){4}\b/g],
  ["un IBAN", /\b[A-Z]{2}\d{2}(?:\s?[A-Z0-9]{4}){3,7}\b/g],
  ["un numéro de dossier ou de pièce", /\b(19|20)\d{2}[-/]\d{3,6}\b/g],
  ["un montant précis", /\b\d{1,3}(?:[\s  .]\d{3})*,\d{2}\s?€/g],
  ["une date de naissance", /\bn[ée]e? (le )?\d{1,2}[ /.]\d{1,2}[ /.]\d{2,4}\b/gi],
];
function tracesDeDonnees(projet, fichiers) {
  const trouvees = [];
  for (const rel of fichiers) {
    const f = path.join(projet, rel);
    if (!existsSync(f)) continue;
    const t = readFileSync(f, "utf8");
    for (const [quoi, re, garder = () => true] of TRACES) {
      for (const m of t.matchAll(re)) if (garder(m[0])) trouvees.push({ fichier: rel, quoi, passage: m[0], ligne: t.slice(0, m.index).split("\n").length });
    }
  }
  return trouvees;
}

function verifier(projet, demande, partent = null) {
  const declaration = lireJson(path.join(projet, ".revue", "application.json"));
  const obstacles = [];
  const notes = [];
  if (!declaration || declaration.revue !== "application") {
    return { obstacles: ["pas de revue d'application déclarée (.revue/application.json) : c'est une revue de maquette, publie-la avec revue-publication.mjs"], notes, declaration: null };
  }
  const dossierId = dossierVise(projet, declaration, demande);
  if (!(declaration.dossiers ?? []).includes(dossierId)) obstacles.push(`le dossier ${dossierId} n'est pas déclaré comme revue d'application (.revue/application.json, « dossiers »)`);
  if (!existsSync(path.join(projet, ".revue", dossierId, "dossier.json"))) obstacles.push(`.revue/${dossierId}/dossier.json manque`);
  const dossier = lireJson(path.join(projet, ".revue", dossierId, "dossier.json"));
  if (dossier?.connexion) obstacles.push(`le dossier porte une connexion (${dossier.connexion.type}) : sur l'application réelle la personne se connecte elle-même ; relance revue-dossier`);
  for (const p of dossier?.profils ?? []) if (p.compte || p.valeur) obstacles.push(`le rôle « ${p.id} » porte un compte ou une valeur de connexion : à retirer du dossier (revue-dossier)`);
  // actions.json : présent, et d'accord avec le code du serveur aujourd'hui.
  if (!existsSync(path.join(projet, ".revue", "actions.json"))) obstacles.push(".revue/actions.json manque : lance revue-dossier (étape des actions) avant de publier");
  else if (existsSync(ACTIONS)) {
    const r = spawnSync(process.execPath, [ACTIONS, projet, "--verifier"], { encoding: "utf8" });
    if (r.status !== 0) obstacles.push(`actions.json n'est plus d'accord avec le code du serveur :\n${(r.stdout || r.stderr).trim().split("\n").map((l) => `      ${l}`).join("\n")}`);
    else notes.push("actions.json est d'accord avec le code du serveur.");
  } else notes.push("actions-serveur.mjs introuvable (skill revue-dossier) : la concordance d'actions.json avec le code n'a pas été vérifiée.");
  // L'origine : déclarée au back-office, pas dans l'archive.
  notes.push(declaration.origine ? `Origine attendue au back-office de Laizy Revue (« Clients et projets », origines du projet) : ${declaration.origine}. Elle ne part pas dans l'archive : vérifie-la là-bas.` : "La déclaration ne dit pas quelle origine le back-office doit avoir (« origine ») : demande-la et vérifie-la au back-office.");
  // Le code du serveur part, pour une revue d'application, après la relecture. On le juge sur les
  // fichiers qui partent vraiment : le script de Slipstream ne descend pas dans un dossier parent décoché,
  // si bien qu'un « src/server » coché sous un « src » décoché ne part pas.
  if (partent?.fichiers) {
    const lignes = new Map((partent.elements ?? []).map((e) => [e.chemin, e]));
    for (const brut of declaration.serveur?.code ?? []) {
      const c = String(brut).replace(/\\/g, "/").replace(/^\.\/|\/+$/g, "");
      if (partent.fichiers.some((f) => f === c || f.startsWith(`${c}/`))) continue;
      const morceaux = c.split("/");
      const aCocher = morceaux.map((_, i) => morceaux.slice(0, i + 1).join("/")).filter((x) => !lignes.get(x)?.coche);
      const parents = aCocher.filter((x) => x !== c);
      obstacles.push(`le code du serveur (${c}) ne part pas : aucun de ses fichiers n'est dans la copie du projet. Pour une revue d'application il part, l'agent en a besoin pour expliquer un comportement réel. Après la relecture : revue-publication.mjs choisir ${aCocher.map((x) => `--cocher ${x}`).join(" ")}${parents.length ? ` (le script ne descend pas dans un dossier décoché ; cocher ${parents.join(", ")} emporte aussi ses autres dossiers : décoche ensuite ce qui ne doit pas partir, --decocher <chemin>)` : ""}`);
    }
  } else if (!partent?.erreur) notes.push("La liste des fichiers qui partent n'a pas été calculée : le départ du code du serveur n'est pas vérifié.");
  // Une donnée réelle entrée par un relevé ou une capture.
  const fichiers = [`.revue/${dossierId}/dossier.json`, ".revue/carte.json", ".revue/actions.json", `.revue/${dossierId}/a-reprendre.md`];
  const traces = tracesDeDonnees(projet, fichiers);
  if (traces.length) notes.push(`À relire comme données réelles possibles (${traces.length}) :\n${traces.map((t) => `      ${t.fichier}:${t.ligne} ${t.quoi} : ${t.passage}`).join("\n")}`);
  // Sans la liste de ce qui part, rien de ce qui suit ne se vérifie : c'est un obstacle, pas un silence.
  if (partent?.erreur) obstacles.push(`la liste des fichiers qui partent ne se calcule pas (${partent.erreur}) : ni le code du serveur, ni les fichiers ignorés par git, ni la déclaration ne peuvent être vérifiés`);
  // La déclaration ne part pas : comptes de test, emplacement des secrets, notes internes.
  if (partent?.fichiers?.includes(".revue/application.json")) obstacles.push(`.revue/application.json partirait : elle nomme les comptes de test et l'endroit de leurs secrets, elle reste à l'agence. revue-publication.mjs choisir --decocher .revue/application.json`);
  // Un fichier que git ignore (un fichier de comptes, une configuration locale) n'est pas fait pour partir :
  // le script de Slipstream ne lit pas .gitignore, et le code du serveur en porte souvent.
  if (partent?.fichiers) {
    // check-ignore sur les seuls chemins qui partent : ls-files --ignored déborde avec node_modules.
    // Code 0 : des fichiers ignorés ; 1 : aucun ; autre chose (pas de dépôt, pas de git) : on ne sait pas.
    const r = spawnSync("git", ["-C", projet, "check-ignore", "--stdin"], { input: partent.fichiers.join("\n"), encoding: "utf8", maxBuffer: 64 * 1024 * 1024 });
    if (r.status !== 0 && r.status !== 1) {
      obstacles.push(`git ne dit pas quels fichiers il ignore (${(r.error?.message ?? r.stderr ?? "").trim().split(/\r?\n/)[0] || `code ${r.status}`}) : un fichier local (comptes de test, configuration) partirait sans que rien ne le voie. Publie depuis le dépôt git du projet`);
    } else {
      const ignores = new Set((r.status === 0 ? r.stdout : "").split(/\r?\n/).filter(Boolean));
      const controle = lireJson(path.join(projet, ".revue", dossierId, "controle.json"));
      const ecartes = new Set((controle?.points ?? []).filter((p) => p.decision === "ecarter").map((p) => p.fichier));
      const fautifs = partent.fichiers.filter((f) => ignores.has(f) && !ecartes.has(f));
      if (fautifs.length) obstacles.push(`${fautifs.length} fichier(s) que git ignore partiraient : ${fautifs.join(", ")}. Un fichier hors de git (comptes de test, configuration locale) ne part pas : un point « secret » ou « autre » proposé « ecarter », ou décoche-le`);
    }
  }
  if (existsSync(path.join(projet, ".revue", dossierId, "verification"))) notes.push(`.revue/${dossierId}/verification/ (captures) : jamais publié tel quel ; vérifie qu'il est décoché ou ignoré par git`);
  return { obstacles, notes, declaration, dossierId };
}

/**
 * Ce qui partirait aujourd'hui (choix gardés), selon le script de Slipstream : les chemins de la copie
 * du projet et les lignes de la liste. `{ erreur }` quand la liste ne se calcule pas : jamais un silence.
 */
async function fichiersQuiPartent(projet, demande) {
  const declaration = lireJson(path.join(projet, ".revue", "application.json"));
  if (!declaration) return null;
  try {
    const s = await chargerScript();
    const { liste } = s.preparer(projet, { dossier: dossierVise(projet, declaration, demande) });
    return { fichiers: liste.fichiers.map((f) => f.chemin), elements: liste.elements.map((e) => ({ chemin: e.chemin, coche: e.coche })) };
  } catch (e) {
    return { erreur: e.message };
  }
}

const [commande, ...reste] = process.argv.slice(2);
const { values: v } = parseArgs({
  args: reste,
  options: {
    projet: { type: "string" },
    dossier: { type: "string" },
    public: { type: "string" },
    "sans-lecture-profonde": { type: "boolean" },
    "passer-outre": { type: "string" },
    "a-blanc": { type: "string" },
    service: { type: "string" },
    json: { type: "boolean" },
  },
  allowPositionals: false,
});
const projet = path.resolve(v.projet ?? process.cwd());

try {
  if (commande === "verifier") {
    const r = verifier(projet, v.dossier, await fichiersQuiPartent(projet, v.dossier));
    if (v.json) console.log(JSON.stringify(r, null, 2));
    else {
      console.log(r.declaration ? `Revue d'application : ${r.dossierId}` : "Revue d'application : non");
      for (const n of r.notes) console.log(`- ${n}`);
      if (r.obstacles.length) console.log(`\nAvant de publier (${r.obstacles.length}) :\n${r.obstacles.map((o) => `  - ${o}`).join("\n")}`);
      else console.log("\nRien n'empêche la publication du côté de la revue d'application. La relecture habituelle reste à faire.");
    }
    process.exit(r.obstacles.length ? 1 : 0);
  }
  if (commande === "publier") {
    const r = verifier(projet, v.dossier, await fichiersQuiPartent(projet, v.dossier));
    if (r.obstacles.length) throw new Error(`rien n'est envoyé : ${r.obstacles.join(" ; ")}`);
    const s = await chargerScript();
    if (v.public !== undefined && !s.PUBLICS.includes(v.public)) throw new Error(`--public attend ${s.PUBLICS.join(", ")} : ${v.public}`);
    const prep = s.preparer(projet, { dossier: r.dossierId });
    if (prep.obstacles.length) throw new Error(`rien n'est envoyé : ${prep.obstacles.join(" ; ")}`);
    if (!prep.relecture.ok && !v["passer-outre"]?.trim()) throw new Error(`rien n'est envoyé : ${prep.relecture.raisons.join(" ; ")}. Pour passer outre, dis pourquoi (--passer-outre "<raison>")`);
    // Pas de maquette : ni construction, ni fichiers, ni connexion de maquette.
    const e = s.assembler(prep, { application: true, maquette: { fichiers: [], retires: [], commande: null, connexion: "aucune" }, passerOutre: v["passer-outre"], public: v.public, lectureProfonde: v["sans-lecture-profonde"] ? false : undefined });
    if (e.manifeste.maquette || !e.manifeste.application || e.manifeste.fichiers.some((f) => f.chemin.startsWith("maquette/"))) throw new Error("l'archive n'a pas la forme d'une revue d'application (maquette présente ou application absente) : rien n'est envoyé");
    const m = e.manifeste;
    const dire = () => {
      console.log(`Pour : ${m.revue.public === "client" ? "le client" : m.revue.public === "laizy" ? "les personnes de Laizy" : "le client et les personnes de Laizy"}. Lecture profonde ${m.revue.lecture_profonde ? "ouverte" : "coupée"}. Projet : ${m.projet.cle}. Revue d'application, sans maquette.`);
      console.log(`${m.fichiers.length} fichiers, ${s.octetsLisibles(e.archive.length)}, ${m.reunions.length} réunion(s), ${m.questions} question(s), index de ${m.index.passages} passages.`);
      console.log(r.declaration.origine ? `Origine à vérifier au back-office : ${r.declaration.origine}` : "Origine : à déclarer au back-office.");
    };
    if (v["a-blanc"]) {
      writeFileSync(path.resolve(v["a-blanc"]), e.archive);
      if (v.json) console.log(JSON.stringify({ manifeste: m, sha256: e.sha256, octets: e.archive.length, archive: path.resolve(v["a-blanc"]) }, null, 2));
      else {
        console.log(`Archive écrite : ${path.resolve(v["a-blanc"])}`);
        dire();
      }
      process.exit(0);
    }
    const reponse = await s.envoyer(v.service ?? process.env.LAIZY_REVUE_URL ?? s.SERVICE_PAR_DEFAUT, process.env.LAIZY_REVUE_CLE ?? "", e);
    s.ecrireChoixDuProjet(projet, { ...prep.choix, vus: [...prep.choix.vus, ...s.cheminsVus(prep.liste)] });
    if (v.json) console.log(JSON.stringify({ manifeste: m, sha256: e.sha256, octets: e.archive.length, reponse }, null, 2));
    else {
      console.log(`Envoyé à Laizy Revue : revue ${reponse.revue}, ${reponse.etat}`);
      for (const l of s.ceQuiEstRemplace(reponse)) console.log(l);
      dire();
    }
    process.exit(0);
  }
  console.log(`revue-application : publier une revue d'application (sans maquette) dans Laizy Revue.

  verifier  ce qui doit être vrai avant de publier une revue d'application
  publier   assembler l'envoi sans maquette et l'envoyer (--a-blanc <archive.zip> : l'écrire seulement)

« liste » et « choisir » : revue-publication.mjs, inchangés. Options : --projet, --dossier, --json.`);
  process.exit(commande === "aide" || !commande ? 0 : 2);
} catch (err) {
  const message = err instanceof Error ? err.message : String(err);
  if (v.json) console.log(JSON.stringify({ ok: false, erreur: message }));
  else console.error(message);
  process.exit(1);
}
