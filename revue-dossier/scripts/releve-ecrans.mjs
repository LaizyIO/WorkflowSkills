#!/usr/bin/env node
// Relevé des écrans d'une application, pour écrire un dossier de revue (skill revue-dossier, FEAT-038
// de Slipstream) : pour chaque écran demandé, sous un profil, le titre de la page, le titre et le début
// du texte de chaque <section>, les titres hors section, les groupes et régions nommés, le menu et les
// boutons. C'est ce qu'il faut pour choisir les arrêts et écrire leurs cibles (`section`, `texte`,
// `css` sur un rôle et son libellé) sans lire tout le diff.
// Le même relevé sur l'état d'avant le lot (servir-avant.mjs) donne les lieux d'avant.
//
//   node releve-ecrans.mjs --base <adresse> [options] <profil>@<route> [<profil>@<route> …]
//     --stockage <zone>:<clé>   une maquette : la valeur du profil rangée sous cette clé de la session
//                               (`session`) ou du stockage local (`local`)
//     --dossier <dossier.json>  une app avec connexion : le dossier (un brouillon qui n'a que
//                               `connexion` et `profils` suffit) dit comment se connecter ; la recette
//                               est jouée comme par le vérificateur et par Slipstream
//     --cliquer "<texte>"       après l'arrivée, cliquer le premier élément qui porte ce texte, puis
//                               relever (un écran qui ne s'ouvre que depuis une liste). Répétable.
//     --tout                    ajouter le texte entier de l'écran, tel qu'il se lit (une app dont les
//                               blocs ne sont ni des <section> ni des régions nommées)
//     --pause <ms>              attendre encore avant de relever (un panneau qui s'anime avant de s'afficher)
//     --long <n>                combien de caractères de chaque bloc montrer (240)
//     --playwright <dossier>    où trouver `playwright` ou `playwright-core` (sinon : ici)
//     --application             une revue d'application : la connexion d'essai et les comptes de test de
//                               .revue/application.json (du projet de --dossier, sinon du dossier courant),
//                               jamais sur une adresse aux données réelles ou inconnue, et aucune requête
//                               qui écrit (elles sont arrêtées). Implicite quand --dossier est un dossier
//                               que la déclaration liste.
//
//   node releve-ecrans.mjs --base http://127.0.0.1:5181 --stockage session:nova-profile club@/ club@/panier dsi@/doublons
//   node releve-ecrans.mjs --base http://localhost:5190 --dossier .revue/2026-11-20-lot/dossier.json admin@/inbox admin@/dossiers
//
// Chrome ou Edge du poste est utilisé : rien n'est téléchargé. Le mot de passe d'un compte de test est
// lu là où le dossier le dit, gardé en mémoire, jamais affiché.
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { creerConnexion } from "./connexion-recette.mjs";
import { dossierPourEssai, estUneRevueDApplication, exigerApplication, garderAdresse, garderLeReseau, lireActions } from "./application.mjs";

