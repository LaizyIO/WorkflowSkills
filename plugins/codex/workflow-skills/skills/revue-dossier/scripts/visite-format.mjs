// The map of visite-format 0.8.0 (Slipstream, packages/visite-format): how the readers read
// `.revue/carte.json` and the declared path of a screen that is in no menu (`depuis`).
// Generated, do not edit: the rules are decided in Slipstream. To update it, unpack the archive
// visite-format-<version>.tgz and bundle `dist/index.js` with esbuild (--bundle --format=esm
// --platform=neutral --charset=utf8), exporting the four names at the end of this file.
// visite-format/dist/promenade.js
var mots = (liste) => new RegExp(`(^|[^a-z])(${liste})(?![a-z])`);
var SUPPRIMER = mots("supprim\\w*|effac\\w+|retirer|retire|enlever|detruire|purger|vider|revoquer|resilier|radier|desinscrire|corbeille|delete|remove|annuler (la|le|l|les|cette|cet|ce|ma|mon|mes|sa|son|ses|une|un) ?\\w*");
var ENVOYER = mots("envoyer|envoyez|envoie|envoies|envoient|envoi|renvoyer|expedier|transmettre|notifier|publier|diffuser|signifier|relancer|payer|payez|paie|paye|regler|rembourser|facturer|commander|passer (la |une )?commande|signer|deposer|soumettre|partager|inviter|exporter|export|telecharger|imprimer|par (e-?)?mail|par courriel|par sms|send|pay|share|download|print|publish|invite");
var DECONNECTER = mots("deconnexion|se deconnecter|deconnecter|logout|log out|sign out|quitter la session");
var REGARDER = mots("voir|afficher|affiche|ouvrir|consulter|details?|apercu|previsualiser|deplier|replier|developper|reduire|masquer|suivante?|precedente?|plus|moins|filtrer|filtres?|trier|rechercher|chercher|actualiser|rafraichir|recharger|charger plus|tout voir|comparer|selectionner|tout selectionner|choisir|page \\d+|\\d+|show|view|open|more|next|previous");
var ENREGISTRER = mots("enregistrer|enregistre|sauvegarder|valider|validez|confirmer|appliquer|terminer|finaliser|mettre a jour|ok|oui|save|apply|confirm|update|submit");
var AGIR = mots("creer|cree|nouveau|nouvelle|nouvel|ajouter|ajoute|modifier|editer|renommer|fusionner|dupliquer|archiver|cloturer|clore|rouvrir|affecter|attribuer|assigner|accepter|refuser|rejeter|approuver|importer|renouveler|inscrire|activer|desactiver|marquer|deplacer|classer|rattacher|detacher|lier|associer|generer|lancer|demarrer|rediger|preparer|corriger|remplacer|reinitialiser|create|add|new|edit|merge|import");
var CHERCHE = mots("recherch\\w*|cherch\\w*|filtr\\w*|search|filter|trouver");
var FILTRE = mots("filtr\\w*|tri|trier|afficher|par page|periode|statut|vue|annee|saison|categorie|type|etat|search|filter|sort");

