// Guards of the application review (skills revue-dossier and revue-publication), on throwaway
// projects in the temporary folder. Nothing is sent: publication runs dry, without a key.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const { pathToFileURL } = require('node:url');

const ROOT = path.resolve(__dirname, '..', '..');
const DOSSIER_SCRIPTS = path.join(ROOT, 'revue-dossier', 'scripts');
const PUBLICATION_SCRIPTS = path.join(ROOT, 'revue-publication', 'scripts');
const importScript = (dir, name) => import(pathToFileURL(path.join(dir, name)).href);

function project(files, { git = true } = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'revue-app-test-'));
  for (const [rel, content] of Object.entries(files)) {
    const f = path.join(dir, rel);
    fs.mkdirSync(path.dirname(f), { recursive: true });
    fs.writeFileSync(f, typeof content === 'string' ? content : JSON.stringify(content, null, 2));
  }
  if (git) {
    spawnSync('git', ['init', '-q'], { cwd: dir });
    spawnSync('git', ['-c', 'user.email=t@example.test', '-c', 'user.name=t', 'add', '-A'], { cwd: dir });
    spawnSync('git', ['-c', 'user.email=t@example.test', '-c', 'user.name=t', 'commit', '-qm', 'init'], { cwd: dir });
  }
  return dir;
}

const run = (script, args, opts = {}) => {
  const r = spawnSync(process.execPath, [script, ...args], { encoding: 'utf8', timeout: 120000, ...opts });
  return { status: r.status, out: `${r.stdout}\n${r.stderr}` };
};

const DOSSIER = {
  version: 1,
  projet: 'Exemple',
  lancement: { serveur: 'exemple', largeur: 1280 },
  profils: [{ id: 'gestion', nom: 'Gestion' }],
  chapitres: [{ id: 'c', titre: 'Chapitre' }],
  arrets: [{ id: 'a', chapitre: 'c', titre: 'Liste', texte: 'La liste.', nature: 'nouveau', lieu: { profil: 'gestion', route: '/liste', cible: { css: 'main' } } }],
};

const declaration = (environnements, extra = {}) => ({
  version: 1,
  revue: 'application',
  dossiers: ['2026-01-01-essai'],
  origine: 'https://app.example.test',
  environnements,
  ...extra,
});

// ---------- A. an invalid declaration stops everything ----------

const INVALID = declaration([{ origine: 'https://prod.example.test', donnees: 'réelles' }]);

test('A: connexion-recette refuses to log in when the declaration is invalid', async () => {
  const dir = project({ '.revue/application.json': INVALID });
  const { creerConnexion } = await importScript(DOSSIER_SCRIPTS, 'connexion-recette.mjs');
  assert.throws(
    () => creerConnexion({ dossier: { connexion: { type: 'stockage', zone: 'session', cle: 'p' }, profils: [] }, projet: dir, base: 'https://prod.example.test' }),
    /application\.json/,
  );
});

test('A: verifier-dossier stops on an invalid declaration before opening a page', () => {
  const dir = project({ '.revue/application.json': INVALID, '.revue/2026-01-01-essai/dossier.json': DOSSIER });
  const r = run(path.join(DOSSIER_SCRIPTS, 'verifier-dossier.mjs'), [path.join(dir, '.revue/2026-01-01-essai/dossier.json'), '--base', 'https://prod.example.test', '--playwright', dir]);
  assert.notStrictEqual(r.status, 0);
  assert.match(r.out, /donnees/);
  assert.doesNotMatch(r.out, /Playwright introuvable/);
});

test('A: releve-ecrans stops on an invalid declaration before opening a page', () => {
  const dir = project({ '.revue/application.json': INVALID, '.revue/2026-01-01-essai/dossier.json': DOSSIER });
  const r = run(path.join(DOSSIER_SCRIPTS, 'releve-ecrans.mjs'), ['--dossier', path.join(dir, '.revue/2026-01-01-essai/dossier.json'), '--base', 'https://prod.example.test', '--playwright', dir, 'gestion@/liste']);
  assert.notStrictEqual(r.status, 0);
  assert.match(r.out, /donnees/);
  assert.doesNotMatch(r.out, /Playwright introuvable/);
});

// ---------- B. routes that the survey cannot read are said ----------

const SERVER_JS = `const express = require("express");
const app = express();
const v1 = express.Router();
app.get("/api/liste", (req, res) => res.json([]));
v1.get("/api/v1/tiers", (req, res) => res.json([]));
app.all("/api/tout", (req, res) => res.end());
app.post("/api/envoyer", (req, res) => res.end());
module.exports = app;
`;
const SERVER_CS = `var api = app.MapGroup("/api");
api.MapGet("/actes", () => Results.Ok());
app.MapGroup("/api/v2").MapGet("/dossiers", () => Results.Ok());
app.MapMethods("/api/export", new[] { "GET", "POST" }, () => Results.Ok());
app.MapGet(Routes.Tiers, () => Results.Ok());
`;

