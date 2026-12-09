#!/usr/bin/env node
// Les points d'entrée du serveur d'une application, classés pour la revue d'application (skill
// revue-dossier ; Laizy Revue, SPEC-001 §5.3) : `.revue/actions.json`, à côté de `carte.json`.
// Chaque point d'entrée y a sa classe — `lecture`, `ecrit`, `sensible`, `rouge` — et les GET qui ont
// un effet y sont dits. Ce qui n'est pas classé est `sensible`. Le fichier a la forme que lit Laizy
// Revue (`lireActions` de visite-format 0.7.0, voir actions-format.mjs) : chemins en `:nom`, mots
// rouges du projet dans `rouge: [{ famille, mots }]`, et pour chaque action qui écrit, les boutons
// qui l'envoient (`libelles`, relevés sur les écrans : le script ne les devine pas).
//
// Le script lit les points d'entrée dans le code, et confronte ce qu'il trouve au fichier existant :
// une route nouvelle est ajoutée sans classe (donc sensible), une route disparue est signalée. Il ne
// classe rien lui-même : il propose, et c'est la lecture du code qui décide (skill, étape A).
//
//   node actions-serveur.mjs <projet> [--code <dossier>]… [--ecrire] [--verifier] [--json]
//     --code <dossier>   où lire le serveur (répétable ; sinon : `serveur.code` de .revue/application.json,
//                        sinon tout le projet)
//     --ecrire           écrire .revue/actions.json : les classes déjà posées sont gardées, les routes
//                        nouvelles ajoutées sans classe, les disparues retirées ; un fichier de
//                        l'ancienne forme (`{id}`, `mots`, familles numérotées) est converti
//     --verifier         rien n'est écrit ; code 1 si le fichier manque ou n'est plus d'accord avec le code
//
// Lus aujourd'hui : ASP.NET (MapGet… et groupes MapGroup, MapIdentityApi, contrôleurs [Http…]/[Route]),
// Express, Fastify, Hono et Koa (app.get('/x'…), router.post…), Next.js (app/**/route.ts), NestJS
// (@Controller/@Get…). Un autre serveur : le script dit qu'il n'a rien trouvé, et les points d'entrée
// s'écrivent à la main dans le même format.
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import { avertissementsDuLecteur, CLASSES, cheminEnMotif, FAMILLES_ROUGES, famillesConnues, formeAncienne, versFormeVisite } from "./actions-format.mjs";

const args = process.argv.slice(2);
const AVEC_VALEUR = ["--code"];
const projet = resolve(args.find((a, i) => !a.startsWith("--") && !AVEC_VALEUR.includes(args[i - 1])) ?? process.cwd());
const codes = args.flatMap((a, i) => (a === "--code" && args[i + 1] ? [args[i + 1]] : []));
const ECRIRE = args.includes("--ecrire");
const VERIFIER = args.includes("--verifier");
const JSON_SORTIE = args.includes("--json");
const FICHIER = join(projet, ".revue", "actions.json");

