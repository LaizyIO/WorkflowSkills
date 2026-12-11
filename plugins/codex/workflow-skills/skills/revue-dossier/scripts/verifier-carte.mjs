#!/usr/bin/env node
// Vérifie la carte d'un projet (skill revue-dossier, FEAT-038 de Slipstream) : `<projet>/.revue/carte.json`,
// qui dit à l'agent de la revue les rôles, les menus, les routes, ce à quoi sert chaque écran, où se
// trouve chaque fonction et de quel code vient chaque écran.
//
//   node verifier-carte.mjs <projet>/.revue/carte.json [options]
//     --base <adresse>        ouvrir aussi chaque écran dans l'application qui tourne à cette adresse
//     --dossier <dossier.json> le dossier de revue qui dit comment se connecter sous chaque profil
//                              (sinon : le plus récent de .revue/)
//     --playwright <dossier>  où trouver `playwright` ou `playwright-core` (sinon : le projet, puis ici)
//
// Sans --base, seul ce qui se voit sans ouvrir la page est contrôlé : la forme, les menus qui mènent à
// un écran décrit, les fichiers de code qui existent, les écrans et les profils des dossiers de revue
// qui sont bien sur la carte, les routes que le code déclare et que la carte ne dit pas.
// Avec --base, chaque écran est ouvert sous un de ses profils (connecté comme Slipstream le fait) et
// chaque entrée de menu est cherchée dans la navigation de la page. L'application doit déjà tourner.
// Le chemin déclaré d'un écran hors menu (`depuis`) est joué sous chacun de ses profils : l'écran de
// départ ouvert, la cible trouvée et cliquée comme le curseur de Laizy Revue le fait, la route atteinte
// comparée à celle de l'écran. C'est le seul clic de cette vérification, et il ne fait qu'ouvrir.
// Revue d'application : seulement sur une adresse que la déclaration permet (bac à sable, application
// locale), toute requête qui écrirait arrêtée, et jamais un clic sur ce qui écrit ou dépend d'une donnée.
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, extname, join, relative, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { DANS_LA_PAGE } from "./page-rules.mjs";
import { controlerCarteEcrite, lireCarteEcrite, routeAOuvrir } from "./visite-format.mjs";

const args = process.argv.slice(2);
const AVEC_VALEUR = ["--base", "--dossier", "--playwright"];
const option = (nom) => {
  const i = args.indexOf(`--${nom}`);
  return i >= 0 ? args[i + 1] : undefined;
};
const fichier = args.find((a, i) => !a.startsWith("--") && !AVEC_VALEUR.includes(args[i - 1]));
if (!fichier) {
  console.error("usage : node verifier-carte.mjs <projet>/.revue/carte.json [--base <adresse>] [--dossier <dossier.json>] [--playwright <dossier>]");
  process.exit(2);
}
const chemin = resolve(fichier);
const revue = dirname(chemin);
const projet = resolve(revue, "..");
let carte;
try {
  carte = JSON.parse(readFileSync(chemin, "utf8").replace(/^﻿/, ""));
} catch (e) {
  console.error(`Carte illisible : ${e.message}`);
  process.exit(1);
}

const erreurs = [];
const avertissements = [];
const estChemin = (r) => typeof r === "string" && /^\/(?![/\\])/.test(r);
const segments = (r) => (r.split("#")[0].split("?")[0] ?? "/").split("/").filter(Boolean);
const memeForme = (forme, route) => {
  const a = segments(forme);
  const b = segments(route);
  return a.length === b.length && a.every((s, i) => s.startsWith(":") || s === b[i]);
};
/** L'écran de la carte qu'une route ouvre pour un profil : la même règle que Slipstream (`ecranDeLaRoute`). */
const ecranDe = (route, profil) => {
  const pour = (carte.ecrans ?? []).filter((e) => !profil || !(e.profils ?? []).length || e.profils.includes(profil));
  const nue = route.split("#")[0].split("?")[0];
  return pour.find((e) => e.route === route || e.exemple === route) ?? pour.find((e) => e.route === nue || e.exemple === nue) ?? pour.find((e) => estChemin(e.route) && memeForme(e.route, nue));
};

