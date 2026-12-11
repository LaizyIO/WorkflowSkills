# The `dossier.json` format (version 1)

The contract between this skill and Slipstream. Slipstream reads it with `packages/visite-format` (`lireDossier`): what is optional and malformed is dropped with a warning, what prevents the visit from playing refuses the whole dossier with the full list of what is missing. Field names are French, as in the rest of the Slipstream formats.

```jsonc
{
  "version": 1,
  "projet": "iReseau · NOVA",                       // required: the project's name, as displayed
  "lot": "Maquette mise à jour après le point du 18 novembre",   // what the batch is, one line
  "titre": "Ce que Claude a changé dans la maquette depuis le 18 novembre",  // headline of the visit's home
  "origine": "réunion du 18/11",                    // where the cited decisions come from
  "echeance": "Présentation au client jeudi 26/11, 10h",          // what is pressing
  "rendezVous": "le 26/11",                         // next client meeting, used as "À demander au client le 26/11"

  "lancement": {                                    // required: one of the two
    "serveur": "nova-maquette",                     // name of an entry of <project>/.claude/launch.json
    "adresse": "http://localhost:5173",             // or an address already served (http or https)
    "largeur": 1240                                 // layout width in CSS px; below it the page is scaled down
  },

  "reference": {                                    // optional: the state before the batch, for before / after
    "commit": "870e859",                            // the commit before the batch, as git names it
    "libelle": "Avant le 18/11",                    // its name on the comparison handle ("Avant" by default)
    "serveur": "nova-avant",                        // name of an entry of <project>/.claude/launch.json that serves it
    "adresse": "http://localhost:5183"              // or an address where it is already served (wins over `serveur`)
  },
  // Without `reference`, stops that carry an `avant` are not compared (the reader says so in a warning).

  "connexion": { "type": "stockage", "zone": "session", "cle": "nova-profile" },
  // A review of the client's real application has NO `connexion` and no `valeur` / `compte` on its
  // profiles: the person is logged in under their own account (see revue-application.md).
  // How the page switches profile: the profile's `valeur` is written under `cle` in sessionStorage
  // ("session") or localStorage ("local"), then the page is reloaded.
  //
  // An app with a real login uses a recipe instead. Slipstream itself plays it (the password never
  // enters the visited page), then the page stores what `ranger` says and reloads:
  //   "connexion": {
  //     "type": "recette",
  //     "etapes": [
  //       { "type": "appeler", "methode": "POST", "adresse": "{api}/api/compte/login",
  //         "corps": { "email": "{compte}", "password": "{secret}" } },
  //       { "type": "ranger", "zone": "session", "cle": "app.session",
  //         "valeur": { "jeton": "{reponse.accessToken}", "expire": "{echeance:reponse.expiresIn}" } }
  //     ],
  //     "environnements": [
  //       { "origine": "http://localhost:5190", "variables": { "api": "http://localhost:5081" },
  //         "secret": { "type": "fichier", "chemin": "src/backend/comptes-dev.local" } },
  //       { "origine": "https://essai.example.org", "variables": { "api": "" },
  //         "secret": { "type": "coffre-azure", "coffre": "kv-name", "noms": { "admin": "secret-name" } } }
  //     ]
  //   }
  // Steps: `appeler` (GET, POST or PUT; optional `entetes`, JSON `corps`) and `ranger` (an object is
  // stored as JSON). Placeholders: {compte} (the profile's test account), {secret} (its password:
  // only in the headers or body of a call, never in an address or in a stored value),
  // {reponse.a.b} (a field of the last call's response), {echeance:reponse.a} (now + that many
  // seconds, in milliseconds), and the environment's `variables`. A text made of one placeholder
  // keeps the value's type. A call may only target the host of the visited page.
  // `environnements`: the one whose `origine` is the visited page's origin applies. `secret` says
  // where the password is read at visit time: "fichier" (a file of the project, kept out of git,
  // lines `account=password`, a path inside the project) or "coffre-azure" (one secret per profile
  // id, read with `az`). The dossier never contains a password.

  "profils": [                                      // required: every demo account, used by a stop or not
    { "id": "club", "initiales": "CM", "nom": "Claire Martin", "role": "Présidente de club", "valeur": "club", "accueil": "/accueil" }
    // `valeur` defaults to `id`. `id`: letters, digits, dashes.
    // List every demo account of the application (its account switcher, its seed of test users), at
    // least every role of the map, even when no stop uses it: the agent and the guided tour only switch
    // to a profile of the dossier. `accueil`: the route where this account lands; a profile no stop
    // uses is opened there, and the verification logs in under it there.
    // With a recipe: "compte": "admin@etude.test", the name of the profile's test account.
    // On an application with a database, the data set this profile sees, when stops depend on it:
    //   "jeu": { "nom": "Étude du banc liaison",
    //            "contenu": "25 mails en attente de validation, dont 12 liés à un mail plus ancien",
    //            "refaire": "python src/backend/tests-liaison.py, l'API lancée avec l'IA" }
    // `nom` as the application or the project names it; `contenu`: what it must hold for the stops to
    // play; `refaire`: how the project rebuilds it (a command or a sentence). When a target of this
    // profile is missing, the reader and the verification say that the data may have changed.
    // "fictives": true inside `jeu` says this data is made up and nothing real depends on it (a
    // mockup's in-memory data, a sandbox study). Write it only when it is true: on a local address,
    // it lets the review agent record a change it has announced while demonstrating a feature.
    // Without it, the agent only looks. Sending and deleting stay forbidden either way.
  ],

  "origines": {
    // What each cited reference means, so the reader never shows a bare code. One entry per code
    // used in `sources[].ref`, `exigences`, `ouvert.ref` and the `sources` of answers and schemas.
    "EXF-05": { "nature": "exigence",                // exigence | question | decision | reunion
                "intitule": "Contrôles à la validation des adhésions",
                "vientDe": "cahier des charges, partie 3.3, puis réunion du 18 novembre",
                "detail": "Bloquants : affiliation payée, SIRET. Les deux dirigeants licenciés ne bloquent plus." },
    "Q19":    { "nature": "question", "intitule": "Quelles fonctions comptent comme dirigeant ?",
                "vientDe": "notre analyse du cahier des charges", "detail": "Président, trésorier, secrétaire, tout le comité directeur ?" },
    "D5":     { "nature": "decision", "intitule": "", "vientDe": "réunion du 18 novembre" },
    // `intitule` may be empty for a decision or something said in a meeting: the quotation says it.
    // For `decision` and `reunion`, `vientDe` is exactly "réunion du <date>": the reader strips
    // "réunion du" and appends the time ("Décidé en réunion · 18 novembre, 10:42"). Who attended,
    // which report the number comes from: in `detail`.
    "CR":     { "nature": "reunion", "intitule": "", "vientDe": "réunion du 18 novembre" },
    // One `reunion` entry serves for everything said in the meeting that the report did not number as
    // a decision; the time goes on the source that cites it ("heure", or "CR · 11:15" in an answer).
    // A recording offset ("at minute 9") is not a time of day: write it in the source's text.

    // A development batch has other sources. `intitule`, `vientDe` and `detail` are all expected:
    "ADR-007":      { "nature": "choix",     // a decision of the team, written down (decision note, journal)
                      "intitule": "Conseiller l'ordre des mails d'une même affaire, ne jamais bloquer",
                      "vientDe": "note de décision technique de l'équipe, écrite le 19 novembre 2026",
                      "detail": "Encore « en relecture » : personne ne l'a approuvée, le client ne l'a pas vue." },
    "T-42":         { "nature": "ticket",    // what someone asked, with author and date in `vientDe`
                      "intitule": "…", "vientDe": "ticket ouvert par … le …", "detail": "…" },
    "COMMIT-LIEN":  { "nature": "commit",    // what was done, and when; never proof that it was asked
                      "intitule": "Confier à l'assistant le lien entre les mails",
                      "vientDe": "modification du code du 20 novembre 2026 à 09:37", "detail": "…" },
    "TEST-LIAISON": { "nature": "test",      // what is verified, and on which data
                      "intitule": "Banc de 25 mails : 12 à 13 liens justes sur 13, aucun à tort",
                      "vientDe": "banc mesuré par l'équipe le 20 novembre 2026", "detail": "…" }
    // The reader says "Décidé par l'équipe · <intitule>", "Ticket · …", "Fait dans le code · …",
    // "Vérifié par un test · …". Codes are capitals, digits and dashes, 24 characters at most; a
    // commit is cited by a name you give it, not by its hash.
  },
  // Codes come from ONE numbering per kind: when two reports of the same meeting number its decisions
  // differently, pick one report, use its numbers everywhere and name it in `vientDe`.
  // The reader says "Décidé en réunion · 18 novembre, 10:42", "Demandé · <intitule>", "À demander au
  // client · <intitule>", and keeps the code in small print. A reference written in plain words
  // ("Script de la vidéo") needs no entry.

  "lexique": [
    // The trade and project notions the stops use, explained to someone who discovers them.
    { "terme": "CODEP", "explication": "Le comité départemental : l'échelon de la fédération dans un département…",
      "vientDe": "cahier des charges et réunion du 18 novembre" },
    { "terme": "SIRET", "explication": "Le numéro officiel à quatorze chiffres qui identifie un établissement en France, ici le club.",
      "vientDe": "général, et cahier des charges" }
    // `vientDe` starting with "général": the explanation is not drawn from the project's documents;
    // the reader says so. The reader lists, on each stop, the notions its texts use ("Les mots à
    // connaître ici") and answers "C'est quoi un CODEP ?" from this list.
  ],

  "vocabulaire": ["NOVA", "Keycloak", "Vie des clubs", "CODEP"],
  // Proper nouns and acronyms of the project, given to speech-to-text when a question is spoken.

  "chapitres": [ { "id": "c1", "titre": "Plus de saisons" } ],   // required: at least one

  "arrets": [                                       // required: at least one; played in chapter order
    {
      "id": "nerenouvelle",                         // unique; letters, digits, dashes
      "chapitre": "c2",                             // an id of `chapitres`
      "nature": "nouveau",                          // "nouveau" | "modifie" | "retire"
      "titre": "« Ne renouvellera pas », avec un motif",
      "lieu": {
        "profil": "club",                           // an id of `profils`
        "route": "/licencies?vue=a-renouveler",     // path, with its query when it matters
        "cible": { "css": "[role=region][aria-label=\"Actions sur la sélection\"]", "sinon": { "css": "tbody" } },
        "preparation": [
          { "type": "cocher", "cible": { "css": "tbody input[type=checkbox]" }, "rangs": [2, 3],
            "saufSi": { "css": "[role=region][aria-label=\"Actions sur la sélection\"]" } }
        ]
      },
      "avant": { "route": "/renouvellement", "cible": { "css": "table" } },
      // Optional: where the same thing was before the batch (route, target, `profil` if it differs),
      // for the before / after view. The old route and target are often not today's.
      // Played only when the dossier has a `reference`.
      "texte": "Tu coches des personnes : une barre d'actions apparaît en bas. …",   // two or three sentences
      "temps": [ { "des": "une barre d'actions", "cible": { "css": "[role=toolbar]" } } ],
      // Optional: when the text speaks of several elements of the screen, where the spotlight leaves
      // `lieu.cible` for another element. `des`: the first words of the passage, copied from `texte`
      // word for word; `cible`: a target like any other. In the order of the text, six at most.
      // The spotlight moves when the voice reaches the passage (or at reading pace without voice).
      "sources": [ { "ref": "D9", "heure": "10:57", "texte": "La liste des licenciés reçoit un statut…" } ],
      "exigences": ["EXF-29"],
      "alerte": { "titre": "Pas décidé en réunion", "texte": "Le compte rendu la laisse en question ouverte…" },
      "ouvert": { "ref": "Q19", "texte": "Quelles fonctions comptent comme dirigeant ?" },
      "simule": "J'ai coché deux lignes pour faire apparaître la barre.",
      "questions": [
        { "question": "Que devient la personne ensuite ?", "reponse": "Elle quitte la vue « À renouveler »…",
          "sources": ["EXF-29"], "schema": "paiement" }      // `schema`: a key of `schemas`, optional
      ]
    }
  ],

  "ecrans": [
    { "profil": "club", "route": "/panier", "quoi": "Panier : lignes, contrôles, montant" },
    { "profil": "visiteur", "route": "/desinscription", "quoi": "Désinscription des e-mails", "acces": "adresse" }
  ],
  // "acces": "adresse" (optional): nothing in the application opens this screen, it is reached only by
  // its address (mail template, error page, link received by mail). Absent: an ordinary screen. Any
  // other value is read as ordinary, with a warning. Never on a detail screen reached by a click.
  // Every screen of the app, changed or not, for the agent of the review.

  "corrections": [
    // What you did with the notes the person sent you from a previous review. Optional: only when the
    // batch answers such a message (each note arrives as "[note 3f9a1c2e]").
    { "note": "3f9a1c2e",                           // the id between brackets, exactly
      "etat": "corrigee",                           // "corrigee" | "laissee"
      "fait": "Le bouton de l'accueil dit maintenant « Commander les licences ».",
      // one or two sentences, no code: what changed on the page, or why you did not do it
      "arret": "accueil" },                         // optional: the stop of THIS dossier that shows it
    { "note": "aa11bb22", "etat": "laissee",
      "fait": "Je ne l'ai pas faite : la réunion du 18 novembre a retiré la notion de saison." }
  ],
  // Slipstream brings the person back to each "corrigee" note, at the place where it was taken, with the
  // screenshot taken then and today's page; they validate or reopen. A "laissee" note is shown with
  // your reason; they keep it or drop it. A note is never closed by this field alone.

  "schemas": {
    "paiement": {
      "forme": "flux",                              // the only form in version 1
      "titre": "De l'affiliation commandée aux licences validables",
      "sources": ["D10 · 11:06", "Q26"],
      "acteurs": [ { "qui": "Le club", "quoi": "Panier d'affiliation" }, { "qui": "Le comptable", "quoi": "Fichier de prélèvement" } ],
      "temps": [ { "acteur": 0, "phrase": "Le club renouvelle son affiliation…", "etat": "commandé" } ]
      // `acteur`: rank of the actor reached (0 = first). One sentence per beat. 2 to 6 actors, up to 10 beats.
    }
  }
}
```

