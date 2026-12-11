# A review of the client's real application

Since 9 December 2026, Laizy Revue can play a review on the client's real application, not only on a mockup the agency serves (SPEC-001 of Laizy Revue, §9; FEAT-012; API-Envois, « La revue d'application »). The client's agent then walks through screens that show **the client's data, under the client's own account**. Everything in this file follows from that.

## What changes, in one table

| | Mockup review | Application review |
|---|---|---|
| Where the stops play | the mockup, built and sent in the archive | the client's application, at the origin declared in the Laizy Revue back-office |
| Who is logged in | the dossier's `connexion` switches profile | the person, under their own account; the dossier has no `connexion`, or `connexion: { "type": "personne" }` |
| Profiles | personas, each with a connection value | **roles**; the agent never switches account; the stops of the other roles are listed apart |
| Targets | anything the page shows | only what the application writes itself (§9.1) |
| Survey and verification | on the mockup | **only** on an environment without real data: the project's sandbox, or the app run locally with test accounts |
| Server actions | none | `.revue/actions.json` classes every endpoint |
| Archive | dossier, map, mockup, project copy | dossier, map, project copy (server code included, after the relecture); manifest `application`, never `maquette` |

## Recognising an application review

`node <skill>/scripts/application.mjs <project>` prints what it found and what it rests on:

- the project declares it (`.revue/application.json`, `"revue": "application"`): settled;
- otherwise, clues: the Laizy Revue tags or loader in the site's HTML (`laizy-revue` meta, `revue.js`), a server entry (Program.cs, `server.ts`…) and no `maquette/` folder, dossiers with no `connexion` and no demo account on their profiles (the person logs in by themself). Clues are not a decision: **ask the person**, then write the declaration.

An application review is said once, in the declaration, not guessed again on every pass.

## The declaration

`.revue/application.json`, committed with the dossiers. It holds no secret.

```jsonc
{
  "version": 1,
  "revue": "application",
  "projet": "Greffe",
  "dossiers": ["2026-01-15-ecrans-reels"],          // the dossiers that are application reviews
  "origine": "https://greffe-essai.example.com",     // the origin the back-office must declare (reminded at publication)
  "environnements": [
    { "origine": "https://greffe-essai.example.com",
      "donnees": "reelles",                         // fictives | mixtes | reelles
      "note": "machine d'essai : une étude y travaille sur ses vraies données" },
    { "origine": "http://localhost:5190",
      "donnees": "fictives",
      "note": "l'application lancée en local, base de développement",
      "variables": { "api": "http://localhost:5081" },
      "secret": { "type": "fichier", "chemin": "src/backend/comptes-dev.local" },   // or { "type": "coffre-azure", … }, as in a recette
      "comptes": { "administrateur": "admin@exemple.test" } }                   // role → test account (a name, never a password)
  ],
  "essai": { "etapes": [ /* the login recipe, the same steps as a dossier's recette */ ] },
  "serveur": { "code": ["src/backend"] },          // where the server code is (actions.json, publication)
  "fixes": [                                        // stable data of an environment, declared on purpose
    { "chemins": ["tests/scenarios"], "ecrans": ["/cas-de-test"],
      "note": "les douze cas de test du bac à sable" } ]
}
```