// ---------- la forme ----------

if (carte.version !== 1) erreurs.push("« version » doit valoir 1");
if (!carte.projet) erreurs.push("« projet » manque");
if (!/^\d{4}-\d{2}-\d{2}$/.test(carte.maj ?? "")) erreurs.push("« maj » manque : le jour de la dernière mise à jour (AAAA-MM-JJ)");
if (!carte.base) avertissements.push("« base » manque : le commit du projet sur lequel la carte a été mise à jour (la prochaine mise à jour part de lui)");
const profils = new Map();
for (const p of carte.profils ?? []) {
  if (!p.id || profils.has(p.id)) erreurs.push(`profil « ${p.id ?? "?"} » : identifiant absent ou pris deux fois`);
  else profils.set(p.id, p);
  if (!p.nom) erreurs.push(`profil « ${p.id} » : « nom » manque`);
  if (!p.role) avertissements.push(`profil « ${p.id} » : « role » manque (ce que ce rôle fait dans l'application)`);
  if (p.accueil && !estChemin(p.accueil)) erreurs.push(`profil « ${p.id} » : « accueil » doit être un chemin de l'application`);
  if (["motDePasse", "password", "secret", "mdp", "compte"].some((k) => k in p)) erreurs.push(`profil « ${p.id} » : ni compte ni mot de passe sur la carte, c'est le dossier de revue qui dit comment se connecter`);
}
if (!profils.size) erreurs.push("« profils » est vide");
if (!(carte.ecrans ?? []).length) erreurs.push("« ecrans » est vide");

const ids = new Set();
for (const e of carte.ecrans ?? []) {
  const ou = `écran ${e.route ?? "?"}`;
  if (!estChemin(e.route)) {
    erreurs.push(`${ou} : « route » doit être un chemin de l'application, qui commence par /`);
    continue;
  }
  if (!e.id || ids.has(e.id)) erreurs.push(`${ou} : identifiant absent ou pris deux fois`);
  ids.add(e.id);
  if (!e.titre) erreurs.push(`${ou} : « titre » manque`);
  if (!e.sert) erreurs.push(`${ou} : « sert » manque (ce à quoi l'écran sert, en une phrase, pour quelqu'un qui découvre le projet)`);
  else if (e.sert.length > 320) avertissements.push(`${ou} : « sert » fait ${e.sert.length} caractères, coupé à 320`);
  if (!(e.profils ?? []).length) erreurs.push(`${ou} : « profils » est vide`);
  for (const p of e.profils ?? []) if (!profils.has(p)) erreurs.push(`${ou} : profil « ${p} » inconnu`);
  if (/\/:/.test(e.route) && !e.exemple) avertissements.push(`${ou} : la route porte un identifiant et il n'y a pas d'« exemple » : l'agent ne saura pas l'ouvrir directement`);
  if (e.exemple && (!estChemin(e.exemple) || !memeForme(e.route, e.exemple.split("?")[0]))) erreurs.push(`${ou} : « exemple » (${e.exemple}) n'a pas la forme de la route`);
  if (!(e.fonctions ?? []).length) avertissements.push(`${ou} : aucune fonction dite (que fait-on sur cet écran, et où ?)`);
  for (const f of e.fonctions ?? []) if (!(typeof f === "string" ? f : f?.quoi)) erreurs.push(`${ou} : une fonction sans « quoi »`);
  // De quel code vient l'écran : la suite du travail sur les notes en a besoin.
  if (!(e.code ?? []).length) avertissements.push(`${ou} : « code » est vide (de quel fichier du projet vient cet écran ?)`);
  for (const c of e.code ?? []) {
    if (typeof c !== "string" || /^([a-z]:|\/)/i.test(c) || c.split(/[\\/]/).includes("..")) erreurs.push(`${ou} : « code » attend des chemins relatifs au projet (${c})`);
    else if (!existsSync(join(projet, c))) erreurs.push(`${ou} : le fichier ${c} n'existe pas dans le projet`);
  }
  const dit = `${e.sert ?? ""} ${(e.fonctions ?? []).map((f) => (typeof f === "string" ? f : `${f?.quoi ?? ""} ${f?.ou ?? ""}`)).join(" ")}`;
  const code = /\b[A-Z]{1,4}-?\d{1,4}\b/.exec(dit);
  if (code) avertissements.push(`${ou} : « ${code[0]} » est dit tel quel. La personne ne connaît pas ce code : dis ce que c'est`);
}

