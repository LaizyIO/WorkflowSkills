// The project map of a review (skill revue-dossier): the playable path of the screens that are in no menu
// (`depuis`, visite-format 0.8.0), checked on its form, then played with Playwright on a throwaway
// application served on this machine.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const http = require('node:http');
const os = require('node:os');
const path = require('node:path');
const { spawn } = require('node:child_process');
const { pathToFileURL } = require('node:url');

const ROOT = path.resolve(__dirname, '..', '..');
const SKILL = path.join(ROOT, 'revue-dossier');
const VERIFY = path.join(SKILL, 'scripts', 'verifier-carte.mjs');
const format = () => import(pathToFileURL(path.join(SKILL, 'scripts', 'visite-format.mjs')).href);

// Playwright is not a dependency of clai: the one of Laizy Revue is used when it is on this machine (read only).
const PLAYWRIGHT = process.env.PLAYWRIGHT_DIR || 'D:/LaizyRevue/node_modules/.pnpm/playwright-core@1.65.2/node_modules';
const noBrowser = !fs.existsSync(path.join(PLAYWRIGHT, 'playwright-core')) && !fs.existsSync(path.join(PLAYWRIGHT, 'playwright')) && 'no Playwright on this machine (PLAYWRIGHT_DIR)';

const screen = (id, route, extra = {}) => ({ id, route, titre: id, sert: `Ce que montre ${id}.`, profils: ['club'], fonctions: ['lire'], code: ['app.js'], ...extra });
const LIST = screen('licencies', '/licencies');
const PERSON = screen('personne', '/licencies/:id', { exemple: '/licencies/1042', arrive: 'depuis la liste, un clic sur une ligne' });
const FROM_LIST = { ecran: 'licencies', cible: { css: 'table tbody tr:first-child', sinon: { texte: 'Durand' } } };
const map = (ecrans, extra = {}) => ({
  version: 1,
  projet: 'Exemple',
  maj: '2026-12-11',
  base: 'abc1234',
  dossiers: ['2026-01-01-essai'],
  profils: [{ id: 'club', nom: 'Club', role: 'gère ses licenciés', accueil: '/licencies' }, { id: 'ligue', nom: 'Ligue', role: 'regarde les clubs', accueil: '/licencies' }],
  menus: ['club', 'ligue'].map((profil) => ({ profil, entrees: [{ libelle: 'Licenciés', route: '/licencies' }] })),
  ecrans,
  ...extra,
});
const both = (e) => ({ ...e, profils: ['club', 'ligue'] });
const DOSSIER = {
  version: 1,
  projet: 'Exemple',
  connexion: { type: 'stockage', zone: 'session', cle: 'profil' },
  profils: [{ id: 'club', nom: 'Club' }, { id: 'ligue', nom: 'Ligue' }],
  arrets: [],
};

function project(carte, files = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'revue-carte-test-'));
  const all = { 'app.js': PAGE, '.revue/carte.json': carte, '.revue/2026-01-01-essai/dossier.json': DOSSIER, ...files };
  for (const [rel, content] of Object.entries(all)) {
    const f = path.join(dir, rel);
    fs.mkdirSync(path.dirname(f), { recursive: true });
    fs.writeFileSync(f, typeof content === 'string' ? content : JSON.stringify(content, null, 2));
  }
  return dir;
}
/** Not spawnSync: the application under test is served by this very process. */
const run = (script, args, cwd) =>
  new Promise((done) => {
    const p = spawn(process.execPath, [script, ...args], { cwd });
    let out = '';
    p.stdout.on('data', (d) => (out += d));
    p.stderr.on('data', (d) => (out += d));
    p.on('close', (status) => done({ status, out }));
  });
const verify = (dir, ...args) => run(VERIFY, [path.join(dir, '.revue/carte.json'), ...args], dir);
const errorsOf = (out) => out.split('\n').filter((l) => l.startsWith('  ERREUR : ')).map((l) => l.slice(11));

// ---------- the form ----------

test('depuis: a map without any path is checked as before, with a warning per screen out of the menus', async () => {
  const r = await verify(project(map([both(LIST), PERSON, screen('mail', '/mails/rappel', { arrive: "par le lien d'un e-mail" })])));
  assert.strictEqual(r.status, 0, r.out);
  const warned = r.out.split('\n').filter((l) => /hors menu et sans chemin jouable/.test(l));
  assert.strictEqual(warned.length, 2, r.out);
  assert.ok(warned.some((l) => l.includes('/licencies/:id')) && warned.some((l) => l.includes('/mails/rappel')), r.out);
});

