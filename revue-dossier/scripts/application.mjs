#!/usr/bin/env node
// La revue d'application (skill revue-dossier ; Laizy Revue, SPEC-001 §9) : une revue qui se pose sur
// l'application réelle d'un client, pas sur une maquette. La personne s'y connecte elle-même, sous son
// compte, et les données sont celles de l'application. Ce module dit si un projet en fait une, sur quoi
// il se fonde, où l'on peut relever et vérifier sans toucher à une donnée réelle, et ce qu'un dossier
// d'une telle revue ne doit pas contenir (ce qui dépend d'une donnée).
//
//   node application.mjs <projet> [--dossier <id>]
//     dit si le projet déclare une revue d'application (.revue/application.json), sinon les indices qui
//     le laissent penser, ce que le format de dossier installé sait lire, et propose une déclaration.
//
// Chargé par verifier-dossier.mjs, releve-ecrans.mjs, verifier-carte.mjs et connexion-recette.mjs :
// aucune page n'est ouverte sur une adresse déclarée comme portant des données réelles, ni sur une
// adresse que la déclaration ne connaît pas.
import { existsSync, readdirSync, readFileSync, statSync, writeFileSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, extname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { boutonsQuiEcrivent, formeAncienne, lecturesNonGet, versFormeVisite } from "./actions-format.mjs";

export const DECLARATION = ".revue/application.json";
const DONNEES = ["fictives", "mixtes", "reelles"];

const hote = (u) => (["localhost", "[::1]"].includes(u.hostname) ? "127.0.0.1" : u.hostname.toLowerCase());
export const origineDe = (adresse) => {
  const u = new URL(adresse);
  return `${u.protocol}//${hote(u)}:${u.port || (u.protocol === "https:" ? 443 : 80)}`;
};

// ---------- la déclaration ----------

/** Lit `.revue/application.json`. `null` s'il n'existe pas ; `{ erreurs }` s'il ne se lit pas. */
export function lireApplication(projet) {
  const f = join(projet, DECLARATION);
  if (!existsSync(f)) return null;
  let o;
  try {
    o = JSON.parse(readFileSync(f, "utf8").replace(/^\uFEFF/, ""));
  } catch (e) {
    return { erreurs: [`${DECLARATION} n'est pas du JSON (${e.message})`] };
  }
  const erreurs = [];
  if (o?.revue !== "application") erreurs.push(`${DECLARATION} : « revue » vaut « application »`);
  if (!Array.isArray(o?.dossiers)) erreurs.push(`${DECLARATION} : « dossiers » liste les dossiers de revue d'application (noms de dossier sous .revue/)`);
  if (o?.origine !== undefined) {
    try {
      if (new URL(o.origine).origin !== o.origine) erreurs.push(`${DECLARATION} : « origine » est une origine seule (https://hôte[:port]), sans chemin`);
    } catch {
      erreurs.push(`${DECLARATION} : « origine » n'est pas une adresse`);
    }
  }
  for (const [i, e] of (o?.environnements ?? []).entries()) {
    const ou = `${DECLARATION}, environnements[${i}]`;
    try {
      new URL(e.origine);
    } catch {
      erreurs.push(`${ou} : « origine » n'est pas une adresse`);
    }
    if (!DONNEES.includes(e.donnees)) erreurs.push(`${ou} : « donnees » vaut ${DONNEES.join(", ")}`);
    if (e.donnees === "mixtes" && !Object.keys(e.comptes ?? {}).length) erreurs.push(`${ou} : une adresse aux données mixtes ne s'ouvre qu'avec les comptes de test qu'elle nomme (« comptes »)`);
    // Un compte est un nom (une adresse de test), rien d'autre : un objet ou une valeur avec des
    // espaces est sans doute un mot de passe glissé là.
    const comptesFautifs = Object.entries(e.comptes ?? {}).filter(([, v]) => typeof v !== "string" || !/^[^\s:]+$/.test(v)).map(([k]) => k);
    if (comptesFautifs.length) erreurs.push(`${ou} : « comptes » associe un rôle à un nom de compte, rien d'autre (${comptesFautifs.join(", ")}) ; le mot de passe se lit là où « secret » le dit`);
    if (e.secret !== undefined && (typeof e.secret !== "object" || e.secret === null || !e.secret.type)) erreurs.push(`${ou} : « secret » dit où lire le mot de passe ({ "type": "fichier", "chemin": … } ou { "type": "coffre-azure", … }), jamais le mot de passe lui-même`);
  }
  // Un mot de passe, une clé ou un jeton écrit en clair, où que ce soit dans la déclaration.
  const clairs = secretsEcrits(o);
  if (clairs.length) erreurs.push(`${DECLARATION} : un secret est écrit en clair (${clairs.join(", ")}) ; la déclaration dit seulement où le lire`);
  return erreurs.length ? { erreurs, ...o } : o;
}

const CLE_SECRETE = /^(motDePasse|mot_de_passe|password|passwd|pwd|mdp|secret|token|jeton|apiKey|api_key|clientSecret|client_secret)$/i;
/** Les chemins des valeurs qui ressemblent à un secret écrit en clair (une clé secrète, pas un `{secret}`). */
function secretsEcrits(o, chemin = "", sortie = []) {
  if (Array.isArray(o)) o.forEach((v, i) => secretsEcrits(v, `${chemin}[${i}]`, sortie));
  else if (o && typeof o === "object") {
    for (const [k, v] of Object.entries(o)) {
      const ici = chemin ? `${chemin}.${k}` : k;
      // « secret » d'un environnement a son propre contrôle (il dit où lire, ou il est faux).
      if (/^environnements\[\d+\]\.secret$/.test(ici)) continue;
      if (CLE_SECRETE.test(k) && typeof v === "string" && v && !/^\{[^}]+\}$/.test(v.trim())) sortie.push(ici);
      else secretsEcrits(v, ici, sortie);
    }
  }
  return sortie;
}