// visite-format/dist/production.js
var FAMILLES_ROUGES = Object.freeze([
  {
    id: "sortir",
    nom: "faire sortir quelque chose vers quelqu'un (envoyer, inviter, partager, publier)",
    motifs: ["envoy\\w*", "renvoy\\w*", "envoi", "expedi\\w*", "transmet\\w*", "notifi\\w*", "invit\\w*", "partag\\w*", "publi\\w*", "diffus\\w*", "signifi\\w*", "relanc\\w*", "(donner|ouvrir) (l |un )?acces", "par (e-?)?mail", "par courriel", "par sms", "send", "share", "publish", "notify"]
  },
  {
    id: "engager",
    nom: "engager (signer, valider définitivement, soumettre à un tiers, ouvrir un effet légal)",
    motifs: ["sign\\w*", "definitiv\\w*", "soumet\\w*", "soumis\\w*", "certifi\\w*", "delivr\\w*", "homologu\\w*", "cloturer", "clore", "finaliser", "submit"]
  },
  {
    id: "argent",
    nom: "l'argent (payer, rembourser, facturer, commander, changer un montant, un tarif, un abonnement)",
    motifs: ["pay\\w*", "paie\\w*", "regler", "reglement", "rembours\\w*", "factur\\w*", "command\\w*", "encaiss\\w*", "virement", "prelev\\w*", "montant", "tarif\\w*", "prix", "abonnement", "souscri\\w*", "refund", "invoice", "checkout", "order", "billing", "subscription"]
  },
  {
    id: "detruire",
    nom: "détruire ou ne plus pouvoir revenir en arrière (supprimer, annuler, fusionner, archiver, purger, écraser)",
    motifs: ["supprim\\w*", "effac\\w*", "detrui\\w*", "annul\\w*", "fusionn\\w*", "archiv\\w*", "purg\\w*", "ecras\\w*", "vider", "retirer", "revoqu\\w*", "resili\\w*", "radi(er|ation)", "reinitialis\\w*", "delete", "remove", "cancel", "merge", "purge", "reset", "overwrite"]
  },
  {
    id: "comptes",
    nom: "comptes, droits et sécurité (connexion, mots de passe, double authentification, clés, utilisateurs, rôles, réglages)",
    motifs: ["connexion", "connecter", "deconnect\\w*", "mot de passe", "mots de passe", "authentif\\w*", "2fa", "totp", "cles?", "jetons?", "token", "api key", "utilisateurs?", "(mon |le |un |du |des |les |votre |vos |nouveau |nouvel )comptes?(?! rendu)", "roles?", "droits? d acces", "permissions?", "habilitations?", "reglages", "parametres", "configuration", "login", "logout", "sign in", "sign out", "password", "users?", "accounts?", "settings", "admin\\w*"]
  },
  {
    id: "donnees",
    nom: "faire sortir des données (exporter, télécharger, imprimer en lot)",
    motifs: ["export\\w*", "telecharg\\w*", "imprim\\w*", "extraire", "extraction", "download", "print"]
  },
  {
    id: "fichier",
    nom: "faire entrer un fichier (déposer, importer)",
    motifs: ["depos\\w*", "import\\w*", "joindre", "pieces? jointes?", "televers\\w*", "upload\\w*", "attach\\w*"]
  }
]);
var FAMILLES_SENSIBLES = Object.freeze([
  {
    id: "masse",
    nom: "agir en masse (un geste qui touche plusieurs enregistrements d'un coup)",
    motifs: ["en masse", "en lot", "par lot", "groupee?s?", "la selection", "selectionne(e|s|es)", "tous les", "toutes les", "bulk", "selected"]
  }
]);
var SENSIBLES = new Set(FAMILLES_SENSIBLES.map((f) => f.id));

// visite-format/dist/notes.js
var VIDES = new Set("pour dans avec sans cette comme mais donc alors faire faut faudrait ici tout tous plus elle sont peut c'est".split(" "));

// visite-format/dist/visite.js
var VIDES2 = new Set("pour quoi quel quelle quels quelles dans avec sans cette comme mais donc alors etre fait faire est-ce qu'est-ce exactement encore aussi plus tout tous nous vous leur elle elles sont peut c'est".split(" "));

// visite-format/dist/lire.js
var objet = (v) => v && typeof v === "object" && !Array.isArray(v) ? v : void 0;
var brut = (v) => typeof v === "string" && v.length <= 400 ? v.trim() : "";
function lireCible(v, niveau = 0) {
  const o = objet(v);
  if (!o)
    return void 0;
  const c = {};
  if (brut(o.css))
    c.css = brut(o.css);
  if (brut(o.section))
    c.section = brut(o.section);
  if (brut(o.texte))
    c.texte = brut(o.texte);
  const n = Math.round(Number(o.remonter));
  if (c.texte && Number.isFinite(n) && n > 0)
    c.remonter = Math.min(n, 8);
  if (niveau < 3) {
    const sinon = lireCible(o.sinon, niveau + 1);
    if (sinon)
      c.sinon = sinon;
  }
  return c.css || c.section || c.texte || c.sinon ? c : void 0;
}

