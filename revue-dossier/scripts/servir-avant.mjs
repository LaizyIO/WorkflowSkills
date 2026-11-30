#!/usr/bin/env node
// L'état d'avant un lot, construit puis servi, pour l'avant / après de la visite (FEAT-038, lot 4).
//
// Le dossier de revue nomme un commit de référence (`reference.commit`) et une entrée de
// `.claude/launch.json` du projet (`reference.serveur`). Cette entrée lance ce script : Slipstream la
// démarre à la première comparaison et l'arrête avec la visite.
//
//   node servir-avant.mjs --commit 870e859 --port 5183 [--dossier maquette] [--sortie dist]
//                         [--construire "<commande>"] [--depot <projet>] [--cache <dossier>]
//
// Ce qu'il fait, une fois par commit :
//   1. sort les sources du commit (`git archive`) dans un cache du poste, hors du dépôt
//      (`~/.cache/revue-avant/<projet>/<commit>`, ou `--cache`). Hors du dépôt et
//      sans `.gitignore` : Tailwind n'examine pas des sources que git ignore, le build sortirait sans styles ;
//   2. reprend les dépendances du projet si elles n'ont pas changé depuis (même package.json, même
//      fichier de verrou), sinon les installe ;
//   3. construit (`vite build` par défaut, ou `--construire`).
// Puis il sert le résultat sur 127.0.0.1, toute route inconnue rendant `index.html` (application à une
// page). Il n'écoute qu'une fois le build fini : Slipstream attend que le port réponde.
import { spawnSync } from "node:child_process";
import { createReadStream, existsSync, mkdirSync, readFileSync, rmSync, statSync, symlinkSync, writeFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { createServer } from "node:http";
import { homedir } from "node:os";
import { basename, extname, join, resolve, sep } from "node:path";

const args = process.argv.slice(2);
const arg = (nom, defaut) => {
  const i = args.indexOf(`--${nom}`);
  return i !== -1 && args[i + 1] !== undefined ? args[i + 1] : defaut;
};
const fin = (message) => {
  console.error(`servir-avant : ${message}`);
  process.exit(1);
};

const commit = arg("commit");
const port = Number(arg("port"));
if (!commit || !/^[\w./~^-]{1,80}$/.test(commit)) fin("il faut --commit <commit de référence>");
if (!Number.isInteger(port) || port < 1 || port > 65535) fin("il faut --port <port>");
const depot = resolve(arg("depot", process.cwd()));
const sous = arg("dossier", ".").replace(/\\/g, "/").replace(/^\.?\/+|\/+$/g, "") || ".";
if (sous.split("/").includes("..")) fin("--dossier reste dans le dépôt");
const sortie = arg("sortie", "dist");
// Un cache par projet : son nom, et de quoi distinguer deux copies de travail du même nom.
// Dans le dossier personnel, pas sous %LOCALAPPDATA% : une app Windows empaquetée (Claude Desktop, d'où
// le skill lance ce script pour l'essayer) y écrit dans une copie à elle, où les liens que pnpm pose
// dans node_modules ne se suivent plus. Le build y échouait, et Slipstream ne retrouvait pas ce cache.
const cacheDuPoste = join(process.env.XDG_CACHE_HOME || join(homedir(), ".cache"), "revue-avant", `${basename(depot).replace(/[^\w.-]+/g, "-") || "projet"}-${createHash("sha1").update(depot.toLowerCase()).digest("hex").slice(0, 8)}`);
const cache = resolve(arg("cache", cacheDuPoste));

/** Lance une commande et s'arrête si elle échoue, sauf `tolere`. Ses messages vont sur la sortie d'erreur. */
function lancer(commande, { tolere = false, ...options } = {}) {
  const r = spawnSync(commande, { shell: true, stdio: ["ignore", "inherit", "inherit"], ...options });
  if (r.status !== 0 && !tolere) fin(`« ${commande} » a échoué (${r.status ?? r.signal ?? r.error?.message})`);
  return r.status ?? 1;
}
function git(...a) {
  const r = spawnSync("git", ["-C", depot, ...a], { encoding: "buffer", maxBuffer: 1 << 30 });
  if (r.status !== 0) fin(`git ${a.join(" ")} : ${r.stderr?.toString().trim() || r.error?.message}`);
  return r.stdout;
}

const sha = git("rev-parse", "--verify", `${commit}^{commit}`).toString().trim();
const racine = join(cache, sha.slice(0, 12));
const sources = sous === "." ? racine : join(racine, ...sous.split("/"));
const pret = join(racine, ".pret");

if (!existsSync(pret)) {
  console.error(`servir-avant : construction de l'état du commit ${sha.slice(0, 7)}…`);
  rmSync(racine, { recursive: true, force: true });
  mkdirSync(racine, { recursive: true });
  const archive = git("archive", "--format=tar", sha, ...(sous === "." ? [] : [sous]));
  // Depuis le dossier lui-même, sans `-C` : le tar de Git pour Windows lit mal un chemin `C:\…`.
  const tar = spawnSync("tar", ["-xf", "-"], { cwd: racine, input: archive, maxBuffer: 1 << 30 });
  if (tar.status !== 0) fin(`extraction des sources : ${tar.stderr?.toString().trim() || tar.error?.message}`);
  if (!existsSync(join(sources, "package.json"))) fin(`pas de package.json dans ${sous} au commit ${sha.slice(0, 7)}`);

  // Les dépendances d'aujourd'hui servent si rien n'a changé depuis le commit : pas d'installation.
  const actuel = sous === "." ? depot : join(depot, ...sous.split("/"));
  const verrous = ["pnpm-lock.yaml", "package-lock.json", "yarn.lock"];
  const pareil = (f) => existsSync(join(sources, f)) === existsSync(join(actuel, f)) && (!existsSync(join(sources, f)) || readFileSync(join(sources, f)).equals(readFileSync(join(actuel, f))));
  // Toutes les dépendances déclarées se lisent-elles dans le node_modules des sources extraites ?
  const paquet = JSON.parse(readFileSync(join(sources, "package.json"), "utf8"));
  const declarees = Object.keys({ ...paquet.dependencies, ...paquet.devDependencies });
  const lisibles = () => declarees.every((d) => existsSync(join(sources, "node_modules", ...d.split("/"), "package.json")));
  let reprises = false;
  if (existsSync(join(actuel, "node_modules")) && ["package.json", ...verrous].every(pareil)) {
    symlinkSync(join(actuel, "node_modules"), join(sources, "node_modules"), "junction");
    // La jonction ne suffit pas partout (dossier redirigé par Windows, liens que le système ne suit
    // pas) : si une dépendance ne se lit pas à travers elle, on installe comme si rien n'existait.
    reprises = lisibles();
    if (!reprises) rmSync(join(sources, "node_modules"), { force: true });
  }
  if (!reprises) {
    const installer = existsSync(join(sources, "pnpm-lock.yaml")) ? "pnpm install --frozen-lockfile" : existsSync(join(sources, "package-lock.json")) ? "npm ci" : existsSync(join(sources, "yarn.lock")) ? "yarn install --frozen-lockfile" : "npm install";
    // Un gestionnaire peut sortir en erreur après avoir tout installé (pnpm, quand le projet n'a pas dit
    // s'il autorise le script d'installation d'une dépendance) : c'est le build qui dira si ça suffit.
    const code = lancer(installer, { cwd: sources, tolere: true });
    if (code !== 0 && !lisibles()) fin(`« ${installer} » a échoué (${code})`);
    if (code !== 0) console.error(`servir-avant : « ${installer} » est sorti en erreur (${code}), mais les dépendances sont là : on construit.`);
  }

  const vite = join(sources, "node_modules", "vite", "bin", "vite.js");
  const construire = arg("construire") ?? (existsSync(vite) ? `"${process.execPath}" "${vite}" build` : "npm run build");
  lancer(construire, { cwd: sources });
  if (!existsSync(join(sources, sortie, "index.html"))) fin(`le build n'a pas produit ${sortie}/index.html`);
  writeFileSync(pret, `${new Date().toISOString()}\n`);
}

const site = join(sources, sortie);
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".mjs": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8", ".json": "application/json; charset=utf-8", ".svg": "image/svg+xml", ".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".webp": "image/webp", ".gif": "image/gif", ".ico": "image/x-icon", ".woff": "font/woff", ".woff2": "font/woff2", ".ttf": "font/ttf", ".map": "application/json", ".txt": "text/plain; charset=utf-8", ".webmanifest": "application/manifest+json" };

