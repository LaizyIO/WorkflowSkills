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
  const actions = { version: 1, code: ['server'], rouge: [], actions: [{ methode: 'GET', chemin: '/api/actes', code: 'server/Program.cs:2', classe: 'lecture', raison: 'lit' }] };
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
  '.revue/actions.json': { version: 1, code: ['src/server'], rouge: [], actions: [{ methode: 'GET', chemin: '/api/liste', code: 'src/server/app.js:4', classe: 'lecture', raison: 'lit' }] },
  'src/server/app.js': 'const express = require("express");\nconst app = express();\n\napp.get("/api/liste", (req, res) => res.json([]));\n',
  'src/web/index.html': '<!doctype html><title>Exemple</title>',
  ...extra,
});
const PUBLIER = path.join(PUBLICATION_SCRIPTS, 'revue-publication.mjs');
// What Slipstream's script (revue-publication 0.2.0) says before publishing: obstacles, files that go.
const listePublication = (dir) => {
  const r = run(PUBLIER, ['liste', '--projet', dir, '--json']);
  return { ...r, j: JSON.parse(r.out.slice(r.out.indexOf('{'), r.out.lastIndexOf('}') + 1)) };
};
const cheminsQuiPartent = (j) => JSON.stringify(j).match(/"chemin":\s*"[^"]*"/g)?.map((x) => x.replace(/^"chemin":\s*"|"$/g, '')) ?? [];

/** The names of the entries of a zip archive, from its central directory. */
function entreesZip(f) {
  const b = fs.readFileSync(f);
  let fin = b.length - 22;
  while (fin >= 0 && b.readUInt32LE(fin) !== 0x06054b50) fin--;
  const noms = [];
  for (let o = b.readUInt32LE(fin + 16), n = b.readUInt16LE(fin + 10); n > 0; n--) {
    const l = b.readUInt16LE(o + 28);
    noms.push(b.toString('utf8', o + 46, o + 46 + l));
    o += 46 + l + b.readUInt16LE(o + 30) + b.readUInt16LE(o + 32);
  }
  return noms;
}

/** Ticks the server code, sets the local file aside, and writes a finished review without a point. */
function relirePourPublier(dir, dossier, choix = ['--cocher', 'src', '--cocher', 'src/server', '--decocher', 'src/web', '--decocher', 'src/server/comptes-dev.local']) {
  run(PUBLIER, ['choisir', '--projet', dir, ...choix]);
  run(PUBLIER, ['liste', '--projet', dir, '--ecrire']);
  const a = JSON.parse(fs.readFileSync(path.join(dir, '.revue', dossier, 'a-relire.json'), 'utf8'));
  fs.writeFileSync(path.join(dir, '.revue', dossier, 'controle.json'), JSON.stringify({ version: 1, empreinte: a.empreinte, etat: 'fini', relu_le: '2026-12-09T21:00:00Z', points: [] }));
}

test('C: the server code counts as going only when its files are in the archive', () => {
  const dir = project(APP_PROJECT({ '.revue/publication.json': { elements: { 'src/server': true } } }));
  const { j } = listePublication(dir);
  const o = j.obstacles.find((x) => /code du serveur/.test(x));
  assert.ok(o, JSON.stringify(j.obstacles));
  assert.match(o, /--cocher src\b.*--cocher src\/server|--cocher "src".*--cocher "src\/server"/);
});

test('D: outside git, the list of ignored files cannot be read, and that stops the publication', () => {
  const dir = project(APP_PROJECT({ 'src/server/comptes-dev.local': 'gestion@example.test=x', '.revue/publication.json': { elements: { src: true, 'src/server': true } } }), { git: false });
  const { j } = listePublication(dir);
  assert.ok(j.obstacles.some((x) => /git/.test(x)), JSON.stringify(j.obstacles));
});