for (const m of carte.menus ?? []) {
  if (!profils.has(m.profil)) {
    erreurs.push(`menu : profil « ${m.profil} » inconnu`);
    continue;
  }
  for (const en of m.entrees ?? []) {
    if (!en.libelle || !estChemin(en.route)) erreurs.push(`menu de ${m.profil} : une entrée sans libellé ou sans chemin (${en.libelle ?? "?"} → ${en.route ?? "?"})`);
    else if (!ecranDe(en.route, m.profil)) erreurs.push(`menu de ${m.profil} : « ${en.libelle} » mène à ${en.route}, qu'aucun écran de la carte ne décrit pour ce profil`);
  }
}
for (const p of profils.keys()) {
  if (!(carte.menus ?? []).some((m) => m.profil === p && (m.entrees ?? []).length)) avertissements.push(`profil « ${p} » : pas de menu. L'agent ne pourra pas faire le tour de ses écrans`);
}
for (const e of carte.ecrans ?? []) {
  if (!estChemin(e.route)) continue;
  const auMenu = (carte.menus ?? []).some((m) => (m.entrees ?? []).some((en) => estChemin(en.route) && ecranDe(en.route, m.profil) === e));
  if (!auMenu && !e.arrive) avertissements.push(`écran ${e.route} : ni au menu, ni « arrive » (comment y arrive-t-on ?)`);
  if (!auMenu && !e.depuis) avertissements.push(`écran ${e.route} : hors menu et sans chemin jouable (« depuis ») : la revue l'ouvrira d'un coup, sans curseur. Déclare le clic qui l'ouvre ; si aucun clic n'y mène, laisse-le ainsi et dis-le dans le compte rendu`);
}

// ---------- la carte comme les lecteurs la lisent (visite-format) ----------

const lue = lireCarteEcrite(carte);
// What the checks above already say in their own words is not said twice.
const own = erreurs.length > 0;
/** The screens whose declared path the readers keep, in the form they play it. */
const paths = (lue.carte?.ecrans ?? []).filter((e) => e.depuis);
// A path the reader sets aside is never played: here it is an error, not a warning.
erreurs.push(...lue.avertissements.filter((a) => a.includes("`depuis`")));
if (lue.carte) {
  const control = controlerCarteEcrite(lue.carte);
  erreurs.push(...control.erreurs.filter((m) => m.includes("`depuis`") || !own));
  avertissements.push(...control.avertissements.filter((m) => m.includes("`depuis`")));
}

// ---------- les dossiers de revue du projet ----------

const dossiers = existsSync(revue)
  ? readdirSync(revue)
      .filter((d) => /^\d{4}-\d{2}-\d{2}-/.test(d) && existsSync(join(revue, d, "dossier.json")))
      .sort()
  : [];
for (const d of carte.dossiers ?? []) if (!dossiers.includes(d)) avertissements.push(`« dossiers » cite ${d}, qui n'est pas dans .revue/`);
const dernier = dossiers.at(-1);
if (dernier && !(carte.dossiers ?? []).includes(dernier)) avertissements.push(`le dossier de revue le plus récent (${dernier}) n'est pas dans « dossiers » : la carte a-t-elle été mise à jour pour ce lot ?`);
for (const d of dossiers) {
  let dossier;
  try {
    dossier = JSON.parse(readFileSync(join(revue, d, "dossier.json"), "utf8").replace(/^﻿/, ""));
  } catch {
    continue;
  }
  // Les anciens dossiers peuvent parler d'écrans retirés depuis : pour eux, un avertissement suffit.
  const noter = d === dernier ? erreurs : avertissements;
  for (const p of dossier.profils ?? []) if (!profils.has(p.id)) noter.push(`dossier ${d} : son profil « ${p.id} » n'est pas sur la carte (les identifiants de profil sont les mêmes partout)`);
  const lieux = [...(dossier.ecrans ?? []).map((e) => [e.profil, e.route]), ...(dossier.arrets ?? []).map((a) => [a.lieu?.profil, a.lieu?.route])];
  const manques = new Set();
  for (const [profil, route] of lieux) if (estChemin(route) && !ecranDe(route, profil) && !ecranDe(route)) manques.add(route.split("?")[0]);
  for (const r of manques) noter.push(`dossier ${d} : l'écran ${r} n'est pas sur la carte`);
}