const args = process.argv.slice(2);
const AVEC_VALEUR = ["--base", "--stockage", "--dossier", "--cliquer", "--pause", "--long", "--playwright"];
const option = (nom) => {
  const i = args.indexOf(`--${nom}`);
  return i >= 0 ? args[i + 1] : undefined;
};
const clics = args.flatMap((a, i) => (a === "--cliquer" && args[i + 1] ? [args[i + 1]] : []));
const ecrans = args.filter((a, i) => !a.startsWith("--") && !AVEC_VALEUR.includes(args[i - 1])).map((a) => {
  const i = a.indexOf("@");
  return i > 0 ? { profil: a.slice(0, i), route: a.slice(i + 1) } : { profil: null, route: a };
});
const base = option("base");
if (!base || !ecrans.length || ecrans.some((e) => !e.route.startsWith("/"))) {
  console.error('usage : node releve-ecrans.mjs --base <adresse> [--stockage <zone>:<clé> | --dossier <dossier.json>] [--cliquer "<texte>"] [--long <n>] [--playwright <dossier>] <profil>@<route> …');
  process.exit(2);
}
const [zone, cle] = (option("stockage") ?? "").split(":");
if (option("stockage") && (!["session", "local"].includes(zone) || !cle)) {
  console.error("--stockage attend <zone>:<clé>, la zone étant « session » ou « local »");
  process.exit(2);
}
// La connexion : celle du dossier, ou une connexion par stockage faite des options.
let dossier = option("stockage") ? { connexion: { type: "stockage", zone, cle }, profils: [] } : { profils: [] };
let projet = process.cwd();
if (option("dossier")) {
  const chemin = resolve(option("dossier"));
  dossier = JSON.parse(readFileSync(chemin, "utf8").replace(/^﻿/, ""));
  projet = resolve(dirname(chemin), "..", "..");
}
// Revue d'application : on ne relève que sur une adresse aux données fictives, avec les comptes de test.
let application;
try {
  application = exigerApplication(projet);
} catch (e) {
  console.error(e.message);
  process.exit(2);
}
const enApplication = args.includes("--application") || (option("dossier") && estUneRevueDApplication(application, dirname(resolve(option("dossier"))).split(/[\\/]/).pop()));
if (enApplication) {
  try {
    if (!application) throw new Error(".revue/application.json manque : déclare la revue d'application (où relever, avec quels comptes) avant de relever");
    garderAdresse(application, base);
    dossier = dossierPourEssai(dossier, application, base);
  } catch (e) {
    console.error(e.message);
    process.exit(2);
  }
}
const profils = new Map((dossier.profils ?? []).map((p) => [p.id, p]));
const connexion = creerConnexion({ dossier, projet, base });
const long = Number(option("long") ?? 240);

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

