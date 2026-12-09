#!/usr/bin/env node
// Vérifie un dossier de revue (skill revue-dossier, FEAT-038 de Slipstream) : chaque arrêt est ouvert
// comme Slipstream l'ouvre — profil, route, attente que la page se pose, gestes de préparation — puis
// sa cible est cherchée avec les mêmes règles que le calque de la visite. Un arrêt introuvable fait
// échouer la vérification : c'est une erreur du dossier, à corriger avant de le rendre.
//
//   node verifier-dossier.mjs <projet>/.revue/<date>-<slug>/dossier.json [options]
//     --base <adresse>      l'adresse de l'app (sinon : `lancement.adresse`, ou l'entrée de .claude/launch.json)
//     --captures            une capture par arrêt, cible encadrée, dans verification/ à côté du dossier
//     --playwright <dossier> où trouver `playwright` ou `playwright-core` (sinon : le projet, puis ici)
//     --arret <id>          ne vérifier que cet arrêt
//     --avant <adresse>     l'adresse de l'état d'avant (sinon : `reference.adresse`, ou l'entrée de launch.json)
//
// Option --application : vérifier comme une revue d'application même si .revue/application.json ne
// liste pas ce dossier.
//
// Les lieux d'avant (`avant`) sont vérifiés de même sur l'état de référence, s'il répond : démarre
// l'entrée `reference.serveur` avant de lancer la vérification.
//
// L'app doit déjà tourner. Chrome ou Edge du poste est utilisé : rien n'est téléchargé.
// Une connexion par recette est jouée comme Slipstream la joue : le mot de passe du compte de test
// est lu là où le dossier le dit, gardé en mémoire, jamais affiché ni écrit.
//
// Revue d'application (le dossier est listé dans .revue/application.json) : le dossier ne porte aucune
// connexion, la personne se connecte elle-même. La vérification se connecte avec les comptes de test
// de la déclaration, seulement sur une adresse aux données fictives (bac à sable, application locale),
// refuse une adresse aux données réelles ou inconnue, arrête toute requête qui écrirait, et refuse ce
// qui dépend d'une donnée (cible, route, texte, préparation).
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { creerConnexion } from "./connexion-recette.mjs";
import { capacitesDuFormat, controlerDonnees, corpusDuCode, corpusFixes, dossierPourEssai, estUneRevueDApplication, exigerApplication, garderAdresse, garderLeReseau, lireActions, motsDeActions } from "./application.mjs";

const args = process.argv.slice(2);
const option = (nom) => {
  const i = args.indexOf(`--${nom}`);
  return i >= 0 ? args[i + 1] : undefined;
};
const fichier = args.find((a, i) => !a.startsWith("--") && !["--base", "--playwright", "--arret", "--avant"].includes(args[i - 1]));
if (!fichier) {
  console.error("usage : node verifier-dossier.mjs <dossier.json> [--base <adresse>] [--captures] [--playwright <dossier>] [--arret <id>] [--avant <adresse>]");
  process.exit(2);
}
const chemin = resolve(fichier);
const projet = resolve(dirname(chemin), "..", "..");
const dossier = JSON.parse(readFileSync(chemin, "utf8").replace(/^﻿/, ""));
const dossierId = dirname(chemin).split(/[\\/]/).pop();
let application;
try {
  application = exigerApplication(projet);
} catch (e) {
  console.error(e.message);
  process.exit(1);
}
const enApplication = args.includes("--application") || estUneRevueDApplication(application, dossierId);

// ---------- ce qui se voit sans ouvrir la page ----------

const erreurs = [];
const avertissements = [];
const profils = new Map((dossier.profils ?? []).map((p) => [p.id, p]));
const chapitres = new Set((dossier.chapitres ?? []).map((c) => c.id));
const schemas = dossier.schemas ?? {};
const arrets = (dossier.arrets ?? []).filter((a) => !option("arret") || a.id === option("arret"));
if (!dossier.projet) erreurs.push("« projet » manque");
if (!profils.size) erreurs.push("« profils » est vide");
if (!arrets.length) erreurs.push(option("arret") ? `arrêt « ${option("arret")} » absent du dossier` : "« arrets » est vide");
if (!enApplication && profils.size > 1 && !["stockage", "recette"].includes(dossier.connexion?.type)) erreurs.push("plusieurs profils sans « connexion » (stockage ou recette) : le lecteur ne saura pas en changer");
if (dossier.connexion?.type === "recette") {
  if (JSON.stringify(dossier.connexion.etapes ?? []).includes("{secret}") && (dossier.connexion.etapes ?? []).some((e) => e.type !== "appeler" && JSON.stringify(e).includes("{secret}"))) erreurs.push("connexion : « {secret} » n'a sa place que dans un appel");
  for (const p of profils.values()) {
    if (!p.compte) erreurs.push(`profil « ${p.id} » : la recette demande son « compte » de test`);
    if (["motDePasse", "password", "secret", "mdp"].some((k) => k in p)) erreurs.push(`profil « ${p.id} » : un mot de passe est écrit dans le dossier, à retirer`);
  }
}
const vus = new Set();
const schemasCites = new Set();
for (const a of arrets) {
  const ou = `arrêt « ${a.id} »`;
  if (!a.id || vus.has(a.id)) erreurs.push(`${ou} : identifiant absent ou pris deux fois`);
  vus.add(a.id);
  if (!chapitres.has(a.chapitre)) erreurs.push(`${ou} : chapitre « ${a.chapitre} » inconnu`);
  if (!profils.has(a.lieu?.profil)) erreurs.push(`${ou} : profil « ${a.lieu?.profil} » inconnu`);
  if (!a.lieu?.route?.startsWith("/")) erreurs.push(`${ou} : « lieu.route » doit commencer par /`);
  if (!a.titre || !a.texte) erreurs.push(`${ou} : titre ou texte absent`);
  if (!["nouveau", "modifie", "retire"].includes(a.nature)) erreurs.push(`${ou} : nature « ${a.nature} » inconnue`);
  if (!a.sources?.length && !a.alerte) avertissements.push(`${ou} : ni source ni alerte. D'où vient ce changement ? S'il n'a pas été décidé, c'est une alerte.`);
  if ((a.texte ?? "").length > 600) avertissements.push(`${ou} : texte de ${a.texte.length} caractères, coupé à 600 par le lecteur`);
  for (const q of a.questions ?? []) {
    if (q.schema) schemasCites.add(q.schema);
    if (q.schema && !schemas[q.schema]) erreurs.push(`${ou} : la question « ${q.question} » cite le schéma « ${q.schema} », absent`);
    if (!q.sources?.length) avertissements.push(`${ou} : la réponse à « ${q.question} » ne cite aucune source`);
  }
  if (!a.questions?.length) avertissements.push(`${ou} : aucune question prévue`);
  if (a.avant && !a.avant.route?.startsWith("/")) erreurs.push(`${ou} : « avant.route » doit commencer par /`);
  if (a.avant?.profil && !profils.has(a.avant.profil)) erreurs.push(`${ou} : profil d'avant « ${a.avant.profil} » inconnu`);
  // Une route qui porte un identifiant de donnée (un numéro long, un identifiant tiré au hasard) ne tient que sur une base précise.
  if (!enApplication && /\/([0-9a-f]{8}-[0-9a-f-]{20,}|\d{5,})(\/|\?|$)/i.test(a.lieu?.route ?? "") && !profils.get(a.lieu?.profil)?.jeu) avertissements.push(`${ou} : la route porte un identifiant de donnée (${a.lieu.route}). Elle ne tiendra que sur cette base : passe par la liste et un geste « cliquer », ou nomme le jeu de données du profil (« jeu »).`);
  if (a.nature === "modifie" && !a.avant) avertissements.push(`${ou} : modifié, sans lieu d'avant. Où était-ce avant le lot ? Sans « avant », pas de comparaison sur cet arrêt.`);
}
const avecAvant = arrets.filter((a) => a.avant);
if (avecAvant.length && !dossier.reference) avertissements.push(`${avecAvant.length} arrêt(s) portent un « avant », mais le dossier n'a pas de « reference » : rien ne sera comparé`);
if (!option("arret")) {
  if (!dossier.ecrans?.length) avertissements.push("« ecrans » est vide : l'agent de la revue ne saura pas où aller");
  if ((dossier.vocabulaire ?? []).length < 10) avertissements.push(`« vocabulaire » : ${(dossier.vocabulaire ?? []).length} mot(s). Dix à trente noms propres et sigles, pour la transcription des questions dites.`);
  if (!enApplication && !arrets.some((a) => a.simule)) avertissements.push("aucun arrêt ne dit ce qui est simulé. Une maquette simule toujours quelque chose (date figée, données inventées, connexion), et une app en développement tourne sur des données d'essai : dis-le sur le premier arrêt.");
  if (dossier.connexion?.type === "recette" && avecAvant.length) avertissements.push(`${avecAvant.length} arrêt(s) portent un « avant », mais la connexion est une recette : Slipstream ne la rejoue pas dans la fenêtre d'avant, qui montrera l'écran de connexion de l'ancienne version. Retire les « avant », ou garde-les pour des écrans visibles sans connexion.`);
}
for (const [cle, s] of Object.entries(schemas)) {
  if (s.forme !== "flux") erreurs.push(`schéma « ${cle} » : forme « ${s.forme} » inconnue`);
  if ((s.temps ?? []).some((t) => !(t.acteur >= 0 && t.acteur < (s.acteurs ?? []).length))) erreurs.push(`schéma « ${cle} » : un temps vise un acteur qui n'existe pas`);
  if (!schemasCites.has(cle) && !option("arret")) avertissements.push(`schéma « ${cle} » : aucune question ne le joue`);
}

