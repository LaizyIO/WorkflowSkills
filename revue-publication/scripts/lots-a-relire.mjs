#!/usr/bin/env node
// Cuts the review of a publication into work: what to read in full (in batches), the client's code
// to scan, documents to open one by one, binaries to list. Reads `.revue/<dossier>/a-relire.json`
// (written by `revue-publication.mjs liste --ecrire`) and prints one JSON object. Writes nothing in
// the project: the readable transcripts go to the system temporary folder.
//
//   node lots-a-relire.mjs [--projet .] [--dossier <id>] [--lot <kB>]
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { parseArgs } from "node:util";

const { values: v } = parseArgs({ options: { projet: { type: "string" }, dossier: { type: "string" }, lot: { type: "string" } } });
const projet = path.resolve(v.projet ?? process.cwd());
const TAILLE_DU_LOT = Number(v.lot ?? 120) * 1024;

function dossierRecent() {
  const revue = path.join(projet, ".revue");
  const ids = existsSync(revue) ? readdirSync(revue).filter((d) => existsSync(path.join(revue, d, "a-relire.json"))) : [];
  if (!ids.length) throw new Error("pas de .revue/<dossier>/a-relire.json : lance d'abord « revue-publication.mjs liste --ecrire »");
  return ids.sort((a, b) => statSync(path.join(revue, b, "a-relire.json")).mtimeMs - statSync(path.join(revue, a, "a-relire.json")).mtimeMs)[0];
}

const dossier = v.dossier ?? dossierRecent();
const aRelire = JSON.parse(readFileSync(path.join(projet, ".revue", dossier, "a-relire.json"), "utf8").replace(/^﻿/, ""));

const BINAIRES = /\.(png|jpe?g|gif|webp|avif|ico|bmp|tiff?|woff2?|ttf|otf|eot|mp3|mp4|webm|mov|wav|zip|gz|7z|wasm|exe|dll|bin)$/i;
const DOCUMENTS = /\.(pdf|docx?|xlsx?|pptx?|odt|ods|odp|rtf|msg|eml)$/i;
const CODE = /\.(m?[jt]sx?|cjs|vue|svelte|css|scss|less|html?|json|ya?ml|toml|xml|svg|cs|csproj|sln|py|rb|go|rs|java|kt|php|sql|sh|ps1|bat|cmd|graphql|prisma|lock)$/i;