// visite-format/dist/carte-ecrite.js
var PROFILS_MAX = 24;
var ENTREES_MAX = 80;
var ECRANS_ECRITS_MAX = 400;
var MAX_STARTING_SCREENS = 3;
var net = (s, n) => typeof s === "string" ? s.replace(/[\u0000-\u001f⁣]+/g, " ").replace(/\s+/g, " ").trim().slice(0, n) : "";
var objet2 = (v) => v && typeof v === "object" && !Array.isArray(v) ? v : {};
var tableau = (v) => Array.isArray(v) ? v : [];
var chemin = (v, n = 200) => typeof v === "string" && /^\/(?![/\\])/.test(v.trim()) ? v.trim().slice(0, n) : "";
var jour = (v) => typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : "";
var fichier = (v) => {
  const f = net(v, 240).replace(/\\/g, "/");
  return f && !/^([a-z]:|\/)/i.test(f) && !f.split("/").includes("..") ? f : "";
};
var identifiant = (s) => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 60);
function lireCarteEcrite(v) {
  const o = objet2(v);
  const avertissements = [];
  const profils = [];
  for (const x of tableau(o.profils).slice(0, PROFILS_MAX)) {
    const p = objet2(x);
    const id = net(p.id, 40);
    if (!id || profils.some((q) => q.id === id)) {
      avertissements.push(`profil écarté : ${id ? `« ${id} » est déclaré deux fois` : "sans identifiant"}`);
      continue;
    }
    const accueil = chemin(p.accueil);
    profils.push({ id, nom: net(p.nom, 80) || id, role: net(p.role, 200), ...accueil ? { accueil } : {} });
  }
  const connus = new Set(profils.map((p) => p.id));
  const ecrans = [];
  const ids = /* @__PURE__ */ new Set();
  const entries = [];
  for (const x of tableau(o.ecrans).slice(0, ECRANS_ECRITS_MAX)) {
    const e = objet2(x);
    const route = chemin(e.route, 160);
    if (!route) {
      avertissements.push(`écran écarté : sa route n'est pas un chemin de l'application (${net(e.route, 60) || "absente"})`);
      continue;
    }
    let id = net(e.id, 60) || identifiant(route) || "accueil";
    while (ids.has(id))
      id = `${id}-2`;
    ids.add(id);
    const de = tableau(e.profils).map((p) => net(p, 40)).filter((p) => connus.has(p));
    if (!de.length)
      avertissements.push(`écran ${route} : aucun profil connu ne l'ouvre`);
    const exemple = chemin(e.exemple);
    const arrive = net(e.arrive, 200);
    const maj = jour(e.maj);
    const fonctions = [];
    for (const f of tableau(e.fonctions).slice(0, 16)) {
      const quoi = net(typeof f === "string" ? f : objet2(f).quoi, 160);
      const ou = net(objet2(f).ou, 200);
      if (quoi)
        fonctions.push({ quoi, ...ou ? { ou } : {} });
    }
    ecrans.push({
      id,
      route,
      ...exemple && exemple !== route ? { exemple } : {},
      titre: net(e.titre, 120),
      sert: net(e.sert, 320),
      profils: [...new Set(de)],
      ...arrive ? { arrive } : {},
      fonctions,
      code: [...new Set(tableau(e.code).map(fichier).filter(Boolean))].slice(0, 8),
      ...maj ? { maj } : {}
    });
    if (e.depuis !== void 0 && e.depuis !== null)
      entries.push({ screen: ecrans.at(-1), declared: e.depuis });
  }
  for (const { screen, declared } of entries) {
    const d = objet2(declared);
    const from = net(d.ecran, 60);
    const cible = lireCible(d.cible);
    if (!ids.has(from))
      avertissements.push(`écran ${screen.route} : \`depuis\` écarté, ${from ? `l'écran de départ « ${from} » n'est pas sur la carte` : "sans écran de départ"}`);
    else if (!cible)
      avertissements.push(`écran ${screen.route} : \`depuis\` écarté, sa cible est illisible`);
    else
      screen.depuis = { ecran: from, cible };
  }
  const menus = [];
  for (const x of tableau(o.menus).slice(0, PROFILS_MAX)) {
    const m = objet2(x);
    const profil = net(m.profil, 40);
    if (!connus.has(profil) || menus.some((q) => q.profil === profil)) {
      avertissements.push(`menu écarté : ${profil ? `le profil « ${profil} » est inconnu ou a déjà son menu` : "sans profil"}`);
      continue;
    }
    const entrees = [];
    for (const y of tableau(m.entrees).slice(0, ENTREES_MAX)) {
      const en = objet2(y);
      const libelle = net(en.libelle, 80);
      const route = chemin(en.route);
      const groupe = net(en.groupe, 60);
      if (libelle && route)
        entrees.push({ libelle, route, ...groupe ? { groupe } : {} });
    }
    menus.push({ profil, entrees });
  }
  if (!profils.length || !ecrans.length)
    return { carte: null, avertissements: [...avertissements, "carte illisible : il lui faut au moins un profil et un écran"] };
  const base = net(o.base, 60);
  return {
    carte: {
      version: 1,
      projet: net(o.projet, 120),
      maj: jour(o.maj),
      ...base ? { base } : {},
      dossiers: [...new Set(tableau(o.dossiers).map((d) => net(d, 120)).filter(Boolean))].slice(0, 200),
      profils,
      menus,
      ecrans
    },
    avertissements
  };
}
var segments = (route) => (route.split("#")[0].split("?")[0] ?? "/").split("/").filter(Boolean);
function memeForme(forme, route) {
  const a = segments(forme);
  const b = segments(route);
  return a.length === b.length && a.every((s, i) => s.startsWith(":") || s === b[i]);
}
function ecranDeLaRoute(carte, route, profil) {
  const pour = (e) => !profil || !e.profils.length || e.profils.includes(profil);
  const candidats = carte.ecrans.filter(pour);
  const sansRecherche = route.split("#")[0].split("?")[0];
  return candidats.find((e) => e.route === route || e.exemple === route) ?? candidats.find((e) => e.route === sansRecherche || e.exemple === sansRecherche) ?? candidats.find((e) => memeForme(e.route, sansRecherche));
}
function routeAOuvrir(e) {
  return e.exemple ?? (/\/:/.test(e.route) ? void 0 : e.route);
}
function leadsTo(reached, wanted) {
  const query = (r) => r.split("#")[0].split("?")[1] ?? "";
  return segments(reached).join("/") === segments(wanted).join("/") && (!query(wanted) || query(wanted) === query(reached));
}
function startingScreens(carte, screen, stop) {
  const screens = [];
  let at = screen;
  while (at.depuis && !stop(at)) {
    const from = carte.ecrans.find((e) => e.id === at.depuis.ecran);
    if (!from)
      return { screens, broken: "unknown" };
    if (from === screen || screens.includes(from))
      return { screens, broken: "loop" };
    if (screens.length >= MAX_STARTING_SCREENS)
      return { screens, broken: "long" };
    screens.push(from);
    at = from;
  }
  return { screens };
}
function pathToRoute(carte, route, profil) {
  const menu = carte.menus.find((m) => m.profil === profil)?.entrees ?? [];
  const menuStep = (wanted) => {
    const en = menu.find((x) => x.route === wanted) ?? menu.find((x) => leadsTo(x.route, wanted));
    return en && { route: en.route, menu: { libelle: en.libelle, ...en.groupe ? { groupe: en.groupe } : {} } };
  };
  const direct = menuStep(route);
  if (direct)
    return [direct];
  const screen = ecranDeLaRoute(carte, route, profil);
  const opened = screen && routeAOuvrir(screen);
  if (!screen?.depuis || !opened || !leadsTo(opened, route))
    return [];
  const inMenu = (e) => {
    const r = routeAOuvrir(e);
    return e !== screen && !!r && !!menuStep(r);
  };
  const { screens, broken } = startingScreens(carte, screen, inMenu);
  if (broken || screens.some((e) => !routeAOuvrir(e) || e.profils.length > 0 && !e.profils.includes(profil)))
    return [];
  const chain = [screen, ...screens].reverse();
  const first = menuStep(routeAOuvrir(chain[0]));
  const steps = first ? [first] : [];
  for (let i = 1; i < chain.length; i++)
    steps.push({ route: routeAOuvrir(chain[i]), depuis: routeAOuvrir(chain[i - 1]), cible: chain[i].depuis.cible });
  return steps;
}
function controlerCarteEcrite(carte) {
  const erreurs = [];
  const avertissements = [];
  if (!carte.maj)
    erreurs.push("`maj` manque : le jour de la dernière mise à jour (AAAA-MM-JJ)");
  if (!carte.dossiers.length)
    avertissements.push("`dossiers` est vide : la carte ne dit pas quel dossier de revue l'a écrite");
  for (const p of carte.profils) {
    if (!p.role)
      avertissements.push(`profil ${p.id} : pas de rôle dit`);
    if (!carte.menus.some((m) => m.profil === p.id && m.entrees.length))
      avertissements.push(`profil ${p.id} : pas de menu (l'agent ne pourra pas en faire le tour)`);
  }
  for (const m of carte.menus) {
    for (const en of m.entrees) {
      if (!ecranDeLaRoute(carte, en.route, m.profil))
        erreurs.push(`menu de ${m.profil} : « ${en.libelle} » mène à ${en.route}, qu'aucun écran de la carte ne décrit pour ce profil`);
    }
  }
  for (const e of carte.ecrans) {
    if (!e.titre)
      erreurs.push(`écran ${e.route} : pas de titre`);
    if (!e.sert)
      erreurs.push(`écran ${e.route} : \`sert\` manque (ce à quoi il sert, en une phrase)`);
    if (!e.profils.length)
      erreurs.push(`écran ${e.route} : aucun profil`);
    if (/\/:/.test(e.route) && !e.exemple)
      avertissements.push(`écran ${e.route} : pas d'\`exemple\`, l'agent ne saura pas l'ouvrir directement`);
    if (!e.code.length)
      avertissements.push(`écran ${e.route} : \`code\` est vide (de quel fichier vient-il ?)`);
    if (!e.fonctions.length)
      avertissements.push(`écran ${e.route} : aucune fonction dite`);
    if (/\b[A-Z]{1,4}-?\d{1,4}\b/.test(`${e.sert} ${e.fonctions.map((f) => f.quoi).join(" ")}`))
      avertissements.push(`écran ${e.route} : un code semble dit tel quel dans \`sert\` ou une fonction (dis ce que c'est)`);
    const auMenu = carte.menus.some((m) => m.entrees.some((en) => ecranDeLaRoute(carte, en.route, m.profil) === e));
    if (e.depuis) {
      const { screens, broken } = startingScreens(carte, e, () => false);
      const from = carte.ecrans.find((x) => x.id === e.depuis.ecran);
      if (broken === "unknown")
        erreurs.push(`écran ${e.route} : \`depuis\` passe par un écran que la carte ne décrit pas`);
      if (broken === "loop")
        erreurs.push(`écran ${e.route} : \`depuis\` tourne en boucle (${[e, ...screens].map((x) => x.id).join(" ← ")})`);
      if (broken === "long")
        erreurs.push(`écran ${e.route} : \`depuis\` enchaîne plus de ${MAX_STARTING_SCREENS} écrans de départ`);
      for (const x of [e, ...from ? [from] : []])
        if (!routeAOuvrir(x))
          erreurs.push(`écran ${e.route} : \`depuis\` ne peut pas se jouer, l'écran ${x.route} n'a pas d'\`exemple\``);
      const missing = from ? e.profils.filter((p) => from.profils.length > 0 && !from.profils.includes(p)) : [];
      if (missing.length)
        erreurs.push(`écran ${e.route} : \`depuis\` part de ${from.route}, que ${missing.length > 1 ? "les profils" : "le profil"} ${missing.join(", ")} n'ouvre${missing.length > 1 ? "nt" : ""} pas`);
      const opened = routeAOuvrir(e);
      for (const p of opened ? e.profils : []) {
        const first = pathToRoute(carte, opened, p)[0];
        if (first && "depuis" in first)
          avertissements.push(`écran ${e.route} : \`depuis\` part de ${first.depuis}, qui n'est pas au menu du profil ${p} (le curseur n'y va que par un lien visible)`);
      }
    }
    if (!auMenu && !e.arrive && !e.depuis)
      avertissements.push(`écran ${e.route} : ni au menu ni \`arrive\` (comment y arrive-t-on ?)`);
  }
  return { erreurs, avertissements };
}