test('D: inside git, an ignored file that would go stops the publication', () => {
  const dir = project(APP_PROJECT({ 'src/server/comptes-dev.local': 'gestion@example.test=x', '.revue/publication.json': { elements: { src: true, 'src/server': true } } }));
  const { j } = listePublication(dir);
  assert.ok(j.obstacles.some((x) => /comptes-dev\.local/.test(x)), JSON.stringify(j.obstacles));
});

test('F: the declaration never goes, without anything to untick', () => {
  const dir = project(APP_PROJECT({ '.revue/publication.json': { elements: { src: true, 'src/server': true } } }));
  const { j } = listePublication(dir);
  assert.ok(!j.obstacles.some((x) => /application\.json|code du serveur|git/.test(x)), JSON.stringify(j.obstacles));
  assert.ok(!cheminsQuiPartent(j.fichiers ?? []).includes('.revue/application.json'), 'application.json is not among the files that go');
});

test('P: a dry run of an application review carries revue/actions.json, no mockup, no declaration', () => {
  const dir = project(APP_PROJECT({ 'src/server/comptes-dev.local': 'gestion@example.test=x' }));
  relirePourPublier(dir, '2026-01-01-essai');
  const zip = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'revue-zip-')), 'essai.zip');
  const r = run(PUBLIER, ['publier', '--projet', dir, '--a-blanc', zip, '--json']);
  assert.strictEqual(r.status, 0, r.out);
  const j = JSON.parse(r.out.slice(r.out.indexOf('{'), r.out.lastIndexOf('}') + 1));
  assert.deepStrictEqual(j.manifeste.application, {});
  assert.strictEqual(j.manifeste.maquette, null);
  assert.deepStrictEqual(j.application.actions, { part: true, nombre: 1 });
  const noms = entreesZip(zip);
  assert.ok(noms.includes('revue/actions.json'), noms.join(', '));
  assert.ok(noms.includes('projet/src/server/app.js'), noms.join(', '));
  assert.deepStrictEqual(noms.filter((n) => n.startsWith('maquette/') || /application\.json$|comptes-dev\.local$/.test(n)), []);
});

test('P: a mockup review still builds its mockup and sends no revue/actions.json', () => {
  const dir = project({
    '.revue/2026-01-01-maquette/dossier.json': { ...DOSSIER, connexion: { type: 'stockage', zone: 'localStorage', cle: 'profil' }, profils: [{ id: 'gestion', nom: 'Gestion', valeur: 'gestion' }] },
    '.revue/actions.json': { version: 1, rouge: [], actions: [] },
    'maquette/package.json': { name: 'm', scripts: { build: 'echo' } },
    'maquette/dist/index.html': '<html>maquette</html>',
  });
  relirePourPublier(dir, '2026-01-01-maquette', []);
  const zip = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'revue-zip-')), 'maquette.zip');
  const r = run(PUBLIER, ['publier', '--projet', dir, '--sans-construire', '--a-blanc', zip, '--json']);
  assert.strictEqual(r.status, 0, r.out);
  const j = JSON.parse(r.out.slice(r.out.indexOf('{'), r.out.lastIndexOf('}') + 1));
  assert.strictEqual(j.manifeste.maquette.entree, 'index.html');
  assert.ok(!('application' in j.manifeste));
  const noms = entreesZip(zip);
  assert.ok(noms.includes('maquette/index.html'), noms.join(', '));
  assert.ok(!noms.includes('revue/actions.json'), noms.join(', '));
});

// ---------- K. publier.ps1 keeps the agreement of actions.json with the server code ----------

const publierPs1 = (args) => spawnSync('powershell', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', path.join(PUBLICATION_SCRIPTS, 'publier.ps1'), ...args], { encoding: 'utf8', env: { ...process.env, LAIZY_REVUE_CLE: 'cle-factice' }, timeout: 120000 });

test('K: publier.ps1 stops an application review whose actions.json disagrees with the code, before sending', { skip: process.platform !== 'win32' }, () => {
  const dir = project(APP_PROJECT({ 'src/server/app.js': 'const express = require("express");\nconst app = express();\n\napp.get("/api/liste", (req, res) => res.json([]));\napp.post("/api/nouvelle", (req, res) => res.end());\n' }));
  const zip = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'revue-zip-')), 'x.zip');
  const r = publierPs1(['--application', '--projet', dir, '--a-blanc', zip]);
  assert.notStrictEqual(r.status, 0);
  assert.match(`${r.stdout}${r.stderr}`, /pas d'accord avec le code du serveur/);
  assert.ok(!fs.existsSync(zip));
});