// What a scan looks for in code. The review decides; a match only says "open the file here".
const MOTIFS = [
  ["vocabulaire-laizy", /\bTJM\b|taux journalier|jours?[- ]homme|\bj\/h\b|honoraires|chiffrage|(?<![@.\w])laizy(?!\.io)/i],
  ["montant", /\d[\d\s.,]*\s?(?:€|EUR\b|euros?\b|k€)|€\s?\d/i],
  ["secret", /api[_-]?key|client[_-]?secret|secret[_-]?key|password\s*[:=]|passwd|mot de passe\s*[:=]|bearer\s+[a-z0-9._-]{12,}|\bsk-[a-z0-9_-]{12,}|AKIA[0-9A-Z]{16}|-----BEGIN [A-Z ]*PRIVATE KEY|AccountKey=|SharedAccessSignature|eyJ[a-zA-Z0-9_-]{20,}\.[a-zA-Z0-9_-]{20,}/i],
  ["adresse", /[\w.+-]+@[\w-]+\.[\w.-]+/],
  ["interne", /entre nous|en interne|ne pas (?:montrer|dire|envoyer|livrer)|pour l'équipe|confidentiel|à facturer|facturer|\bFIXME\b|\bHACK\b/i],
];
const LIGNES_PAR_FICHIER = 20;

const signales = (aRelire.signales ?? []).map((s) => s.chemin.replace(/\/+$/, ""));
const estSignale = (chemin) => signales.some((s) => chemin === s || chemin.startsWith(`${s}/`));

function lire(source) {
  try {
    return readFileSync(path.join(projet, source), "utf8").replace(/^﻿/, "");
  } catch {
    return null;
  }
}

function correspondances(texte) {
  const trouve = [];
  const lignes = texte.split(/\r?\n/);
  for (let i = 0; i < lignes.length && trouve.length < LIGNES_PAR_FICHIER; i++) {
    const motifs = MOTIFS.filter(([, re]) => re.test(lignes[i])).map(([n]) => n);
    if (motifs.length) trouve.push({ ligne: i + 1, motifs, texte: lignes[i].trim().slice(0, 240) });
  }
  return trouve;
}

// The readable transcript, as the script sends it, so that a quoted line is the line the client would read.
const temporaire = path.join(os.tmpdir(), "revue-publication", createHash("sha1").update(projet).digest("hex").slice(0, 10), dossier);
function transcriptionLisible(source, chemin) {
  const reunion = /^\.meetings\/([^/]+)\//.exec(chemin)?.[1] ?? "reunion";
  let titre = reunion;
  try {
    const m = JSON.parse(readFileSync(path.join(projet, ".meetings", reunion, "meeting.json"), "utf8").replace(/^﻿/, ""));
    if (typeof m.title === "string" && m.title.trim()) titre = m.title.trim();
  } catch {}
  const date = /^(\d{4}-\d{2}-\d{2})/.exec(reunion)?.[1] ?? "";
  const lignes = ["---", `title: "Transcription de la réunion du ${date} : ${titre.replace(/"/g, "'")}"`, "---", "", `# Transcription : ${titre}, ${date}`, ""];
  for (const brut of (lire(source) ?? "").split(/\r?\n/)) {
    if (!brut.trim()) continue;
    let s;
    try {
      s = JSON.parse(brut);
    } catch {
      continue;
    }
    const texte = typeof s.text === "string" ? s.text.trim() : "";
    if (!texte) continue;
    const quand = typeof s.t === "string" ? new Date(s.t) : null;
    const heure = quand && !Number.isNaN(quand.getTime()) ? quand.toLocaleTimeString("fr-FR", { timeZone: "Europe/Paris", hour12: false }) : "";
    lignes.push(`${heure ? `[${heure}] ` : ""}${s.speaker === "me" ? "Agence" : "Réunion"} : ${texte}`, "");
  }
  const sortie = path.join(temporaire, chemin);
  mkdirSync(path.dirname(sortie), { recursive: true });
  writeFileSync(sortie, lignes.join("\n"), "utf8");
  return sortie;
}

const entier = [];
const code = [];
const documents = [];
const binaires = [];
const codeSansCorrespondance = [];

for (const f of aRelire.fichiers) {
  const base = { chemin: f.chemin, source: f.source, octets: f.octets };
  if (f.sorte === "transcription") {
    entier.push({ ...base, lire: transcriptionLisible(f.source, f.chemin), pourquoi: "transcription d'une réunion (lue telle qu'elle partira)" });
    continue;
  }
  if (BINAIRES.test(f.chemin)) {
    binaires.push(base);
    continue;
  }
  if (DOCUMENTS.test(f.chemin)) {
    documents.push(base);
    continue;
  }
  const texte = lire(f.source);
  if (texte === null) {
    documents.push({ ...base, pourquoi: "illisible en texte" });
    continue;
  }
  const revueOuReunion = f.chemin.startsWith(".revue/") || f.chemin.startsWith(".meetings/");
  const trouve = correspondances(texte);
  if (!CODE.test(f.chemin) || revueOuReunion) {
    entier.push({ ...base, pourquoi: f.chemin.startsWith(".revue/") ? "le dossier de revue" : f.chemin.startsWith(".meetings/") ? "une réunion" : "un document" });
  } else if (estSignale(f.chemin)) {
    entier.push({ ...base, pourquoi: "signalé : le nom dit offre, devis, tarif ou budget" });
  } else if (trouve.some((t) => t.motifs.includes("vocabulaire-laizy") || t.motifs.includes("secret"))) {
    entier.push({ ...base, pourquoi: "porte le vocabulaire du chiffrage de Laizy ou un secret possible", correspondances: trouve });
  } else if (trouve.length) {
    code.push({ ...base, correspondances: trouve });
  } else codeSansCorrespondance.push(f.chemin);
}

for (const d of aRelire.debriefs ?? []) entier.push({ chemin: d.source, source: d.source, octets: statSync(path.join(projet, d.source)).size, pourquoi: "débrief : sa version pour le client est à écrire", version: d.version });

// Batches of about TAILLE_DU_LOT, files of one folder together; a big file is a batch of its own.
const lots = [];
let courant = null;
for (const f of [...entier].sort((a, b) => a.chemin.localeCompare(b.chemin))) {
  if (!courant || courant.octets + f.octets > TAILLE_DU_LOT) lots.push((courant = { id: `l${lots.length + 1}`, octets: 0, fichiers: [] }));
  courant.fichiers.push(f);
  courant.octets += f.octets;
}

console.log(
  JSON.stringify(
    {
      projet,
      dossier,
      empreinte: aRelire.empreinte,
      transcriptions: temporaire,
      resume: { fichiers: aRelire.fichiers.length, entier: entier.length, lots: lots.length, code: code.length, codeSansCorrespondance: codeSansCorrespondance.length, documents: documents.length, binaires: binaires.length, debriefs: (aRelire.debriefs ?? []).length },
      lots,
      code,
      codeSansCorrespondance,
      documents,
      binaires: binaires.map((b) => b.chemin),
      debriefs: aRelire.debriefs ?? [],
      signales: aRelire.signales ?? [],
    },
    null,
    2,
  ),
);