test('depuis: a declared path that holds gives neither error nor warning', async () => {
  const r = await verify(project(map([both(LIST), { ...PERSON, depuis: FROM_LIST }])));
  assert.strictEqual(r.status, 0, r.out);
  assert.doesNotMatch(r.out, /depuis`|sans chemin jouable/);
});

test('depuis: the errors of visite-format come up, and a path the reader sets aside is one', async () => {
  const click = { css: 'main a' };
  const chain = ['a', 'b', 'c', 'd', 'e'].map((id, i, all) => screen(id, `/${id}`, { arrive: 'par un clic', ...(i ? { depuis: { ecran: all[i - 1], cible: click } } : {}) }));
  const cases = [
    [[both(LIST), screen('x', '/x', { depuis: { ecran: 'y', cible: click } }), screen('y', '/y', { depuis: { ecran: 'x', cible: click } })], /tourne en boucle/],
    [[both(LIST), ...chain], /enchaîne plus de 3 écrans de départ/],
    [[both(LIST), screen('reserve', '/reserve'), { ...both(PERSON), depuis: { ecran: 'reserve', cible: click } }], /que le profil ligue n'ouvre pas/],
    [[both(LIST), { ...PERSON, exemple: undefined, depuis: FROM_LIST }], /n'a pas d'`exemple`/],
    [[both(LIST), { ...PERSON, depuis: { ...FROM_LIST, ecran: 'liste' } }], /« liste » n'est pas sur la carte/],
    [[both(LIST), { ...PERSON, depuis: { ecran: 'licencies', cible: {} } }], /sa cible est illisible/],
  ];
  for (const [ecrans, expected] of cases) {
    const r = await verify(project(map(ecrans)));
    assert.strictEqual(r.status, 1, r.out);
    assert.ok(errorsOf(r.out).some((e) => expected.test(e)), `${expected} missing from ${r.out}`);
  }
});

test('depuis: an error said by the script itself is not said a second time by visite-format', async () => {
  const r = await verify(project(map([both(LIST), { ...PERSON, sert: '' }])));
  assert.strictEqual(errorsOf(r.out).filter((e) => /sert/.test(e)).length, 1, r.out);
});

test('depuis: the example of the reference plays from the menu to the click', async () => {
  const { controlerCarteEcrite, lireCarteEcrite, pathToRoute } = await format();
  const text = fs.readFileSync(path.join(SKILL, 'references', 'dossier-format.md'), 'utf8');
  const section = text.slice(text.indexOf('## The project map'));
  const read = lireCarteEcrite(JSON.parse(/```json\n([\s\S]*?)\n```/.exec(section)[1]));
  assert.ok(!read.avertissements.some((a) => a.includes('`depuis`')), read.avertissements.join('\n'));
  assert.deepStrictEqual(controlerCarteEcrite(read.carte).erreurs.filter((e) => e.includes('`depuis`')), []);
  const steps = pathToRoute(read.carte, '/licencies/1042', 'club');
  assert.deepStrictEqual(steps.map((s) => s.route), ['/licencies', '/licencies/1042']);
  assert.ok(steps[0].menu && steps[1].cible);
});

// ---------- in the page ----------

// A single-page application: the list opens a person from its row, except for the « ligue » profile.
const PAGE = `
const main = document.querySelector("main");
const go = (r) => { history.pushState({}, "", r); draw(); };
const write = () => fetch("/api/enregistrer", { method: "POST" });
function draw() {
  const p = location.pathname;
  const profil = sessionStorage.getItem("profil");
  if (p === "/licencies") {
    main.innerHTML = '<h1>Licenciés</h1><table><tbody><tr id="r1"><td>Durand</td><td>Licence validée</td></tr><tr id="r2"><td>Petit</td><td>À renouveler</td></tr></tbody></table>'
      + '<p><button id="b1">Enregistrer la liste</button> <button id="see">Voir la fiche</button> <button id="quiet">Ouvrir et marquer</button></p>'
      + '<p><a id="load" href="/licencies/1042?plein=1">Ouvrir en entier</a></p>'
      + '<div style="position:relative;width:200px;height:40px"><button id="under" style="width:200px;height:40px">Dessous</button><div style="position:absolute;inset:0;background:#fff"></div></div>';
    document.querySelector("#r1").onclick = () => profil !== "ligue" && go("/licencies/1042");
    document.querySelector("#r2").onclick = () => go("/licencies/7");
    document.querySelector("#see").onclick = () => go("/licencies/1042");
    document.querySelector("#b1").onclick = () => { write(); go("/licencies/1042"); };
    document.querySelector("#quiet").onclick = () => { write(); go("/licencies/1042"); };
  } else if (/^\\/licencies\\/\\d+$/.test(p)) {
    main.innerHTML = "<h1>Fiche</h1><p>Tout ce que le club sait de cette personne.</p><button id=pieces>Voir les pièces</button>";
    document.querySelector("#pieces").onclick = () => go(p + "/pieces");
  } else main.innerHTML = "<h1>Pièces</h1><p>Les pièces jointes au dossier de cette personne.</p>";
}
addEventListener("popstate", draw);
draw();
`;
let server;
let base;
const writes = [];
test.before(async () => {
  server = http.createServer((req, res) => {
    if (req.method !== 'GET') writes.push(`${req.method} ${req.url}`);
    if (req.url === '/app.js') return res.setHeader('content-type', 'text/javascript').end(PAGE);
    res.setHeader('content-type', 'text/html; charset=utf-8');
    res.end('<!doctype html><title>Essai</title><nav><a href="/licencies">Licenciés</a></nav><main></main><script src="/app.js"></script>');
  });
  await new Promise((done) => server.listen(0, '127.0.0.1', done));
  base = `http://127.0.0.1:${server.address().port}`;
});
test.after(() => server.close());
const play = (dir, ...args) => verify(dir, '--base', base, '--playwright', PLAYWRIGHT, ...args);
const from = (css) => ({ ecran: 'licencies', cible: { css } });

test('depuis: played under each profile, a chain included, and counted', { skip: noBrowser }, async () => {
  const files = screen('pieces', '/licencies/:id/pieces', { exemple: '/licencies/1042/pieces', arrive: 'depuis la fiche', depuis: { ecran: 'personne', cible: { css: '#pieces' } } });
  const r = await play(project(map([both(LIST), { ...both(PERSON), depuis: from('#see') }, files])));
  assert.strictEqual(r.status, 0, r.out);
  assert.match(r.out, /3 chemins déclarés joués jusqu'à leur écran sur 3/);
});

test('depuis: a failure names the screen, the profile and the route reached', { skip: noBrowser }, async () => {
  const onlyClub = await play(project(map([both(LIST), { ...both(PERSON), depuis: FROM_LIST }])));
  assert.strictEqual(onlyClub.status, 1, onlyClub.out);
  assert.strictEqual(errorsOf(onlyClub.out).length, 1, onlyClub.out);
  assert.match(errorsOf(onlyClub.out)[0], /\/licencies\/:id sous ligue .*devait ouvrir \/licencies\/1042, la page est sur \/licencies \(elle n'a pas quitté/);

  const cases = [
    ['#r2', /sous club .*devait ouvrir \/licencies\/1042, la page est sur \/licencies\/7/],
    ['#absent', /cible introuvable sur \/licencies/],
    ['#under', /couverte par un autre élément/],
  ];
  await Promise.all(cases.map(async ([css, expected]) => {
    const r = await play(project(map([both(LIST), { ...PERSON, depuis: from(css) }])));
    assert.strictEqual(r.status, 1, r.out);
    assert.match(errorsOf(r.out).join('\n'), expected);
  }));
});

test('depuis: the fallback of a target and a link that loads the page are followed', { skip: noBrowser }, async () => {
  const r = await play(project(map([both(LIST), { ...PERSON, depuis: { ecran: 'licencies', cible: { css: '#gone', sinon: { texte: 'Durand' } } } }])));
  assert.strictEqual(r.status, 0, r.out);
  assert.match(r.out, /trouvée par le repli seulement/);
  const loaded = await play(project(map([both(LIST), { ...PERSON, exemple: '/licencies/1042?plein=1', depuis: from('#load') }])));
  assert.strictEqual(loaded.status, 0, loaded.out);
});

test('verifier-dossier still plays its stops with the page rules it shares with the map', { skip: noBrowser }, async () => {
  const stop = (id, cible, preparation = []) => ({ id, chapitre: 'c', titre: id, texte: 'Ce que montre cet écran.', nature: 'nouveau', lieu: { profil: 'club', route: '/licencies', cible, preparation } });
  const dossier = {
    ...DOSSIER,
    lancement: { adresse: base },
    profils: [{ id: 'club', nom: 'Club', accueil: '/licencies' }, { id: 'ligue', nom: 'Ligue', accueil: '/licencies' }],
    chapitres: [{ id: 'c', titre: 'Chapitre' }],
    arrets: [stop('liste', { texte: 'Durand', remonter: 1 }), stop('fiche', { css: '#pieces' }, [{ type: 'cliquer', cible: { css: '#see' } }])],
  };
  const dir = project(map([both(LIST), PERSON]), { '.revue/2026-01-01-essai/dossier.json': dossier });
  const r = await run(VERIFY.replace('verifier-carte', 'verifier-dossier'), [path.join(dir, '.revue/2026-01-01-essai/dossier.json'), '--playwright', PLAYWRIGHT], dir);
  assert.strictEqual(r.status, 0, r.out);
  assert.match(r.out, /2 arrêt\(s\) vérifié\(s\) sur 2, 2 juste\(s\) en continu sur 2/);
});

// ---------- a review of the real application ----------

const application = (origine, donnees) => ({ version: 1, revue: 'application', dossiers: ['2026-01-01-essai'], environnements: [{ origine, donnees, comptes: { club: 'club@example.test' } }] });
const asApplication = (carte, declaration, files = {}) =>
  project(carte, { '.revue/application.json': declaration, '.revue/2026-01-01-essai/dossier.json': { ...DOSSIER, connexion: undefined, profils: [{ id: 'club', nom: 'Club' }] }, ...files });
const alone = (...ecrans) => map(ecrans, { profils: [{ id: 'club', nom: 'Club', role: 'gère ses licenciés', accueil: '/licencies' }], menus: [{ profil: 'club', entrees: [{ libelle: 'Licenciés', route: '/licencies' }] }] });

test('depuis, application: a click that writes or aims at data is refused and never played', { skip: noBrowser }, async () => {
  writes.length = 0;
  const declaration = application(base, 'fictives');
  // By its words in the target, by the label of the button it finds, by a button actions.json ties to a write, by a data value.
  const actions = { version: 1, rouge: [], actions: [{ methode: 'POST', chemin: '/api/ouvrir', classe: 'ecrit', raison: 'marque', libelles: ['Voir la fiche'] }] };
  const cases = [
    [{ texte: 'Enregistrer la liste' }, {}, /ressemble à un geste qui écrit/],
    [{ css: '#b1' }, {}, /« Enregistrer la liste », qui écrit : il n'a pas été cliqué/],
    [{ css: '#see' }, { '.revue/actions.json': actions }, /« Voir la fiche », qui écrit/],
    [{ css: 'tbody tr', sinon: { texte: 'Lemoine' } }, {}, /« Lemoine » .*n'est écrite nulle part dans le code/],
  ];
  await Promise.all(cases.map(async ([cible, files, expected]) => {
    const r = await play(asApplication(alone(LIST, { ...PERSON, depuis: { ecran: 'licencies', cible } }), declaration, files));
    assert.strictEqual(r.status, 1, r.out);
    assert.match(errorsOf(r.out).join('\n'), expected);
  }));
  assert.deepStrictEqual(writes, []);
});

test('depuis, application: a write that leaves during the way is stopped and said', { skip: noBrowser }, async () => {
  writes.length = 0;
  const r = await play(asApplication(alone(LIST, { ...PERSON, depuis: from('#quiet') }), application(base, 'fictives')));
  assert.strictEqual(r.status, 0, r.out);
  assert.match(r.out, /requêtes arrêtées pendant le trajet \(POST \/api\/enregistrer\)/);
  assert.deepStrictEqual(writes, []);
});

test('depuis, application: nothing is opened on real data, nor clicked at an address the declaration does not know', { skip: noBrowser }, async () => {
  const carte = alone(LIST, { ...PERSON, depuis: from('#see') });
  const real = await play(asApplication(carte, application(base, 'reelles')));
  assert.strictEqual(real.status, 2, real.out);
  assert.match(real.out, /données réelles/);
  // A mockup dossier of a project that also has an application review: the address is looked at, not clicked.
  const dir = asApplication(carte, { ...application('https://app.example.test', 'reelles'), dossiers: [] });
  const unknown = await verify(dir, '--base', 'http://inconnue.example.invalid', '--playwright', PLAYWRIGHT);
  assert.match(errorsOf(unknown.out).join('\n'), /chemins déclarés \(« depuis »\) non joués : http:\/\/inconnue\.example\.invalid n'est pas déclarée/);
});