/**
 * La déclaration, ou rien si le projet n'en a pas ; arrête tout si elle existe mais ne se lit pas.
 * Une déclaration fausse ne vaut jamais « pas de revue d'application » : ce serait désarmer les gardes
 * (une adresse de production écrite « réelles » au lieu de « reelles » ne serait plus refusée).
 */
export function exigerApplication(projet) {
  const app = lireApplication(projet);
  if (app?.erreurs) throw new Error(`${DECLARATION} existe mais ne se lit pas ; rien n'est relevé, vérifié ni connecté tant qu'elle n'est pas corrigée :\n${app.erreurs.map((e) => `  - ${e}`).join("\n")}`);
  return app;
}

/** Le dossier `dossierId` est-il une revue d'application ? */
export function estUneRevueDApplication(app, dossierId) {
  return !!app && !app.erreurs && (app.dossiers ?? []).includes(dossierId);
}

/** L'environnement déclaré pour l'adresse `base`, ou `undefined`. */
export function environnementDe(app, base) {
  const o = origineDe(base);
  return (app?.environnements ?? []).find((e) => {
    try {
      return origineDe(e.origine) === o;
    } catch {
      return false;
    }
  });
}

/**
 * Refuse d'ouvrir une page à l'adresse `base` quand elle porte des données réelles, ou quand la
 * déclaration ne la connaît pas. Renvoie l'environnement permis.
 */
export function garderAdresse(app, base) {
  if (!app) return null;
  if (app.erreurs) throw new Error(`la déclaration de revue d'application ne se lit pas : ${app.erreurs.join(" ; ")}`);
  const env = environnementDe(app, base);
  const o = new URL(base).origin;
  if (!env) throw new Error(`${o} n'est pas déclarée dans ${DECLARATION}. Demande à la personne ce que porte cette adresse (données fictives, réelles, ou les deux) et déclare-la avant d'y ouvrir une page : rien n'est relevé ni vérifié sur une adresse inconnue.`);
  if (env.donnees === "reelles") throw new Error(`${o} porte des données réelles (${DECLARATION}) : rien n'y est relevé ni vérifié. Relève et vérifie sur le bac à sable ou sur l'application lancée en local, avec des comptes de test.`);
  return env;
}

/**
 * La copie du dossier qui sert à le vérifier : la recette d'essai et les comptes de test de
 * l'environnement de `base`, posés sur les rôles. Le dossier lui-même ne porte aucune connexion :
 * sur l'application réelle, la personne se connecte sous son compte.
 */
export function dossierPourEssai(dossier, app, base) {
  if (!app) throw new Error(`${DECLARATION} manque : la connexion d'essai et les comptes de test d'une revue d'application y sont déclarés`);
  const env = garderAdresse(app, base);
  const essai = app.essai ?? {};
  const comptes = { ...(essai.comptes ?? {}), ...(env.comptes ?? {}) };
  if (env.donnees === "mixtes") for (const k of Object.keys(essai.comptes ?? {})) if (!(k in (env.comptes ?? {}))) delete comptes[k];
  const environnements = (app.environnements ?? []).filter((e) => e.donnees !== "reelles" && e.secret).map((e) => ({ origine: e.origine, variables: e.variables ?? {}, secret: e.secret }));
  const connexion = essai.etapes ? { type: "recette", etapes: essai.etapes, environnements } : undefined;
  return {
    ...dossier,
    ...(connexion ? { connexion } : {}),
    profils: (dossier.profils ?? []).map((p) => (comptes[p.id] ? { ...p, compte: comptes[p.id] } : p)),
  };
}