// ---------- les routes que le code déclare ----------

/** Les fichiers de code du projet, sans les dépendances ni ce qui est construit. Borné. */
function fichiersDeCode(racine) {
  const trouves = [];
  const SAUF = new Set(["node_modules", ".git", "dist", "build", "out", "bin", "obj", "target", ".next", ".revue", "coverage", ".claude", "video", "design"]);
  const pile = [racine];
  while (pile.length && trouves.length < 4000) {
    const d = pile.pop();
    let noms = [];
    try {
      noms = readdirSync(d);
    } catch {}
    for (const n of noms) {
      if (SAUF.has(n) || n.startsWith("[DOC]")) continue;
      const f = join(d, n);
      let s;
      try {
        s = statSync(f);
      } catch {
        continue;
      }
      if (s.isDirectory()) pile.push(f);
      else if ([".tsx", ".jsx", ".ts", ".js", ".vue", ".svelte"].includes(extname(n)) && s.size < 400_000 && !/\.(test|spec|d)\.[tj]sx?$/.test(n)) trouves.push(f);
    }
  }
  return trouves;
}
const declarees = new Map();
for (const f of fichiersDeCode(projet)) {
  const texte = readFileSync(f, "utf8");
  if (!/<Route\b|createBrowserRouter|createRouter|routes\s*[:=]/.test(texte)) continue;
  for (const m of texte.matchAll(/(?:<Route\b[^>]*?\bpath=|\bpath\s*:\s*)["'`]([^"'`*]{1,120})["'`]/g)) {
    const r = m[1].startsWith("/") ? m[1] : `/${m[1]}`;
    if (/^\/api\b|\.\w{2,4}$/.test(r)) continue;
    declarees.set(r.replace(/\/+$/, "") || "/", relative(projet, f).replace(/\\/g, "/"));
  }
}
for (const [r, f] of declarees) if (!ecranDe(r)) avertissements.push(`le code déclare la route ${r} (${f}) et la carte n'en parle pas : un écran oublié, une redirection, ou une route imbriquée dont le chemin complet est autre`);

// ---------- dans la page ----------

let ouverts = 0;
let entreesVues = 0;
let pathsPlayed = 0;
const pathsToPlay = paths.reduce((n, e) => n + e.profils.length, 0);
const base = option("base");
if (base && !erreurs.length) {
  const cheminDossier = option("dossier") ? resolve(option("dossier")) : dernier ? join(revue, dernier, "dossier.json") : null;
  if (!cheminDossier || !existsSync(cheminDossier)) {
    erreurs.push("--base demande un dossier de revue qui dise comment se connecter (--dossier <dossier.json>)");
  } else {
    let dossier = JSON.parse(readFileSync(cheminDossier, "utf8").replace(/^﻿/, ""));
    const { creerConnexion } = await import("./connexion-recette.mjs");
    // Revue d'application : la carte s'ouvre avec les comptes de test, sur une adresse aux données fictives.
    const app = await import("./application.mjs");
    let declaration;
    try {
      declaration = app.exigerApplication(projet);
    } catch (e) {
      console.error(e.message);
      process.exit(2);
    }
    const enApplication = app.estUneRevueDApplication(declaration, dirname(cheminDossier).split(/[\\/]/).pop());
    if (enApplication) {
      try {
        dossier = app.dossierPourEssai(dossier, declaration, base);
      } catch (e) {
        console.error(e.message);
        process.exit(2);
      }
    }
    // Looking at a mockup clicks nothing; playing a path does. A project that has an application review is
    // clicked only at an address its declaration allows, or on this machine.
    const declared = declaration ? app.environnementDe(declaration, base) : undefined;
    const guarded = enApplication || !!declared;
    const actions = guarded ? app.lireActions(projet) : null;
    let playable = paths;
    if (paths.length && declaration && !enApplication && !/^(localhost|127\.0\.0\.1|\[::1\])$/.test(new URL(base).hostname)) {
      try {
        app.garderAdresse(declaration, base);
      } catch (e) {
        erreurs.push(`chemins déclarés (« depuis ») non joués : ${e.message}`);
        playable = [];
      }
    }
    const rules = guarded && playable.length ? { corpus: app.corpusDuCode(projet), capacites: {}, fixes: app.corpusFixes(projet, declaration), mots: app.motsDeActions(actions) } : null;
    if (rules) {
      playable = playable.filter((e) => {
        const r = app.checkPathClick(`écran ${e.route}, « depuis »`, startOf(e), e.depuis.cible, rules);
        erreurs.push(...r.erreurs);
        avertissements.push(...r.avertissements);
        return !r.erreurs.length;
      });
    }
    const connexion = creerConnexion({ dossier, projet, base });
    const comptes = new Map((dossier.profils ?? []).map((p) => [p.id, p]));
    const pw = await chargerPlaywright();
    const chromium = pw.chromium ?? pw.default?.chromium;
    let navigateur;
    for (const channel of ["chrome", "msedge"]) {
      try {
        navigateur = await chromium.launch({ channel, headless: true });
        break;
      } catch {}
    }
    if (!navigateur) {
      console.error("Ni Chrome ni Edge n'a pu être lancé sur ce poste.");
      process.exit(2);
    }
    const regarder = async (page, route) => {
      await page.goto(new URL(route, base).href, { waitUntil: "domcontentloaded", timeout: 20000 });
      await page.waitForLoadState("networkidle", { timeout: 6000 }).catch(() => {});
      await page.waitForTimeout(500);
      return page.evaluate(() => {
        const court = (t) => (t ?? "").replace(/\s+/g, " ").trim();
        const racine = document.querySelector("main") ?? document.body;
        const visible = (x) => { const b = x.getBoundingClientRect(); return b.width > 2 && b.height > 2; };
        return {
          arrivee: location.pathname,
          titre: court(document.querySelector("main h1, h1")?.textContent),
          motDePasse: !!document.querySelector("input[type=password]"),
          vide: court(racine.innerText).length < 20,
          // Une application qui refuse sans rediriger : la page le dit dans son titre ou en tête de son contenu.
          refus: /acc[èe]s (non autoris[ée]|refus[ée]|interdit)|non autoris[ée]|forbidden|\b403\b/i.test(`${court(document.querySelector("main h1, h1")?.textContent)} ${court(racine.innerText).slice(0, 160)}`),
          liens: [...document.querySelectorAll("nav a, aside a, header a, [role=navigation] a")].filter(visible).map((a) => [court(a.innerText), a.getAttribute("href") ?? ""]),
        };
      });
    };
    for (const [id] of profils) {
      const compte = comptes.get(id);
      if (!compte) {
        // Le dossier déclare tous les comptes de démonstration : un rôle de la carte qui n'y est pas ne peut être ni ouvert ici, ni pris par l'agent.
        erreurs.push(`profil « ${id} » : absent du dossier ${relative(projet, cheminDossier).replace(/\\/g, "/")}, ses écrans n'ont pas été ouverts. Déclare ce compte dans le dossier, avec sa valeur de connexion`);
        continue;
      }
      const contexte = await navigateur.newContext({ viewport: { width: 1440, height: 900 } });
      const stopped = guarded ? await app.garderLeReseau(contexte, base, actions) : [];
      await contexte.addInitScript(DANS_LA_PAGE);
      const page = await contexte.newPage();
      try {
        await connexion.poser(page, compte);
        // Le menu : chaque entrée se retrouve dans la navigation de l'accueil du profil.
        const menu = (carte.menus ?? []).find((m) => m.profil === id);
        if (menu?.entrees?.length) {
          const accueil = await regarder(page, profils.get(id).accueil ?? "/");
          if (accueil.motDePasse) erreurs.push(`profil « ${id} » : la page reste sur son écran de connexion, rien n'a pu être vérifié sous ce profil`);
          else {
            for (const en of menu.entrees) {
              const vu = accueil.liens.some(([texte, href]) => href.split("?")[0] === en.route.split("?")[0] || texte.toLowerCase() === en.libelle.toLowerCase());
              if (vu) entreesVues++;
              else avertissements.push(`menu de ${id} : « ${en.libelle} » (${en.route}) n'est pas dans la navigation que la page montre à l'accueil (une entrée repliée, ou une entrée qui n'existe plus)`);
            }
          }
        }
        for (const e of carte.ecrans ?? []) {
          // Un écran ouvert à plusieurs profils est regardé sous chacun : c'est là qu'un accès refusé se voit.
          if (!(e.profils ?? []).includes(id) || !estChemin(e.route)) continue;
          const route = e.exemple ?? (/\/:/.test(e.route) ? null : e.route);
          if (!route) continue;
          try {
            const r = await regarder(page, route);
            if (r.motDePasse) erreurs.push(`écran ${e.route} sous ${id} : la page montre son écran de connexion`);
            else if (r.vide) erreurs.push(`écran ${e.route} sous ${id} : écran vide (la route n'existe pas, ou ce profil n'y a pas accès)`);
            else if (r.refus) erreurs.push(`écran ${e.route} sous ${id} : la page dit que l'accès est refusé à ce profil. Retire-le de « profils », ou dis dans « arrive » le geste qui l'ouvre`);
            else {
              ouverts++;
              if (r.arrivee !== route.split("?")[0]) avertissements.push(`écran ${e.route} sous ${id} : la page redirige vers ${r.arrivee}`);
            }
          } catch (err) {
            erreurs.push(`écran ${e.route} sous ${id} : ne s'ouvre pas (${String(err.message ?? err).split("\n")[0]})`);
          }
        }
        // The declared paths: each click opens, from its starting screen, the very route of its screen.
        for (const e of playable.filter((x) => x.profils.includes(id))) {
          const before = stopped.length;
          const label = `écran ${e.route} sous ${id} : chemin déclaré (« depuis » ${e.depuis.ecran})`;
          try {
            const r = await playPath(page, e, regarder, rules && ((button) => app.buttonWrites(button, rules.mots)));
            if (r.problem) erreurs.push(`${label} : ${r.problem}`);
            else {
              pathsPlayed++;
              if (r.rule.startsWith("sinon")) avertissements.push(`${label} : cible trouvée par le repli seulement`);
              if (r.slow) avertissements.push(`${label} : l'écran met plus de 1,5 s à s'ouvrir après le clic, plus que le curseur n'attend (un serveur de développement à son premier passage ? relance pour le savoir)`);
            }
          } catch (err) {
            erreurs.push(`${label} : ${String(err.message ?? err).split("\n")[0]}`);
          }
          const wrote = [...new Set(stopped.slice(before).map((x) => `${x.methode} ${x.chemin}`))];
          if (wrote.length) avertissements.push(`${label} : requêtes arrêtées pendant le trajet (${wrote.join(", ")}). Si le clic les a lancées, il écrit : vise autre chose`);
        }
      } catch (err) {
        erreurs.push(`profil « ${id} » : connexion impossible (${String(err.message ?? err).split("\n")[0]})`);
      } finally {
        await contexte.close();
      }
    }
    await navigateur.close();
  }
}

/** The route a declared path starts from. */
function startOf(e) {
  return routeAOuvrir(lue.carte.ecrans.find((x) => x.id === e.depuis.ecran));
}

/** Is the page at this route? Same path, and the same search when the route has one: the rule of the reader. */
function isAt(address, route) {
  const at = new URL(address);
  const wanted = new URL(route, base);
  const trimmed = (p) => p.replace(/\/+$/, "") || "/";
  return trimmed(at.pathname) === trimmed(wanted.pathname) && (!wanted.search || wanted.search === at.search);
}

/**
 * Plays the declared path of a screen: opens its starting screen, clicks the target, and waits for the route.
 * `writes` (application review): does a button with this label write? Such a button is never clicked.
 */
async function playPath(page, e, open, writes) {
  const start = startOf(e);
  const wanted = routeAOuvrir(e);
  const reached = () => {
    const u = new URL(page.url());
    return u.pathname + u.search;
  };
  await open(page, start);
  if (!isAt(page.url(), start)) return { problem: `l'écran de départ ${start} ne s'ouvre pas sous ce profil, la page arrive sur ${reached()}` };
  if (isAt(page.url(), wanted)) return { problem: `l'écran de départ ${start} est déjà à la route ${wanted} : le clic ne prouve rien` };
  const target = await page.evaluate((c) => window.__aim(c), e.depuis.cible);
  if (target.problem) return { problem: `${target.problem} sur ${start} — ${JSON.stringify(e.depuis.cible)}` };
  if (writes && target.button && writes(target.button)) return { problem: `la cible est le bouton « ${target.button} », qui écrit : il n'a pas été cliqué. Un chemin ne fait qu'ouvrir` };
  const clicked = Date.now();
  // A click that loads another page cuts this call: what counts is the address it leads to.
  await page.evaluate(() => window.__press()).catch((err) => {
    if (!/context was destroyed|navigation|Target closed/i.test(String(err.message ?? err))) throw err;
  });
  let arrived = null;
  while (!isAt(page.url(), wanted) && Date.now() - clicked < 6000) await page.waitForTimeout(50);
  if (isAt(page.url(), wanted)) arrived = Date.now() - clicked;
  // A screen that sends back elsewhere as soon as it opens is not reached.
  await page.waitForTimeout(400);
  if (arrived === null || !isAt(page.url(), wanted)) return { problem: `le clic devait ouvrir ${wanted}, la page est sur ${reached()}${isAt(page.url(), start) ? " (elle n'a pas quitté l'écran de départ)" : ""} — ${JSON.stringify(e.depuis.cible)}` };
  return { rule: target.rule, slow: arrived > 1500 };
}

async function chargerPlaywright() {
  const lieux = [option("playwright"), projet, process.cwd(), dirname(new URL(import.meta.url).pathname.replace(/^\/(\w:)/, "$1"))].filter(Boolean);
  for (const lieu of lieux) {
    const require = createRequire(join(resolve(lieu), "x.js"));
    for (const nom of ["playwright", "playwright-core"]) {
      try {
        return await import(pathToFileURL(require.resolve(nom)).href);
      } catch {}
    }
  }
  console.error("Playwright introuvable. Donne son dossier : --playwright <dossier qui contient node_modules>.");
  process.exit(2);
}

// ---------- le compte rendu ----------

const nEcrans = (carte.ecrans ?? []).length;
const nEntrees = (carte.menus ?? []).reduce((n, m) => n + (m.entrees ?? []).length, 0);
const avecCode = (carte.ecrans ?? []).filter((e) => (e.code ?? []).length).length;
console.log(`Carte de ${carte.projet ?? "?"} : ${profils.size} profils, ${nEntrees} entrées de menu, ${nEcrans} écrans, dont ${avecCode} avec leur code.`);
if (base) console.log(`Dans la page (${base}) : ${ouverts} ouvertures d'écran réussies, ${entreesVues} entrées de menu retrouvées sur ${nEntrees}${pathsToPlay ? `, ${pathsPlayed} chemins déclarés joués jusqu'à leur écran sur ${pathsToPlay}` : ""}.`);
else console.log("La page n'a pas été ouverte (pas de --base) : seule la forme est vérifiée.");
for (const a of avertissements) console.log(`  à lire : ${a}`);
for (const e of erreurs) console.log(`  ERREUR : ${e}`);
console.log(erreurs.length ? `\n${erreurs.length} erreur(s) : la carte est à corriger.` : `\nAucune erreur${avertissements.length ? `, ${avertissements.length} point(s) à lire` : ""}.`);
process.exit(erreurs.length ? 1 : 0);