test('K: publier.ps1 passes an application review whose actions.json agrees to the script itself', { skip: process.platform !== 'win32' }, () => {
  const dir = project(APP_PROJECT({ 'src/server/comptes-dev.local': 'gestion@example.test=x' }));
  relirePourPublier(dir, '2026-01-01-essai');
  const zip = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'revue-zip-')), 'x.zip');
  const r = publierPs1(['--projet', dir, '--a-blanc', zip]);
  assert.strictEqual(r.status, 0, `${r.stdout}${r.stderr}`);
  assert.match(r.stdout, /Revue d'application, sans maquette/);
  assert.ok(entreesZip(zip).includes('revue/actions.json'));
});

// ---------- M. actions.json in the form Laizy Revue reads (visite-format 0.8.0) ----------

// The reader itself, from Laizy Revue's vendored package when it is on this machine (read only).
const VISITE_FORMAT_TGZ = process.env.VISITE_FORMAT_TGZ || 'D:/LaizyRevue/vendor/visite-format-0.8.0.tgz';
let lecteur;
async function lecteurDeLaizyRevue() {
  if (lecteur !== undefined) return lecteur;
  lecteur = null;
  if (!fs.existsSync(VISITE_FORMAT_TGZ)) return lecteur;
  // A tar.gz read here rather than with `tar`: Git Bash's tar takes "C:" or "D:" for a remote host.
  const dest = fs.mkdtempSync(path.join(os.tmpdir(), 'visite-format-'));
  const tar = require('node:zlib').gunzipSync(fs.readFileSync(VISITE_FORMAT_TGZ));
  for (let o = 0; o + 512 <= tar.length;) {
    const nom = tar.toString('utf8', o, o + 100).replace(/\0.*$/s, '');
    if (!nom) break;
    const taille = parseInt(tar.toString('utf8', o + 124, o + 136).replace(/\0.*$/s, '').trim() || '0', 8);
    const type = String.fromCharCode(tar[o + 156]);
    const prefixe = tar.toString('utf8', o + 345, o + 500).replace(/\0.*$/s, '');
    const rel = path.normalize(prefixe ? `${prefixe}/${nom}` : nom);
    if ((type === '0' || type === '\0') && !rel.startsWith('..')) {
      fs.mkdirSync(path.dirname(path.join(dest, rel)), { recursive: true });
      fs.writeFileSync(path.join(dest, rel), tar.subarray(o + 512, o + 512 + taille));
    }
    o += 512 + Math.ceil(taille / 512) * 512;
  }
  lecteur = await import(pathToFileURL(path.join(dest, 'package', 'dist', 'production.js')).href);
  return lecteur;
}
const sansLecteur = !fs.existsSync(VISITE_FORMAT_TGZ) && 'visite-format 0.8.0 is not on this machine';

const SERVER_PARAMS_CS = `var api = app.MapGroup("/api");
api.MapGet("/dossiers/{reference}", () => Results.Ok());
api.MapPost("/dossiers/{reference:int}/valider", () => Results.Ok());
api.MapPost("/auth/refresh", () => Results.Ok());
api.MapDelete("/dossiers/{id}", () => Results.Ok());
`;
const lireJson = (dir) => JSON.parse(fs.readFileSync(path.join(dir, '.revue/actions.json'), 'utf8'));
const ecrireJson = (dir, o) => fs.writeFileSync(path.join(dir, '.revue/actions.json'), JSON.stringify(o, null, 1));
const actionsServeur = (dir, ...a) => run(path.join(DOSSIER_SCRIPTS, 'actions-serveur.mjs'), [dir, '--code', 'server', ...a]);