// ---------- parler clair : origines et lexique ----------
// La personne fait la revue pour apprendre le projet, sans avoir lu les documents : un code seul
// (« D8 », « EXF-12 ») ne lui dit rien. Chaque référence citée a son origine, et aucun texte dit
// (titre, texte, alerte, question et réponse prévues, phrase d'un schéma) ne porte un code.
const origines = dossier.origines ?? {};
const lexique = Array.isArray(dossier.lexique) ? dossier.lexique : [];
const citees = new Set();
for (const a of arrets) for (const r of [...(a.sources ?? []).map((s) => s.ref), ...(a.exigences ?? []), a.ouvert?.ref, ...(a.questions ?? []).flatMap((q) => (q.sources ?? []).map((s) => String(s).split(" · ")[0]))]) if (r) citees.add(r);
for (const s of Object.values(schemas)) for (const r of s.sources ?? []) citees.add(String(r).split(" · ")[0]);
const estUnCode = (r) => /^[A-Z][A-Z0-9-]*$/.test(r);
for (const r of citees) if (estUnCode(r) && !origines[r]) erreurs.push(`référence « ${r} » : pas d'entrée dans « origines ». Dis ce que c'est (nature, intitule) et d'où ça vient (vientDe).`);
for (const [code, o] of Object.entries(origines)) {
  if (!["exigence", "question", "decision", "reunion", "choix", "ticket", "commit", "test"].includes(o?.nature)) erreurs.push(`origine « ${code} » : nature « ${o?.nature} » inconnue (exigence, question, decision, reunion, choix, ticket, commit, test)`);
  if (["choix", "ticket", "commit", "test"].includes(o?.nature) && !o?.detail) avertissements.push(`origine « ${code} » : pas de « detail ». Qui a décidé ou fait quoi, et quand, pour quelqu'un qui n'a pas lu le document.`);
  if (!o?.vientDe) erreurs.push(`origine « ${code} » : « vientDe » manque (d'où ça vient, en toutes lettres)`);
  if (!o?.intitule && !["decision", "reunion"].includes(o?.nature)) erreurs.push(`origine « ${code} » : « intitule » manque`);
  // Le lecteur dit « Décidé en réunion · 18 novembre, 10:42 » : il retire « réunion du » et ajoute l'heure.
  if (["decision", "reunion"].includes(o?.nature) && o?.vientDe && !/^réunion du [^,:;.]{3,40}$/.test(o.vientDe)) avertissements.push(`origine « ${code} » : « vientDe » d'une décision se lit « réunion du <date> », sans rien d'autre (« ${o.vientDe} »). Le reste va dans « detail ».`);
  if (["exigence", "question"].includes(o?.nature) && !o?.detail) avertissements.push(`origine « ${code} » : pas de « detail ». Deux phrases pour quelqu'un qui n'a pas lu le document.`);
}
// Un commit dit ce qui a été fait, un test ce qui est vérifié : ni l'un ni l'autre ne dit que c'était demandé.
for (const a of arrets) {
  const natures = [...(a.sources ?? []).map((s) => s.ref), ...(a.exigences ?? [])].map((ref) => origines[ref]?.nature).filter(Boolean);
  if (natures.length && natures.every((n) => n === "commit" || n === "test") && !a.alerte) avertissements.push(`arrêt « ${a.id} » : ses seules sources sont des commits ou des tests. Ils disent ce qui a été fait ou vérifié, pas qui l'a demandé : cite la demande ou la décision, ou pose une alerte.`);
}
const codes = [...new Set([...citees, ...Object.keys(origines)])].filter((c) => c.length > 1);
const codesDans = (texte) => codes.filter((c) => new RegExp(`(^|[^\\p{L}\\p{N}-])${c.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}($|[^\\p{L}\\p{N}-])`, "u").test(texte ?? ""));
const dits = [];
for (const a of arrets) {
  dits.push([`arrêt « ${a.id} », titre`, a.titre], [`arrêt « ${a.id} », texte`, a.texte], [`arrêt « ${a.id} », alerte`, `${a.alerte?.titre ?? ""} ${a.alerte?.texte ?? ""}`], [`arrêt « ${a.id} », simulé`, a.simule], [`arrêt « ${a.id} », question ouverte`, a.ouvert?.texte]);
  (a.questions ?? []).forEach((q, i) => dits.push([`arrêt « ${a.id} », question ${i + 1}`, `${q.question} ${q.reponse}`]));
}
for (const [cle, s] of Object.entries(schemas)) dits.push([`schéma « ${cle} »`, [s.titre, ...(s.temps ?? []).map((t) => t.phrase)].join(" ")]);
for (const [ou, texte] of dits) {
  const trouves = codesDans(texte);
  if (trouves.length) erreurs.push(`${ou} : le texte cite ${trouves.join(", ")}. Un texte dit ne porte pas de code : dis la chose (« la décision de créer les clubs dans NOVA », pas « D7 »).`);
}
for (const [i, n] of lexique.entries()) if (!n?.terme || !n?.explication || !n?.vientDe) erreurs.push(`lexique[${i}] (« ${n?.terme ?? "sans terme"} ») : il faut « terme », « explication » et « vientDe » (« général » si l'explication ne sort pas des documents)`);
if (!lexique.length) avertissements.push("« lexique » est vide : les notions du métier que les arrêts emploient ne seront pas expliquées");
else {
  // Un sigle employé par un arrêt et absent du lexique : sans doute une notion à expliquer.
  const sansAccent = (t) => String(t).toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
  const connus = sansAccent(lexique.map((n) => n.terme).join(" | "));
  const sigles = new Map();
  for (const a of arrets) for (const m of `${a.titre} ${a.texte}`.match(/\b\p{Lu}{3,}\b/gu) ?? []) if (!connus.includes(sansAccent(m)) && !codes.includes(m)) sigles.set(m, a.id);
  for (const [m, id] of sigles) avertissements.push(`« ${m} » (arrêt « ${id} ») n'est pas dans le lexique : à expliquer, ou à marquer comme inconnu si les documents n'en disent rien`);
}

