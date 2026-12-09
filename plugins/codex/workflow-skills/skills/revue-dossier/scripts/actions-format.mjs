// The form of `.revue/actions.json`, as Laizy Revue reads it: `lireActions` of `visite-format` 0.7.0
// (`ActionsDeclarees`, SPEC-001 of Laizy Revue §7.3, D24, D25). One form for the whole skill:
// `actions-serveur.mjs` writes it and checks it, `application.mjs` (network guard, preparation
// check) reads it. The skill's own fields (`code`, `raison`, `base`, `projet`, `maj`, `main`,
// `soupcon`, `famille` on an action) stay: `lireActions` ignores them without a warning.
//
//   { "version": 1,
//     "actions": [ { "methode": "POST", "chemin": "/api/dossiers/:ref/valider", "classe": "ecrit",
//                    "effet": "valide le dossier", "libelles": ["Valider le dossier"] } ],
//     "rouge": [ { "famille": "engager", "mots": ["Délivrer"] } ] }
//
// The older form of the skill (paths in `{id}`, `mots: [{ libelle, famille: n }]` with numbered
// families, eight families with « agir en masse ») is converted by `versFormeVisite`, classes kept.

/** The seven red families of `visite-format` 0.7.0 (`FAMILLES_ROUGES`), the same for every project. */
export const FAMILLES_ROUGES = Object.freeze([
  { id: "sortir", nom: "faire sortir quelque chose vers quelqu'un (envoyer, inviter, partager, publier)" },
  { id: "engager", nom: "engager (signer, valider définitivement, soumettre à un tiers, ouvrir un effet légal)" },
  { id: "argent", nom: "l'argent (payer, rembourser, facturer, commander, changer un montant, un tarif, un abonnement)" },
  { id: "detruire", nom: "détruire ou ne plus pouvoir revenir en arrière (supprimer, annuler, fusionner, archiver, purger, écraser)" },
  { id: "comptes", nom: "comptes, droits et sécurité (connexion, mots de passe, double authentification, clés, utilisateurs, rôles, réglages)" },
  { id: "donnees", nom: "faire sortir des données (exporter, télécharger, imprimer en lot)" },
  { id: "fichier", nom: "faire entrer un fichier (déposer, importer)" },
]);
/**
 * Not red since 9 December 2026 (D25): a gesture in bulk is a write that waits for the person's
 * confirmation on the card. A project that wants it refused names it in its `rouge` (words optional).
 */
export const FAMILLES_SENSIBLES = Object.freeze([{ id: "masse", nom: "agir en masse (un geste qui touche plusieurs enregistrements d'un coup)" }]);
export const CLASSES = Object.freeze(["lecture", "ecrit", "sensible", "rouge"]);
const METHODES = /^(GET|HEAD|POST|PUT|PATCH|DELETE)$/;
const CHEMIN = /^\/[^\s?#]{0,200}$/;
const IDS_ROUGES = new Set(FAMILLES_ROUGES.map((f) => f.id));
const IDS_SENSIBLES = new Set(FAMILLES_SENSIBLES.map((f) => f.id));

/** The numbered families of the older form (1 to 8) and their ids. */
const ANCIENNES = { 1: "sortir", 2: "engager", 3: "argent", 4: "detruire", 5: "comptes", 6: "donnees", 7: "fichier", 8: "masse" };

/** `{id}`, `{id:int}`, `{id?}`, `{*rest}` (ASP.NET) and `[id]` (Next.js) as `:id`, the form the package matches. */
export const cheminEnMotif = (chemin) =>
  String(chemin)
    .replace(/\{\*{0,2}([A-Za-z_]\w*)(?::[^}]*)?\??\}/g, ":$1")
    .replace(/\[(?:\.{3})?([A-Za-z_]\w*)\]/g, ":$1");

const familleDe = (f) => (typeof f === "number" || /^\d+$/.test(String(f ?? "")) ? ANCIENNES[Number(f)] ?? null : typeof f === "string" && f ? f : null);

/** Why a file is still in the older form (empty: it is in the form of `visite-format`). */
export function formeAncienne(f) {
  const raisons = [];
  if (!f || typeof f !== "object") return raisons;
  if (Array.isArray(f.mots)) raisons.push("les mots rouges sont dans « mots: [{ libelle, famille }] » au lieu de « rouge: [{ famille, mots }] »");
  if (!Array.isArray(f.rouge)) raisons.push("« rouge » manque");
  const accolades = (f.actions ?? []).filter((a) => /\{[^}]*\}|\[[^\]]*\]/.test(String(a?.chemin ?? "")));
  if (accolades.length) raisons.push(`${accolades.length} chemin(s) en « {id} » au lieu de « :id » (${accolades.slice(0, 3).map((a) => a.chemin).join(", ")}${accolades.length > 3 ? "…" : ""})`);
  const numerotees = [...(f.actions ?? []), ...(Array.isArray(f.rouge) ? f.rouge : [])].filter((a) => typeof a?.famille === "number" || /^\d+$/.test(String(a?.famille ?? "")));
  if (numerotees.length) raisons.push(`${numerotees.length} famille(s) numérotée(s) au lieu des identifiants (${FAMILLES_ROUGES.map((x) => x.id).join(", ")})`);
  return raisons;
}