for (const e of ecrans) {
  const contexte = await navigateur.newContext({ viewport: { width: 1440, height: 900 } });
  const arretees = enApplication ? await garderLeReseau(contexte, base, lireActions(projet)) : null;
  const page = await contexte.newPage();
  try {
    // Un profil que le dossier ne connaît pas vaut par son nom (maquette : la valeur rangée).
    if (e.profil) await connexion.poser(page, profils.get(e.profil) ?? (enApplication ? dossierPourEssai({ profils: [{ id: e.profil, nom: e.profil }] }, application, base).profils[0] : { id: e.profil, valeur: e.profil }));
    const reponse = await page.goto(new URL(e.route, base).href, { waitUntil: "domcontentloaded", timeout: 20000 });
    // Une app qui interroge son API en continu n'est jamais « au repos » : on attend que la page se pose.
    await page.waitForLoadState("networkidle", { timeout: 6000 }).catch(() => {});
    await page.waitForTimeout(600);
    // What the guard stopped before any click left without a gesture of the person (a token refresh,
    // a heartbeat, telemetry, a "read" mark): said below, to be classed `lecture` in actions.json.
    let sansGeste = arretees ? arretees.length : 0;
    for (const texte of clics) {
      const cible = page.getByText(texte, { exact: false }).first();
      await cible.click({ timeout: 5000 }).then(() => page.waitForTimeout(800), () => console.log(`  (rien à cliquer qui porte « ${texte} »)`));
    }
    if (option("pause")) await page.waitForTimeout(Math.min(Number(option("pause")) || 0, 15000));
    if (arretees && !clics.length) sansGeste = arretees.length;
    const r = await page.evaluate((n) => {
      const court = (t) => (t ?? "").replace(/\s+/g, " ").trim();
      const racine = document.querySelector("main") ?? document.body;
      const visible = (x) => { const b = x.getBoundingClientRect(); return b.width > 2 && b.height > 2; };
      return {
        arrivee: location.pathname + location.search,
        titre: court(document.querySelector("h1")?.textContent),
        motDePasse: !!document.querySelector("input[type=password]"),
        sections: [...racine.querySelectorAll("section")].filter(visible).map((s) => ({ titre: court(s.querySelector("h1,h2,h3,h4")?.textContent), texte: court(s.innerText).slice(0, n) })),
        // Une app sans <section> : chaque titre, avec le début du bloc qui le porte.
        titres: [...racine.querySelectorAll("h1,h2,h3,h4")].filter((h) => visible(h) && !h.closest("section")).slice(0, 24).map((h) => `<${h.tagName.toLowerCase()}> ${court(h.textContent).slice(0, 90)} :: ${court(h.parentElement?.innerText).slice(0, n)}`),
        nommes: [...document.querySelectorAll("[role][aria-label], nav[aria-label], [role=dialog], [role=alert], [role=status]")].filter(visible).filter((x) => ["group", "region", "tablist", "navigation", "form", "search", "dialog", "alert", "status", null].includes(x.getAttribute("role"))).slice(0, 20).map((x) => `${x.tagName.toLowerCase()}${x.getAttribute("role") ? `[role=${x.getAttribute("role")}]` : ""}${x.getAttribute("aria-label") ? `[aria-label="${x.getAttribute("aria-label")}"]` : ""} ${court(x.innerText).slice(0, 90)}`),
        menu: [...document.querySelectorAll("nav a, aside a")].filter(visible).map((a) => `${court(a.innerText)} → ${(a.getAttribute("href") ?? "").slice(0, 60)}`).slice(0, 30),
        boutons: [...new Set([...racine.querySelectorAll("button, [role=button], [role=tab]")].filter(visible).map((b) => court(b.innerText || b.getAttribute("aria-label")).slice(0, 40)).filter(Boolean))].slice(0, 40),
        // Ce qui n'est dans aucune section : bandeaux, en-tête de page, encadrés.
        hors: [...racine.querySelectorAll("header, p")].filter((x) => visible(x) && !x.closest("section")).map((x) => `<${x.tagName.toLowerCase()}> ${court(x.innerText).slice(0, n)}`).filter((t) => t.length > 12).slice(0, 12),
        listes: [...racine.querySelectorAll("table, ul, ol")].filter(visible).map((l) => `<${l.tagName.toLowerCase()}> ${l.tagName === "TABLE" ? l.querySelectorAll("tbody tr").length : l.children.length} ligne(s) :: ${court(l.innerText).slice(0, 110)}`).slice(0, 8),
        tout: racine.innerText.replace(/[ \t]+/g, " ").replace(/\n\s*\n+/g, "\n").trim(),
        vide: court(racine.innerText).length < 20,
      };
    }, long);
    console.log(`\n##### ${e.profil ?? "(sans profil)"} ${e.route}${r.arrivee !== e.route ? `  → redirigé vers ${r.arrivee}` : ""}${reponse && reponse.status() >= 400 ? `  → répond ${reponse.status()}` : ""}`);
    if (r.motDePasse) console.log("  (écran de connexion : ce profil n'est pas connecté, ou la session n'est pas celle que l'app attend)");
    if (r.vide) console.log("  (écran vide : la route n'existe pas, ou ce profil n'y a pas accès)");
    else {
      console.log(`  titre : ${r.titre || "(aucun h1)"}`);
      for (const s of r.sections) console.log(`  § ${s.titre || "(section sans titre)"} :: ${s.texte}`);
      for (const t of r.titres) console.log(`  # ${t}`);
      for (const n of r.nommes) console.log(`  ◦ ${n}`);
      for (const l of r.listes) console.log(`  ≡ ${l}`);
      for (const h of r.hors) console.log(`  · ${h}`);
      if (r.boutons.length) console.log(`  boutons : ${r.boutons.join(" | ")}`);
      if (r.menu.length) console.log(`  menu : ${r.menu.join(" | ")}`);
      if (args.includes("--tout")) console.log(`  --- texte de l'écran ---\n${r.tout.split("\n").map((l) => `  | ${l}`).join("\n")}`);
    }
    if (arretees?.length) {
      const dire = (x) => `${x.methode} ${x.chemin}`;
      const sans = [...new Set(arretees.slice(0, sansGeste).map(dire))];
      const apres = [...new Set(arretees.slice(sansGeste).map(dire))];
      if (sans.length) console.log(`  arrêtées sans geste : ${sans.join(" | ")}\n    (l'application les envoie d'elle-même : un jeton, un battement, la télémétrie, un marquage « lu » ? classe-les « lecture » avec leur raison dans actions.json ; sinon, l'écran écrit en s'ouvrant : dis-le)`);
      if (apres.length) console.log(`  arrêtées après un clic : ${apres.join(" | ")}`);
    }
  } catch (err) {
    console.log(`\n##### ${e.profil ?? ""} ${e.route}\n  ÉCHEC : ${String(err.message ?? err).split("\n")[0]}`);
  } finally {
    await contexte.close();
  }
}
await navigateur.close();