// visite-format/dist/carnet.js
var PAS_UN_MOT = new Set("c est ca cela ce cet cette il elle on ils elles quoi qui que ou ici la le les un une des du de et mais donc alors ensuite ok oui non voila dis moi fait faire".split(" "));

// visite-format/dist/joueur.js
var TEMPS_DE_LA_PROMENADE = Object.freeze({
  /** La lecture de l'écran par la page : une page qui tarde ne retient pas la question. */
  ecran: 900,
  /** Un `agir` joué dans la page : au-delà, la page est tenue pour muette. */
  geste: 15e3,
  /** Un `aller` (ou l'ouverture d'un écran de parcours) : la page se charge, sous un autre profil peut-être. */
  aller: 1e4,
  /** L'agent n'agit pas plus vite qu'il ne parle : avant de rendre un geste, sa phrase finit de se dire, mais pas plus longtemps que ça. */
  voix: 6e3,
  /** Une modification annoncée finit de se dire avant d'être faite : `voix` plus ceci. */
  annonce: 2e3,
  /** La phrase d'un écran de parcours finit de se dire avant l'écran suivant, mais pas plus longtemps que ça. */
  voixEtape: 14e3,
  /** Entre deux écrans d'un parcours, une fois la phrase dite : le temps de poser le regard. */
  apresVoix: 500
});
export {
  controlerCarteEcrite,
  lireCarteEcrite,
  pathToRoute,
  routeAOuvrir
};
