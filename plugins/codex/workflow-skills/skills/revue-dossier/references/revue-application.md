# A review of the client's real application

Since 9 December 2026, Laizy Revue can play a review on the client's real application, not only on a mockup the agency serves (SPEC-001 of Laizy Revue, §9; FEAT-012; API-Envois, « La revue d'application »). The client's agent then walks through screens that show **the client's data, under the client's own account**. Everything in this file follows from that.

## What changes, in one table

| | Mockup review | Application review |
|---|---|---|
| Where the stops play | the mockup, built and sent in the archive | the client's application, at the origin declared in the Laizy Revue back-office |
| Who is logged in | the dossier's `connexion` switches profile | the person, under their own account; the dossier has **no** `connexion` |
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
- **The declaration does not go to the client.** It names the test accounts and where their secrets are: untick it at publication (`choisir --decocher .revue/application.json`); `revue-application.mjs verifier` refuses it otherwise.
- **`comptes`** maps a role to an account name, nothing else; `secret` says where to read the password, never the password. A password, token or key written anywhere in the declaration is an error.
- **Ask the person** where to survey and with which accounts when the declaration does not say. Never take a person's account, never guess a password, never create an account.
- **`essai`** is the recipe the scripts use to log in on a test environment. It is copied into a throwaway copy of the dossier for the survey and the verification; the dossier itself never carries it.
- **`fixes`**: a text that is a data value is refused as a target, except when it is part of data that stays the same on that environment (the sandbox's test cases). It then gives a warning that the stop will play only there.

## What a dossier must not depend on (§9.1)

The verification refuses, and explains each time with the neutral form:

| Refused | Why | Neutral form |
|---|---|---|
| A target given by a text that is a data value (a name, a file number, an amount) | another study has other data | a block title, a button, a label the application writes; `section` first |
| A route with an identifier (`/dossiers/2026-0012`) | the record does not exist elsewhere | the list, and a stop that invites to open an element; later a route pattern (P4) |
| A text that describes the screen's content ("ce dossier a trois relances") | the content changes | say what the screen does and how to read it |
| A `preparation` gesture that writes (`remplir`, a click on Valider, Envoyer, a red word of `actions.json`) | a review only reads | open, unfold, change tab; leave the gesture to the person |
| `connexion`, or a role with `valeur` / `compte` | the person is already logged in under their account | nothing: test accounts are in the declaration |

Warnings to read: `cocher` (a filter, or a saved setting?), a number, a date or an amount in a target or an answer that the code does not write, a fixed data of the environment.

"Written in the code" is checked against the project's sources (tests, fixtures, seeds and mocks excluded): a text the application writes is somewhere in its code; a text that is nowhere is data.

## Roles, not accounts

The dossier's `profils` are the roles of the project map. The agent cannot switch account: a stop is played only when the person's own role is the stop's. When the batch has stops for other roles, list them in `.revue/<dossier>/a-reprendre.md` (which role, which screen, why), so that they are played with someone of that role. The verification lists the roles of the map that have no stop.

## `.revue/actions.json`: what each endpoint does

Next to `carte.json`. It says, for every endpoint of the server, whether calling it only reads or what it changes. The review agent refuses red actions; the scripts' network guard uses it during verification.

```jsonc
{
  "version": 1,
  "projet": "Greffe",
  "maj": "2026-01-15",
  "base": "1a2b3c4",                     // the commit the classification was compared with
  "code": ["src/backend"],
  "mots": [ { "libelle": "Délivrer", "famille": 2 } ],    // the project's red words (buttons), lengthening §7.3
  "actions": [
    { "methode": "GET", "chemin": "/api/actes", "code": "src/backend/Api/Program.cs:120",
      "classe": "lecture", "raison": "lit seulement" },
    { "methode": "POST", "chemin": "/api/actes/{id}/annuler", "code": "…:140",
      "classe": "rouge", "famille": 4, "raison": "…" },
    { "methode": "GET", "chemin": "/api/tiers/{id}/export.csv", "classe": "rouge", "famille": 6,
      "effet": "fait sortir la fiche d'un tiers", "raison": "…" }
  ]
}
```

- **Classes**: `lecture` (reads only), `ecrit` (changes the client's data in an ordinary, reversible way), `sensible` (changes something that matters, or not sure), `rouge` (one of the eight families of §7.3; `famille` is required). **Anything unclassified is `sensible`**, and a doubt between two classes takes the higher one. A route is classified once it has its `raison`: `--verifier` fails while one has none, and the network guard stops every GET that is not classed `lecture`, a GET without `classe` included.
- **The eight red families** (a project may lengthen the list with `mots`, never shorten it): 1 make something go out to someone; 2 commit (sign, validate for good, submit to a third party); 3 money; 4 destroy or not be able to go back; 5 accounts, rights and security; 6 make data go out (export, download, print in bulk); 7 bring a file in; 8 act in bulk.
- **A GET with an effect** (an export that is logged, a QR code that resets a key, a confirmation link) is not `lecture`: give it its class and say its `effet`. The network guard cannot see an effect, only a method.
- **Drawn from the code, compared with the code on every pass**:

```bash
node <skill>/scripts/actions-serveur.mjs <project> --ecrire      # writes or updates, keeps existing classes
node <skill>/scripts/actions-serveur.mjs <project> --verifier    # exit 1 when the code and the file disagree
```

The script reads ASP.NET minimal APIs (`MapGet`… and `MapMethods`, with `MapGroup` prefixes across files and chained groups, `MapIdentityApi`), controllers, Express/Fastify/Hono/Koa on any router name (with `all`, `route("/x").get(…)` and the prefix of a router mounted by `use("/p", r)`), NestJS and Next.js route handlers. **What looks like a route declaration but cannot be read** (a path that is not a literal, a group whose prefix is unknown, a router mounted from a `require`) is listed with its place (`file:line`) and is an error until its routes are written by hand in `actions.json` with `"main": true` and `"code": "<file:line>"`: never "agreed with the code" while a route may be missing. It reports new routes (added as `sensible`, with what it suspects), vanished ones (removed), unclassified ones, and GETs whose code looks like it writes. Read each proposal in the code before classifying: the script's family hints are hints. A server it cannot read at all is written by hand with `"main": true`; those entries are kept.

## The network guard

During `releve-ecrans.mjs`, `verifier-dossier.mjs` and `verifier-carte.mjs --base` on an application review, every request of the page other than GET/HEAD/OPTIONS is aborted, and so is every GET whose route `actions.json` does not class `lecture`, unclassified included (on any host: the API often has its own port). The login of the `essai` recipe is made by the script itself, outside the page, and is not stopped. The end of the run says how many were stopped. A stop that fails because its screen needed a blocked call is a finding: the classification is wrong (read the code), or the screen writes when it opens (say so in the report).

## What waits for Slipstream's format (lot P4)

The installed `visite-format` (0.5.1, bundled in `revue-publication.mjs` and vendored in Laizy Revue) does not read yet:

- `connexion.type: "personne"` (the person logs in): today any other type than `stockage` or `recette` is dropped with « connexion illisible »;
- a route pattern (`/dossiers/:ref`) with `attendre` (wait for the person to open an element): today a route is navigated as written, and `attendre` is dropped;
- action classes inside the dossier.

Until then: no `connexion` at all, stops on lists rather than on records, and the stops that need a record written in `a-reprendre.md`. `application.mjs` probes the installed reader (`capacitesDuFormat`): the day it accepts these fields, the verification accepts them too, with no change to the skill. Never write a field the installed format refuses.

## No unread zones

« Zones non lues », limited reading, a real-data switch and a consent screen were abandoned (D21–D23). Do not write them, do not rely on them.