// ---------- les corrections : ce que Claude dit avoir fait des notes reçues ----------

const corrections = Array.isArray(dossier.corrections) ? dossier.corrections : [];
{
  const vues = new Set();
  for (const [i, c] of corrections.entries()) {
    const ou = `corrections[${i}]${c?.note ? ` (note « ${c.note} »)` : ""}`;
    if (typeof c?.note !== "string" || !/^[\w-]{1,40}$/.test(c.note)) erreurs.push(`${ou} : il faut « note », l'identifiant entre crochets du message reçu (« 3f9a1c2e »)`);
    else if (vues.has(c.note)) erreurs.push(`${ou} : cette note est déclarée deux fois`);
    else vues.add(c.note);
    if (c?.etat !== "corrigee" && c?.etat !== "laissee") erreurs.push(`${ou} : « etat » vaut « corrigee » ou « laissee »`);
    if (typeof c?.fait !== "string" || c.fait.trim().length < 8) erreurs.push(`${ou} : il faut « fait », une phrase qui dit ce qui a changé sur la page, ou pourquoi rien n'a été fait`);
    else {
      const trouves = codesDans(c.fait);
      if (trouves.length) erreurs.push(`${ou} : « fait » cite ${trouves.join(", ")}. La personne le lit et l'entend : dis la chose, pas son code.`);
      if (/\.(tsx?|jsx?|css|cs|rs|py|vue|html)\b/.test(c.fait)) avertissements.push(`${ou} : « fait » nomme un fichier. Dis ce qui a changé sur la page, pas dans le code.`);
    }
    if (c?.arret !== undefined && !arrets.some((a) => a.id === c.arret)) erreurs.push(`${ou} : l'arrêt « ${c.arret} » n'existe pas dans ce dossier`);
    if (c?.etat === "corrigee" && c?.arret === undefined) avertissements.push(`${ou} : aucune « arret » ne montre cette correction ; la personne sera ramenée à l'endroit de sa note, où qu'il soit aujourd'hui`);
  }
}

// ---------- tous les comptes de démonstration ----------
// Le dossier déclare tous les comptes de démonstration de la maquette, au moins tous les rôles de la carte,
// qu'un arrêt s'en serve ou non : l'agent et la visite guidée ne passent que sous un profil du dossier.

const cheminCarte = join(projet, ".revue", "carte.json");
let carte = null;
try {
  carte = existsSync(cheminCarte) ? JSON.parse(readFileSync(cheminCarte, "utf8").replace(/^﻿/, "")) : null;
} catch {
  avertissements.push(".revue/carte.json illisible : les profils de la carte n'ont pas été comparés à ceux du dossier");
}
// Une revue d'application porte sur les rôles d'un compte réel : les rôles que le dossier ne couvre pas
// sont listés à part (a-reprendre.md), pas déclarés comme des comptes de démonstration.
const rolesHors = enApplication ? (carte?.profils ?? []).filter((p) => p?.id && !profils.has(p.id)).map((p) => p.id) : [];
for (const p of enApplication ? [] : carte?.profils ?? []) {
  if (p?.id && !profils.has(p.id)) erreurs.push(`profil « ${p.id} » de la carte absent du dossier : déclare chaque compte de démonstration, avec sa valeur de connexion, même si aucun arrêt ne s'en sert`);
}
const accueilDe = (p) => p.accueil ?? carte?.profils?.find((q) => q?.id === p.id)?.accueil;
const sansArret = [...profils.values()].filter((p) => !(dossier.arrets ?? []).some((a) => a.lieu?.profil === p.id || a.avant?.profil === p.id));
for (const p of sansArret) {
  const accueil = accueilDe(p);
  if (!accueil) avertissements.push(`profil « ${p.id} » : aucun arrêt ne s'en sert et il n'a pas d'« accueil » (ni dans le dossier ni sur la carte) : sa connexion ne sera pas vérifiée, et l'agent ne saura pas où l'ouvrir`);
  else if (!/^\/(?![/\\])/.test(accueil)) erreurs.push(`profil « ${p.id} » : « accueil » doit être une route de l'application (/…)`);
}

// ---------- les pages sans accès direct ----------
// Un écran que rien dans l'application n'ouvre (`acces: "adresse"`) : on n'y arrive qu'en tapant son adresse.

const parAdresse = (dossier.ecrans ?? []).filter((e) => e?.acces === "adresse");
for (const e of dossier.ecrans ?? []) {
  if (e?.acces !== undefined && e.acces !== "adresse") avertissements.push(`écran ${e.route} : accès « ${e.acces} » inconnu, lu comme ordinaire`);
}
for (const e of parAdresse) {
  if (!profils.has(e.profil)) erreurs.push(`écran ${e.route} (accès par l'adresse) : profil « ${e.profil} » inconnu`);
  if (/:[A-Za-z_]/.test(e.route ?? "")) erreurs.push(`écran ${e.route} (accès par l'adresse) : donne une route d'exemple qui s'ouvre, pas un modèle à paramètres`);
  const auMenu = (carte?.menus ?? []).some((m) => (m.entrees ?? []).some((en) => en.route === e.route));
  if (auMenu) avertissements.push(`écran ${e.route} : marqué « accès par l'adresse », alors que la carte le met dans un menu`);
}