- **`donnees`**: `reelles` means the address shows real data; nothing is surveyed or verified there, and the scripts refuse it. `mixtes` (a machine that hosts a sandbox next to real studies) is allowed only with the accounts declared on that environment itself. An address that is in no environment is refused too: declare it first.
- **A declaration that does not read stops everything.** A wrong value (`"réelles"` with an accent, a misspelt key), a missing field or a secret written in it: every script stops with its errors, before opening a page or logging in. A broken declaration never counts as "no application review".
- **The declaration does not go to the client.** It names the test accounts and where their secrets are: the publication script never lets it go (it is listed under « Jamais »).
- **`comptes`** maps a role to an account name, nothing else; `secret` says where to read the password, never the password. A password, token or key written anywhere in the declaration is an error.
- **Ask the person** where to survey and with which accounts when the declaration does not say. Never take a person's account, never guess a password, never create an account.
- **`essai`** is the recipe the scripts use to log in on a test environment. It is copied into a throwaway copy of the dossier for the survey and the verification; the dossier itself never carries it.
- **`fixes`**: a text that is a data value is refused as a target, except when it is part of data that stays the same on that environment (the sandbox's test cases). It then gives a warning that the stop will play only there.

## What a dossier must not depend on (§9.1)

The verification refuses, and explains each time with the neutral form:

| Refused | Why | Neutral form |
|---|---|---|
| A target given by a text that is a data value (a name, a file number, an amount) | another study has other data | a block title, a button, a label the application writes; `section` first |
| A route with an identifier (`/dossiers/2026-0012`) | the record does not exist elsewhere | the list, and a stop that invites to open an element; or a route pattern with `attendre` when the installed format reads it |
| A text that describes the screen's content ("ce dossier a trois relances") | the content changes | say what the screen does and how to read it |
| A `preparation` gesture that writes (`remplir`, a click on Valider, Envoyer, a red word of `actions.json` or a button its `libelles` tie to a write) | a review only reads | open, unfold, change tab; leave the gesture to the person |
| `connexion`, or a role with `valeur` / `compte` | the person is already logged in under their account | nothing: test accounts are in the declaration |

Warnings to read: `cocher` (a filter, or a saved setting?), a number, a date or an amount in a target or an answer that the code does not write, a fixed data of the environment.

"Written in the code" is checked against the project's sources (tests, fixtures, seeds and mocks excluded): a text the application writes is somewhere in its code; a text that is nowhere is data.

## Roles, not accounts

The dossier's `profils` are the roles of the project map. The agent cannot switch account: a stop is played only when the person's own role is the stop's. When the batch has stops for other roles, list them in `.revue/<dossier>/a-reprendre.md` (which role, which screen, why), so that they are played with someone of that role. The verification lists the roles of the map that have no stop.

## `.revue/actions.json`: what each endpoint does

Next to `carte.json`. It says, for every endpoint of the server, whether calling it only reads or what it changes, and which button sends it. Laizy Revue reads it with `lireActions` of `visite-format` 0.7.0 (`ActionsDeclarees`): it tells the confirmation card which request a button sends and what it does, and tells the network guard what may leave. The scripts' network guard uses it too during the survey and the verification.

```jsonc
{
  "version": 1,
  "projet": "Greffe",
  "maj": "2026-01-15",
  "base": "1a2b3c4",                     // the commit the classification was compared with
  "code": ["src/backend"],
  "rouge": [ { "famille": "engager", "mots": ["Délivrer"] } ],   // the project's red words, lengthening the seven families
  "actions": [
    { "methode": "GET", "chemin": "/api/actes", "code": "src/backend/Api/Program.cs:120",
      "classe": "lecture", "raison": "lit seulement" },
    { "methode": "POST", "chemin": "/api/dossiers/:ref/valider", "code": "…:131",
      "classe": "ecrit", "effet": "valide le dossier", "libelles": ["Valider le dossier"], "raison": "…" },
    { "methode": "POST", "chemin": "/api/actes/:id/annuler", "code": "…:140",
      "classe": "rouge", "famille": "detruire", "effet": "annule l'acte", "libelles": ["Annuler l'acte"], "raison": "…" },
    { "methode": "GET", "chemin": "/api/tiers/:id/export.csv", "classe": "rouge", "famille": "donnees",
      "effet": "fait sortir la fiche d'un tiers", "libelles": ["Exporter"], "raison": "…" },
    { "methode": "POST", "chemin": "/api/auth/refresh", "classe": "lecture",
      "raison": "rafraîchit le jeton : l'application l'envoie d'elle-même, sans geste" }
  ]
}
```

- **The form is the package's.** `methode`, `chemin` (a path from `/`, parameters written `:name`, as `cheminCorrespond` matches them; never `{id}`), `classe`, `effet`, `libelles` for each action; `rouge: [{ famille, mots }]` for the project's words. The skill's own fields (`code`, `raison`, `main`, `soupcon`, `famille` on an action, and `projet`, `maj`, `base`, `code` at the top) stay: the package ignores them without a warning. `--verifier` checks what `lireActions` would set aside (a missing method, a path that does not start with `/`, an unknown class, a `rouge` entry without `famille` or `mots`): an action set aside there is an action the card and the guard do not know.
- **The older form** (paths in `{id}`, `mots: [{ libelle, famille: n }]`, numbered families) is not read by Laizy Revue. `--verifier` fails while the file is in it; `--ecrire` converts it, classes kept (`{id}` → `:id`, numbers → ids, `mots` → `rouge`). The scripts of the skill read it converted meanwhile.
- **Classes**: `lecture` (reads only), `ecrit` (changes the client's data in an ordinary, reversible way), `sensible` (changes something that matters, or not sure), `rouge` (one of the seven families, or a family of the project's `rouge`; `famille` is required). **Anything unclassified is `sensible`**, and a doubt between two classes takes the higher one. A route is classified once it has its `raison`: `--verifier` fails while one has none, and the network guard stops every GET that is not classed `lecture`, a GET without `classe` included.
- **The seven red families** (`FAMILLES_ROUGES` of `visite-format`, the same for every project; a project lengthens them with `rouge`, never shortens them): `sortir` make something go out to someone (send, invite, share, publish); `engager` commit (sign, validate for good, submit to a third party); `argent` money; `detruire` destroy or not be able to go back; `comptes` accounts, rights and security; `donnees` make data go out (export, download, print in bulk); `fichier` bring a file in.
- **Acting in bulk is no longer red** (D25, 9 December 2026). A gesture that touches several records at once is a write that waits for the person on the confirmation card (`sensible` in the package's words). A project that wants it refused writes `{ "famille": "masse", "mots": [] }` in its `rouge`: the whole family then becomes red for that project. `--verifier` points such an entry out, since it refuses every bulk gesture, confirmed or not.
- **`libelles`: the buttons that send it.** For every action `ecrit`, `sensible` or `rouge` that a button of a screen of the review sends, the exact text of that button as the page shows it (case and accents included; the survey prints it on its `boutons :` line). It is how the package ties a step of the agent to the request: without it no button is tied to its request and the card announces nothing. The script cannot guess it from the code: read it on the screens, during the survey, on the sandbox. An action that no button of the review sends gets `"libelles": []`. `--verifier` warns for a classified action that writes and has no `libelles`.
- **`effet`**: what the action does, in French, in words for the person, as the card will say it: « valide le dossier », « envoie le courrier au débiteur ». Not a function name, not a route. `--verifier` warns for a classified action that writes without one.
- **What the application sends by itself** (a token refresh in `POST`, a heartbeat, telemetry, a « lu » mark when a page opens) is classed `lecture`, with its `raison` (« rafraîchit le jeton, envoyé sans geste »). Otherwise Laizy Revue's guard stops it during a confirmed gesture and offers it to the person as if she had asked for it. Find them during the survey: `releve-ecrans.mjs` lists, screen by screen, what the guard stopped **without a gesture**. Each one is either such a request (class it `lecture`, and the scripts' guard lets it go from then on) or a screen that writes when it opens (say so in the report).
- **A GET with an effect** (an export that is logged, a QR code that resets a key, a confirmation link) is not `lecture`: give it its class and say its `effet`. The network guard cannot see an effect, only a method.
- **Drawn from the code, compared with the code on every pass**:

```bash
node <skill>/scripts/actions-serveur.mjs <project> --ecrire      # writes or updates, keeps existing classes, converts the older form
node <skill>/scripts/actions-serveur.mjs <project> --verifier    # exit 1 when the code and the file disagree, or the file is in the older form
```

The script reads ASP.NET minimal APIs (`MapGet`… and `MapMethods`, with `MapGroup` prefixes across files and chained groups, `MapIdentityApi`), controllers, Express/Fastify/Hono/Koa on any router name (with `all`, `route("/x").get(…)` and the prefix of a router mounted by `use("/p", r)`), NestJS and Next.js route handlers. **What looks like a route declaration but cannot be read** (a path that is not a literal, a group whose prefix is unknown, a router mounted from a `require`) is listed with its place (`file:line`) and is an error until its routes are written by hand in `actions.json` with `"main": true` and `"code": "<file:line>"`: never "agreed with the code" while a route may be missing. It reports new routes (added as `sensible`, with what it suspects), vanished ones (removed), unclassified ones, and GETs whose code looks like it writes. Read each proposal in the code before classifying: the script's family hints are hints. A server it cannot read at all is written by hand with `"main": true`; those entries are kept.

## The network guard

During `releve-ecrans.mjs`, `verifier-dossier.mjs` and `verifier-carte.mjs --base` on an application review, every request of the page other than GET/HEAD/OPTIONS is aborted, except the ones `actions.json` classes `lecture` with their `raison` (what the application sends by itself), and so is every GET whose route `actions.json` does not class `lecture`, unclassified included (on any host: the API often has its own port). The survey says, per screen, what was stopped without a gesture and what after a click. The login of the `essai` recipe is made by the script itself, outside the page, and is not stopped. `verifier-carte.mjs --base` also plays the declared paths of the map (`depuis`), the only clicks it makes: never on an address that shows real data or that the declaration does not know, never on a button that writes (by its words, or tied to a write by `actions.json`), never on a target given by a data value. The end of the run says how many were stopped. A stop that fails because its screen needed a blocked call is a finding: the classification is wrong (read the code), or the screen writes when it opens (say so in the report).

## The installed format

Laizy Revue reads `visite-format` 0.8.0: the connection `personne`, a route pattern with `attendre`, and `.revue/actions.json` in the form above. The publication script bundled in `revue-publication` (Slipstream `revue-publication` 0.2.0, 9 December 2026) carries a reader that reads them too, and publishes an application review itself: no mockup, `revue/actions.json` read by `lireActions`, the declaration never sent. The bridge `revue-application.mjs` (ADR-008) is gone.

- `connexion: { "type": "personne" }`: the person logs in under their own account; the dossier carries no account.
- a route pattern (`/dossiers/:ref`) with `attendre: "la personne"`: the stop waits for the person to open a record, instead of a route with an identifier.

`application.mjs` probes the installed reader (`capacitesDuFormat`) and prints what it reads; the verification accepts these fields only when it does. Never write a field the installed format refuses. A stop that needs a role other than the person's still goes to `a-reprendre.md`.

## No unread zones

« Zones non lues », limited reading, a real-data switch and a consent screen were abandoned (D21–D23). Do not write them, do not rely on them.
