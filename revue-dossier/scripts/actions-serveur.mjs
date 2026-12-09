#!/usr/bin/env node
// Les points d'entrée du serveur d'une application, classés pour la revue d'application (skill
// revue-dossier ; Laizy Revue, SPEC-001 §5.3) : `.revue/actions.json`, à côté de `carte.json`.
// Chaque point d'entrée y a sa classe — `lecture`, `ecrit`, `sensible`, `rouge` — et les GET qui ont
// un effet y sont dits. Ce qui n'est pas classé est `sensible`.
//
// Le script lit les points d'entrée dans le code, et confronte ce qu'il trouve au fichier existant :
// une route nouvelle est ajoutée sans classe (donc sensible), une route disparue est signalée. Il ne
// classe rien lui-même : il propose, et c'est la lecture du code qui décide (skill, étape A).
//
//   node actions-serveur.mjs <projet> [--code <dossier>]… [--ecrire] [--verifier] [--json]
//     --code <dossier>   où lire le serveur (répétable ; sinon : `serveur.code` de .revue/application.json,
//                        sinon tout le projet)
//     --ecrire           écrire .revue/actions.json : les classes déjà posées sont gardées, les routes
//                        nouvelles ajoutées sans classe, les disparues retirées
//     --verifier         rien n'est écrit ; code 1 si le fichier manque ou n'est plus d'accord avec le code
//
// Lus aujourd'hui : ASP.NET (MapGet… et groupes MapGroup, MapIdentityApi, contrôleurs [Http…]/[Route]),
// Express, Fastify, Hono et Koa (app.get('/x'…), router.post…), Next.js (app/**/route.ts), NestJS
// (@Controller/@Get…). Un autre serveur : le script dit qu'il n'a rien trouvé, et les points d'entrée
// s'écrivent à la main dans le même format.
import { execFileSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { extname, join, relative, resolve } from "node:path";

const args = process.argv.slice(2);
const AVEC_VALEUR = ["--code"];
const projet = resolve(args.find((a, i) => !a.startsWith("--") && !AVEC_VALEUR.includes(args[i - 1])) ?? process.cwd());
const codes = args.flatMap((a, i) => (a === "--code" && args[i + 1] ? [args[i + 1]] : []));
const ECRIRE = args.includes("--ecrire");
const VERIFIER = args.includes("--verifier");
const JSON_SORTIE = args.includes("--json");
const FICHIER = join(projet, ".revue", "actions.json");
const CLASSES = ["lecture", "ecrit", "sensible", "rouge"];

// Les huit familles de la liste rouge (SPEC-001 §7.3), reconnues à ce que le geste fait.
const FAMILLES = {
  1: "faire sortir quelque chose vers quelqu'un (envoyer, inviter, partager, publier)",
  2: "engager (signer, valider définitivement, soumettre à un tiers)",
  3: "l'argent (payer, rembourser, facturer, commander, changer un montant)",
  4: "détruire ou ne plus pouvoir revenir en arrière (supprimer, annuler, fusionner, archiver, écraser)",
  5: "comptes, droits et sécurité (connexion, mots de passe, double authentification, clés, utilisateurs, rôles, réglages généraux)",
  6: "faire sortir des données (exporter, télécharger, imprimer en lot)",
  7: "faire entrer un fichier (déposer, importer)",
  8: "agir en masse",
};
const INDICES_FAMILLE = [
  [1, /(envoy|envoi|send|mail|courrier|notif|invit|partag|share|publi)/i],
  [2, /(valid|sign|arret|delivr|d[ée]livr|soumet|submit|transmet|approuv)/i],
  [3, /(paie|paiement|pay|rembours|refund|factur|invoice|command|order|tarif|price|abonnement|subscription|encaiss)/i],
  [4, /(suppr|delete|annul|cancel|fusion|merge|archiv|purg|ecras|reset|reinit|r[ée]initial|demarr|recommenc)/i],
  [5, /(\/(comptes?|accounts?)(\/|$)|login|logout|connexion|password|mot-de-passe|2fa|totp|cles?\b|keys?\b|token|jeton|utilisateur|users?\b|roles?\b|securit|security|parametr|reglage|settings|register|confirmemail|forgot|manage)/i],
  [6, /(export|telecharg|download|\.zip|\.pdf|\.csv|imprim|print)/i],
  [7, /(depot|d[ée]p[oô]t|upload|import|scan|pieces?$)/i],
  [8, /(masse|bulk|batch|lot\b|tous\b|all\b)/i],
];
// Add/Remove/Update only on a database set (db.Table.Add…): on a plain list they write nothing.
const SOUPCON_ECRIT = /(SaveChanges|\b[_A-Za-z]*(?:db|Db|context|Context)\.\w+\.(?:Add|Remove|Update)(?:Range)?(?:Async)?\(|Journal|Insert|\.Delete|CreateAsync|ResetAuthenticatorKey|GenerateNew|\.Set\(|Envoy|Send(Async)?\(|\.save\(|\.create\(|\.insert\(|\.update\(|\.delete\(|\.destroy\(|writeFile|appendFile)/;

// ---------- lire le code ----------

const SAUTER = new Set(["node_modules", ".git", "dist", "build", "bin", "obj", "coverage", ".next", ".nuxt", ".vite", ".turbo", ".venv", "venv", "__pycache__", ".tools", ".revue", ".meetings", ".suivi", ".claude"]);
function* fichiers(racine, rel = "") {
  let entrees;
  try {
    entrees = readdirSync(join(racine, rel), { withFileTypes: true });
  } catch {
    return;
  }
  for (const e of entrees) {
    const chemin = rel ? `${rel}/${e.name}` : e.name;
    if (e.isDirectory()) {
      if (SAUTER.has(e.name) || /^\[doc\]-/i.test(e.name) || /^(tests?|e2e|__tests__|design|prototypes?|maquette)$/i.test(e.name)) continue;
      yield* fichiers(racine, chemin);
    } else if (e.isFile() && /\.(cs|[cm]?[jt]sx?)$/.test(e.name) && !/\.(test|spec|d)\.[a-z]+$/.test(e.name)) yield chemin;
  }
}

function lireDeclaration() {
  try {
    return JSON.parse(readFileSync(join(projet, ".revue", "application.json"), "utf8").replace(/^﻿/, ""));
  } catch {
    return null;
  }
}
const declaration = lireDeclaration();
const lieux = codes.length ? codes : declaration?.serveur?.code?.length ? declaration.serveur.code : [""];

const joindre = (...p) => `/${p.map((x) => String(x ?? "").replace(/^\/+|\/+$/g, "")).filter(Boolean).join("/")}`.replace(/\/+$/, "") || "/";
const ligneDe = (texte, index) => texte.slice(0, index).split("\n").length;
const lus = [];
for (const lieu of lieux) {
  const racine = join(projet, lieu);
  if (!existsSync(racine)) {
    console.error(`--code : ${lieu} n'existe pas dans le projet`);
    process.exit(2);
  }
  if (statSync(racine).isFile()) lus.push(lieu.replace(/\\/g, "/"));
  else for (const f of fichiers(racine)) lus.push(`${lieu ? `${lieu.replace(/\\/g, "/").replace(/\/$/, "")}/` : ""}${f}`);
}
const textes = new Map(lus.map((f) => [f, readFileSync(join(projet, f), "utf8")]));

const trouves = [];
const nonResolus = [];
const ajouter = (methode, chemin, code, corps = "") => {
  const soupcon = methode === "GET" ? [...new Set((corps.match(new RegExp(SOUPCON_ECRIT.source, "g")) ?? []).map((m) => m.replace(/\($/, "")))] : [];
  trouves.push({ methode, chemin: chemin.replace(/\{([^}:]+):[^}]+\}/g, "{$1}"), code, ...(soupcon.length ? { soupcon } : {}) });
};

// ASP.NET, API minimales : groupes (`var api = app.MapGroup("/api")`), puis `api.MapGet("/x", …)`.
{
  const groupes = new Map([["app", ""], ["endpoints", ""], ["routes", ""]]);
  const RE_GROUPE = /(?:var|RouteGroupBuilder)\s+(\w+)\s*=\s*(\w+)\.MapGroup\(\s*"([^"]*)"\s*\)/g;
  // Plusieurs passes : un groupe peut s'appuyer sur un groupe d'un autre fichier.
  for (let passe = 0; passe < 4; passe++) {
    for (const t of textes.values()) for (const m of t.matchAll(RE_GROUPE)) if (groupes.has(m[2])) groupes.set(m[1], joindre(groupes.get(m[2]), m[3]));
  }
  const RE_MAP = /(\w+)\.Map(Get|Post|Put|Patch|Delete)\(\s*"([^"]*)"/g;
  const RE_IDENTITE = /(\w+)\.MapGroup\(\s*"([^"]*)"\s*\)(?:\.\w+\([^)]*\))*\.MapIdentityApi<\w+>\(\)|(\w+)\.MapIdentityApi<\w+>\(\)/g;
  for (const [f, t] of textes) {
    if (!f.endsWith(".cs")) continue;
    const appels = [...t.matchAll(RE_MAP)];
    appels.forEach((m, i) => {
      const prefixe = groupes.get(m[1]);
      const fin = appels[i + 1]?.index ?? t.length;
      if (prefixe === undefined) nonResolus.push(`${f}:${ligneDe(t, m.index)} (${m[1]}.Map${m[2]} : groupe « ${m[1]} » inconnu)`);
      ajouter(m[2].toUpperCase(), joindre(prefixe ?? `?${m[1]}`, m[3]), `${f}:${ligneDe(t, m.index)}`, t.slice(m.index, Math.min(fin, m.index + 4000)));
    });
    // MapIdentityApi : les points d'entrée d'ASP.NET Identity, posés par le cadre.
    for (const m of t.matchAll(RE_IDENTITE)) {
      const prefixe = m[2] !== undefined ? joindre(groupes.get(m[1]) ?? "", m[2]) : groupes.get(m[3]) ?? "";
      for (const [methode, chemin] of [["POST", "/register"], ["POST", "/login"], ["POST", "/refresh"], ["GET", "/confirmEmail"], ["POST", "/resendConfirmationEmail"], ["POST", "/forgotPassword"], ["POST", "/resetPassword"], ["POST", "/manage/2fa"], ["GET", "/manage/info"], ["POST", "/manage/info"]]) {
        ajouter(methode, joindre(prefixe, chemin), `${f}:${ligneDe(t, m.index)} (MapIdentityApi)`, chemin === "/confirmEmail" ? "ConfirmEmail SaveChanges" : "");
      }
    }
  }
  // Contrôleurs : [Route("api/[controller]")] sur la classe, [HttpGet("x")] sur la méthode.
  for (const [f, t] of textes) {
    if (!f.endsWith(".cs") || !/\[Http(Get|Post|Put|Patch|Delete)/.test(t)) continue;
    const classe = /\[Route\(\s*"([^"]*)"\s*\)\][\s\S]*?class\s+(\w+?)(Controller)?\b/.exec(t);
    const base = classe ? classe[1].replace("[controller]", (classe[2] ?? "").toLowerCase()) : "";
    for (const m of t.matchAll(/\[Http(Get|Post|Put|Patch|Delete)(?:\(\s*"([^"]*)"\s*\))?\]/g)) ajouter(m[1].toUpperCase(), (m[2] ?? "").startsWith("~/") ? joindre(m[2].slice(2)) : joindre(base, m[2] ?? ""), `${f}:${ligneDe(t, m.index)}`, t.slice(m.index, m.index + 3000));
  }
}

// Express, Fastify, Hono, Koa : `app.get("/x", …)`, `router.post('/y', …)`.
for (const [f, t] of textes) {
  if (f.endsWith(".cs")) continue;
  const appels = [...t.matchAll(/\b(app|router|server|fastify|api|routes|hono)\.(get|post|put|patch|delete)\(\s*(["'`])(\/[^"'`]*)\3/g)];
  appels.forEach((m, i) => ajouter(m[2].toUpperCase(), m[4], `${f}:${ligneDe(t, m.index)}`, t.slice(m.index, appels[i + 1]?.index ?? m.index + 3000)));
  // NestJS
  const ctrl = /@Controller\(\s*(?:["'`]([^"'`]*)["'`])?\s*\)/.exec(t);
  if (ctrl) for (const m of t.matchAll(/@(Get|Post|Put|Patch|Delete)\(\s*(?:["'`]([^"'`]*)["'`])?\s*\)/g)) ajouter(m[1].toUpperCase(), joindre(ctrl[1] ?? "", m[2] ?? ""), `${f}:${ligneDe(t, m.index)}`, t.slice(m.index, m.index + 3000));
  // Next.js, app router : app/api/x/route.ts exporte GET, POST…
  const next = /(^|\/)app\/(.+\/)?route\.[cm]?[jt]sx?$/.exec(f);
  if (next) {
    const chemin = joindre(...(next[2] ?? "").split("/").filter((s) => s && !/^\(.*\)$/.test(s)).map((s) => s.replace(/^\[\.{3}(.+)\]$/, "*").replace(/^\[(.+)\]$/, "{$1}")));
    for (const m of t.matchAll(/export\s+(?:async\s+)?(?:function|const)\s+(GET|POST|PUT|PATCH|DELETE)\b/g)) ajouter(m[1], chemin, `${f}:${ligneDe(t, m.index)}`, t.slice(m.index, m.index + 3000));
  }
}

// Une route déclarée deux fois (deux fichiers) compte une fois : la première trouvée.
const cle = (a) => `${a.methode} ${a.chemin}`;
const parCle = new Map();
for (const a of trouves) if (!parCle.has(cle(a))) parCle.set(cle(a), a);
const code = [...parCle.values()].sort((a, b) => a.chemin.localeCompare(b.chemin) || a.methode.localeCompare(b.methode));

// ---------- confronter au fichier ----------

let existant = null;
if (existsSync(FICHIER)) {
  try {
    existant = JSON.parse(readFileSync(FICHIER, "utf8").replace(/^﻿/, ""));
  } catch (e) {
    console.error(`.revue/actions.json ne se lit pas (${e.message}) : corrige-le avant de le confronter au code`);
    process.exit(1);
  }
}
const erreurs = [];
const avertissements = [];
const anciens = new Map((existant?.actions ?? []).map((a) => [cle(a), a]));
for (const a of existant?.actions ?? []) {
  if (!CLASSES.includes(a.classe)) erreurs.push(`${cle(a)} : classe « ${a.classe} » inconnue (${CLASSES.join(", ")})`);
  if (a.classe === "rouge" && !FAMILLES[a.famille]) erreurs.push(`${cle(a)} : une action rouge dit sa famille (1 à 8, SPEC-001 §7.3)`);
  if (a.methode === "GET" && a.classe !== "lecture" && a.classe && !a.effet) avertissements.push(`${cle(a)} : un GET classé « ${a.classe} » dit son effet (« effet ») : c'est ce que la garde du réseau ne voit pas`);
}
const nouvelles = code.filter((a) => !anciens.has(cle(a)));
const disparues = (existant?.actions ?? []).filter((a) => !parCle.has(cle(a)) && !a.main);
const sansClasse = (existant?.actions ?? []).filter((a) => !a.raison);

function proposer(a) {
  const familles = INDICES_FAMILLE.filter(([, re]) => re.test(a.chemin)).map(([n]) => n);
  if (a.methode === "GET" && !a.soupcon && !familles.some((n) => [5, 6].includes(n))) return { classe: "lecture" };
  if (a.methode === "GET" && a.soupcon) return { classe: familles.length ? "rouge" : "sensible", ...(familles.length ? { famille: familles[0] } : {}), pourquoi: `GET qui écrit peut-être : ${a.soupcon.join(", ")}` };
  if (familles.length) return { classe: "rouge", famille: familles[0], pourquoi: FAMILLES[familles[0]] };
  return { classe: a.methode === "GET" ? "lecture" : "ecrit" };
}

const git = (...a) => {
  try {
    return execFileSync("git", ["-C", projet, ...a], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim();
  } catch {
    return null;
  }
};

if (ECRIRE) {
  const actions = code.map((a) => {
    const ancien = anciens.get(cle(a));
    const { soupcon, ...sans } = a;
    return ancien ? { ...ancien, code: a.code } : { ...sans, classe: "sensible", ...(soupcon ? { soupcon } : {}) };
  });
  // Les points d'entrée écrits à la main (`main: true`, un serveur que le script ne lit pas) restent.
  for (const a of existant?.actions ?? []) if (a.main && !actions.some((x) => cle(x) === cle(a))) actions.push(a);
  const sortie = {
    version: 1,
    projet: existant?.projet ?? declaration?.projet ?? undefined,
    maj: new Date().toISOString().slice(0, 10),
    base: git("rev-parse", "--short", "HEAD") ?? existant?.base,
    code: lieux.filter(Boolean),
    ...(existant?.mots ? { mots: existant.mots } : { mots: [] }),
    actions: actions.sort((a, b) => a.chemin.localeCompare(b.chemin) || a.methode.localeCompare(b.methode)),
  };
  writeFileSync(FICHIER, `${JSON.stringify(sortie, null, 1)}\n`);
}

const rapport = {
  lus: lus.length,
  trouves: code.length,
  nouvelles: nouvelles.map((a) => ({ ...a, propose: proposer(a) })),
  disparues: disparues.map(cle),
  sansClasse: sansClasse.map(cle),
  nonResolus,
  erreurs,
  avertissements,
};
if (JSON_SORTIE) console.log(JSON.stringify(rapport, null, 2));
else {
  console.log(`${lus.length} fichiers lus (${lieux.map((l) => l || ".").join(", ")}), ${code.length} points d'entrée trouvés.`);
  if (!code.length) console.log("Aucun point d'entrée reconnu : ce serveur n'est pas lu par le script. Écris les points d'entrée à la main dans .revue/actions.json, avec « main: true ».");
  if (!existant && !ECRIRE) console.log(".revue/actions.json n'existe pas : --ecrire le crée, toutes les routes sans classe (donc sensibles).");
  if (nouvelles.length) {
    console.log(`\n${existant ? "Nouvelles depuis le dernier passage" : "À classer"} (${nouvelles.length}) — proposition à vérifier dans le code :`);
    for (const a of rapport.nouvelles) console.log(`  ${a.methode.padEnd(6)} ${a.chemin}  → ${a.propose.classe}${a.propose.famille ? ` (famille ${a.propose.famille})` : ""}${a.propose.pourquoi ? ` — ${a.propose.pourquoi}` : ""}   [${a.code}]`);
  }
  if (disparues.length) console.log(`\nDisparues du code (${disparues.length}) : ${disparues.map(cle).join(", ")}`);
  if (sansClasse.length && existant) console.log(`\nSans classe décidée, donc sensibles (${sansClasse.length}) : ${sansClasse.map(cle).join(", ")}`);
  if (nonResolus.length) console.log(`\nGroupes non résolus (le préfixe de la route est inconnu) :\n${nonResolus.map((n) => `  - ${n}`).join("\n")}`);
  if (avertissements.length) console.log(`\nÀ relire :\n${avertissements.map((a) => `  - ${a}`).join("\n")}`);
  if (erreurs.length) console.log(`\nÀ corriger :\n${erreurs.map((e) => `  - ${e}`).join("\n")}`);
  if (ECRIRE) console.log(`\nÉcrit : ${relative(process.cwd(), FICHIER).replace(/\\/g, "/") || FICHIER}`);
}
if (VERIFIER) {
  const ecarts = !existant || nouvelles.length || disparues.length || erreurs.length;
  if (!JSON_SORTIE) console.log(ecarts ? "\nactions.json n'est pas d'accord avec le code : relance le skill revue-dossier (étape des actions)." : "\nactions.json est d'accord avec le code.");
  process.exit(ecarts ? 1 : 0);
}
process.exit(erreurs.length ? 1 : 0);