// ---------- l'adresse de l'app ----------

function adresseDeBase() {
  if (option("base")) return option("base");
  if (dossier.lancement?.adresse) return dossier.lancement.adresse;
  const launch = join(projet, ".claude", "launch.json");
  const nom = dossier.lancement?.serveur;
  if (nom && existsSync(launch)) {
    const entree = JSON.parse(readFileSync(launch, "utf8")).configurations?.find((c) => c.name === nom);
    if (entree?.url) return entree.url;
    if (entree?.port) return `http://localhost:${entree.port}`;
    erreurs.push(`« ${nom} » n'est pas une entrée de .claude/launch.json avec « url » ou « port »`);
  } else erreurs.push("« lancement » ne donne ni adresse ni serveur de .claude/launch.json");
  return null;
}
const base = adresseDeBase();

// ---------- la revue d'application ----------

let capacites = null;
if (enApplication) {
  if (!application) erreurs.push("--application : .revue/application.json manque. Déclare la revue d'application (où relever, avec quels comptes) avant de la vérifier.");
  else if (application.erreurs) erreurs.push(...application.erreurs);
  capacites = await capacitesDuFormat().catch((e) => ({ personne: false, motif: false, note: e.message }));
  const r = controlerDonnees(dossier, { corpus: corpusDuCode(projet), capacites, fixes: corpusFixes(projet, application), mots: motsDeActions(lireActions(projet)) });
  erreurs.push(...r.erreurs);
  avertissements.push(...r.avertissements);
  if (rolesHors.length && !existsSync(join(dirname(chemin), "a-reprendre.md"))) avertissements.push(`rôles de la carte sans arrêt dans ce dossier (${rolesHors.join(", ")}) : liste à part leurs arrêts dans a-reprendre.md, à côté du dossier`);
  if (base && application && !application.erreurs) {
    try {
      garderAdresse(application, base);
    } catch (e) {
      erreurs.push(e.message);
    }
  }
  if (!lireActions(projet)) avertissements.push(".revue/actions.json manque : les GET qui ont un effet ne sont pas arrêtés pendant la vérification (actions-serveur.mjs --ecrire)");
}

/** L'adresse de l'état d'avant, comme le lecteur la trouve. Une entrée absente de launch.json est une erreur : le lecteur ne saura pas le servir. */
function adresseAvant() {
  const ref = dossier.reference;
  if (!ref || !avecAvant.length) return null;
  let adresse = ref.adresse ?? null;
  if (!adresse) {
    const launch = join(projet, ".claude", "launch.json");
    const entree = ref.serveur && existsSync(launch) ? JSON.parse(readFileSync(launch, "utf8")).configurations?.find((c) => c.name === ref.serveur) : null;
    if (entree?.url) adresse = entree.url;
    else if (entree?.port) adresse = `http://localhost:${entree.port}`;
    else erreursAvant.push(ref.serveur ? `« reference.serveur » : « ${ref.serveur} » n'est pas une entrée de .claude/launch.json avec « url » ou « port ». Sans elle, Slipstream ne peut pas servir l'état d'avant : ajoute l'entrée (voir la référence, « The state before the batch »).` : "« reference » ne donne ni « serveur » ni « adresse » : l'état d'avant ne sera pas servi");
  }
  return option("avant") ?? adresse;
}
// Une entrée d'avant qui manque n'empêche pas de vérifier le reste : l'erreur est dite à la fin.
const erreursAvant = [];
const baseAvant = adresseAvant();

function finir(code) {
  if (avertissements.length) console.log(`\nÀ relire (${avertissements.length}) :\n${avertissements.map((a) => `  - ${a}`).join("\n")}`);
  if (erreurs.length) console.log(`\nÀ corriger (${erreurs.length}) :\n${erreurs.map((e) => `  - ${e}`).join("\n")}`);
  process.exit(code);
}
if (erreurs.length) {
  erreurs.push(...erreursAvant);
  finir(1);
}

// ---------- Playwright ----------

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
  console.error("Playwright introuvable. Installe-le dans le projet (npm i -D playwright-core) ou donne son dossier : --playwright <dossier qui contient node_modules>.");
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