/**
 * Converts a file of the older form to the form of `visite-format`, classes kept. Returns the file
 * and what the conversion changed that a person should read (the bulk family, D25).
 */
export function versFormeVisite(f) {
  const notes = [];
  const actions = (f?.actions ?? []).map((a) => {
    const x = { ...a, chemin: cheminEnMotif(a.chemin) };
    if (a.famille !== undefined) {
      const id = familleDe(a.famille);
      if (id) x.famille = id;
      if (id === "masse" && a.classe === "rouge") notes.push(`${a.methode} ${x.chemin} : classée rouge pour « agir en masse », qui n'est plus une famille rouge (D25). La classe est gardée ; un geste en masse peut passer par la carte de confirmation (« sensible »).`);
    }
    return x;
  });
  const parFamille = new Map();
  const ajouter = (famille, mot) => {
    if (!famille) return;
    if (!parFamille.has(famille)) parFamille.set(famille, []);
    if (mot && !parFamille.get(famille).includes(mot)) parFamille.get(famille).push(mot);
  };
  for (const r of Array.isArray(f?.rouge) ? f.rouge : []) {
    const id = familleDe(r?.famille);
    if (!id) continue;
    ajouter(id, null);
    for (const m of Array.isArray(r.mots) ? r.mots : []) if (typeof m === "string" && m.trim()) ajouter(id, m.trim());
  }
  for (const m of Array.isArray(f?.mots) ? f.mots : []) {
    const libelle = typeof m === "string" ? m : m?.libelle;
    const id = familleDe(typeof m === "string" ? null : m?.famille) ?? "projet";
    if (typeof libelle === "string" && libelle.trim()) ajouter(id, libelle.trim());
  }
  const rouge = [...parFamille].filter(([id, mots]) => mots.length || IDS_SENSIBLES.has(id)).map(([famille, mots]) => ({ famille, mots }));
  if (parFamille.has("masse")) notes.push(`des mots rouges de la famille « masse » (${parFamille.get("masse").join(", ") || "sans mots"}) : depuis D25, un ajout « masse » rend toute la famille rouge pour le projet. Retire-le si le projet laisse les gestes en masse à la carte de confirmation.`);
  const { mots, ...reste } = f ?? {};
  return { fichier: { ...reste, version: 1, rouge, actions }, notes };
}

/**
 * The checks of `lireActions` (`visite-format` 0.7.0), mirrored: a file that passes here is read
 * without a warning. The package itself is not installed in the projects where the skill runs.
 */
export function avertissementsDuLecteur(f) {
  const av = [];
  for (const [i, x] of (Array.isArray(f?.actions) ? f.actions : []).entries()) {
    const methode = typeof x?.methode === "string" ? x.methode.trim().toUpperCase() : "";
    const chemin = typeof x?.chemin === "string" ? x.chemin.trim() : "";
    if (!METHODES.test(methode) || !CHEMIN.test(chemin) || !CLASSES.includes(x?.classe)) av.push(`action ${i + 1} (${x?.methode ?? "?"} ${x?.chemin ?? "?"}) écartée par Laizy Revue : il lui faut « methode », un « chemin » commençant par / et une « classe » (${CLASSES.join(", ")})`);
  }
  for (const [i, x] of (Array.isArray(f?.rouge) ? f.rouge : []).entries()) {
    const mots = (Array.isArray(x?.mots) ? x.mots : []).filter((w) => typeof w === "string" && w.trim());
    if (typeof x?.famille !== "string" || (!mots.length && !IDS_SENSIBLES.has(x.famille))) av.push(`ajout rouge ${i + 1} écarté par Laizy Revue : il lui faut « famille » et « mots » (« mots » est facultatif pour rendre rouge la famille « masse »)`);
  }
  return av;
}

/** The family ids a red action may name: the seven, « masse », and the project's own families of `rouge`. */
export const famillesConnues = (f) => new Set([...IDS_ROUGES, ...IDS_SENSIBLES, ...(Array.isArray(f?.rouge) ? f.rouge.map((r) => r?.famille).filter((x) => typeof x === "string") : [])]);

/** What a click must never touch in a preparation: the red words, and the buttons of the actions that write. */
export function boutonsQuiEcrivent(f) {
  const c = f && (Array.isArray(f.mots) || !Array.isArray(f.rouge)) ? versFormeVisite(f).fichier : f;
  const sortie = [];
  for (const r of c?.rouge ?? []) for (const m of r.mots ?? []) sortie.push({ libelle: m, quoi: `un mot rouge du projet (actions.json, famille ${r.famille})` });
  for (const a of c?.actions ?? []) {
    if (a.classe === "lecture") continue;
    for (const l of a.libelles ?? []) sortie.push({ libelle: l, quoi: `le bouton de ${a.methode} ${a.chemin} (actions.json, « ${a.classe} »${a.effet ? ` : ${a.effet}` : ""})` });
  }
  return sortie;
}

/** The declared reads that are not GETs (a token refresh, a heartbeat): what the guard lets go. */
export const lecturesNonGet = (f) => (f?.actions ?? []).filter((x) => x.classe === "lecture" && !["GET", "HEAD"].includes(String(x.methode).toUpperCase()));