// Indices de famille rouge (SPEC-001 §7.3, les sept familles de visite-format), lus dans le chemin :
// une proposition à vérifier dans le code, jamais une décision.
const NOMS = Object.fromEntries(FAMILLES_ROUGES.map((f) => [f.id, f.nom]));
const INDICES_FAMILLE = [
  ["sortir", /(envoy|envoi|send|mail|courrier|notif|invit|partag|share|publi)/i],
  ["engager", /(valid|sign|arret|delivr|d[ée]livr|soumet|submit|transmet|approuv)/i],
  ["argent", /(paie|paiement|pay|rembours|refund|factur|invoice|command|order|tarif|price|abonnement|subscription|encaiss)/i],
  ["detruire", /(suppr|delete|annul|cancel|fusion|merge|archiv|purg|ecras|reset|reinit|r[ée]initial|demarr|recommenc)/i],
  ["comptes", /(\/(comptes?|accounts?)(\/|$)|login|logout|connexion|password|mot-de-passe|2fa|totp|cles?\b|keys?\b|token|jeton|utilisateur|users?\b|roles?\b|securit|security|parametr|reglage|settings|register|confirmemail|forgot|manage)/i],
  ["donnees", /(export|telecharg|download|\.zip|\.pdf|\.csv|imprim|print)/i],
  ["fichier", /(depot|d[ée]p[oô]t|upload|import|scan|pieces?$)/i],
];
// Agir en masse n'est plus rouge (D25, 9 décembre 2026) : une écriture qui attend la carte de confirmation.
const INDICE_MASSE = /(masse|bulk|batch|lot\b|tous\b|all\b)/i;
// Ce que l'application envoie d'elle-même, sans geste : une lecture pour la garde, avec sa raison.
const INDICE_AUTOMATIQUE = /(refresh|renouvel|heartbeat|battement|ping|keep-?alive|telemetr|analytics|track|metrics|beacon|log(s|ging)?$|\/lu$|read$|mark-?as-?read|seen|vu$)/i;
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
const ajouter = (methode, chemin, code, corps = "") => {
  const soupcon = methode === "GET" ? [...new Set((corps.match(new RegExp(SOUPCON_ECRIT.source, "g")) ?? []).map((m) => m.replace(/\($/, "")))] : [];
  trouves.push({ methode, chemin: cheminEnMotif(chemin), code, ...(soupcon.length ? { soupcon } : {}) });
};

// What looks like a route declaration but could not be read (a path that is not a literal, a group
// whose prefix is unknown, a mounted router): said with its place, and an error until the person
// writes its routes by hand in actions.json (`main: true`, `code` = this place).
const illisibles = [];
const illisible = (f, t, index, quoi) => illisibles.push({ code: `${f}:${ligneDe(t, index)}`, quoi });

// A literal string at the start of `texte` ("x", 'x', `x` without ${}, @"x"): its value, or null.
function litteral(texte) {
  const m = /^\s*@?(["'`])((?:\\.|(?!\1)[^\\])*)\1/.exec(texte);
  if (!m || (m[1] === "`" && m[2].includes("${"))) return null;
  return { valeur: m[2], fin: m[0].length };
}

// ASP.NET, minimal APIs: groups (`var api = app.MapGroup("/api")`, possibly chained), then
// `api.MapGet("/x", …)`, `app.MapGroup("/v2").MapGet(…)`, `app.MapMethods("/x", new[] { "GET" }, …)`.
{
  const groupes = new Map([["app", ""], ["endpoints", ""], ["routes", ""]]);
  const prefixeDeChaine = (chaine) => [...String(chaine ?? "").matchAll(/\.\s*MapGroup\(\s*@?"([^"]*)"\s*\)/g)].map((m) => m[1]);
  // The calls chained after `pos` (`.MapGroup("/x").RequireAuthorization().AddEndpointFilter(async … => { … })`),
  // read with balanced parentheses so that a lambda in the chain does not end it.
  const chaineApres = (t, pos) => {
    let i = pos;
    let texte = "";
    for (;;) {
      const m = /^\s*\.\s*\w+\s*\(/.exec(t.slice(i, i + 200));
      if (!m) return texte;
      let j = i + m[0].length;
      let profondeur = 1;
      let chaine = null;
      while (j < t.length && profondeur > 0) {
        const c = t[j];
        if (chaine) {
          if (c === "\\") j++;
          else if (c === chaine) chaine = null;
        } else if (c === '"' || c === "'" || c === "`") chaine = c;
        else if (c === "(") profondeur++;
        else if (c === ")") profondeur--;
        j++;
      }
      texte += t.slice(i, j);
      i = j;
    }
  };
  const RE_GROUPE = /(?:var|RouteGroupBuilder)\s+(\w+)\s*=\s*(\w+)(?=\s*\.)/g;
  // Several passes: a group may rest on a group of another file.
  for (let passe = 0; passe < 4; passe++) {
    for (const t of textes.values()) {
      for (const m of t.matchAll(RE_GROUPE)) {
        const morceaux = prefixeDeChaine(chaineApres(t, m.index + m[0].length));
        if (morceaux.length && groupes.has(m[2])) groupes.set(m[1], joindre(groupes.get(m[2]), ...morceaux));
      }
    }
  }
  const RE_MAP = /\.\s*Map(Get|Post|Put|Patch|Delete|Methods)\s*\(/g;
  const RE_RECEVEUR = /(\w+)((?:\s*\.\s*\w+\((?:[^()]|\([^()]*\))*\))*)\s*$/;
  const RE_IDENTITE = /(\w+)\.MapGroup\(\s*"([^"]*)"\s*\)(?:\.\w+\([^)]*\))*\.MapIdentityApi<\w+>\(\)|(\w+)\.MapIdentityApi<\w+>\(\)/g;
  for (const [f, t] of textes) {
    if (!f.endsWith(".cs")) continue;
    const appels = [...t.matchAll(RE_MAP)];
    appels.forEach((m, i) => {
      const fin = appels[i + 1]?.index ?? t.length;
      const corps = t.slice(m.index, Math.min(fin, m.index + 4000));
      const r = RE_RECEVEUR.exec(t.slice(Math.max(0, m.index - 600), m.index));
      if (!r) return illisible(f, t, m.index, `Map${m[1]} sur une expression que le script ne lit pas`);
      if (!groupes.has(r[1])) return illisible(f, t, m.index, `${r[1]}.Map${m[1]} : le groupe « ${r[1]} » et son préfixe sont inconnus`);
      const prefixe = joindre(groupes.get(r[1]), ...prefixeDeChaine(r[2]));
      const apres = t.slice(m.index + m[0].length);
      const chemin = litteral(apres);
      if (!chemin) return illisible(f, t, m.index, `Map${m[1]} dont le chemin n'est pas écrit en toutes lettres`);
      let methodes = [m[1].toUpperCase()];
      if (m[1] === "Methods") {
        const liste = /^\s*,\s*new\s*(?:string)?\s*\[\s*\]\s*\{([^}]*)\}/.exec(apres.slice(chemin.fin));
        if (!liste) return illisible(f, t, m.index, "MapMethods dont les méthodes ne sont pas écrites en toutes lettres");
        methodes = [...liste[1].matchAll(/"(\w+)"/g)].map((x) => x[1].toUpperCase());
      }
      for (const methode of methodes) ajouter(methode, joindre(prefixe, chemin.valeur), `${f}:${ligneDe(t, m.index)}`, corps);
    });
    // MapIdentityApi: the endpoints of ASP.NET Identity, laid out by the framework.
    for (const m of t.matchAll(RE_IDENTITE)) {
      const prefixe = m[2] !== undefined ? joindre(groupes.get(m[1]) ?? "", m[2]) : groupes.get(m[3]) ?? "";
      for (const [methode, chemin] of [["POST", "/register"], ["POST", "/login"], ["POST", "/refresh"], ["GET", "/confirmEmail"], ["POST", "/resendConfirmationEmail"], ["POST", "/forgotPassword"], ["POST", "/resetPassword"], ["POST", "/manage/2fa"], ["GET", "/manage/info"], ["POST", "/manage/info"]]) {
        ajouter(methode, joindre(prefixe, chemin), `${f}:${ligneDe(t, m.index)} (MapIdentityApi)`, chemin === "/confirmEmail" ? "ConfirmEmail SaveChanges" : "");
      }
    }
  }
  // Controllers: [Route("api/[controller]")] on the class, [HttpGet("x")] on the method.
  for (const [f, t] of textes) {
    if (!f.endsWith(".cs") || !/\[Http(Get|Post|Put|Patch|Delete)/.test(t)) continue;
    const classe = /\[Route\(\s*"([^"]*)"\s*\)\][\s\S]*?class\s+(\w+?)(Controller)?\b/.exec(t);
    const base = classe ? classe[1].replace("[controller]", (classe[2] ?? "").toLowerCase()) : "";
    for (const m of t.matchAll(/\[Http(Get|Post|Put|Patch|Delete)(?:\(\s*"([^"]*)"\s*\))?\]/g)) ajouter(m[1].toUpperCase(), (m[2] ?? "").startsWith("~/") ? joindre(m[2].slice(2)) : joindre(base, m[2] ?? ""), `${f}:${ligneDe(t, m.index)}`, t.slice(m.index, m.index + 3000));
    for (const m of t.matchAll(/\[(?:Http\w+|Route)\(\s*(?!")[^)\]]+\)\]/g)) illisible(f, t, m.index, "attribut de route dont le chemin n'est pas écrit en toutes lettres");
  }
}

// Express, Fastify, Hono, Koa: `app.get("/x", …)`, `v1.post('/y', …)` on any router, `app.all(…)`,
// `router.route("/x").get(…).post(…)`, and the prefix of a router mounted by `app.use("/p", r)`.
{
  const TOUTES = ["GET", "POST", "PUT", "PATCH", "DELETE"];
  const CLIENTS = new Set(["axios", "http", "https", "request", "client", "fetch", "superagent", "ky", "got", "$http", "map", "params", "searchParams", "headers", "cache", "store", "req", "res", "ctx", "c", "url", "query", "storage", "localStorage", "sessionStorage", "cookies", "config", "process", "Object", "Reflect", "JSON", "settings", "options", "this"]);
  const RE_ROUTEUR = /(?:const|let|var)\s+(\w+)\s*=\s*(?:express\s*\(\s*\)|express\s*\.\s*Router\s*\(|Router\s*\(|new\s+(?:Hono|Router|KoaRouter|Koa)\b|(?:fastify|Fastify)\s*\(|createRouter\s*\()/g;
  const routeurs = new Set(["app", "router", "server", "fastify", "api", "routes", "hono"]);
  const prefixes = new Map();
  const fichiersJs = [...textes].filter(([f]) => !f.endsWith(".cs"));
  for (const [, t] of fichiersJs) for (const m of t.matchAll(RE_ROUTEUR)) routeurs.add(m[1]);
  for (let passe = 0; passe < 4; passe++) {
    for (const [, t] of fichiersJs) {
      for (const m of t.matchAll(/\b(\w+)\s*\.\s*(?:use|route|register)\s*\(\s*(["'`])(\/[^"'`]*)\2\s*,\s*(\w+)\s*\)/g)) {
        if (!routeurs.has(m[1])) continue;
        routeurs.add(m[4]);
        prefixes.set(m[4], joindre(prefixes.get(m[1]) ?? "", m[3]));
      }
    }
  }
  const prefixeDe = (r) => prefixes.get(r) ?? "";
  const ajouterMethodes = (methode, chemin, code, corps) => {
    for (const x of methode === "ALL" ? TOUTES : [methode]) ajouter(x, chemin, code, corps);
  };
  for (const [f, t] of fichiersJs) {
    // A router mounted on a path whose routes the script cannot follow (a require, a call).
    for (const m of t.matchAll(/\b(\w+)\s*\.\s*use\s*\(\s*(["'`])(\/[^"'`]*)\2\s*,\s*(?!\w+\s*\))[^)]/g)) if (routeurs.has(m[1])) illisible(f, t, m.index, `un routeur monté sous ${m[3]} que le script ne suit pas : ses routes ne portent pas ce préfixe`);
    const appels = [...t.matchAll(/\b(\w+)\s*\.\s*(get|post|put|patch|delete|all)\s*\(/g)];
    appels.forEach((m, i) => {
      const apres = t.slice(m.index + m[0].length);
      const chemin = litteral(apres);
      const code = `${f}:${ligneDe(t, m.index)}`;
      const corps = t.slice(m.index, appels[i + 1]?.index ?? m.index + 3000);
      if (chemin && chemin.valeur.startsWith("/")) {
        if (!CLIENTS.has(m[1])) ajouterMethodes(m[2].toUpperCase(), joindre(prefixeDe(m[1]), chemin.valeur), code, corps);
      } else if (!chemin && routeurs.has(m[1]) && /^\s*[\w.[\]]+\s*,/.test(apres)) {
        illisible(f, t, m.index, `${m[1]}.${m[2]} dont le chemin n'est pas écrit en toutes lettres`);
      }
    });
    // router.route("/x").get(…).post(…): the methods chained on the same path.
    for (const m of t.matchAll(/\b(\w+)\s*\.\s*route\s*\(\s*(["'`])(\/[^"'`]*)\2\s*\)/g)) {
      const suite = t.slice(m.index + m[0].length, m.index + m[0].length + 4000).split(/\n\S|;\s*\n/)[0];
      for (const x of suite.matchAll(/^\s*\.\s*(get|post|put|patch|delete|all)\s*\(/gm)) ajouterMethodes(x[1].toUpperCase(), joindre(prefixeDe(m[1]), m[3]), `${f}:${ligneDe(t, m.index)}`, suite);
    }
    // NestJS
    const ctrl = /@Controller\(\s*(?:["'`]([^"'`]*)["'`])?\s*\)/.exec(t);
    if (ctrl) {
      for (const m of t.matchAll(/@(Get|Post|Put|Patch|Delete|All)\(\s*(?:["'`]([^"'`]*)["'`])?\s*\)/g)) ajouterMethodes(m[1].toUpperCase(), joindre(ctrl[1] ?? "", m[2] ?? ""), `${f}:${ligneDe(t, m.index)}`, t.slice(m.index, m.index + 3000));
      for (const m of t.matchAll(/@(Get|Post|Put|Patch|Delete|All|Controller)\(\s*(?!["'`)])[^)]/g)) illisible(f, t, m.index, `@${m[1]} dont le chemin n'est pas écrit en toutes lettres`);
    }
    // Next.js, app router: app/api/x/route.ts exports GET, POST…
    const next = /(^|\/)app\/(.+\/)?route\.[cm]?[jt]sx?$/.exec(f);
    if (next) {
      const chemin = joindre(...(next[2] ?? "").split("/").filter((s) => s && !/^\(.*\)$/.test(s)).map((s) => s.replace(/^\[\.{3}(.+)\]$/, ":$1").replace(/^\[(.+)\]$/, ":$1")));
      for (const m of t.matchAll(/export\s+(?:async\s+)?(?:function|const)\s+(GET|POST|PUT|PATCH|DELETE)\b/g)) ajouter(m[1], chemin, `${f}:${ligneDe(t, m.index)}`, t.slice(m.index, m.index + 3000));
    }
  }
}

// Une route déclarée deux fois (deux fichiers) compte une fois : la première trouvée.
const cle = (a) => `${a.methode} ${a.chemin}`;
const parCle = new Map();
for (const a of trouves) if (!parCle.has(cle(a))) parCle.set(cle(a), a);
const code = [...parCle.values()].sort((a, b) => a.chemin.localeCompare(b.chemin) || a.methode.localeCompare(b.methode));

// ---------- confronter au fichier ----------

let existant = null;
let ancienneForme = [];
let notesDeConversion = [];
if (existsSync(FICHIER)) {
  try {
    const brut = JSON.parse(readFileSync(FICHIER, "utf8").replace(/^﻿/, ""));
    // Un fichier de l'ancienne forme est lu converti (classes gardées) ; --ecrire l'écrit converti.
    ancienneForme = formeAncienne(brut);
    ({ fichier: existant, notes: notesDeConversion } = ancienneForme.length ? versFormeVisite(brut) : { fichier: brut, notes: [] });
  } catch (e) {
    console.error(`.revue/actions.json ne se lit pas (${e.message}) : corrige-le avant de le confronter au code`);
    process.exit(1);
  }
}
const erreurs = [];
const avertissements = [];
if (ancienneForme.length && !ECRIRE) erreurs.push(`.revue/actions.json est dans l'ancienne forme, que Laizy Revue ne lit pas : ${ancienneForme.join(" ; ")}. --ecrire le convertit, classes gardées.`);
for (const n of notesDeConversion) avertissements.push(n);
const connues = famillesConnues(existant);
for (const a of avertissementsDuLecteur(existant)) erreurs.push(a);
const anciens = new Map((existant?.actions ?? []).map((a) => [cle(a), a]));
for (const a of existant?.actions ?? []) {
  if (!CLASSES.includes(a.classe)) erreurs.push(`${cle(a)} : classe « ${a.classe} » inconnue (${CLASSES.join(", ")})`);
  if (a.classe === "rouge" && !connues.has(a.famille)) erreurs.push(`${cle(a)} : une action rouge dit sa famille (« famille » : ${FAMILLES_ROUGES.map((f) => f.id).join(", ")}, ou une famille du « rouge » du projet)`);
  // Only a decided class (with its `raison`) asks for its effect and its buttons: an unclassified route is said below.
  if (!a.raison || !a.classe || a.classe === "lecture") continue;
  if (a.methode === "GET" && !a.effet) avertissements.push(`${cle(a)} : un GET classé « ${a.classe} » dit son effet (« effet ») : c'est ce que la garde du réseau ne voit pas`);
  else if (!a.effet) avertissements.push(`${cle(a)} : classée « ${a.classe} » sans « effet » : la carte de confirmation n'a rien à dire à la personne. Écris ce que fait l'action, en français, en mots pour elle (« valide le dossier »).`);
  if (!Array.isArray(a.libelles)) avertissements.push(`${cle(a)} : classée « ${a.classe} » sans « libelles » : aucun bouton n'y est relié, la carte n'annoncera rien. Relève sur les écrans le texte exact du bouton qui l'envoie (« libelles »: [« … »]), ou « libelles »: [] si aucun bouton d'un écran de la revue ne l'envoie.`);
}
for (const r of existant?.rouge ?? []) if (r.famille === "masse") avertissements.push("« rouge » nomme la famille « masse » : tous les gestes en masse du projet sont refusés, même confirmés (D25 les laisse à la carte de confirmation). Garde-le seulement si c'est voulu.");
const nouvelles = code.filter((a) => !anciens.has(cle(a)));
const disparues = (existant?.actions ?? []).filter((a) => !parCle.has(cle(a)) && !a.main);
const sansClasse = (existant?.actions ?? []).filter((a) => !a.raison);
// An unreadable declaration is settled when actions.json carries, written by hand, the routes of that place.
const ecritesALaMain = new Set((existant?.actions ?? []).filter((a) => a.main && a.code).map((a) => String(a.code).split(" ")[0]));
const nonLues = illisibles.filter((x) => !ecritesALaMain.has(x.code));
for (const x of nonLues) erreurs.push(`${x.code} : ${x.quoi}. Lis le code et écris ses points d'entrée à la main dans .revue/actions.json, avec « main: true » et « code »: « ${x.code} »`);

function proposer(a) {
  const familles = INDICES_FAMILLE.filter(([, re]) => re.test(a.chemin)).map(([n]) => n);
  if (a.methode === "GET" && !a.soupcon && !familles.some((n) => ["comptes", "donnees"].includes(n))) return { classe: "lecture" };
  if (a.methode === "GET" && a.soupcon) return { classe: familles.length ? "rouge" : "sensible", ...(familles.length ? { famille: familles[0] } : {}), pourquoi: `GET qui écrit peut-être : ${a.soupcon.join(", ")}` };
  if (a.methode !== "GET" && INDICE_AUTOMATIQUE.test(a.chemin)) return { classe: "lecture", pourquoi: "peut-être envoyé par l'application d'elle-même (jeton, battement, télémétrie, marquage lu) : si le relevé le voit partir sans geste, « lecture » avec sa raison ; sinon, une écriture" };
  if (familles.length) return { classe: "rouge", famille: familles[0], pourquoi: NOMS[familles[0]] };
  if (INDICE_MASSE.test(a.chemin)) return { classe: "sensible", pourquoi: "agit peut-être en masse : plus rouge depuis D25, la personne confirme sur la carte" };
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
    rouge: existant?.rouge ?? [],
    actions: actions.sort((a, b) => a.chemin.localeCompare(b.chemin) || a.methode.localeCompare(b.methode)),
  };
  mkdirSync(dirname(FICHIER), { recursive: true });
  writeFileSync(FICHIER, `${JSON.stringify(sortie, null, 1)}\n`);
}

const rapport = {
  lus: lus.length,
  trouves: code.length,
  nouvelles: nouvelles.map((a) => ({ ...a, propose: proposer(a) })),
  disparues: disparues.map(cle),
  sansClasse: sansClasse.map(cle),
  illisibles: illisibles.map((x) => ({ ...x, ecriteALaMain: ecritesALaMain.has(x.code) })),
  ancienneForme: ECRIRE ? [] : ancienneForme,
  converti: ECRIRE && ancienneForme.length > 0,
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
  if (illisibles.length) console.log(`\nDéclarations de routes que le script ne lit pas (${illisibles.length}, dont ${nonLues.length} pas encore écrites à la main) :\n${illisibles.map((x) => `  - ${x.code} : ${x.quoi}${ecritesALaMain.has(x.code) ? " (écrite à la main)" : ""}`).join("\n")}`);
  if (avertissements.length) console.log(`\nÀ relire :\n${avertissements.map((a) => `  - ${a}`).join("\n")}`);
  if (erreurs.length) console.log(`\nÀ corriger :\n${erreurs.map((e) => `  - ${e}`).join("\n")}`);
  if (ECRIRE && ancienneForme.length) console.log(`\nConverti de l'ancienne forme (${ancienneForme.join(" ; ")}), classes gardées.`);
  if (ECRIRE) console.log(`\nÉcrit : ${relative(process.cwd(), FICHIER).replace(/\\/g, "/") || FICHIER}`);
}
if (VERIFIER) {
  // Not classified (no `raison`) is not agreed: every route is sensible until someone read it.
  const ecarts = !existant || nouvelles.length || disparues.length || erreurs.length || sansClasse.length || (ancienneForme.length && !ECRIRE);
  if (!JSON_SORTIE) console.log(ecarts ? "\nactions.json n'est pas d'accord avec le code : relance le skill revue-dossier (étape des actions)." : "\nactions.json est d'accord avec le code.");
  process.exit(ecarts ? 1 : 0);
}
process.exit(erreurs.length ? 1 : 0);