test('M: --ecrire writes paths in :name and a rouge list, read by lireActions without a warning', { skip: sansLecteur }, async () => {
  const dir = project({ 'server/Program.cs': SERVER_PARAMS_CS });
  actionsServeur(dir, '--ecrire');
  const f = lireJson(dir);
  assert.deepStrictEqual(f.rouge, []);
  assert.ok(!('mots' in f), 'no « mots » any more');
  assert.ok(f.actions.some((a) => a.chemin === '/api/dossiers/:reference/valider'), JSON.stringify(f.actions.map((a) => a.chemin)));
  assert.ok(f.actions.every((a) => !/[{}]/.test(a.chemin)));
  const { lireActions } = await lecteurDeLaizyRevue();
  assert.deepStrictEqual(lireActions(f).avertissements, []);
  // Once classified as the skill says (effet, libelles, a project red word), still no warning.
  for (const a of f.actions) Object.assign(a, a.methode === 'GET' ? { classe: 'lecture', raison: 'lit' } : a.chemin.endsWith('refresh') ? { classe: 'lecture', raison: "rafraîchit le jeton, envoyé par l'application sans geste" } : { classe: 'ecrit', raison: 'écrit', effet: 'valide le dossier', libelles: ['Valider le dossier'] });
  f.rouge.push({ famille: 'engager', mots: ['Délivrer'] });
  ecrireJson(dir, f);
  const lu = lireActions(lireJson(dir));
  assert.deepStrictEqual(lu.avertissements, []);
  assert.deepStrictEqual(lu.actions.rouge, [{ famille: 'engager', mots: ['Délivrer'] }]);
  const v = actionsServeur(dir, '--verifier');
  assert.strictEqual(v.status, 0, v.out);
});

test('M: a file in the older form is signalled by --verifier and converted by --ecrire, classes kept', async () => {
  const dir = project({ 'server/Program.cs': SERVER_PARAMS_CS });
  const ancien = {
    version: 1, code: ['server'],
    mots: [{ libelle: 'Délivrer', famille: 2 }, { libelle: 'Tout valider', famille: 8 }],
    actions: [
      { methode: 'GET', chemin: '/api/dossiers/{reference}', code: 'server/Program.cs:2', classe: 'lecture', raison: 'lit' },
      { methode: 'POST', chemin: '/api/dossiers/{reference}/valider', code: 'server/Program.cs:3', classe: 'sensible', raison: 'valide', effet: 'valide le dossier', libelles: ['Valider'] },
      { methode: 'POST', chemin: '/api/auth/refresh', code: 'server/Program.cs:4', classe: 'lecture', raison: 'jeton' },
      { methode: 'DELETE', chemin: '/api/dossiers/{id}', code: 'server/Program.cs:5', classe: 'rouge', famille: 4, raison: 'supprime', effet: 'supprime le dossier', libelles: ['Supprimer'] },
    ],
  };
  fs.mkdirSync(path.join(dir, '.revue'), { recursive: true });
  ecrireJson(dir, ancien);
  const avant = actionsServeur(dir, '--verifier');
  assert.strictEqual(avant.status, 1, avant.out);
  assert.match(avant.out, /ancienne forme/);
  // The guard and the preparation check read it converted meanwhile.
  const { lireActions: lireLocal, motsDeActions } = await importScript(DOSSIER_SCRIPTS, 'application.mjs');
  assert.ok(lireLocal(dir).actions.some((a) => a.chemin === '/api/dossiers/:id'));
  assert.ok(motsDeActions(lireLocal(dir)).some((m) => m.libelle === 'Délivrer'));
  actionsServeur(dir, '--ecrire');
  const f = lireJson(dir);
  const parCle = new Map(f.actions.map((a) => [`${a.methode} ${a.chemin}`, a]));
  assert.strictEqual(parCle.get('POST /api/dossiers/:reference/valider')?.classe, 'sensible');
  assert.strictEqual(parCle.get('DELETE /api/dossiers/:id')?.classe, 'rouge');
  assert.strictEqual(parCle.get('DELETE /api/dossiers/:id')?.famille, 'detruire');
  assert.ok(!('mots' in f));
  assert.deepStrictEqual(f.rouge.find((r) => r.famille === 'engager'), { famille: 'engager', mots: ['Délivrer'] });
  const apres = actionsServeur(dir, '--verifier');
  assert.doesNotMatch(apres.out, /ancienne forme/);
  assert.match(apres.out, /masse/, 'the bulk red word is pointed out (D25)');
  const l = await lecteurDeLaizyRevue();
  if (l) assert.deepStrictEqual(l.lireActions(f).avertissements, []);
});

