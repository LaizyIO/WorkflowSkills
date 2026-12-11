---
name: revue-dossier
description: Write the review dossier of a finished batch of work (a mockup, an iteration after a client meeting, a development batch) so that the person can walk through the real page stop by stop in Slipstream's review mode — what changed, which decision it comes from, what nobody decided — keep the map of the whole project (roles, menus, screens, where each function is, which code each screen comes from) up to date, and verify with Playwright that every stop points at an element that exists. Also for a review of the client's real application (declared in `.revue/application.json`): surveyed only on a sandbox or a local run with test accounts, no dependence on data, roles instead of accounts, and `.revue/actions.json` classing every server endpoint. Run on request, at the end of a mockup or feature workflow, when the user asks for a "dossier de revue", a "revue du lot", or to "préparer la revue".
---

# Revue dossier

Claude produces a lot in a short time; the person then spends most of their time understanding what was done. The review dossier is the map of the batch: a list of **stops** on the real pages of the project, each saying what changed there, where it comes from, and what is still open. Slipstream plays it (FEAT-038, « mode Revue ») : a spotlight on the element, the text in a side panel, marks, a final summary.

The dossier is data, not prose and not code. One file per batch:

```
<project>/.revue/<YYYY-MM-DD>-<slug>/dossier.json
```

`YYYY-MM-DD` is the date of the batch (the meeting it follows, or today), `slug` says what the batch is (`maquette-apres-point`, `lot-2-paiement`). The file is committed with the project so a colleague replays the same visit. Never write the person's marks or notes: they live on their machine.

Read [references/dossier-format.md](references/dossier-format.md) before writing. It is the contract Slipstream reads; a field that is not in it is ignored.

## What a good dossier does

- It follows the **person's questions**, not the file list: "what changed", "why", "who decided", "what did Claude add on its own", "what do I still have to ask the client".
- It tells the truth about provenance. Every stop either cites a source (meeting decision with its time, requirement id, commit) or carries an **alerte** saying that nobody decided it. An unsourced claim presented as decided is the worst defect a dossier can have.
- It is short where it speaks: two or three sentences per stop, written for someone who was not in the conversation. No file names, no component names, no "I".
- It points at things that exist. A stop whose target is not on the page is a bug of this skill, found here and not during the visit.

## A review of the client's real application

Laizy Revue can play a review on the client's own application (since 9 December 2026): the client's agent walks through screens that show **the client's real data, under the client's own account**. The dossier must then hold on any study's data and never act. Read [references/revue-application.md](references/revue-application.md) before such a dossier. In short:

1. **Recognise it, and settle it once.** Run `node <skill>/scripts/application.mjs <project>`: it says whether the project declares an application review (`.revue/application.json`) and, if not, which clues it found (Laizy Revue tags in the site, a server entry and no `maquette/`, dossiers with no `connexion` and no demo account). Tell the person what the guess rests on. When nothing settles it, propose the declaration and write it with their answer.
2. **Survey and verify only where there is no real data**: the project's sandbox, or the application run locally with test accounts. Ask the person where and with which accounts when the declaration does not say; never under a person's account, never with a password you were not pointed to. The scripts refuse an address the declaration marks `reelles` (or does not list) and stop every request that writes, and every GET that `actions.json` does not class as a read. Say what they stopped.
3. **Depend on no data** (§9.1). The verification refuses a target given by a text that is a data value, a route with an identifier, a `remplir` or a click on something that writes (on a red word of the project, or on a button `actions.json` ties to a write), and a `connexion` or an account on a role. For each refusal, explain it to the person and take the neutral form: a block title, a button or a label the application writes; the list instead of the record; a text that says what the screen does, not what it holds. Data that is the same on purpose (the sandbox's test cases) is declared in `fixes` and gives a warning.
4. **Roles, not accounts.** `profils` are the roles of the map, with no `valeur` and no `compte`: the agent never switches account, and the dossier has no `connexion` (the person is logged in). The test accounts live in the declaration and are used only by the scripts, in a throwaway copy of the dossier. Stops for other roles than the one the review is for are listed apart in `.revue/<dossier>/a-reprendre.md`.
5. **Write `.revue/actions.json`** next to `carte.json`, from the code, and compare it with the code on every pass: `node <skill>/scripts/actions-serveur.mjs <project> --ecrire`, then `--verifier`. It is in the form Laizy Revue reads (`lireActions` of `visite-format` 0.7.0): paths in `:name`, the project's red words in `rouge: [{ famille, mots }]` with the ids of the seven families. Every endpoint is `lecture`, `ecrit`, `sensible` or `rouge` (with its `famille`); what is not classified is `sensible`. Read the code of each proposal before you accept it, and report new and vanished routes. Then, from the screens:
   - **`libelles`**: for each action `ecrit`, `sensible` or `rouge` that a button of a screen of the review sends, the exact text of that button as the page shows it (the survey's `boutons :` line, on the sandbox). The script cannot guess them, and without them the confirmation card announces nothing. `"libelles": []` when no button of the review sends it. **`effet`**: what it does, in French, in words for the person (« valide le dossier »).
   - **What the application sends by itself** (a token refresh in `POST`, a heartbeat, telemetry, a « lu » mark) is `lecture`, with its `raison`: otherwise the guard stops it during a confirmed gesture and offers it to the person. The survey lists what the guard stopped **without a gesture**: class those, or say that the screen writes when it opens.
6. **The installed format reads the fields of lot P4** since the publication script 0.2.0 (9 December 2026): `connexion: { "type": "personne" }` (the person is logged in) and a route pattern (`/dossiers/:ref`) with `attendre: "la personne"` for a stop on a record. `application.mjs` prints what the installed reader accepts, and the verification follows it (`capacitesDuFormat`). Never write a field it says is not read.
7. **No « zones non lues ».** They were abandoned (D21–D23): never write them, never rely on them.

Step 0 below (how it starts, how it logs in, which accounts) applies to the test environment; its point 5 does not: in an application review the dossier carries no `connexion` and no account. The other steps are unchanged.

## Workflow

### 0. An application with a login: reconnoitre first

A mock-up switches profile by a value in storage. A real application has an API, a database and accounts: before reading the batch, find out how to run it and under whom. The second real run (Clerc, a .NET API with a React site, 20 November 2026) taught this order:

1. **How it starts.** Read the project's README and `.claude/launch.json`. An application made of several processes (an API, then its site) needs one entry that starts them all, because Slipstream starts one entry and waits for one port: copy `scripts/lancer-ensemble.mjs` to `<project>/.revue/`, describe the processes in `<project>/.revue/lancement.json` (command, arguments, environment, port, in start order), and add one `launch.json` entry that runs it, with the port of the last process. The site's port then opens only when the API is ready. Put there the settings a review needs **without editing a tracked file**: another API port when the usual one is taken, the address of the API for the site, and the switch that turns off background jobs with outside effects (a mailbox fetch, a scheduled sending). Look for that switch in the code (a configuration key, an interval set to zero) and say in the report what you turned off and what still runs. No secret goes in `lancement.json`: it is committed.
2. **How it logs in.** Read it in the code, not from a guess: the login call (address, body, fields of the answer) and where the site keeps the session (storage key, shape of the stored value). That is the `recette`.
3. **Which roles exist, and which have a usable test account.** List the roles from the code, the test accounts from where the project keeps them (a local file out of git, a vault), and try each account once with the survey below. Say in the report which roles have no usable account: no stop can be placed under them, and "seen as an administrator only" is a limit the person must know. **Never create or modify an account, and never write a password anywhere**: not in the dossier, not in a log, not in your answer.
4. **Which data each account sees.** On a database, what a screen shows depends on the account's data. Find the test data set that shows the batch (the study a benchmark fills, the sandbox a script resets) and how the project rebuilds it. Name it on the profile (`jeu`).
5. **Write `connexion` and `profils` first**, in a draft `dossier.json`. **Declare every demo account the application offers** (its account switcher, "Voir en tant que", its seed of test users), at least every role of the project map, each with its connection value (`valeur`, or `compte` with a recipe) and its `accueil`, **whether a stop uses it or not**: the review agent and the guided tour can only switch to a profile of the dossier, and an account the dossier does not know is read as no profile at all. Then survey the screens under each profile: `node <skill>/scripts/releve-ecrans.mjs --base <address> --dossier <draft> <profile>@<route> …`. The survey plays the recipe exactly as the verification and Slipstream do; a profile that lands on the login screen is said so. `--tout` adds the full text of the screen (a real application rarely uses `<section>`), `--cliquer "<text>"` opens a screen that is only reached from a list, `--pause <ms>` waits for a panel that animates before it shows.

A review only reads. Do not validate, send, delete or merge anything in the application, and write no preparation gesture that does: a gesture may open a list item, a menu or a dialog, never confirm it.

### 1. Read the batch

Read, in this order, and take notes of facts with their reference:

1. **The diff of the batch.** `git log` and `git diff <base>..HEAD` on the mockup or the feature: screens added, changed, removed; routes; what is hard-coded or simulated. The base is the commit before the batch (the previous dossier's date, the meeting date, or the branch point). Removed screens matter as much as new ones.
2. **The vault** (`[DOC]-*`): the requirements (`01-Specs/CDC-*`), the features touched (`04-Features/FEAT-*`), the ADRs written during the batch. They say what was asked.
3. **The meeting report** the batch follows (`07-Meetings/`, or `.meetings/<date>-<slug>/debrief.md`): decisions with their number and time, commitments, open questions. A decision cited in the dossier is quoted from here, with its time.
4. **The requirements register**, when the project has one (`.suivi/exigences/*.md`, or the register published in the mockup): the ids (`EXF-12`) a stop satisfies, and the open questions (`Q19`).

If one of these does not exist, say so in the final report and go on; do not invent a source to fill the gap.

What the first real run (iReseau, 20 November 2026) taught about this reading:

- **Read the screens, not only the diff.** A batch diff runs to thousands of lines and tells you little about what the person will see. Start the app and take a survey of each screen under each profile: `node <skill>/scripts/releve-ecrans.mjs --base <address> --stockage session:<key> <profile>@<route> …` prints the page title, the heading of each `<section>` with the start of its text, and the labelled groups and regions. Do the same on the state before the batch (step 6). The two surveys side by side show what appeared, what moved and what is gone, and they give you the heading texts the targets need. Read the diff for the routes (added, removed, redirected), the navigation and the data that is hard-coded.
- **One numbering per kind of reference.** A meeting often has two reports that number its decisions differently (an automatic debrief and a note written afterwards): "D8" is one decision in the first and another in the second. Pick one report — the one the project's other documents link to — and use its numbers everywhere; say which report in each origin's `vientDe`, and when a decision appears in only one of the two, say so in its `detail`. Same for questions: the register's ids win over the numbering of a preparation or a report.
- **Do not read the transcript; search it.** For every change you are about to present as decided on the register's word alone, and for every change you are about to flag as an addition, search the transcript (`transcript.jsonl`, times in UTC) for its key words. It gives the time, the words, and which side spoke (`me` is ours, `them` the client's). "The word is never said" is a finding worth writing; "our side proposed it and the client moved on" is another. If the transcript does not tell the client's voices apart, write "le client" and say once, in an origin's `detail`, who attended and that voices are not attributed.
- **The register is not a source of decisions.** A requirement whose source reads "meeting" may be a question the meeting left open, or a decision that the register quietly extended (a status that gained a list of reasons, a detection that gained a score). Check each one against the report before citing it; when the register goes further than the meeting, say so in the origin's `detail`.

**A development batch has other sources than a meeting.** No register, no transcript: commits, tickets, tests, a decision note (ADR), a tracking journal. Read them for what each can prove, and give each reference its `nature` in `origines`:

- `commit`: what was **done**, and when (`git log --format='%h %ad %s%n%b'` on the batch: the bodies say more than the diff). A commit never proves that something was asked.
- `test`: what is **verified**, and on which data (a unit test, a benchmark with its numbers). A feature whose only evidence is a test on invented data has not met real use: say so.
- `ticket`: what someone **asked**, with its author and date.
- `choix`: what the team **decided** and wrote down: a decision note, an entry of the journal. Say who and when, and its status: a note still "in review", written by the team during the batch and never shown to the client, is not an approval.
- `exigence`: what the requirements document asked. Often the batch goes further than the requirement it grew from: cite the requirement for the part it covers, and say what it does not say.
- `decision`, `reunion`: only for something the client decided or said in a meeting.

**A change with no written decision.** For each change ask "who asked for exactly this, and where is it written?". Three answers:

- the client asked (a requirement, a meeting): cite it;
- the team decided, and it is written (decision note, journal): cite it as `choix`, and put an `alerte` when it adds a function, a rule or work for the user that the client never saw ("Décidé par l'équipe, pas par le client");
- nothing is written but the commit: it is an `alerte` ("Aucune décision écrite"), sourced by the commit alone.

When two written decisions disagree (the journal says more than what was built, the note defers a part), that gap is an `alerte` too, on the stop where the lighter version shows. The verification warns about a stop sourced only by commits or tests and carrying no alert.

### 2. Choose the stops

One stop = one thing the person must understand or decide, at one place on one screen. Typical batch: 8 to 20 stops, in 3 to 6 chapters that follow the user's journey (not the order of the commits).

For each change found in the diff, ask:

- Was it **asked**? Find the decision or the requirement. Cite it.
- Was it **decided as shown**? If the meeting left it open, or decided only part of it, say which part.
- Did Claude **add** it (a metric, a rule, a screen nobody mentioned)? Then the stop carries an `alerte`: a short title ("Pas décidé en réunion", "Va plus loin que la demande") and one sentence saying what exactly was added. Do not soften it.
- Is something **simulated** (fixed date, fake data, a profile switch standing in for a login)? Say it in `simule`.
- Is a question **still open** for the client? Put its id and its wording in `ouvert`: the person can keep it for the next meeting in one key.

Removed things get a stop too (`nature: "retire"`), placed where the person would have looked for them, or on the screen that now says where they went. A removed route usually renders nothing today: the stop goes on what replaced it, and its `avant` shows the removed screen.

Three rules the first real run added:

- **Open with what is simulated everywhere.** A fixed date, a profile switch standing in for the login, invented people and amounts: these belong to no particular change, so they end up nowhere. Put them in the `simule` of the first stop, on an element every screen shows (the top banner).
- **Compare the block to the words of the decision, element by element.** A decision says "a status, a multiple selection, three filters"; the screen shows a status *with a list of reasons* and *four* views. Everything the words do not cover is an addition: an `alerte` when it adds a rule, a field, a screen or work for someone; a planned question ("Les vues sont-elles celles demandées ?") when it is a detail.
- **Under the profile that acts.** When two profiles see the same thing, place the stop under the one who does something there (the club giving its opinion on a duplicate, not the administrator reading it).

### 3. Locate each stop

A stop's place is `lieu`: the profile that sees it, the route, the target element, and the gestures needed to make the target visible.

- **Target** (`cible`), in order of preference:
  1. `section`: the `<section>` whose heading contains this text. Survives restyling; use it whenever the block has a title.
  2. `texte` (+ `remonter`): an element that carries this visible text, climbed `remonter` parents up. Use for a banner or a line without a section.
  3. `css`: a selector on roles and labels (`[role=group][aria-label="Vue"]`), never on generated class names.
  4. `sinon`: a fallback target when the first one may be absent.
- **Preparation** (`preparation`): declarative gestures, run in order once the screen is displayed — `cocher`, `cliquer`, `remplir`, `attendre`. Give `saufSi` (a target that already exists when the page is in the wanted state) so the gesture is not repeated. Never write code: the reader executes nothing a dossier could have written.
- **Stops follow each other on one page.** The reader does not reload between two stops of the same profile: it brings the page back to the stop's route and closes the windows that do not hold the target, then prepares (reference, "From one stop to the next"). So a target inside a window, a menu or a panel names **that** window (`[role=dialog]:has(canvas)`, its `aria-label`, its title), never `[role=dialog]` alone; a `saufSi` describes the exact state wanted, never one another stop can leave; and no stop needs a gesture to close what the previous one opened.
- **Profile**: the `profils` of the dossier and the `connexion` say how the page switches. A mock-up that reads a profile id from storage uses `stockage` (a storage key, then a reload). An app with a real login per role uses `recette`: describe the project's own login as steps (call the login API, store the token under the key the app reads), give each profile the name of its test account (`compte`), and say where its password is read, per environment (a local file of the project kept out of git, or an Azure key vault). **Never write a password, a token or any other secret in the dossier**: it is committed. Read how the app logs in from its code (the login call and the storage key), not from a guess; if no test account exists for a role, say so in the report instead of inventing one.
- **Several elements in one stop** (`temps`): when the text of a stop speaks of more than one element of the screen (a list, then its counter; a form, then the button that sends it; a menu, then the card it opens), one spotlight that never moves leaves the person searching the page for what the voice is describing. Give the stop `temps`: for each further element, `des` (the first words of the passage of `texte` that speaks of it, copied word for word) and its `cible`. The spotlight starts on `lieu.cible`, which must be what the first sentence speaks of, and moves to each element when the voice reaches its passage. Write the text so that each sentence speaks of one element, in the order the eye should travel. Every element must be visible once the preparation has run, without a further gesture. A stop that is about one element has no `temps`: do not add them for decoration.

**On a database, a target must not depend on the data more than it has to.**

- Aim at what the application writes itself (a label, a banner title, a button, a named dialog), not at a row, a name or an amount that comes from the data.
- A route that carries a data identifier (`/inbox/<id>`, `/dossiers/<number>`) only holds on one database. Go through the list and a `cliquer` gesture on a label the wanted rows carry ("Même affaire"); keep an identifier in a route only when the profile's data set is named and that identifier is part of it. The verification warns otherwise.
- Name the data set on the profile: `"jeu": { "nom", "contenu", "refaire" }` — what the account must hold for the stops to play, and how the project rebuilds it. When a target is missing, Slipstream and the verification then say that the data may have changed and how to rebuild it, instead of blaming the project.
- A panel that animates before showing its content needs an `attendre` gesture on the target itself; a menu that opens on press (not on click) is opened by `cliquer`, which sends the full press and release.
- A stop whose change cannot be seen in the available data (a duplicate payment that no test mail announces) is not placed on an empty screen: say it in a planned answer of a neighbouring stop, and in `simule` that the data does not show it.

### 4. Write questions and answers

For each stop, two or three questions the person is likely to ask, with the answer and its sources. They are what Slipstream answers when no agent is available, so they must stand alone. Good questions: "Qu'est-ce qui bloque encore ?", "Les filtres sont-ils ceux demandés ?", "Pourquoi c'est là si ce n'est pas décidé ?". An answer that says "this was not decided" is a good answer.

When the answer is a path the page cannot show (data going from one actor to another, what a merge triggers), add a **schema** of form `flux`: actors, and one sentence per beat with the state it leaves on the actor. Reference it from the question (`schema`).

### 5. Speak plainly: origins and glossary

The person runs the review to **learn the project and its trade**, without having read the documents. A bare code — "D8", "EXF-12", "Q15", "spec 012, step 2" — tells them nothing. You may say where a thing comes from, but spell it out.

- **Never a code in a spoken text.** Titles, stop texts, alerts, planned questions and answers, and schema sentences are displayed large and read aloud. Write "the decision to create clubs in NOVA is only partly taken", not "D7 is only partly taken"; "our requirements register says…", not "(EXF-30)". Codes live only in `sources[].ref`, `exigences`, `ouvert.ref` and the `sources` of answers and schemas, where the reader turns them into plain words.
- **Every reference has its entry in `origines`**: its `nature` (`exigence`, `question`, `decision`, `reunion` ; for a development batch also `choix`, `ticket`, `commit`, `test`, see step 1), its `intitule` (what it asks or decides, one line), `vientDe` in full words ("cahier des charges, partie 3.3, puis réunion du 18 novembre") and a `detail` of two or three sentences for someone who has not read the document. A decision quoted from a meeting may leave `intitule` empty: its quotation says what was decided. Fill it anyway when you can: the message sent to Claude and the agent use it. Something said in the meeting that the report did not number as a decision is cited under one `reunion` entry (a plain code such as `REUNION`), with its time on the source.
- **Who and when.** "By whom" means the side and the role, not a guess at the voice: "le client, en réunion, à 10:42". Name the people present and their roles once (in a `detail`), from the report's header.
- **The `lexique` covers every trade or project term a stop uses**: organisations, roles, acronyms, product names, business notions (an "affiliation", a "CODEP", a "rapprochement bancaire"). Explain each to a newcomer, in the project's own terms, and say in `vientDe` which document the explanation comes from. The verification only spots acronyms: once the stops are written, reread each text and list its nouns yourself. A word the mock-up coined and the client never used ("encadrant") is in the glossary too, said to be the mock-up's word.
- **Invent nothing.** When the explanation is general knowledge rather than something the project's documents say, start `vientDe` with "général" ("général, et cahier des charges"): the reader tells the person so. When the documents do not say what a term covers, say exactly that in the explanation ("Les documents du projet ne disent pas à qui elle s'adresse") instead of guessing.

### 6. Write the file

Write `dossier.json` in the format of the reference. User-facing text is in the project's language (French, « tu », for Laizy projects), without emoji. Also fill:

- `ecrans`: the screens of the batch with their profile and what they show — the agent of the review uses it to navigate. The whole application is described once, in the project map (step 6 ter);
- **Pages without direct access** (`"acces": "adresse"` on a screen of `ecrans`): a screen nothing in the application opens, reached only by typing its address. From the project map, take each screen that is in no menu and whose `arrive` describes no gesture inside the application ("depuis le lien en bas d'un e-mail", "page d'erreur 404"), and each page you know is served apart (mail templates `/mails/…`, `/apercu-mail/…`, error pages). Declare it in `ecrans` with `"acces": "adresse"`, under a profile that can open it; a route with parameters gets a real example route that opens. **Never mark a detail screen** reached by a click (`/equipe/tickets/:id` from a list stays ordinary). Laizy Revue lists these screens under "Pages sans accès direct"; the verification opens each one by its address.
- `vocabulaire`: the proper nouns and acronyms of the project (product names, third-party tools, roles, domain words), ten to thirty of them. Spoken questions are transcribed with it; without it « Keycloak » becomes « qui cloche »;
- `avant`, on a stop that changed or replaced something: the route and target where it was before the batch (read them in the diff: the old route often no longer exists today). Leave it out when there was nothing before;
- `reference`, as soon as one stop has an `avant`: the commit before the batch (`git merge-base` with the main branch, or the commit the batch started from), a short `libelle` for it (« Avant le 18/11 »), and the `launch.json` entry that serves that state. For a web application, copy `scripts/servir-avant.mjs` to `<project>/.revue/servir-avant.mjs` (committed with the dossiers, so a colleague's machine has it at the same place), add an entry to `<project>/.claude/launch.json` that runs it on a free port (see the reference, "The state before the batch"), and start it once to check that the old application builds. Without `reference` Slipstream does not offer the comparison.

  **That entry is the one thing this skill writes outside `.revue/`.** Without it the comparison fails at the first stop, and the verification refuses the dossier. If you are not allowed to touch the project's files, leave `reference.serveur` in the dossier, give the person the exact entry to paste in the report, and say that the comparison will not play until it is there.

**The state before the batch of an application with an API and a database.** `servir-avant.mjs` rebuilds a site, not a stack: the old site needs the old API, and the old API needs a database at the old schema. Do not fake it. Three honest outcomes, in order of preference:

1. an address where the previous version still runs (a staging server not yet updated): `reference.adresse`, with its own `environnements` entry in the recipe;
2. a second stack started beside the first: the sources of the reference commit (`git worktree add` outside the repository), its API on another port, **a copy of the database made before the batch's migrations** (never the development database itself: the old API would refuse or damage a newer schema), its site on another port, described in a second `lancement.json`. Only worth it when the project has a script that seeds a database from nothing;
3. **no before / after**: leave `reference` and every `avant` out, and tell what was there before in the stop's text ("Avant, deux mails ouvraient chacun leur dossier"). This is the right answer when 1 and 2 cost more than the review is worth.

And today Slipstream does not replay a recipe in the window of the old state: with a `recette`, the old application would show its login screen. Until it does, a dossier with a `recette` carries no `avant` except for screens visible without a session; the verification warns about it.

### 6 bis. When the batch answers notes from a review: say what you did with each

After a review, the person may send their notes to Claude in the project. That message lists each request with an id between brackets (`[note 3f9a1c2e]`), where it is, what it is and what is wanted. When the work you are documenting answers such a message, the dossier says what became of every note, in `corrections`:

- **One entry per note id of the message**, none skipped. `etat: "corrigee"` when the change is made and can be seen on the page; `etat: "laissee"` when you did not make it (it contradicts a cited decision, it needs an answer from the client, it is out of reach), with the reason.
- **`fait` is one or two plain sentences**, about the page, not the code: "Le bouton dit maintenant « Commander les licences »", not "renamed the label in PanierHeader.tsx". The same rule as every spoken text: no bare code.
- **Say "corrigee" only for what the person can check by looking.** Slipstream brings them back to the exact element they noted, shows the screenshot taken then and the page today, and asks them to validate or reopen. A correction that is half done is `corrigee` with a `fait` that says which half, or `laissee`.
- **`arret`** names the stop of this dossier that shows the correction, when there is one. A corrected note often deserves its own stop (`nature: "modifie"`), sourced by the note: put the person's request in `sources` under a `reunion`-like origin written in plain words ("Ta note de la revue du 21 novembre").
- A note marked "Rouverte" in the message was declared corrected once and refused: read what the person says is wrong before touching it again, and write a new `fait` (the same sentence as last time would not be shown again).
- Write `corrections` in the dossier of the new batch. If the work is small enough that you only update the existing dossier (its stops, its targets), add `corrections` there.

Never write the notes themselves, nor the person's marks: they live on their machine. `corrections` carries only ids and what you did.

### 6 ter. Write or update the map of the whole project

A dossier only lists the screens of its batch. The agent of the review must know **the whole application** from the first question: "show me where one sees such a thing" has to find the screen on the first review of a project, and "take me through the menus of the three roles" is played from a list, not improvised. That knowledge is the project map, one file per project, next to the dossiers and committed with them:

```
<project>/.revue/carte.json
```

Its format is in the reference, "The project map". It holds: the **roles** (`profils`, the same ids as in the dossiers), the **menu** of each role in the order the page shows it, and **every screen** of the application with its route, what it is for (`sert`), who opens it, how one gets there when it is not in a menu (`arrive`, the sentence, and `depuis`, the click the review plays), what one does there and where (`fonctions`), and **which files of the project it comes from** (`code`).

**First time (no `carte.json` yet): map everything.**

1. **The routes, from the router.** Read the file that declares them (`<Route path=…>`, a routes table, a pages folder). For each route: its path with parameters (`/dossiers/:id`), the component it renders, the guard that says which roles open it. A redirect is not a screen.
2. **The menus, from the page.** Under each profile, on its home screen, `releve-ecrans.mjs` prints the navigation (`menu : label → route`). Copy it in order, with its sections (`groupe`) when it has some. A menu differs per role: survey each one.
3. **Each screen, from the page and the documents.** Survey it once under one of its profiles (the same survey as step 1 of the workflow). Write `titre` as the page shows it and `sert` in one sentence **for someone who discovers the project**, from what the requirements and feature documents say the screen is for, not from its code: "La liste des personnes du club, avec l'état de leur licence", not "Composant de liste paginée". Then `fonctions`: what a user does there and where to click ("renouveler des licences" / "cocher des lignes puis « Ajouter au panier »"). This index is what the agent searches when asked "comment on…".
4. **The code of each screen.** `code` lists the files the screen comes from, relative to the project, most specific first: the page component, then what is proper to it (its panel, its form, its API controller or handler). Not the shared layout, not the design system. When you cannot tell, leave `code` empty rather than guess: the verification reports it, and a wrong file is worse than none.
5. **A route with an identifier** gets an `exemple`: a real route on the test data that the profiles of the dossiers see. Without it the agent cannot open the screen directly.
6. **The playable path of each screen that is in the menu of none of its profiles** (`depuis`). Laizy Revue shows every change of screen with a cursor that moves and clicks; for such a screen it can only do so if the map says what to click:

   ```json
   "arrive": "depuis la liste des licenciés, un clic sur une ligne",
   "depuis": { "ecran": "licencies", "cible": { "css": "table tbody tr:first-child", "sinon": { "texte": "Durand" } } }
   ```

   - **`ecran`**: the `id` of the screen one starts from, open to **every** profile of the screen. Prefer one that is in the menu; otherwise it declares its own `depuis`, three starting screens in a row at most.
   - **`cible`**: what is clicked there, a target like those of the stops. **One click must open the screen's `exemple`** (its route, when it has no identifier): choose the `exemple` and the target together, for instance the first row of the list and the record it opens. Aim at something sturdy: a hand-written attribute or id, a link by the beginning of its address (`a[href^="/licencies/"]`), a role and its label, a rank in a named table; never a generated class name. Add a `sinon` by the visible text when there is one.
   - **The click only opens.** Never a button that saves, sends, creates or deletes, even if the screen shows up afterwards. One click, no gesture before it: when a menu or a tab must be opened first, take another starting place.
   - **Keep `arrive`**: the sentence stays for the agent and the person, `depuis` is for the cursor.
   - **No click leads there** (the link of an e-mail, an error page, an address one types): leave `depuis` out, never a click that ends up elsewhere. The review then opens the route at once, without the cursor. The verification warns about each such screen; name them in the report, with the reason.
   - **A review of the real application**: the target depends on no data (no `sinon` by a name or a number, only by a text the application writes) and is not a button that writes. Prefer a real link (`<a href>`): the reader refuses to click a plain button that does not say what it opens. The `exemple` is a record of the test data; on the client's data it does not exist, and the cursor then needs a visible link to the record it is sent to.

What the first two real maps (iReseau and Clerc, 21 November 2026) taught:

- **`profils` of a screen = who reaches it in normal use**, not every role whose guard lets the address through. A screen that opens for a role but only shows "reserved to…" is not that role's screen; a screen that a role reaches only through a gesture ("Voir comme le club") stays under the role that owns it, and the gesture is said in the `fonctions` of the screen where it starts.
- **A title made of data** (a greeting with a first name, the number of a file) is replaced by a plain generic title ("Accueil", "Fiche d'une personne"); `sert` says what the page shows there.
- **`profils[].nom`** is the name the dossiers already give that profile (the test persona), so the person hears the same name everywhere.
- **Several roles with the same menu** each get their own `menus` entry: the tour of a role's menu is read from its own entry.
- **Roles without a test account** are listed in `profils` too, with a `role` that says no test account plays them: the agent can then say that a screen exists for them, and that it cannot be shown.
- **When the application cannot be started** (no test stack, no account), write the map from the code and the documents: the menus from the navigation component (order, sections, conditions per role), the routes from the router. Leave every `maj` out (no screen was looked at), say so in the report, and write the labels you could not read without quotation marks. Verify without `--base`.
- A screen that has no route of its own (a login page shown at any address) is not on the map.

**Every later dossier: update, do not redo.** Read the existing map and its `base` commit, then `git diff --stat <base>..HEAD`:

- a file listed in some screen's `code` changed: survey that screen again and fix its entry (`titre`, `sert`, `fonctions`), set its `maj`;
- the router or the navigation changed: add the new screens, remove the ones that are gone, fix the menus, and the `depuis` of the screens that started from them;
- **a screen that is in no menu and has no `depuis`** (a map written before the field existed): add it, whether its files changed or not. This is the one thing to complete on an old map;
- nothing else is touched. A screen whose files did not change keeps its entry as it is.

Then set the map's `maj` and `base` (the commit you just read) and add the dossier's folder name to `dossiers`. If `base` is missing or unknown to git, say so in the report and check every screen once.

The same rules as the dossier apply: **never a bare code** in `sert` or a function (say what it is), no file or component name in a text the agent will say, **no account, no password, no secret** (the dossier's `connexion` logs in, the map only names roles), and nothing is validated, sent or deleted while surveying.

Verify the map as you verify the dossier:

```bash
node <skill>/scripts/verifier-carte.mjs <project>/.revue/carte.json --base <address>
```

Without `--base` it checks the shape: every menu entry leads to a described screen, every `code` file exists, every profile and screen of the dossiers is on the map, and it lists the routes the code declares that the map does not mention. With `--base` it also opens each screen under each of its profiles (logged in the way Slipstream does) and looks for each menu entry in the page's navigation. An error is fixed, not shipped; a warning is read.

**The declared paths are verified too.** Without `--base`, the rules of the format: a loop, more than three starting screens, a starting screen a profile cannot open, a missing `exemple`, an unknown starting screen. With `--base`, each `depuis` is played under **each** profile of its screen: the starting screen is opened, the target is found and clicked as the cursor of Laizy Revue does (visible, not covered), and the address must become the screen's `exemple`, or its route. A failure says the screen, the profile and the route reached. Fix the target, or the `exemple` when the list now opens another record; if the click works under one profile only, the screen needs another starting place that works under all of them. Never drop a `depuis` just to silence an error: it is dropped when no click leads there, and the report says so.

On a project with an application review, the paths are clicked only at an address the declaration allows (sandbox, local run), under the network guard: a click on what writes is refused, and a request that would have written during the way is stopped and said.

### 7. Verify every target with Playwright

The application must run locally (start the entry of `.claude/launch.json` that the dossier names in `lancement.serveur`). Then:

```bash
node <skill>/scripts/verifier-dossier.mjs <project>/.revue/<date>-<slug>/dossier.json --captures
```

The script opens each stop the way Slipstream does — profile, route, wait for the page to settle, preparation gestures, then the target with the same lookup rules — and reports, for each stop, whether the target was found, whether it has a size, and which lookup rule matched. **Then it plays every stop again, in order, on one page, as the reader does** (no reload but for a profile change, back to the route when the address left it, windows closed as the reader closes them): a target covered by an element it does not contain, a window left open that does not hold the target, or a target that finds another element than on a fresh page is an error. A stop that is right alone and wrong in sequence reads a state another stop left: name its window, narrow its `saufSi`. `--captures` writes one screenshot per stop with the target outlined, next to the dossier (`verification/`, which the script keeps out of git by itself). **Pages without direct access are opened by their address**: each `ecrans` entry with `"acces": "adresse"` is opened under its profile; a route that does not open (an error status, a login screen, a redirect elsewhere) is an error, and one the map puts in a menu is a warning. **Every profile is checked too.** A role of the map missing from the dossier is an error. A profile no stop uses is logged in and opened at its `accueil` (from the dossier, else from the map): a page that lands on a login screen is an error, a profile with no `accueil` anywhere is a warning. It needs `playwright` or `playwright-core` in the project or in a folder given by `--playwright`, and a local Chrome or Edge.

**The places before the batch are verified too.** Start the `reference` entry first (or give its address with `--avant`): for each stop that has an `avant`, the script opens the old application under the stop's profile and looks for the old target. An old route or an old identifier that no longer exists is found here. If the old state does not answer, the script says that the `avant` places were not verified; a dossier whose `reference.serveur` is not an entry of `launch.json` is refused.

**A stop that is not found is fixed, not shipped.** Fix the target (prefer `section`), add a preparation gesture, or drop the stop if the element does not exist — and then ask whether the change it described was really made. Re-run until the script exits with 0. Look at the screenshots: a target that is found but frames the whole page, or a neighbour, is wrong too.

The script also reports what it cannot judge on its own, as warnings to read: a stop without source and without alerte, a schema nobody references, a question without sources, a changed stop without `avant`, an `avant` target that frames the whole screen, a dossier where nothing is said to be simulated, an empty `ecrans` or a thin `vocabulaire`.

A dossier that passes with no warning is not yet a good dossier: the script cannot tell that an addition was presented as decided. Before reporting, go through the stops once more with a single question, "who asked for exactly this?".

### 8. Report

When the batch answered notes, start with them: how many are corrected and how many you left, and why. Say what happened to the project map: written for the first time (how many roles, menu entries and screens, how many screens without their code) or updated (which screens were looked at again), and the result of its verification: how many paths were played out of how many, and **which screens have no playable path and why** (reached only by an address, or a click you could not make work). Then tell the person, briefly: how many stops and chapters, how many alertes (things Claude added) and open questions, what could not be sourced, what is simulated, and the result of the verification (all targets found, today and before, with the command to replay it). Say what you wrote outside `.revue/` (the `launch.json` entry) or what the person must add by hand. Then how to open it: Slipstream, the project's sheet, tab Audit, view Revue.

For an application review, add: where you surveyed and verified (the environment and its data, the accounts' roles, never a password), how many requests the guard stopped and why, what `actions.json` says (how many endpoints per class, the red ones, new and vanished routes since the last pass, what you reclassified after reading the code), the stops left for other roles and those waiting for the format (`a-reprendre.md`), and every refusal of §9.1 with the neutral form you took.

## Rules

- Never present as decided what a source does not decide. When in doubt, it is an alerte.
- Never invent a decision number, a time or a requirement id. Quote them from the files.
- Do not describe the code. The person reviews a product.
- Never put a code in a text the reader says. Every reference has its `origines` entry; every trade term a stop uses is in the `lexique`, marked "général" or said to be unknown when the documents do not explain it.
- Do not touch the application to make a target easier to find. The dossier adapts to the page.
- Keep the project map (`.revue/carte.json`) true: one per project, updated with every dossier, never rewritten from scratch when it exists. It is a help for the agent to aim, never a list of permitted screens.
- Write only under `<project>/.revue/`, plus the `launch.json` entries a review needs: the one that serves the state before the batch, and the one that starts an application made of several processes.
- Never create or change an account, never change the application's data, never write a password, a token or a key anywhere. A role without a usable test account is reported, not worked around.
- One dossier per batch. A later batch gets a new folder; do not rewrite an old dossier except to fix a target that the verification refuses.
- An application review is surveyed and verified on a sandbox or a local run with test accounts, never on real data and never under a person's account; the dossier depends on no data, carries no account, and `actions.json` is compared with the server code on every pass.
