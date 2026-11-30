#!/usr/bin/env node
// Lance une application faite de plusieurs processus (une API, puis son site) pour une revue
// (skill revue-dossier, FEAT-038 de Slipstream). Une entrée de `.claude/launch.json` ne lance qu'une
// commande, sans variable d'environnement : c'est ce script qu'elle lance, et lui lance le reste.
//
//   node .revue/lancer-ensemble.mjs .revue/lancement.json
//
// `lancement.json`, écrit à côté, décrit les processus dans l'ordre où ils démarrent :
//   { "processus": [
//       { "nom": "api", "commande": ".tools/dotnet/dotnet.exe",
//         "args": ["run", "--project", "src/backend/Api", "--", "--urls", "http://localhost:5081"],
//         "port": 5081, "attente": 150 },
//       { "nom": "site", "commande": "npm", "args": ["run", "dev", "--prefix", "src/web"],
//         "env": { "VITE_API_URL": "http://localhost:5081" }, "port": 5190 } ] }
//
// Chaque processus attend que le port du précédent réponde : le port du dernier (celui que l'entrée
// de launch.json déclare) ne s'ouvre donc que quand tout le reste est prêt, et Slipstream n'ouvre pas
// la page sur une API absente. `dossier` : d'où lancer la commande (défaut : la racine du projet).
// `attente` : secondes laissées au port pour répondre (90). Un port qui répond déjà n'est pas relancé :
// le script le dit, car ce qui tourne n'a peut-être pas les réglages voulus.
//
// Rien de secret ici : ce fichier est commité avec les dossiers. Une clé se lit dans l'environnement
// de la personne, pas dans `env`.
// Tout s'arrête avec ce script (Ctrl+C, ou Slipstream qui ferme la visite).
import { spawn, execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { connect } from "node:net";
import { dirname, resolve } from "node:path";

const fichier = process.argv[2];
if (!fichier || !existsSync(fichier)) {
  console.error("usage : node lancer-ensemble.mjs <lancement.json>");
  process.exit(2);
}
// Le projet est le dossier qui contient `.revue/` : le script y est copié.
const projet = resolve(dirname(resolve(fichier)), "..");
const { processus = [] } = JSON.parse(readFileSync(fichier, "utf8").replace(/^﻿/, ""));
if (!processus.length || processus.some((p) => !p.commande || !(p.port > 0))) {
  console.error("lancement.json : chaque processus demande « commande » et « port »");
  process.exit(2);
}
for (const p of processus) {
  if (/secret|password|motdepasse|token|jeton|key|cle/i.test(Object.keys(p.env ?? {}).join(" "))) {
    console.error(`lancement.json : « env » de « ${p.nom ?? p.commande} » porte ce qui ressemble à un secret. Ce fichier est commité : la clé se lit dans l'environnement de la personne.`);
    process.exit(2);
  }
}

const repond = (port) =>
  new Promise((ok) => {
    let fini = false;
    const rendre = (v) => { if (!fini) { fini = true; ok(v); } };
    // `localhost` : selon l'outil, le serveur écoute en IPv4, en IPv6 ou les deux.
    const essais = ["127.0.0.1", "::1"].map((hote) => {
      const s = connect({ host: hote, port, timeout: 500 });
      s.once("connect", () => { s.destroy(); rendre(true); });
      s.once("error", () => s.destroy());
      s.once("timeout", () => s.destroy());
      return new Promise((r) => s.once("close", r));
    });
    Promise.all(essais).then(() => rendre(false));
  });
const attendre = (ms) => new Promise((r) => setTimeout(r, ms));

const enfants = [];
let arret = false;
function arreter(code) {
  if (arret) return;
  arret = true;
  for (const e of enfants) {
    try {
      // Sous Windows, tuer `npm` laisse vivre ce qu'il a lancé : c'est l'arbre entier qu'on arrête.
      if (process.platform === "win32") execFileSync("taskkill", ["/PID", String(e.pid), "/T", "/F"], { stdio: "ignore" });
      else process.kill(-e.pid, "SIGTERM");
    } catch {}
  }
  process.exit(code);
}
for (const s of ["SIGINT", "SIGTERM", "SIGHUP"]) process.on(s, () => arreter(0));

for (const p of processus) {
  const nom = p.nom ?? p.commande;
  if (await repond(p.port)) {
    console.log(`[${nom}] le port ${p.port} répond déjà : pas relancé. Ce qui tourne n'a peut-être pas les réglages de la revue.`);
    continue;
  }
  const commande = /[\\/]/.test(p.commande) ? resolve(projet, p.commande) : p.commande;
  const enfant = spawn(commande, p.args ?? [], {
    cwd: resolve(projet, p.dossier ?? "."),
    env: { ...process.env, ...(p.env ?? {}) },
    stdio: ["ignore", "inherit", "inherit"],
    // `npm`, `pnpm` et leurs pareils sont des scripts `.cmd` sous Windows.
    shell: process.platform === "win32" && !/\.exe$/i.test(commande),
    detached: process.platform !== "win32",
    windowsHide: true,
  });
  enfants.push(enfant);
  let sorti = null;
  enfant.once("exit", (code) => {
    sorti = code ?? 1;
    if (!arret) {
      console.error(`[${nom}] s'est arrêté (${sorti}) : tout s'arrête.`);
      arreter(1);
    }
  });
  enfant.once("error", (e) => {
    console.error(`[${nom}] lancement impossible : ${e.message}`);
    arreter(1);
  });
  const limite = Date.now() + (p.attente ?? 90) * 1000;
  while (!(await repond(p.port))) {
    if (sorti !== null) arreter(1);
    if (Date.now() > limite) {
      console.error(`[${nom}] le port ${p.port} ne répond pas après ${p.attente ?? 90} secondes.`);
      arreter(1);
    }
    await attendre(300);
  }
  console.log(`[${nom}] prêt sur le port ${p.port}`);
}
console.log("Tout est lancé. Ctrl+C pour tout arrêter.");
// Le script reste en vie tant que ses processus vivent.
setInterval(() => {}, 60_000);