// Les mêmes règles que le calque de Slipstream (apps/desktop/src-tauri/src/visite/calque.js), jouées dans la page.
const DANS_LA_PAGE = () => {
  function trouver(c, niveau = 0) {
    if (!c || !document.body) return null;
    try {
      if (c.css) {
        const e = document.querySelector(c.css);
        if (e) return { e, regle: "css" };
      }
      if (c.section) {
        for (const s of document.querySelectorAll("section")) {
          const h = s.querySelector("h1,h2,h3,h4");
          if (h && h.textContent.includes(c.section)) return { e: s, regle: "section" };
        }
      }
      if (c.texte) {
        const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
        let n;
        while ((n = w.nextNode())) {
          if (!n.nodeValue.includes(c.texte) || !n.parentElement) continue;
          let e = n.parentElement;
          for (let i = 0; i < (c.remonter || 0); i++) e = e.parentElement || e;
          return { e, regle: "texte" };
        }
      }
      if (c.sinon && niveau < 3) {
        const r = trouver(c.sinon, niveau + 1);
        return r ? { e: r.e, regle: `sinon > ${r.regle}` } : null;
      }
    } catch (err) {
      return { erreur: String(err.message ?? err) };
    }
    return null;
  }
  function trouverTous(c) {
    try {
      if (c?.css) {
        const tous = [...document.querySelectorAll(c.css)];
        if (tous.length) return tous;
      }
    } catch {}
    const r = trouver(c);
    return r?.e ? [r.e] : [];
  }
  const attendre = (ms) => new Promise((r) => setTimeout(r, ms));
  function pageStable(silence = 180, limite = 2500) {
    return new Promise((fini) => {
      let calme = setTimeout(finir, silence);
      const veille = new MutationObserver(() => {
        clearTimeout(calme);
        calme = setTimeout(finir, silence);
      });
      const butee = setTimeout(finir, limite);
      function finir() {
        veille.disconnect();
        clearTimeout(calme);
        clearTimeout(butee);
        fini();
      }
      veille.observe(document.body, { childList: true, subtree: true, characterData: true });
    });
  }
  function saisir(el, valeur) {
    const proto = el instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : el instanceof HTMLSelectElement ? HTMLSelectElement.prototype : HTMLInputElement.prototype;
    const pose = Object.getOwnPropertyDescriptor(proto, "value")?.set;
    pose ? pose.call(el, valeur) : (el.value = valeur);
    el.dispatchEvent(new Event("input", { bubbles: true }));
    el.dispatchEvent(new Event("change", { bubbles: true }));
  }
  /**
   * Un clic complet, appui compris : des composants s'ouvrent à l'appui et non au clic (menus et listes
   * déroulantes de Radix, par exemple). `el.click()` seul les laisse fermés.
   */
  function cliquer(el) {
    const r = el.getBoundingClientRect();
    const o = { bubbles: true, cancelable: true, composed: true, view: window, button: 0, buttons: 1, clientX: r.left + r.width / 2, clientY: r.top + r.height / 2 };
    const p = { ...o, pointerId: 1, pointerType: "mouse", isPrimary: true };
    if (window.PointerEvent) el.dispatchEvent(new PointerEvent("pointerdown", p));
    el.dispatchEvent(new MouseEvent("mousedown", o));
    if (window.PointerEvent) el.dispatchEvent(new PointerEvent("pointerup", { ...p, buttons: 0 }));
    el.dispatchEvent(new MouseEvent("mouseup", { ...o, buttons: 0 }));
    el.click();
  }
  // Les fenêtres, comme le lecteur les voit et les referme (packages/calque de Laizy Revue, `fenetres`, `fermerFenetres`).
  const SELECTEUR_FENETRE = "[role=dialog], [role=alertdialog], dialog[open], [aria-modal=true]";
  function ouverte(f) {
    if (!f.isConnected || (f instanceof HTMLDialogElement && !f.open) || f.getAttribute("data-state") === "closed") return false;
    const r = f.getBoundingClientRect();
    if (r.width < 2 || r.height < 2) return false;
    const s = getComputedStyle(f);
    return s.visibility !== "hidden" && s.display !== "none";
  }
  function fenetres() {
    const toutes = [...document.querySelectorAll(SELECTEUR_FENETRE)].filter(ouverte);
    return toutes.filter((f) => !toutes.some((g) => g !== f && g.contains(f)));
  }
  function nomDeFenetre(f) {
    const parIds = (f.getAttribute("aria-labelledby") ?? "").split(/\s+/).map((id) => (id ? (document.getElementById(id)?.textContent ?? "") : "")).join(" ");
    return (f.getAttribute("aria-label") || parIds || f.querySelector("h1, h2, h3, h4, [role=heading]")?.textContent || "sans titre").trim().replace(/\s+/g, " ").slice(0, 80);
  }
  async function fermer(liste) {
    for (const f of liste) {
      if (!ouverte(f)) continue;
      const echap = { key: "Escape", code: "Escape", keyCode: 27, bubbles: true, cancelable: true, composed: true };
      (f.contains(document.activeElement) ? document.activeElement : f).dispatchEvent(new KeyboardEvent("keydown", echap));
      await attendre(150);
      if (!ouverte(f)) continue;
      const bouton = f.querySelector('[aria-label="Fermer"], [aria-label="Close"], [aria-label="Fermer la fenêtre"]') ?? [...f.querySelectorAll("button")].find((b) => /^(fermer|close)$/i.test(b.textContent.trim()));
      if (bouton) {
        cliquer(bouton);
        await attendre(200);
      }
      if (ouverte(f) && f instanceof HTMLDialogElement) f.close();
    }
  }
  /** Ce qui distingue un élément, d'une page à l'autre : sa balise, son nom, sa fenêtre, le début de son texte. */
  function signature(e) {
    const f = e.closest(SELECTEUR_FENETRE);
    return { balise: e.tagName.toLowerCase(), nom: e.getAttribute("aria-label") ?? "", fenetre: f ? nomDeFenetre(f) : "", texte: (e.textContent ?? "").trim().replace(/\s+/g, " ").slice(0, 60) };
  }
  let ouvertesParPreparation = [];
  /** Passer à un autre arrêt, comme le lecteur : refermer ce que la préparation d'avant a ouvert, puis ce qui ne tient pas la cible. */
  window.__quitter = async (arret) => {
    await pageStable();
    const fermees = [];
    const deja0 = trouver(arret.lieu.cible)?.e;
    const aFermer = ouvertesParPreparation.filter((f) => ouverte(f) && !(deja0 && f.contains(deja0)));
    fermees.push(...aFermer.map(nomDeFenetre));
    await fermer(aFermer);
    ouvertesParPreparation = [];
    const deja = trouver(arret.lieu.cible)?.e;
    if (deja || arret.lieu.preparation?.length) {
      const liste = fenetres().filter((f) => !(deja && f.contains(deja)));
      fermees.push(...liste.map(nomDeFenetre));
      await fermer(liste);
    }
    return fermees;
  };
  window.__verifier = async (arret) => {
    await pageStable();
    const fenetresAvant = new Set(fenetres());
    const gestes = [];
    for (const g of arret.lieu.preparation ?? []) {
      if (g.saufSi && trouver(g.saufSi)?.e) {
        gestes.push(`${g.type} : sauté, la page est déjà dans l'état voulu`);
        continue;
      }
      if (g.type === "attendre") {
        const fin = performance.now() + (g.ms ?? 2000);
        while (g.cible && !trouver(g.cible)?.e && performance.now() < fin) await attendre(80);
        if (!g.cible) await attendre(Math.min(g.ms ?? 0, 3000));
        gestes.push(g.cible ? `attendre : ${trouver(g.cible)?.e ? "arrivé" : "JAMAIS ARRIVÉ"}` : `attendre ${g.ms} ms`);
        continue;
      }
      const tous = trouverTous(g.cible);
      const vises = (g.rangs ?? [0]).map((r) => tous[r]).filter(Boolean);
      for (const el of vises) {
        if (g.type === "cocher") {
          if (!el.checked) el.click();
        } else if (g.type === "cliquer") cliquer(el);
        else if (g.type === "remplir") saisir(el, g.valeur ?? "");
      }
      gestes.push(`${g.type} : ${vises.length} élément(s) sur ${(g.rangs ?? [0]).length} visé(s), ${tous.length} trouvé(s)${vises.length < (g.rangs ?? [0]).length ? " — INCOMPLET" : ""}`);
      await attendre(60);
    }
    ouvertesParPreparation = fenetres().filter((f) => !fenetresAvant.has(f));
    let r = null;
    for (let i = 0; i < 40 && !(r = trouver(arret.lieu.cible))?.e; i++) await attendre(80);
    if (!r?.e) return { trouve: false, gestes, erreur: r?.erreur, fenetres: fenetres().map(nomDeFenetre) };
    // Les temps de l'arrêt : chaque élément vers lequel le projecteur se déplace pendant la lecture doit exister,
    // et son « des » doit être un passage du texte, dans l'ordre.
    const temps = [];
    let apres = -1;
    for (const [i, t] of (Array.isArray(arret.temps) ? arret.temps : []).entries()) {
      const pos = typeof t?.des === "string" && typeof arret.texte === "string" ? arret.texte.indexOf(t.des) : -1;
      const el = t?.cible ? trouver(t.cible)?.e : null;
      const b = el?.getBoundingClientRect();
      temps.push({ n: i + 1, des: t?.des ?? "", passage: pos >= 0, ordre: pos > apres, trouve: !!el, taille: !!b && b.width >= 4 && b.height >= 4, meme: !!el && el === r.e });
      if (pos > apres) apres = pos;
    }
    r.e.scrollIntoView({ block: "center" });
    const b = r.e.getBoundingClientRect();
    // Ce qui gêne la cible : une fenêtre ouverte qui ne la tient pas, un élément posé sur elle.
    const etrangeres = fenetres().filter((f) => !f.contains(r.e)).map(nomDeFenetre);
    const x = Math.min(Math.max(b.left + b.width / 2, 1), innerWidth - 1);
    const y = Math.min(Math.max(b.top + b.height / 2, 1), innerHeight - 1);
    const dessus = document.elementFromPoint(x, y);
    const couverte = dessus && !r.e.contains(dessus) && !dessus.contains(r.e) ? `<${dessus.tagName.toLowerCase()}>${dessus.closest(SELECTEUR_FENETRE) ? ` de la fenêtre « ${nomDeFenetre(dessus.closest(SELECTEUR_FENETRE))} »` : ""} « ${(dessus.textContent ?? "").trim().replace(/\s+/g, " ").slice(0, 40)} »` : null;
    const sig = signature(r.e);
    r.e.style.setProperty("outline", "3px solid #5eead4", "important");
    r.e.style.setProperty("outline-offset", "4px", "important");
    return { trouve: true, temps, regle: r.regle, gestes, signature: sig, etrangeres, couverte, w: Math.round(b.width), h: Math.round(b.height), part: Math.round((b.width * b.height * 100) / (innerWidth * innerHeight)), balise: r.e.tagName.toLowerCase() };
  };
};