test('B: actions-serveur reads more routes and reports what it cannot read', () => {
  const dir = project({ 'server/app.js': SERVER_JS, 'server/Program.cs': SERVER_CS });
  const r = run(path.join(DOSSIER_SCRIPTS, 'actions-serveur.mjs'), [dir, '--code', 'server', '--json']);
  const j = JSON.parse(r.out.slice(r.out.indexOf('{'), r.out.lastIndexOf('}') + 1));
  const keys = j.nouvelles.map((a) => `${a.methode} ${a.chemin}`);
  for (const k of ['GET /api/liste', 'GET /api/v1/tiers', 'GET /api/tout', 'POST /api/tout', 'POST /api/envoyer', 'GET /api/actes', 'GET /api/v2/dossiers', 'GET /api/export', 'POST /api/export']) assert.ok(keys.includes(k), `${k} missing from ${keys.join(', ')}`);
  assert.ok(j.illisibles.some((x) => /server\/Program\.cs:5/.test(x.code)), JSON.stringify(j.illisibles));
});

test('B: --verifier fails while an unread route is not written by hand, passes once it is', () => {
  const dir = project({ 'server/Program.cs': 'var api = app.MapGroup("/api");\napi.MapGet("/actes", () => Results.Ok());\napp.MapGet(Routes.Tiers, () => Results.Ok());\n' });
  const actions = { version: 1, code: ['server'], mots: [], actions: [{ methode: 'GET', chemin: '/api/actes', code: 'server/Program.cs:2', classe: 'lecture', raison: 'lit' }] };
  fs.mkdirSync(path.join(dir, '.revue'), { recursive: true });
  fs.writeFileSync(path.join(dir, '.revue/actions.json'), JSON.stringify(actions));
  const avant = run(path.join(DOSSIER_SCRIPTS, 'actions-serveur.mjs'), [dir, '--code', 'server', '--verifier']);
  assert.strictEqual(avant.status, 1, avant.out);
  actions.actions.push({ methode: 'GET', chemin: '/api/tiers', code: 'server/Program.cs:3', classe: 'lecture', raison: 'lit', main: true });
  fs.writeFileSync(path.join(dir, '.revue/actions.json'), JSON.stringify(actions));
  const apres = run(path.join(DOSSIER_SCRIPTS, 'actions-serveur.mjs'), [dir, '--code', 'server', '--verifier']);
  assert.strictEqual(apres.status, 0, apres.out);
});

// ---------- G. an unclassified actions.json does not pass ----------

test('G: --verifier fails on routes nobody classified, without a warning per reading GET', () => {
  const dir = project({ 'server/app.js': SERVER_JS, '.revue/carte.json': {} });
  run(path.join(DOSSIER_SCRIPTS, 'actions-serveur.mjs'), [dir, '--code', 'server', '--ecrire']);
  assert.ok(fs.existsSync(path.join(dir, '.revue/actions.json')), '--ecrire wrote actions.json');
  const r = run(path.join(DOSSIER_SCRIPTS, 'actions-serveur.mjs'), [dir, '--code', 'server', '--verifier']);
  assert.strictEqual(r.status, 1, r.out);
  assert.doesNotMatch(r.out, /dit son effet/);
});

// ---------- H. a GET without a class is stopped ----------

test('H: the network guard stops a GET whose class is missing', async () => {
  const { garderLeReseau } = await importScript(DOSSIER_SCRIPTS, 'application.mjs');
  let handler;
  await garderLeReseau({ route: async (_, h) => { handler = h; } }, 'http://localhost:5000', { actions: [{ methode: 'GET', chemin: '/api/export/{id}' }] });
  let aborted = false;
  handler({ request: () => ({ url: () => 'http://localhost:5001/api/export/7', method: () => 'GET' }), abort: () => { aborted = true; }, continue: () => {} });
  assert.ok(aborted);
});

// ---------- E. identifiers in a route ----------

test('E: short numbers and hashes are identifiers, a fixed route written in the code is not', async () => {
  const { controlerDonnees } = await importScript(DOSSIER_SCRIPTS, 'application.mjs');
  const arret = (id, route) => ({ id, chapitre: 'c', titre: 'T', texte: 'T.', nature: 'nouveau', lieu: { profil: 'gestion', route, cible: { css: 'main' } } });
  const d = { ...DOSSIER, arrets: [arret('n', '/actes/42'), arret('h', '/actes/a3f9c2'), arret('f', '/etape-2024')] };
  const r = controlerDonnees(d, { corpus: 'path: "/etape-2024" main' });
  const routes = r.erreurs.filter((e) => /identifiant/.test(e)).join('\n');
  assert.match(routes, /« n »/);
  assert.match(routes, /« h »/);
  assert.doesNotMatch(routes, /« f »/);
});

// ---------- I. secrets in the declaration ----------