/** Le fichier demandé s'il existe dans le site, sinon `index.html` : le routeur de l'app fait le reste. */
function fichier(chemin) {
  let voulu;
  try {
    voulu = resolve(site, `.${decodeURIComponent(chemin)}`);
  } catch {
    return null;
  }
  if (voulu !== site && !voulu.startsWith(site + sep)) return null;
  if (existsSync(voulu) && statSync(voulu).isFile()) return voulu;
  // Un fichier absent reste absent ; une route de l'app rend la page.
  return extname(voulu) ? null : join(site, "index.html");
}

createServer((req, res) => {
  const f = req.method === "GET" || req.method === "HEAD" ? fichier(new URL(req.url ?? "/", "http://x").pathname) : null;
  if (!f) {
    res.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" });
    return res.end("introuvable");
  }
  res.writeHead(200, { "Content-Type": TYPES[extname(f).toLowerCase()] ?? "application/octet-stream", "Cache-Control": "no-store" });
  if (req.method === "HEAD") return res.end();
  createReadStream(f).pipe(res);
})
  .on("error", (e) => fin(`port ${port} : ${e.message}`))
  .listen(port, "127.0.0.1", () => console.error(`servir-avant : commit ${sha.slice(0, 7)} servi sur http://127.0.0.1:${port}`));