// ---------- connexion (stockage ou recette) : connexion-recette.mjs, partagé avec releve-ecrans.mjs ----------

// Revue d'application : la vérification joue la connexion d'essai de la déclaration, jamais celle du dossier.
const dossierEssai = enApplication ? dossierPourEssai(dossier, application, base) : dossier;
const connexion = creerConnexion({ dossier: dossierEssai, projet, base });
const profilEssai = (p) => dossierEssai.profils.find((q) => q.id === p?.id) ?? p;

/** Ouvre une route sous un profil, comme le lecteur : la session posée avant que la page ne démarre. */
async function ouvrir(page, profil, adresse, route, avant = false) {
  // L'état d'avant n'est pas connecté par recette : le lecteur ne la rejoue pas dans cette fenêtre.
  await connexion.poser(page, profilEssai(profil), { avant });
  await page.addInitScript(DANS_LA_PAGE);
  const reponse = await page.goto(new URL(route, adresse).href, { waitUntil: "domcontentloaded", timeout: 20000 });
  if (reponse && reponse.status() >= 400) throw new Error(`la route répond ${reponse.status()}`);
  await page.waitForSelector("main, section, table, h1, [role=main]", { timeout: 10000 });
}

const largeur = dossier.lancement?.largeur ?? 1240;
const contexte = await navigateur.newContext({ viewport: { width: Math.max(largeur, 1240), height: 860 } });
// Sur l'application réelle, rien n'écrit pendant la vérification : ce qui écrirait est arrêté et dit.
const arretees = enApplication ? await garderLeReseau(contexte, base, lireActions(projet)) : [];
const captures = args.includes("--captures") ? join(dirname(chemin), "verification") : null;
if (captures) {
  mkdirSync(captures, { recursive: true });
  // Les captures ne se commitent pas : le dossier s'en charge lui-même, sans toucher au .gitignore du projet.
  writeFileSync(join(captures, ".gitignore"), "*\n");
}