test('M: an action that writes without libelles is signalled, an explicit empty list is not', () => {
  const dir = project({ 'server/Program.cs': 'var api = app.MapGroup("/api");\napi.MapPost("/dossiers/{id}/valider", () => Results.Ok());\n' });
  const f = { version: 1, code: ['server'], rouge: [], actions: [{ methode: 'POST', chemin: '/api/dossiers/:id/valider', code: 'server/Program.cs:2', classe: 'ecrit', raison: 'valide', effet: 'valide le dossier' }] };
  fs.mkdirSync(path.join(dir, '.revue'), { recursive: true });
  ecrireJson(dir, f);
  const sans = actionsServeur(dir, '--verifier');
  assert.match(sans.out, /POST \/api\/dossiers\/:id\/valider : classée « ecrit » sans « libelles »/);
  f.actions[0].libelles = ['Valider le dossier'];
  ecrireJson(dir, f);
  assert.doesNotMatch(actionsServeur(dir, '--verifier').out, /sans « libelles »/);
  f.actions[0].libelles = [];
  ecrireJson(dir, f);
  assert.doesNotMatch(actionsServeur(dir, '--verifier').out, /sans « libelles »/);
});

test('M: « masse » is not in the common red list, which matches visite-format', async () => {
  const { FAMILLES_ROUGES, FAMILLES_SENSIBLES } = await importScript(DOSSIER_SCRIPTS, 'actions-format.mjs');
  const ids = FAMILLES_ROUGES.map((f) => f.id);
  assert.strictEqual(ids.length, 7);
  assert.ok(!ids.includes('masse'));
  assert.deepStrictEqual(FAMILLES_SENSIBLES.map((f) => f.id), ['masse']);
  const l = await lecteurDeLaizyRevue();
  if (l) {
    assert.deepStrictEqual(ids, l.FAMILLES_ROUGES.map((f) => f.id));
    assert.deepStrictEqual(FAMILLES_SENSIBLES.map((f) => f.id), l.FAMILLES_SENSIBLES.map((f) => f.id));
  }
});

test('M: the network guard lets a write classed lecture go, and stops the others', async () => {
  const { garderLeReseau } = await importScript(DOSSIER_SCRIPTS, 'application.mjs');
  let handler;
  const arretees = await garderLeReseau({ route: async (_, h) => { handler = h; } }, 'http://localhost:5000', { version: 1, rouge: [], actions: [
    { methode: 'POST', chemin: '/api/auth/refresh', classe: 'lecture', raison: "rafraîchit le jeton, sans geste" },
    { methode: 'POST', chemin: '/api/dossiers/:id/valider', classe: 'ecrit', raison: 'valide' },
  ] });
  const envoyer = (url) => {
    let r = 'continue';
    handler({ request: () => ({ url: () => url, method: () => 'POST' }), abort: () => { r = 'abort'; }, continue: () => {} });
    return r;
  };
  assert.strictEqual(envoyer('http://localhost:5001/api/auth/refresh'), 'continue');
  assert.strictEqual(envoyer('http://localhost:5001/api/dossiers/7/valider'), 'abort');
  assert.strictEqual(arretees.length, 1);
});