test('I: a password among the accounts is seen, once', async () => {
  const dir = project({
    '.revue/application.json': declaration([{ origine: 'http://localhost:5190', donnees: 'fictives', comptes: { gestion: { compte: 'g@example.test', password: 'Secret123!' } }, secret: 'Secret123!' }]),
  });
  const { lireApplication } = await importScript(DOSSIER_SCRIPTS, 'application.mjs');
  const app = lireApplication(dir);
  const secrets = (app.erreurs ?? []).filter((e) => /secret|mot de passe/i.test(e));
  assert.ok(secrets.some((e) => /comptes/.test(e)), JSON.stringify(app.erreurs));
  assert.strictEqual(new Set(app.erreurs).size, app.erreurs.length, 'an error is said once');
  assert.ok(app.erreurs.length <= 3, JSON.stringify(app.erreurs));
});

// ---------- L. no declaration ----------

test('L: dossierPourEssai without a declaration says so', async () => {
  const { dossierPourEssai } = await importScript(DOSSIER_SCRIPTS, 'application.mjs');
  assert.throws(() => dossierPourEssai(DOSSIER, null, 'http://localhost:5190'), (e) => !(e instanceof TypeError) && /application\.json/.test(e.message));
});

// ---------- C, D, F. publication of an application review ----------

const APP_PROJECT = (extra = {}) => ({
  '.gitignore': '*.local\n',
  '.revue/application.json': declaration([{ origine: 'http://localhost:5190', donnees: 'fictives' }], { serveur: { code: ['src/server'] } }),
  '.revue/2026-01-01-essai/dossier.json': DOSSIER,
  '.revue/actions.json': { version: 1, code: ['src/server'], mots: [], actions: [{ methode: 'GET', chemin: '/api/liste', code: 'src/server/app.js:4', classe: 'lecture', raison: 'lit' }] },
  'src/server/app.js': 'const express = require("express");\nconst app = express();\n\napp.get("/api/liste", (req, res) => res.json([]));\n',
  'src/web/index.html': '<!doctype html><title>Exemple</title>',
  ...extra,
});
const verifierPublication = (dir) => {
  const r = run(path.join(PUBLICATION_SCRIPTS, 'revue-application.mjs'), ['verifier', '--projet', dir, '--json']);
  return { ...r, j: JSON.parse(r.out.slice(r.out.indexOf('{'), r.out.lastIndexOf('}') + 1)) };
};

test('C: the server code counts as going only when its files are in the archive', () => {
  const dir = project(APP_PROJECT({ '.revue/publication.json': { elements: { 'src/server': true } } }));
  const { j } = verifierPublication(dir);
  const o = j.obstacles.find((x) => /code du serveur/.test(x));
  assert.ok(o, JSON.stringify(j.obstacles));
  assert.match(o, /--cocher src\b.*--cocher src\/server|--cocher "src".*--cocher "src\/server"/);
});

test('D: outside git, the list of ignored files cannot be read, and that stops the publication', () => {
  const dir = project(APP_PROJECT({ 'src/server/comptes-dev.local': 'gestion@example.test=x', '.revue/publication.json': { elements: { src: true, 'src/server': true } } }), { git: false });
  const { j } = verifierPublication(dir);
  assert.ok(j.obstacles.some((x) => /git/.test(x)), JSON.stringify(j.obstacles));
});

test('D: inside git, an ignored file that would go stops the publication', () => {
  const dir = project(APP_PROJECT({ 'src/server/comptes-dev.local': 'gestion@example.test=x', '.revue/publication.json': { elements: { src: true, 'src/server': true } } }));
  const { j } = verifierPublication(dir);
  assert.ok(j.obstacles.some((x) => /comptes-dev\.local/.test(x)), JSON.stringify(j.obstacles));
});

test('F: the declaration does not go with .revue/', () => {
  const dir = project(APP_PROJECT({ '.revue/publication.json': { elements: { src: true, 'src/server': true } } }));
  const { j } = verifierPublication(dir);
  assert.ok(j.obstacles.some((x) => /application\.json/.test(x) && /--decocher/.test(x)), JSON.stringify(j.obstacles));
});

test('F: once unticked, the declaration and the server code check pass', () => {
  const dir = project(APP_PROJECT({ '.revue/publication.json': { elements: { src: true, 'src/server': true, '.revue/application.json': false } } }));
  const { j } = verifierPublication(dir);
  assert.ok(!j.obstacles.some((x) => /application\.json|code du serveur|git/.test(x)), JSON.stringify(j.obstacles));
});

// ---------- K. publier.ps1 recognises --application anywhere ----------

test('K: publier.ps1 routes to the application bridge wherever --application is', { skip: process.platform !== 'win32' }, () => {
  const dir = project({});
  const r = spawnSync('powershell', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', path.join(PUBLICATION_SCRIPTS, 'publier.ps1'), '--projet', dir, '--application'], { encoding: 'utf8', env: { ...process.env, LAIZY_REVUE_CLE: 'cle-factice' }, timeout: 120000 });
  assert.match(`${r.stdout}${r.stderr}`, /pas de revue d'application déclarée/);
});