## Target (`cible`)

Lookup order, the first that finds an element wins:

| Key | Finds |
|---|---|
| `css` | the first element matching the selector |
| `section` | the `<section>` whose first heading (`h1`–`h4`) contains this text |
| `texte` (+ `remonter`) | the element whose own text node contains this text, climbed `remonter` parents up (0 to 8) |
| `sinon` | another target, tried when none of the above found anything (three levels at most) |

## Preparation gesture (`preparation[]`)

| `type` | Does | Fields |
|---|---|---|
| `cliquer` | clicks | `cible`, `rangs`, `saufSi` |
| `cocher` | clicks only boxes that are not checked yet | `cible`, `rangs`, `saufSi` |
| `remplir` | types `valeur` into a field | `cible`, `valeur`, `rangs`, `saufSi` |
| `attendre` | waits for `cible` to appear, or `ms` milliseconds (3 000 at most) | `cible` or `ms` |

`cible` with `css` designates **all** matching elements; `rangs` picks among them (0 = first; default: the first only). `saufSi`: the gesture is skipped when this target already exists.

Gestures run after the page has settled (no DOM change for 180 ms) on the stop's route.

## From one stop to the next

The reader (Slipstream's review mode, and the player of Laizy Revue) plays the stops **one after the other on the same page**. A stop does not start from a fresh page: it starts from what the previous stop left. When the person goes to another stop, the reader:

1. **Profile.** Under another profile, reloads the page under it. Nothing else reloads the page.
2. **Route.** When the current address is not the stop's route (same path, and every search parameter of the route present with the same value), goes to the route through the application's router (no reload; a site without a router is loaded). This holds even when the previous stop's preparation clicked a link that left the route. Coming back to the **same** stop keeps the page as it is.
3. **Windows.** A window is `[role=dialog]`, `[role=alertdialog]`, `dialog[open]` or `[aria-modal=true]`. Closes the windows the previous stop's preparation opened, except one that holds the new stop's target. Then, if the target is already there, closes every window that does not hold it; if the stop has a preparation and the target is not there yet, closes every window before the gestures. Closing is Escape, then the window's "Fermer" / "Close" button.
4. Plays the preparation, `saufSi` included, on that page.

What this asks of the dossier:

- **A target inside a window, a menu or a panel names that window**, never `[role=dialog]` alone: `[role=dialog]:has(canvas)`, `[role=dialog][aria-label="Clôturer l'émargement"]`, or `section` / `texte` on its title. Two stops whose targets read the same are taken for the same place: the window of the first stays open for the second.
- **A `saufSi` describes the exact state wanted**, never a state another stop can leave: `[role=dialog]` alone is satisfied by any open window, and the gesture that should open the right one is skipped.
- Do not add a gesture to close a window or to come back to the route: the reader does it. A stop whose preparation leaves the route (a link to a detail page) is fine; the next stop on that route is brought back to it.

The verification plays the dossier twice: each stop on a fresh page, then every stop in order on one page, as the reader does (SKILL.md, step 7).

## The state before the batch (`reference`)

The before / after view opens the application **as it was at the reference commit** next to today's page, on the stop's `avant` route, under the stop's profile (same `connexion` as today), and outlines the `avant` target. Slipstream does not build anything itself: it starts the `launch.json` entry named by `reference.serveur` the first time a stop is compared, waits for its port to answer (90 s at most), and stops it with the visit.

`scripts/servir-avant.mjs` is that entry for a web application built with a bundler:

```json
{
  "name": "nova-avant",
  "runtimeExecutable": "node",
  "runtimeArgs": [".revue/servir-avant.mjs", "--commit", "870e859", "--dossier", "maquette", "--port", "5183"],
  "port": 5183
}
```

The entry runs from the project's folder, so the script is given by a path inside the project: copy `scripts/servir-avant.mjs` of this skill to `<project>/.revue/servir-avant.mjs` and commit it with the dossiers. A path into the skill's own folder would only work on the machine that wrote the dossier.

Once per commit it extracts the sources of the commit (`git archive`) into a cache on the machine, outside the repository (`~/.cache/revue-avant/<project>/<commit>`), reuses the project's `node_modules` when `package.json` and the lock file have not changed since and they can be read through a link (otherwise installs), builds (`vite build` by default, or `--construire "<command>"`), then serves the build on `127.0.0.1` with every unknown route answering `index.html`. `--dossier` is the sub-folder of the repository that holds the application (default: the root), `--sortie` the build output (default `dist`). The first comparison waits for that build (20 to 50 s on the NOVA mockup); the next ones start in a second.

An application that cannot be built this way (a backend, a database) gives an `adresse` instead: an environment where the previous version still runs. Failing that, leave `reference` and every `avant` out and tell the previous state in the stops' texts: see the skill, step 6. With a `recette` connection the window of the old state is not logged in (Slipstream does not replay the recipe there), so an `avant` only makes sense for a screen visible without a session.

## An application made of several processes

`lancement.serveur` names one `launch.json` entry, and Slipstream waits for one port. For an API and its site, that entry runs `scripts/lancer-ensemble.mjs`, copied to `<project>/.revue/`:

```json
{ "name": "clerc-revue", "runtimeExecutable": "node",
  "runtimeArgs": [".revue/lancer-ensemble.mjs", ".revue/lancement.json"], "port": 5190 }
```

`<project>/.revue/lancement.json` lists the processes in start order; each waits for the port of the one before, so the entry's port (the last one) opens when everything is ready:

```json
{ "processus": [
    { "nom": "api", "commande": ".tools/dotnet/dotnet.exe",
      "args": ["run", "--project", "src/backend/Clerc.Api", "--", "--urls", "http://localhost:5081", "--Messagerie:IntervalleSecondes", "0"],
      "port": 5081, "attente": 240 },
    { "nom": "site", "commande": "npm", "args": ["run", "dev", "--prefix", "src/web"],
      "env": { "VITE_API_URL": "http://localhost:5081" }, "port": 5190 } ] }
```

`commande` (a path inside the project, or a program of the machine), `args`, `env` (never a secret: the file is committed), `dossier` (where to run it, default the project's root), `port`, `attente` (seconds, 90 by default). Slipstream itself waits 90 seconds for the entry's port: an API that compiles at its first start should be started once by hand before the first review. A port that already answers is not restarted. Everything stops with the script.

`verifier-dossier.mjs` checks the `avant` places on this state when it answers (start the entry first, or pass `--avant <address>`), and refuses a dossier whose `reference.serveur` is not an entry of `launch.json`.

## The project map (`.revue/carte.json`)

One file per project, next to the dossiers, committed with them. Read by Slipstream (`packages/visite-format`, `carte-ecrite.ts`) and given to the agent of the review from the first question; what the agent discovers by walking the application is kept on the person's machine and completes it. A field that is not listed here is ignored; a malformed entry is dropped, never fatal.

```json
{
  "version": 1,
  "projet": "iReseau · NOVA",
  "maj": "2026-11-21",
  "base": "3f9a1c2",
  "dossiers": ["2026-11-18-maquette-apres-point", "2026-11-20-maquette-apres-point-skill"],
  "profils": [
    { "id": "club", "nom": "Club de Lyon", "role": "gère ses licenciés et paie ses licences", "accueil": "/" }
  ],
  "menus": [
    { "profil": "club", "entrees": [
      { "libelle": "Licenciés", "route": "/licencies" },
      { "libelle": "Panier", "route": "/panier", "groupe": "Commandes" }
    ] }
  ],
  "ecrans": [
    {
      "id": "licencies",
      "route": "/licencies",
      "titre": "Licenciés",
      "sert": "La liste des personnes du club, avec l'état de leur licence.",
      "profils": ["club"],
      "fonctions": [
        { "quoi": "renouveler des licences", "ou": "cocher des lignes puis « Ajouter au panier »" },
        { "quoi": "chercher une personne", "ou": "champ de recherche au-dessus de la liste" }
      ],
      "code": ["maquette/src/pages/Licencies.tsx"],
      "maj": "2026-11-21"
    },
    {
      "id": "personne",
      "route": "/licencies/:id",
      "exemple": "/licencies/1042",
      "titre": "Fiche d'une personne",
      "sert": "Tout ce que le club sait d'un licencié : son identité, ses licences, ses pièces.",
      "profils": ["club"],
      "arrive": "depuis la liste des licenciés, un clic sur une ligne",
      "depuis": {
        "ecran": "licencies",
        "cible": { "css": "table tbody tr:first-child", "sinon": { "texte": "Durand" } }
      },
      "fonctions": [{ "quoi": "modifier l'identité", "ou": "bouton « Modifier » en haut de la fiche" }],
      "code": ["maquette/src/pages/Personne.tsx"]
    }
  ]
}
```

| Field | Required | Meaning |
|---|---|---|
| `version` | yes | `1`. |
| `projet` | yes | The project's name, as in the dossiers. |
| `maj` | yes | Day of the last update, `YYYY-MM-DD`. |
| `base` | no | Commit of the project the map was last updated on: the next update diffs from it. |
| `dossiers` | no | Folder names of the dossiers that wrote or updated the map, oldest first. |
| `profils[]` | yes | `id` (the **same id** as in the dossiers: the dossier's `connexion` logs in under it), `nom`, `role` (what this role does in the application, a few words), `accueil` (the route where it lands). No account, no password. |
| `menus[]` | no | One per profile: `profil`, and `entrees[]` in the order of the page, each `libelle`, `route` and optional `groupe` (the menu's section). Every entry must lead to a screen of the map open to that profile. "A tour of the menus" follows this order exactly. |
| `ecrans[].id` | yes | Short and stable (`licencies`, `dossier`). |
| `ecrans[].route` | yes | Path of the application, identifiers written `:name` (`/dossiers/:id`). |
| `ecrans[].exemple` | when the route has an identifier | A real route of that shape on the test data. |
| `ecrans[].titre` | yes | The title the page shows. |
| `ecrans[].sert` | yes | What the screen is for, one sentence, for a newcomer. 320 characters at most. No bare code, no file name. |
| `ecrans[].profils` | yes | The profile ids that can open it. |
| `ecrans[].arrive` | when it is in no menu | How one gets there, completing "On y arrive …": "depuis la liste des dossiers, un clic sur une ligne". |
| `ecrans[].depuis` | when a click leads to it and it is in no menu | The playable path (visite-format 0.8.0): `ecran`, the `id` of the screen one starts from, and `cible`, what is clicked there. See below. |
| `ecrans[].fonctions[]` | no | What one does there: `quoi` ("fusionner deux dossiers") and `ou` (where to click: "menu « Plus d'actions », puis « Fusionner »"). A plain string is read as `quoi`. Sixteen at most. |
| `ecrans[].code[]` | no | Files of the project the screen comes from, relative to the project root, most specific first, eight at most. Must exist. Empty when unknown: never guessed. |
| `ecrans[].maj` | no | Day this screen was last looked at. |

A menu entry whose route carries a search part (`/licencies?vue=a-renouveler`) is matched to its screen without it. The map is a help to aim, not a boundary: the agent may open any route of the application, on the map or not.

### The playable path of a screen that is in no menu (`depuis`)

Laizy Revue leads to a screen with a cursor: a visible link to the route, else its menu entry, else this path; with none of them, the route opens at once, without the cursor.

- `ecran`: a screen of the map, open to every profile of this one, preferably in the menu. If it is not, it has its own `depuis`: three starting screens in a row at most, no loop.
- `cible`: a target like any other (`css`, `section`, `texte` + `remonter`, `sinon`). It must be visible and uncovered without any gesture before it; the click lands on what is drawn at its middle (46 px down at most on a tall block), a link inside a row included.
- One click opens the screen's `exemple`, or its route when it has no identifier. Another record of the same form is not covered by the path: the reader goes to the starting screen, then looks for a visible link to that record.
- When the reader drops a path (unknown starting screen, unreadable target), the rest of the screen stays. Loops, chains that are too long, a starting screen closed to a profile and a missing `exemple` are errors of the verification; a starting screen that is not in the profile's menu is a warning.
- Absent when no click leads to the screen. `arrive` stays in every case.

## Limits

Text lengths are capped by the reader (title 110, stop text 600, answer 900, source 400 characters): write short. 12 questions per stop at most, 8 sources.