console.log(`${dossier.projet} : ${arrets.length} arrêt(s) sur ${base}\n`);
/** Ce que chaque cible trouve sur une page neuve, pour le comparer à ce qu'elle trouve en continu. */
const signatures = new Map();
let n = 0;
for (const a of arrets) {
  n++;
  const profil = profils.get(a.lieu.profil);
  const page = await contexte.newPage();
  const numero = (dossier.arrets.indexOf(a) + 1).toString().padStart(2, " ");
  try {
    await ouvrir(page, profil, base, a.lieu.route);
    const r = await page.evaluate((arret) => window.__verifier(arret), a);
    const gestes = r.gestes.length ? `\n      ${r.gestes.join("\n      ")}` : "";
    if (!r.trouve) {
      erreurs.push(`arrêt « ${a.id} » (${a.lieu.profil} ${a.lieu.route}) : cible introuvable${r.erreur ? ` (${r.erreur})` : ""} — ${JSON.stringify(a.lieu.cible)}${profil.jeu?.nom ? `. Ce profil joue sur le jeu de données « ${profil.jeu.nom} »${profil.jeu.contenu ? ` (${profil.jeu.contenu})` : ""} : s'il a changé, refais-le${profil.jeu.refaire ? ` (${profil.jeu.refaire})` : ""} avant de toucher à la cible` : ""}`);
      console.log(`${numero}. INTROUVABLE  ${a.id}  ${a.lieu.profil} ${a.lieu.route}${gestes}`);
    } else {
      const remarques = [];
      if (r.w < 4 || r.h < 4) erreurs.push(`arrêt « ${a.id} » : la cible existe mais n'a pas de taille (${r.w}×${r.h}) : elle n'est pas affichée`);
      if (r.part > 70) remarques.push(`couvre ${r.part} % de l'écran : trop large pour un projecteur ?`);
      if (r.regle.startsWith("sinon")) remarques.push("trouvée par le repli seulement");
      if (r.gestes.some((g) => /INCOMPLET|JAMAIS/.test(g))) remarques.push("préparation incomplète");
      for (const t of r.temps ?? []) {
        if (!t.passage) erreurs.push(`arrêt « ${a.id} », temps ${t.n} : son « des » (« ${t.des} ») n'est pas un passage du texte de l'arrêt, mot pour mot`);
        else if (!t.ordre) erreurs.push(`arrêt « ${a.id} », temps ${t.n} : les temps doivent suivre l'ordre du texte`);
        if (!t.trouve) erreurs.push(`arrêt « ${a.id} », temps ${t.n} (« ${t.des} ») : cible introuvable — ${JSON.stringify(a.temps[t.n - 1].cible)}`);
        else if (!t.taille) erreurs.push(`arrêt « ${a.id} », temps ${t.n} : la cible existe mais n'est pas affichée`);
        else if (t.meme) remarques.push(`temps ${t.n} : même élément que la cible de l'arrêt, le projecteur ne bougera pas`);
      }
      if (r.temps?.length) remarques.push(`${r.temps.length} temps`);
      signatures.set(a.id, r.signature);
      if (r.couverte) remarques.push(`sur une page neuve, la cible est couverte par ${r.couverte}`);
      for (const rem of remarques) avertissements.push(`arrêt « ${a.id} » : ${rem}`);
      console.log(`${numero}. ok  ${a.id.padEnd(14)} ${r.regle.padEnd(16)} <${r.balise}> ${r.w}×${r.h}  ${a.lieu.profil} ${a.lieu.route}${remarques.length ? `  [${remarques.join(" ; ")}]` : ""}${gestes}`);
    }
    if (captures) await page.screenshot({ path: join(captures, `${String(dossier.arrets.indexOf(a) + 1).padStart(2, "0")}-${a.id}.png`) });
  } catch (e) {
    erreurs.push(`arrêt « ${a.id} » (${a.lieu.profil} ${a.lieu.route}) : ${e.message.split("\n")[0]}`);
    console.log(`${numero}. ÉCHEC  ${a.id}  ${e.message.split("\n")[0]}`);
  } finally {
    await page.close();
  }
}
const introuvables = erreurs.length;

// ---------- en continu : les arrêts à la suite, sur une seule page, comme le lecteur ----------
// Le lecteur ne recharge la page que pour changer de profil. Il ramène la page à la route de l'arrêt quand
// l'adresse l'a quittée, referme les fenêtres qui ne tiennent pas la cible, puis prépare (référence,
// « From one stop to the next »). Un arrêt juste seul et faux ici lit un état qu'un autre arrêt a laissé.

/** L'adresse est-elle celle de la route : même chemin, et chaque paramètre de la route avec la même valeur. */
function surLaRoute(adresse, route) {
  const u = new URL(adresse);
  const v = new URL(route, adresse);
  const chemin = (p) => p.replace(/\/+$/, "") || "/";
  if (chemin(u.pathname) !== chemin(v.pathname)) return false;
  for (const [k, val] of v.searchParams) if (u.searchParams.get(k) !== val) return false;
  return true;
}
/** Ramène la page à une route par le routeur de l'application, comme le lecteur ; sans routeur, la charge. */
async function ramener(page, route) {
  const href = new URL(route, base).href;
  const bouge = await page.evaluate(
    (h) =>
      new Promise((fini) => {
        let b = false;
        const veille = new MutationObserver(() => (b = true));
        veille.observe(document.body, { childList: true, subtree: true });
        history.pushState(history.state, "", h);
        window.dispatchEvent(new PopStateEvent("popstate", { state: history.state }));
        setTimeout(() => {
          veille.disconnect();
          fini(b);
        }, 700);
      }),
    href,
  );
  if (!bouge) {
    await page.goto(href, { waitUntil: "domcontentloaded", timeout: 20000 });
    await page.waitForSelector("main, section, table, h1, [role=main]", { timeout: 10000 });
  }
}
let enContinuVus = 0;
const aEnchainer = option("arret") ? [] : arrets.filter((a) => signatures.has(a.id));
if (aEnchainer.length > 1) {
  console.log(`\nEn continu : ${aEnchainer.length} arrêt(s) à la suite, sur une seule page\n`);
  let page = null;
  let profilOuvert = null;
  for (const a of aEnchainer) {
    const numero = (dossier.arrets.indexOf(a) + 1).toString().padStart(2, " ");
    const ou = `arrêt « ${a.id} », en continu`;
    try {
      let venue = "sur place";
      if (!page || profilOuvert !== a.lieu.profil) {
        // Un autre profil : le lecteur recharge la page sous ce profil.
        if (page) await page.close();
        page = await contexte.newPage();
        await ouvrir(page, profils.get(a.lieu.profil), base, a.lieu.route);
        profilOuvert = a.lieu.profil;
        venue = "rechargée";
      } else if (!surLaRoute(page.url(), a.lieu.route)) {
        await ramener(page, a.lieu.route);
        venue = "ramenée à la route";
      }
      const fermees = await page.evaluate((arret) => window.__quitter(arret), a);
      const r = await page.evaluate((arret) => window.__verifier(arret), a);
      const problemes = [];
      if (!r.trouve) problemes.push(`cible introuvable après l'arrêt précédent${r.fenetres?.length ? ` (fenêtre ouverte : ${r.fenetres.map((f) => `« ${f} »`).join(", ")})` : ""}`);
      else {
        const s0 = signatures.get(a.id);
        const s = r.signature;
        if (s.balise !== s0.balise || s.nom !== s0.nom || s.fenetre !== s0.fenetre) problemes.push(`la cible ne trouve pas le même élément que sur une page neuve : <${s.balise}>${s.fenetre ? ` dans « ${s.fenetre} »` : ""} au lieu de <${s0.balise}>${s0.fenetre ? ` dans « ${s0.fenetre} »` : ""}. Nomme la fenêtre ou le bloc dans la cible, et resserre le « saufSi »`);
        else if (s.texte !== s0.texte) avertissements.push(`${ou} : la cible n'a pas le même texte que sur une page neuve (« ${s.texte} » au lieu de « ${s0.texte} ») : un état laissé par l'arrêt d'avant ?`);
        if (r.etrangeres?.length) problemes.push(`une fenêtre qui ne contient pas la cible reste ouverte : ${r.etrangeres.map((f) => `« ${f} »`).join(", ")}`);
        if (r.couverte) problemes.push(`la cible est couverte par ${r.couverte}`);
      }
      for (const p of problemes) erreurs.push(`${ou} : ${p}`);
      if (!problemes.length) enContinuVus++;
      const notes = [venue, ...(fermees.length ? [`refermé ${fermees.map((f) => `« ${f} »`).join(", ")}`] : [])].join(" ; ");
      console.log(`${numero}. ${problemes.length ? "FAUX" : "ok"}  ${a.id.padEnd(14)} ${a.lieu.profil} ${a.lieu.route}  [${notes}]${problemes.length ? `\n      ${problemes.join("\n      ")}` : ""}${r.gestes.length ? `\n      ${r.gestes.join("\n      ")}` : ""}`);
      if (captures && problemes.length) await page.screenshot({ path: join(captures, `${String(dossier.arrets.indexOf(a) + 1).padStart(2, "0")}-${a.id}-en-continu.png`) });
    } catch (e) {
      erreurs.push(`${ou} (${a.lieu.profil} ${a.lieu.route}) : ${e.message.split("\n")[0]}`);
      console.log(`${numero}. ÉCHEC  ${a.id}  ${e.message.split("\n")[0]}`);
      // La page est dans un état inconnu : l'arrêt suivant repart d'une page neuve.
      await page?.close().catch(() => {});
      page = null;
    }
  }
  await page?.close().catch(() => {});
  console.log(`${enContinuVus} arrêt(s) justes en continu sur ${aEnchainer.length}.`);
}

// ---------- les lieux d'avant, sur l'état de référence ----------
let avantVus = 0;
if (baseAvant && avecAvant.length) {
  const repond = await fetch(baseAvant, { signal: AbortSignal.timeout(4000) }).then(() => true, () => false);
  if (!repond) avertissements.push(`l'état d'avant ne répond pas (${baseAvant}) : les ${avecAvant.length} lieux d'avant ne sont pas vérifiés. Démarre l'entrée « ${dossier.reference.serveur ?? "reference"} » de launch.json, ou donne --avant <adresse>.`);
  else {
    console.log(`\nL'état d'avant${dossier.reference.commit ? ` (${dossier.reference.commit})` : ""} : ${avecAvant.length} lieu(x) sur ${baseAvant}\n`);
    for (const a of avecAvant) {
      const profil = profils.get(a.avant.profil ?? a.lieu.profil);
      const page = await contexte.newPage();
      const numero = (dossier.arrets.indexOf(a) + 1).toString().padStart(2, " ");
      try {
        await ouvrir(page, profil, baseAvant, a.avant.route, true);
        const r = await page.evaluate((arret) => window.__verifier(arret), { lieu: { cible: a.avant.cible, preparation: [] } });
        if (!r.trouve) {
          erreurs.push(`arrêt « ${a.id} », avant (${profil.id} ${a.avant.route}) : cible introuvable dans l'état d'avant — ${JSON.stringify(a.avant.cible)}`);
          console.log(`${numero}. INTROUVABLE  ${a.id}  avant ${profil.id} ${a.avant.route}`);
        } else {
          const remarques = [];
          if (r.w < 4 || r.h < 4) erreurs.push(`arrêt « ${a.id} », avant : la cible existe mais n'a pas de taille (${r.w}×${r.h})`);
          if (r.part > 70) remarques.push(`couvre ${r.part} % de l'écran`);
          if (r.regle.startsWith("sinon")) remarques.push("trouvée par le repli seulement");
          for (const rem of remarques) avertissements.push(`arrêt « ${a.id} », avant : ${rem}`);
          avantVus++;
          console.log(`${numero}. ok  ${a.id.padEnd(14)} ${r.regle.padEnd(16)} <${r.balise}> ${r.w}×${r.h}  avant ${profil.id} ${a.avant.route}${remarques.length ? `  [${remarques.join(" ; ")}]` : ""}`);
        }
        if (captures) await page.screenshot({ path: join(captures, `${String(dossier.arrets.indexOf(a) + 1).padStart(2, "0")}-${a.id}-avant.png`) });
      } catch (e) {
        erreurs.push(`arrêt « ${a.id} », avant (${a.avant.route}) : ${e.message.split("\n")[0]}`);
        console.log(`${numero}. ÉCHEC  ${a.id}  avant  ${e.message.split("\n")[0]}`);
      } finally {
        await page.close();
      }
    }
  }
}
// Les profils qu'aucun arrêt n'ouvre : chacun est connecté et ouvert à son accueil, comme le lecteur le ferait.
let profilsVus = 0;
const aOuvrir = option("arret") ? [] : sansArret.filter((p) => /^\/(?![/\\])/.test(accueilDe(p) ?? ""));
if (aOuvrir.length) console.log("");
for (const p of aOuvrir) {
  const page = await contexte.newPage();
  const accueil = accueilDe(p);
  try {
    await ouvrir(page, p, base, accueil);
    const ici = new URL(page.url()).pathname;
    if (/(^|\/)(login|connexion|se-connecter|signin|sign-in|auth)(\/|$)/i.test(ici) && !/(login|connexion|signin|auth)/i.test(accueil)) {
      erreurs.push(`profil « ${p.id} » : ouvert à ${accueil}, la page arrive sur ${ici}. Sa connexion ne tient pas : vérifie sa « valeur »${dossier.connexion?.type === "recette" ? " et son « compte »" : ""}`);
      console.log(`profil  ÉCHEC  ${p.id}  ${accueil} → ${ici}`);
    } else {
      profilsVus++;
      console.log(`profil  ok  ${p.id.padEnd(14)} ${accueil}${ici !== new URL(accueil, base).pathname ? ` → ${ici}` : ""}`);
    }
  } catch (e) {
    erreurs.push(`profil « ${p.id} » (${accueil}) : ${e.message.split("\n")[0]}`);
    console.log(`profil  ÉCHEC  ${p.id}  ${accueil}  ${e.message.split("\n")[0]}`);
  } finally {
    await page.close();
  }
}
if (aOuvrir.length) console.log(`${profilsVus} profil(s) sans arrêt connecté(s) sur ${aOuvrir.length}.`);
// Les pages sans accès direct : chacune s'ouvre en tapant son adresse, sous son profil, et y reste.
let adressesVues = 0;
const aTaper = option("arret") ? [] : parAdresse.filter((e) => profils.has(e.profil) && /^\/(?![/\\])/.test(e.route ?? "") && !/:[A-Za-z_]/.test(e.route));
if (aTaper.length) console.log("");
for (const e of aTaper) {
  const page = await contexte.newPage();
  try {
    await ouvrir(page, profils.get(e.profil), base, e.route);
    const voulu = new URL(e.route, base).pathname;
    const ici = new URL(page.url()).pathname;
    if (ici !== voulu) {
      erreurs.push(`écran ${e.route} (accès par l'adresse) : tapée sous « ${e.profil} », l'adresse mène à ${ici}. Donne une route qui s'ouvre telle quelle`);
      console.log(`adresse  ÉCHEC  ${e.route} → ${ici}`);
    } else {
      adressesVues++;
      console.log(`adresse  ok  ${e.profil.padEnd(14)} ${e.route}`);
    }
  } catch (x) {
    erreurs.push(`écran ${e.route} (accès par l'adresse) : ${x.message.split("\n")[0]}`);
    console.log(`adresse  ÉCHEC  ${e.route}  ${x.message.split("\n")[0]}`);
  } finally {
    await page.close();
  }
}
if (aTaper.length) console.log(`${adressesVues} page(s) sans accès direct ouverte(s) par leur adresse sur ${aTaper.length}.`);
await navigateur.close();
erreurs.push(...erreursAvant);
console.log(`\n${n - introuvables} arrêt(s) vérifié(s) sur ${n}${aEnchainer.length > 1 ? `, ${enContinuVus} juste(s) en continu sur ${aEnchainer.length}` : ""}${avecAvant.length ? `, ${avantVus} lieu(x) d'avant sur ${avecAvant.length}` : ""}.${captures ? ` Captures : ${captures}` : ""}`);
if (enApplication) {
  const vues = new Map();
  for (const x of arretees) vues.set(`${x.methode} ${x.chemin}`, x);
  if (vues.size) avertissements.push(`requêtes arrêtées pendant la vérification, qui auraient écrit (${vues.size}) : ${[...vues.values()].map((x) => `${x.methode} ${x.chemin} (${x.raison})`).join(", ")}. Si un geste de préparation les a lancées, il écrit : retire-le. Si elles partent sans geste (jeton, battement, télémétrie, marquage « lu »), classe-les « lecture » avec leur raison dans actions.json.`);
  console.log(`\nRevue d'application : connexion d'essai sur ${base}, ${arretees.length} requête(s) qui écrivaient arrêtée(s). Format installé : ${capacites?.note ?? "inconnu"}.`);
  if (rolesHors.length) console.log(`Rôles de la carte sans arrêt ici (à lister à part) : ${rolesHors.join(", ")}.`);
}
finir(erreurs.length ? 1 : 0);