// ---------- reconnaître une revue d'application ----------

const SAUTER = new Set(["node_modules", ".git", "dist", "build", "bin", "obj", "coverage", ".next", ".nuxt", ".vite", ".turbo", ".venv", "venv", "__pycache__", ".tools", ".cache", "tmp", "temp", "output"]);

function* fichiers(racine, rel = "", profondeur = 0) {
  if (profondeur > 12) return;
  let entrees;
  try {
    entrees = readdirSync(join(racine, rel), { withFileTypes: true });
  } catch {
    return;
  }
  for (const e of entrees) {
    const chemin = rel ? `${rel}/${e.name}` : e.name;
    if (e.isSymbolicLink?.()) continue;
    if (e.isDirectory()) {
      if (SAUTER.has(e.name) || /^\[doc\]-/i.test(e.name) || [".revue", ".meetings", ".suivi", ".claude", ".codex", "maquette"].includes(e.name)) continue;
      yield* fichiers(racine, chemin, profondeur + 1);
    } else if (e.isFile()) yield chemin;
  }
}

/** Ce qui laisse penser que le projet fait une revue d'application, avec la raison de chaque indice. */
export function reconnaitre(projet) {
  const app = lireApplication(projet);
  const indices = [];
  if (app && !app.erreurs) return { declaree: true, app, indices: [`${DECLARATION} déclare une revue d'application pour : ${(app.dossiers ?? []).join(", ") || "aucun dossier encore"}`] };
  if (app?.erreurs) indices.push(`${DECLARATION} existe mais ne se lit pas : ${app.erreurs.join(" ; ")}`);
  const pasDeMaquette = !existsSync(join(projet, "maquette"));
  let balise = null;
  let chargeur = null;
  let serveur = null;
  for (const f of fichiers(projet)) {
    if (!/\.(html|tsx?|jsx?|cshtml|razor|vue|svelte)$/.test(f)) continue;
    let t;
    try {
      if (statSync(join(projet, f)).size > 400_000) continue;
      t = readFileSync(join(projet, f), "utf8");
    } catch {
      continue;
    }
    if (!balise && /laizy-revue:(comptes|compte-role|cadrage)/.test(t)) balise = f;
    if (!chargeur && /revue\.laizy\.io\/revue\.js|\/revue\.js["'][^>]*laizy/i.test(t)) chargeur = f;
    if (balise && chargeur) break;
  }
  // Un serveur : le point d'entrée d'une API. Les maquettes, prototypes et exemples ne comptent pas.
  const serveurs = [...fichiers(projet)].filter((f) => !/(^|\/)(design|prototypes?|examples?|exemples?|docs?|samples?)\//i.test(f) && (/(^|\/)(Program\.cs|Startup\.cs|manage\.py|main\.go)$/.test(f) || /(^|\/)(server|app)\.(m?[jt]s)$/.test(f)));
  serveur = serveurs.find((f) => /\.cs$/.test(f)) ?? serveurs[0] ?? null;
  if (balise) indices.push(`l'application porte les balises de Laizy Revue (${balise}) : elle sait recevoir la revue`);
  if (chargeur) indices.push(`l'application charge le script de Laizy Revue (${chargeur})`);
  if (serveur) indices.push(`le projet a un serveur (${serveur}) : une application réelle, pas seulement une maquette`);
  if (pasDeMaquette) indices.push("le projet n'a pas de dossier maquette/");
  const revue = join(projet, ".revue");
  if (existsSync(revue)) {
    for (const d of readdirSync(revue, { withFileTypes: true })) {
      if (!d.isDirectory()) continue;
      const f = join(revue, d.name, "dossier.json");
      if (!existsSync(f)) continue;
      try {
        const o = JSON.parse(readFileSync(f, "utf8").replace(/^\uFEFF/, ""));
        if (!o.connexion && (o.profils ?? []).length && !(o.profils ?? []).some((p) => p.valeur || p.compte)) indices.push(`le dossier ${d.name} n'a ni connexion ni comptes de démonstration : la personne s'y connecte elle-même`);
      } catch {}
    }
  }
  return { declaree: false, app: null, indices, sansAmbiguite: !!(balise || chargeur) };
}

// ---------- ce que le format installé sait lire ----------

/** Charge les fonctions internes d'un script construit (bundle ESM qui n'exporte que `main`). */
export async function chargerInterne(script, noms) {
  const texte = readFileSync(script, "utf8");
  const manque = noms.filter((n) => !new RegExp(`(^|\\n)(async )?function ${n}\\(|(^|\\n)var ${n} =`).test(texte));
  if (manque.length) throw new Error(`le script ${script} n'a plus ${manque.join(", ")} : il a changé dans Slipstream, ce pont est à revoir`);
  const dir = mkdtempSync(join(tmpdir(), "revue-interne-"));
  const f = join(dir, "interne.mjs");
  writeFileSync(f, `${texte.replace(/^#!.*\n/, "")}\nexport { ${noms.join(", ")} };\n`);
  try {
    return await import(pathToFileURL(f).href);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

/**
 * Ce que le lecteur de dossier installé (celui du script de publication, construit dans Slipstream
 * avec `visite-format`) accepte aujourd'hui : la connexion « personne », le motif de route avec
 * `attendre`, les classes d'actions. Chaque capacité est essayée sur un petit dossier, pas devinée.
 */
export async function capacitesDuFormat() {
  const ici = dirname(fileURLToPath(import.meta.url));
  const candidats = [join(ici, "..", "..", "revue-publication", "scripts", "revue-publication.mjs")];
  const script = candidats.find((c) => existsSync(c));
  if (!script) return { source: null, personne: false, motif: false, classes: false, note: "lecteur du format introuvable (skill revue-publication absent) : les champs nouveaux sont tenus pour refusés" };
  const { lireDossier } = await chargerInterne(script, ["lireDossier"]);
  const base = {
    version: 1,
    projet: "Essai",
    lancement: { serveur: "essai", largeur: 1280 },
    profils: [{ id: "role", nom: "Un rôle" }],
    chapitres: [{ id: "c", titre: "Chapitre" }],
    arrets: [{ id: "a", chapitre: "c", titre: "Titre", texte: "Texte.", nature: "nouveau", lieu: { profil: "role", route: "/liste", cible: { css: "main" } } }],
  };
  const lire = (d) => {
    try {
      return lireDossier(d);
    } catch (e) {
      return { erreur: e };
    }
  };
  const p = lire({ ...base, connexion: { type: "personne" } });
  const personne = !p.erreur && p.dossier?.connexion?.type === "personne" && !(p.avertissements ?? []).some((a) => /connexion/.test(a));
  const m = lire({ ...base, arrets: [{ ...base.arrets[0], lieu: { ...base.arrets[0].lieu, route: "/liste/:ref", attendre: "la personne" } }] });
  const lieu = m.dossier?.arrets?.[0]?.lieu ?? {};
  const motif = !m.erreur && lieu.attendre === "la personne";
  return { source: script, personne, motif, classes: false, note: personne && motif ? "le format porte la revue d'application" : "le format installé est d'avant le lot P4 de Slipstream" };
}

// ---------- ce qui dépend d'une donnée ----------

const EXT_CODE = new Set([".ts", ".tsx", ".js", ".jsx", ".mjs", ".cjs", ".vue", ".svelte", ".html", ".cshtml", ".razor", ".cs", ".json", ".resx", ".po", ".yml", ".yaml", ".py", ".rb", ".php", ".go", ".java", ".kt"]);
const plat = (t) =>
  String(t ?? "")
    .normalize("NFC")
    .replace(/&nbsp;|&#160;|\u00a0|\u202f/g, " ")
    .replace(/&apos;|&#39;|&rsquo;|[\u2019\u2018]/g, "'")
    .replace(/&quot;|[\u201c\u201d]/g, '"')
    .replace(/\\u([0-9a-fA-F]{4})/g, (_, h) => String.fromCharCode(parseInt(h, 16)))
    .replace(/\s+/g, " ")
    .toLowerCase();

/** Le texte de tout le code source du projet, pour savoir si un libellé est écrit par l'application. */
export function corpusDuCode(projet) {
  const morceaux = [];
  for (const f of fichiers(projet)) {
    if (!EXT_CODE.has(extname(f).toLowerCase())) continue;
    // Les données d'essai écrites dans le code (démo, faux serveur, jeux de test) ne sont pas des libellés.
    if (/(^|\/)(tests?|e2e|__tests__|fixtures?|seeds?|demo|mocks?|__mocks__|testdata)\//i.test(f) || /\.(test|spec)\.[a-z]+$/i.test(f)) continue;
    try {
      const s = statSync(join(projet, f)).size;
      if (s > 1_000_000) continue;
      morceaux.push(plat(readFileSync(join(projet, f), "utf8")));
    } catch {}
  }
  return morceaux.join("\n");
}

/**
 * Les données fixes déclarées (`fixes` de la déclaration) : des fichiers du projet qui décrivent un jeu
 * de données qu'un environnement porte toujours (les cas d'un bac à sable), et les écrans où il se voit.
 */
export function corpusFixes(projet, app) {
  return (app?.fixes ?? []).map((f) => {
    const morceaux = [];
    for (const c of f.chemins ?? []) {
      const racine = join(projet, c);
      if (!existsSync(racine)) continue;
      const liste = statSync(racine).isFile() ? [""] : [...fichiers(racine)];
      for (const r of liste) {
        try {
          const chemin = r ? join(racine, r) : racine;
          if (statSync(chemin).size <= 2_000_000) morceaux.push(plat(readFileSync(chemin, "utf8")));
        } catch {}
      }
    }
    return { ...f, corpus: morceaux.join("\n") };
  });
}

/** `oui` : écrit tel quel dans le code ; `nombre` : écrit à un nombre près ; `non` : nulle part. */
function dansLeCode(corpus, texte) {
  const t = plat(texte).trim();
  if (!t) return "oui";
  if (corpus.includes(t)) return "oui";
  const bouts = t.split(/\d+(?:[.,]\d+)?/).map((b) => b.trim()).filter((b) => b.length >= 4);
  if (/\d/.test(t) && bouts.length && bouts.every((b) => corpus.includes(b))) return "nombre";
  return "non";
}

const ECRIT = /\b(valider|validez|enregistrer|envoyer|renvoyer|supprimer|effacer|cr[ée]er|ajouter|confirmer|d[ée]livrer|signer|archiver|fusionner|payer|rembourser|facturer|commander|importer|d[ée]poser|exporter|t[ée]l[ée]charger|imprimer|publier|partager|inviter|soumettre|annuler|purger|r[ée]initialiser|d[ée]marrer|recommencer|arr[êe]ter|rouvrir|classer|rattacher|save|send|delete|submit|confirm|create|add|remove|upload|import|export|download|reset|start)\b/i;
// Un segment de route qui ressemble à l'identifiant d'une donnée : un nombre, un UUID, une empreinte,
// un numéro de dossier. Une route fixe que le code écrit (/etape-2024) n'en est pas un.
const IDENTIFIANT = /^(\d+|[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f-]{14,}|(?=[0-9a-f]*\d)(?=[0-9a-f]*[a-f])[0-9a-f]{6,}|[A-Za-z]{0,6}-?\d{3,}[\w-]*)$/i;
function identifiantsDeRoute(route, corpus) {
  const chemin = String(route ?? "").split(/[?#]/)[0];
  const valeurs = [...chemin.split("/"), ...[...String(route ?? "").matchAll(/=([^&#]+)/g)].map((m) => m[1])];
  return valeurs.filter((seg) => seg && IDENTIFIANT.test(seg) && !(corpus && (corpus.includes(`/${plat(seg)}`) || corpus.includes(`"${plat(seg)}"`) || corpus.includes(`'${plat(seg)}'`))));
}

/** Les textes d'une cible : ceux qui doivent être écrits par l'application, pas venir de ses données. */
function textesDeCible(c, sortie = [], niveau = 0) {
  if (!c || niveau > 3) return sortie;
  if (c.section) sortie.push(["section", c.section]);
  if (c.texte) sortie.push(["texte", c.texte]);
  if (c.css) for (const m of String(c.css).matchAll(/=\s*"([^"]+)"|=\s*'([^']+)'/g)) sortie.push(["css", m[1] ?? m[2]]);
  textesDeCible(c.sinon, sortie, niveau + 1);
  return sortie;
}

/** The red word, or the button tied to a write, that this label carries (`motsDeActions`). */
function redWord(label, mots = []) {
  const norm = (t) => String(t).normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[’']/g, " ").toLowerCase();
  return mots.find((m) => m.libelle && norm(label).includes(norm(m.libelle)));
}
/** Does a button with this label write, as far as its words and `actions.json` say? */
export const buttonWrites = (label, mots) => !!redWord(label, mots) || ECRIT.test(label);

/**
 * Ce qui, dans un dossier de revue d'application, ne tient pas sur des données réelles (§9.1) :
 * une cible par un texte qui est une donnée, une route avec un identifiant, un texte qui décrit le
 * contenu de l'écran, une préparation qui écrit, une connexion écrite dans le dossier.
 */
export function controlerDonnees(dossier, { corpus, capacites = {}, fixes = [], mots = [] }) {
  const erreurs = [];
  const avertissements = [];
  if (dossier.connexion && !(dossier.connexion.type === "personne" && capacites.personne)) {
    erreurs.push(`« connexion » (${dossier.connexion.type}) : sur l'application réelle, la personne se connecte elle-même sous son compte. Retire-la : les comptes de test servent à la vérification seulement, depuis ${DECLARATION}.`);
  }
  if (dossier.connexion?.type === "personne" && !capacites.personne) erreurs.push("« connexion » : le format installé ne lit pas encore « personne » (lot P4 de Slipstream) ; laisse « connexion » absente");
  for (const p of dossier.profils ?? []) {
    if (p.valeur || p.compte) erreurs.push(`profil « ${p.id} » : un rôle ne porte ni « valeur » ni « compte » dans une revue d'application ; l'agent ne change pas de compte. Les comptes de test sont dans ${DECLARATION}.`);
  }
  // Une donnée fixe d'un environnement (les cas du bac à sable), déclarée avec les écrans où elle se voit.
  const fixeSur = (route, t) => fixes.find((f) => (f.ecrans ?? []).some((e) => motifEnRegex(e).test(String(route ?? "").split("?")[0])) && dansLeCode(f.corpus, t) !== "non");
  const voirCible = (ou, cible, route) => {
    for (const [regle, t] of textesDeCible(cible)) {
      const r = dansLeCode(corpus, t);
      const fixe = r === "non" && fixeSur(route, t);
      if (fixe) avertissements.push(`${ou} : la cible « ${t} » est une donnée fixe de l'environnement (${fixe.note ?? fixe.chemins.join(", ")}) : elle ne se verra que là, jamais sur les données du client`);
      else if (r === "non") erreurs.push(`${ou} : la cible « ${t} » (${regle}) n'est écrite nulle part dans le code : c'est sans doute une donnée, qui change d'une étude à l'autre. Vise ce que l'application écrit elle-même (un titre de bloc, un bouton, une étiquette).`);
      else if (r === "nombre") avertissements.push(`${ou} : la cible « ${t} » porte un nombre que le code n'écrit pas tel quel. S'il vient des données, la cible ne tiendra pas ; vise sans le nombre.`);
    }
  };
  for (const a of dossier.arrets ?? []) {
    const ou = `arrêt « ${a.id} »`;
    const l = a.lieu ?? {};
    const route = String(l.route ?? "");
    if (/\/:[A-Za-z_]/.test(route) || l.attendre !== undefined) {
      if (!capacites.motif) erreurs.push(`${ou} : motif de route ou « attendre » (${route}) : le format installé ne les lit pas encore (lot P4 de Slipstream). Place l'arrêt sur la liste et invite à ouvrir un élément ; note-le dans a-reprendre.md.`);
    } else if (identifiantsDeRoute(route, corpus).length) {
      erreurs.push(`${ou} : la route porte un identifiant de donnée (${identifiantsDeRoute(route, corpus).join(", ")} dans ${route}) : elle n'existe pas d'une étude à l'autre. Passe par la liste${capacites.motif ? ", ou un motif de route avec « attendre »" : ""}.`);
    }
    voirCible(ou, l.cible, route);
    for (const [i, t] of (a.temps ?? []).entries()) voirCible(`${ou}, temps ${i + 1}`, t.cible, route);
    for (const [i, g] of (l.preparation ?? []).entries()) {
      const geste = `${ou}, préparation ${i + 1} (${g.type})`;
      if (g.type === "remplir") erreurs.push(`${geste} : remplir un champ sur l'application réelle peut écrire. Une préparation ne fait que lire : ouvrir, déplier, changer d'onglet.`);
      const libelle = [g.texte, g.cible?.texte, g.cible?.section, g.cible?.css].filter(Boolean).join(" ");
      // `mots` : les mots rouges et les boutons des actions qui écrivent (`boutonsQuiEcrivent`).
      const rouge = g.type === "cliquer" && redWord(libelle, mots);
      if (rouge) erreurs.push(`${geste} : « ${rouge.libelle} » est ${rouge.quoi ?? `un mot rouge du projet (actions.json, famille ${rouge.famille ?? "?"})`} : une préparation ne le touche jamais.`);
      else if (g.type === "cliquer" && ECRIT.test(libelle)) erreurs.push(`${geste} : « ${libelle} » ressemble à un geste qui écrit. Une préparation ne fait que lire ; si c'est bien une lecture (un onglet, un filtre), vise-le autrement.`);
      if (g.type === "cocher") avertissements.push(`${geste} : cocher peut enregistrer un réglage sur l'application réelle ; vérifie que ce n'est qu'un filtre de l'écran.`);
      voirCible(geste, g.cible, route);
      if (g.saufSi) voirCible(`${geste}, saufSi`, g.saufSi, route);
    }
    // Un texte dit ce que fait l'écran, pas ce qu'il contient.
    const dits = [["titre", a.titre], ["texte", a.texte], ["simulé", a.simule], ...(a.questions ?? []).map((q, i) => [`question ${i + 1}`, `${q.question} ${q.reponse}`])];
    for (const [champ, t] of dits) {
      if (!t) continue;
      if (/\d[\d\s\u00a0\u202f.,]*\s?(€|euros?\b|EUR\b)/.test(t)) avertissements.push(`${ou}, ${champ} : un montant. Sur des données réelles il sera faux ; dis ce que l'écran calcule, pas combien.`);
      if (/\b\d{1,2}\/\d{1,2}\/\d{2,4}\b|\b\d{1,2} (janvier|février|mars|avril|mai|juin|juillet|août|septembre|octobre|novembre|décembre) \d{4}\b/i.test(t) && champ !== "question") avertissements.push(`${ou}, ${champ} : une date. Si elle vient des données, elle sera fausse ailleurs.`);
      for (const m of t.matchAll(/«\s*([^»]{3,80}?)\s*»/g)) if (dansLeCode(corpus, m[1]) === "non") avertissements.push(`${ou}, ${champ} : « ${m[1]} » n'est pas un libellé de l'application. Si c'est une donnée (un nom, un dossier), le texte ne tiendra pas sur d'autres données.`);
      if (/\b(ce|cet|cette) (dossier|mail|client|débiteur|acte|personne|ligne|courrier) (a|contient|porte|compte|montre)\b/i.test(t)) avertissements.push(`${ou}, ${champ} : le texte décrit le contenu d'un élément précis (« ${t.match(/\b(ce|cet|cette) \w+ \w+/i)[0]} … »). Dis ce que fait l'écran, pas ce qu'il contient.`);
    }
  }
  return { erreurs, avertissements };
}

/**
 * The same rules on the click of a declared path (`depuis` of the map): it is a preparation gesture like
 * another, so it aims at nothing that comes from the data and never touches what writes. `rules` is what
 * `controlerDonnees` takes.
 */
export function checkPathClick(label, startRoute, cible, rules) {
  const gesture = { id: "p", lieu: { route: startRoute, preparation: [{ type: "cliquer", cible }] } };
  const prefix = "arrêt « p », préparation 1 (cliquer)";
  // The route of the starting screen is the map's own example: only the gesture is judged here.
  const of = (list) => list.filter((m) => m.startsWith(prefix)).map((m) => label + m.slice(prefix.length));
  const r = controlerDonnees({ arrets: [gesture] }, rules);
  return { erreurs: of(r.erreurs), avertissements: of(r.avertissements) };
}

// ---------- la garde du réseau pendant une vérification ----------

/**
 * Pendant le relevé et la vérification d'une revue d'application, aucune requête n'écrit : tout ce
 * qui n'est pas GET, HEAD ou OPTIONS vers l'application est arrêté avant de partir, et les GET qui ont
 * un effet (déclarés dans actions.json) aussi. Seules passent, parmi les autres méthodes, les
 * écritures que l'application envoie d'elle-même et que actions.json classe « lecture » avec leur
 * raison (rafraîchir un jeton, un battement, la télémétrie, un marquage « lu ») : la garde de Laizy
 * Revue fait de même (`requetesDeLaGarde`, ses « libres »). Renvoie la liste de ce qui a été arrêté.
 */
export async function garderLeReseau(contexte, base, actions = null) {
  const arretees = [];
  // Ce qui n'est pas classé vaut « sensible » : seul un GET classé « lecture » passe.
  const effets = (actions?.actions ?? []).filter((x) => ["GET", "HEAD"].includes(String(x.methode).toUpperCase()) && x.classe !== "lecture").map((x) => ({ x, re: motifEnRegex(x.chemin) }));
  const libres = lecturesNonGet(actions).filter((x) => x.raison).map((x) => ({ methode: String(x.methode).toUpperCase(), re: motifEnRegex(x.chemin) }));
  await contexte.route("**/*", (route) => {
    const r = route.request();
    let u;
    try {
      u = new URL(r.url());
    } catch {
      return route.continue();
    }
    if (!/^https?:$/.test(u.protocol)) return route.continue();
    const methode = r.method().toUpperCase();
    const ecrit = !["GET", "HEAD", "OPTIONS"].includes(methode) && !libres.some((l) => l.methode === methode && l.re.test(u.pathname));
    // On any host: the API often lives on another port or name than the site.
    const effet = !ecrit && effets.find((e) => e.re.test(u.pathname));
    if (ecrit || effet) {
      arretees.push({ methode, chemin: u.pathname, raison: ecrit ? "écrit" : `GET avec effet (${effet.x.effet ?? effet.x.classe ?? "non classé, donc sensible"})` });
      return route.abort("blockedbyclient");
    }
    return route.continue();
  });
  return arretees;
}

/** `/api/dossiers/{reference}/export.zip` ou `/api/x/:id` en expression rationnelle. */
export function motifEnRegex(chemin) {
  const morceaux = String(chemin).split(/(\{[^}]+\}|:[A-Za-z_][\w]*|\*)/);
  return new RegExp(`^${morceaux.map((m) => (/^(\{|:|\*)/.test(m) ? "[^/]+" : m.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"))).join("")}/?$`, "i");
}

/** Les mots rouges et les boutons des actions qui écrivent, pour le contrôle des préparations. */
export const motsDeActions = (actions) => boutonsQuiEcrivent(actions);

/** Lit `.revue/actions.json` s'il existe (l'ancienne forme est lue convertie : voir actions-format.mjs). */
export function lireActions(projet) {
  const f = join(projet, ".revue", "actions.json");
  if (!existsSync(f)) return null;
  try {
    const brut = JSON.parse(readFileSync(f, "utf8").replace(/^\uFEFF/, ""));
    return formeAncienne(brut).length ? versFormeVisite(brut).fichier : brut;
  } catch {
    return null;
  }
}

// ---------- en ligne de commande ----------

const lance = process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (lance) {
  const args = process.argv.slice(2);
  const projet = resolve(args.find((a, i) => !a.startsWith("--") && args[i - 1] !== "--dossier") ?? process.cwd());
  const r = reconnaitre(projet);
  const cap = await capacitesDuFormat().catch((e) => ({ source: null, personne: false, motif: false, note: e.message }));
  console.log(r.declaree ? "Revue d'application : déclarée." : r.indices.length ? "Revue d'application : pas déclarée, mais des indices." : "Revue d'application : rien ne le dit. Revue de maquette.");
  for (const i of r.indices) console.log(`  - ${i}`);
  console.log(`\nFormat de dossier installé (${cap.source ? "lecteur du script de publication" : "introuvable"}) : ${cap.note}`);
  console.log(`  connexion « personne » : ${cap.personne ? "lue" : "pas encore lue"} ; motif de route et « attendre » : ${cap.motif ? "lus" : "pas encore lus"}`);
  if (r.declaree) {
    const app = r.app;
    console.log(`\nOrigine attendue au back-office de Laizy Revue : ${app.origine ?? "non déclarée (« origine »)"}`);
    for (const e of app.environnements ?? []) console.log(`  ${e.origine} : données ${e.donnees}${e.donnees === "reelles" ? " — jamais relevée ni vérifiée" : ""}${e.note ? ` (${e.note})` : ""}`);
    const a = lireActions(projet);
    console.log(a ? `\nactions.json : ${(a.actions ?? []).length} points d'entrée.` : "\nactions.json : absent. Lance actions-serveur.mjs.");
    // lireActions converts the older form: say it, since Laizy Revue reads only the new one.
    const brut = (() => {
      try {
        return JSON.parse(readFileSync(join(projet, ".revue", "actions.json"), "utf8").replace(/^﻿/, ""));
      } catch {
        return null;
      }
    })();
    if (brut && formeAncienne(brut).length) console.log("  dans l'ancienne forme, que Laizy Revue ne lit pas : actions-serveur.mjs --ecrire la convertit.");
    const sansBouton = (a?.actions ?? []).filter((x) => x.raison && x.classe !== "lecture" && !Array.isArray(x.libelles)).length;
    if (sansBouton) console.log(`  ${sansBouton} action(s) qui écrivent sans « libelles » : relève leurs boutons sur les écrans (actions-serveur.mjs --verifier les liste).`);
  } else if (r.indices.length) {
    console.log(`\nSi c'est bien une revue d'application, déclare-la dans ${DECLARATION} (voir references/revue-application.md, « La déclaration »), après avoir demandé à la personne où relever et avec quels comptes.`);
  }
}
