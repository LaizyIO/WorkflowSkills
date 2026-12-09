---
name: revue-publication
description: Publish a review for the client in Laizy Revue from a project that has a review dossier (`.revue/<dossier>/dossier.json`) — walk the person through what goes (meetings one by one, files that carry amounts, questions for the client), review everything that would leave the agency (Laizy's prices and quotes, secrets, internal asides and judgments in meetings, people outside the project, what is not for the client), write `controle.json` with a proposal for each point, let the person decide, check the archive dry, and send it only after an explicit yes. Also publishes a review of the client's real application (no mockup, server code after review, origin reminded). Run when the user asks to "publier la revue", "publier pour le client", "envoyer la revue à Laizy Revue", or when the publication script says "la relecture n'a pas tourné : lance le skill revue-publication".
---

# Revue publication

A review dossier (skill `revue-dossier`) is played on the agency's machine by Slipstream. Laizy Revue plays the same review **for the client**, on the web: the agency sends it an archive with a copy of the project, the built mockup, the dossier and the questions to ask. This skill prepares that sending with the person and sends it.

What leaves the agency is the whole risk. The script `scripts/revue-publication.mjs` applies the rules that a file name can decide (secrets, the agency's estimate, the backstage of a meeting) and shows every amount without deciding. **It reads nothing.** This skill reads: it tells Laizy's prices from the client's, finds the aside in a meeting report, and writes the clean version for the client. Then the person decides, point by point. The script refuses to send while a point waits, while the review is older than what goes, or while a point `prix` is answered `garder`. Separately, at the amount control, a file that carries the agency's pricing vocabulary is never kept by a group gesture.

The contract between the script and this skill is in [references/relecture.md](references/relecture.md): read it before the review step. The source of the rules is the specification of Laizy Revue (CDC-001, §3.7 "ce qui part" and §7 "Prix et chiffrage : ce qui est interdit") and Slipstream's `ARCH-Envoi-d-une-revue.md`.

## Rules that hold at every step

- **Write only in `.revue/`.** The script writes `.revue/publication.json` (the choices), `.revue/<dossier>/a-relire.json`, `.revue/<dossier>/controle.json`; this skill writes `controle.json` and the versions for the client under `.revue/<dossier>/versions-client/`. Nothing else in the project: no source file edited, no `git add`, no commit, no stash, no branch change. Projects are often on a work branch with many uncommitted files; leave them as they are. Working files of yours (batches, notes, the dry archive) go in the system temporary folder, never in the project: a file left in `.revue/<dossier>/` would be sent.
- **One exception, said before it happens: building the mockup.** `publier` runs the mockup's build (`pnpm --dir maquette build` by default, or `maquette.construire` in `publication.json`), which writes its output folder (`maquette/dist`). Before the first dry run, check that the output folder is ignored by git (`git check-ignore -q maquette/dist`). If it is not, or if the build would install dependencies, tell the person and ask before building.
- **The person decides; you propose.** Meetings, files to tick, amounts, questions, review points: you say what you propose and why in one sentence, the person answers, you run `choisir` with their answer. Never run `--reunions-par-defaut`, `--garder-montants tout` or a `--point` decision the person did not give. "Prends tes propositions" given for one kind of choice covers that kind only.
- **Nothing is sent without an explicit yes**, given after the summary of what goes (step 6). A yes given earlier in the conversation ("publie-la quand c'est prêt") does not replace it. A dry run (`--a-blanc`) sends nothing and needs no yes.
- **Never offer `--passer-outre`.** If the person asks for it, say what it lifts (only the review: not the obstacles of the list, not the lock on Laizy's prices) and that their reason is sent with the archive and shown to the agency; use their words as the reason.
- **The agency key is never shown, typed or written.** It is read from the Windows credential manager by `scripts/publier.ps1` (see step 7). Never put it in an argument, a file, a log or your answer, and never read it to check it.
- **Speak French to the person**, with "tu", short sentences, no file jargon when a title says it better. Paths are given when the person has to act on a file.

## The script

```
node <skill>/scripts/revue-publication.mjs <liste|choisir|publier> [options]
```

Run it from the project root (or pass `--projet <dir>`). `--dossier <id>` picks the review dossier, otherwise the most recent one in `.revue/`. `--json` gives one JSON object, to read the state reliably; the text output is what you show the person. Node 20 or later.

The copy in `scripts/` is built from Slipstream (`packages/revue-publication`, `pnpm --filter revue-publication build`, file `dist/revue-publication.mjs`); see "Provenance" at the end. The command reference is in [references/relecture.md](references/relecture.md) (section « The script »).

## A review of the client's application

When the project declares it (`.revue/application.json`, `"revue": "application"`, the dossier listed in `dossiers`; skill `revue-dossier`), the review plays on the client's real application, not on a mockup. The workflow below is the same, with these differences; a mockup review behaves exactly as before.

- **No mockup, and `actions.json` goes.** Slipstream's script recognises the review by the declaration: nothing is built, the archive carries the dossier, the map, the copy of the project and its index, plus `.revue/actions.json` under `revue/actions.json` (what the confirmation card says a button sends), and the manifest carries `application: {}` and `maquette: null`. Same commands, same choices, same review, same `controle.json` as a mockup review.
  ```
  node <skill-revue-dossier>/scripts/actions-serveur.mjs . --verifier
  node <skill>/scripts/revue-publication.mjs liste --projet . [--dossier <id>]
  node <skill>/scripts/revue-publication.mjs publier --projet . [--dossier <id>] --a-blanc "<temp>/<projet>-<dossier>.zip"
  ```
  Run both checks at step 1 and again before the dry run. **`actions-serveur.mjs --verifier`** (skill `revue-dossier`) is the agreement of `actions.json` with the server code today, in the form Laizy Revue reads; Slipstream's script does not check it, and a missing `actions.json` is only a note for it: `--verifier` fails on both, and `publier.ps1` refuses to send while it fails. **The script** refuses, as obstacles of `liste` and `publier`: a broken declaration, a dossier that is not declared, a `connexion` or an account in the dossier, an `actions.json` (or its version for the client) that `lireActions` of `visite-format` does not read without a warning, an `actions.json` set aside at the review (it does not `ecarter`: answer `version-client`, or untick it so that it does not go at all), server code none of whose files is in the copy, a file ignored by git that would go, and git that does not answer. The dry run says whether `actions.json` goes and how many actions it declares.
- **The origin is declared in Laizy Revue's back office, not in the archive.** Tell the person which origin the review expects (`origine` of the declaration, printed by `liste` and by the dry run): it must be among the project's origins in the back office (« Clients et projets »), or the review will not open on the application.
- **The server code goes, after the review.** It is set aside by default (« le code du serveur »); for an application review the client's agent needs it to answer "what happens when I click". Tick each folder of `serveur.code` at step 2b, after telling the person why. Slipstream's script does not walk into an unticked folder: a server under `src/` needs `src` ticked too (`choisir --cocher src --cocher src/server`), and then the other folders of `src` that must not go are unticked one by one. The script checks it on the files that really go, and gives the command. The review of step 4 then reads it like any code: secrets (connection strings, keys, test accounts, `appsettings*.json`, `.env`), Laizy's prices and quotes, internal asides in comments. Step 2c: the client's code is not always named `code` by the list (`src` is a folder of its own); keep it by its group after showing the passages, and keep alone each file the list refuses to keep with the group (`honoraires` is often the client's own business word).
- **A file ignored by git does not go.** Slipstream's script does not read `.gitignore`: a local file of test accounts (`comptes-dev.local`) or a local configuration would go with the server code. the script names them; untick them (`choisir --decocher <path>`) or propose `ecarter` at the review (point `secret`, or `autre`). Publish from the project's git repository: outside git, nothing tells which files are local, and the script refuses.
- **The declaration stays at the agency.** `.revue/application.json` names the test accounts and where their secrets are: the script never lets it go (« Jamais » in the list), nothing to untick. `actions.json`, the map and the dossier go.
- **Real data.** The dossier was surveyed on a sandbox or a local run, but a survey, a screenshot or a copied text may have brought real data in (a person's name, an e-mail address, a phone number, a file number, an amount, an address). The script lists the traces it finds in the dossier, the map, `actions.json` and `a-reprendre.md` (notes of `liste` and of the dry run); read each one, and read the dossier for the rest. A real data is a point `donnee-personnelle`, `version-client` (the dossier and the map are never set aside). The `verification/` screenshots must not go: check they are unticked or ignored by git (the script says it when they would go).
- **The agency's working notes** in `.revue/<dossier>/` (`a-reprendre.md`, a local verification script) are not for the client: propose `ecarter`.
- **Sending.** After the yes, `publier.ps1 --projet . [--dossier <id>] [--public …]`: when the project declares an application review it first runs `actions-serveur.mjs --verifier` and sends nothing if it fails, then reads the key and runs `revue-publication.mjs publier`. `--application` is still accepted and ignored. There is nothing to build again: the archive is assembled from the same files as the dry run.

## Workflow

### 1. Where things stand

Run `liste` and `liste --json`. Tell the person, in a few lines:

- which review is published (title, dossier id) and for which project key (`publier` prints it; it is `cle` in `publication.json`, otherwise the GitHub repository of `origin` without host, e.g. `LaizyIO/Suivi-Chantiers`, otherwise the folder name). That key must be declared on the project in Laizy Revue's back office (`cle_slipstream`), or the service will not find the project;
- how much goes (files, size);
- what is left to decide: meetings, files to tick, amounts, questions, the review.

If there is no review dossier, stop: the dossier comes first (skill `revue-dossier`).

### 2. The choices that change what goes

Take them in this order, one subject at a time, and run `choisir` after each answer. Each one changes what goes, so the review comes after them.

**a. Meetings, one by one.** For each meeting of `.meetings/` still "à trancher": its date, title, who attended (from its `meeting.json`), and your proposal. The script proposes a meeting with someone outside the agency's domains, and refuses an internal one or one without a participant list. A meeting that goes sends its readable transcript and its `meeting.json`; its debrief goes only as the summary the review writes. Propose **no** for a meeting where the client was not there, or where the agency discussed money or staffing. `choisir --reunion <dossier>=oui|non`.

**b. What is set aside but may go.** The list sets aside unknown folders and, outside the client's code, every name that says offre, devis, tarif or budget (it may be an offer of the agency). Show each line with its reason; the person ticks what is the client's business (`choisir --cocher "<chemin>"`) or leaves it. Propose to untick what is clearly the agency's working material that the list took (`choisir --decocher "<chemin>"`).

**c. Amounts, by group.** `liste` shows, per group, one passage per file; `liste --montants "<groupe>"` shows them all. To keep a group means "I have seen it", not "it holds no price of Laizy": the review reads it anyway.
- **The client's code** (`maquette`, `reference`, an application folder) is most often the client's data: prices of the client's products, sample amounts, a quote generator. Propose to keep it in one gesture, `choisir --garder-montants code`, after showing the person one passage per file.
- **A file that carries the agency's pricing vocabulary** (TJM, jours-homme, honoraires, "Laizy" or "chiffrage" next to an amount) is never kept by a group gesture. Show its lines. If it is a price of Laizy, propose to untick it (`--decocher "<chemin>"`), or, when the rest of the file must go, to keep it alone and let the review write a version for the client. If it is the client's data, the person keeps it alone: `--garder-montants "<chemin>"`.
- **Other groups** (vault folders, a meeting): show the passages and propose keep or untick per group (`--garder-montants "<groupe>"`, `--decocher "<chemin>"`).

**d. Questions for the client.** `liste` lists the candidates: the open questions of the dossier's stops (`arret:<id>`) and the open entries of the client's list kept by Slipstream (`liste:<id>`). Ask which ones go and in which order; none is a valid answer. `choisir --question <id> --question <id> …` (the order given is the order sent; the option replaces the previous choice).

### 3. Prepare the review

`liste --ecrire` writes `.revue/<dossier>/a-relire.json`: every file that goes (where it will be, where to read it, its sha256), the debriefs to summarise, and the files flagged by their name. Its `empreinte` must be copied into `controle.json`. Any later change of choices or of a file changes it: run `liste --ecrire` again and review again what changed (step 4, "Again").

### 4. Review

Read [references/relecture.md](references/relecture.md) first: what to look for, how to tell Laizy's prices from the client's, the format of `controle.json`, and how to write a version for the client.

1. **Cut the work.** `node <skill>/scripts/lots-a-relire.mjs --projet . > "<temp>/lots.json"` (the output is large: keep it in the temporary folder). It reads `a-relire.json` and gives:
   - `lots`: what must be read in full, in batches of about 120 kB: documents, the vault, the meetings (transcript, `meeting.json`, debrief), the dossier, every flagged file, and every code file that carries the agency's vocabulary or a possible secret. Each entry has `chemin` (to cite in a point) and `source` (to read), and, for a transcript, `lire`: **read `lire`**, the transcript rendered as the client will read it, not the raw `source`. The script writes it under `<system temp>/revue-publication/<hash>/<dossier>/` (also given as `transcriptions`);
   - `code`: the client's code with matches (amounts, e-mail addresses, internal remarks), up to 20 lines per file. You do not read these files in full; you go through the matches;
   - `codeSansCorrespondance`: the client's code with no match. These files are neither read nor shown. Name them in the final report;
   - `documents`: PDF and office files, to open one by one (a PDF with the Read tool). An office file you cannot read becomes a point `autre`, "pas relu";
   - `binaires`: images and fonts, listed and not read. A screenshot of the client's own screen is fine. An image whose name suggests an offer, a quote or the agency is a point `autre` for the person to look at.
2. **Read every batch of `lots`.** Above three batches, hand them to parallel sub-agents, one batch each. Give each the path of `references/relecture.md`, its batch entries, and this order: "Return the points as a JSON array in the format of `controle.json`, without writing any file." Collect their points, and read again yourself any point whose passage you cannot find in its file. Then go through the `code` matches yourself, and open the file around a match whenever the line alone does not settle it.
3. **Settle each file.**
   - **One version per file, and `ecarter` alone.** When the file as a whole must not go, all its points propose `ecarter`. Otherwise its points propose `version-client` with one version that removes every passage, and a doubt about a passage the version keeps proposes `garder`. Never mix `ecarter` with another proposal in one file: the script removes a file as soon as one of its points is answered `ecarter`.
   - **The dossier and the map cannot be set aside.** `.revue/<dossier>/dossier.json` and `.revue/carte.json` are played at the client's as they are sent, so they only get a version (see the reference, "A version for the client"). If the dossier as a whole is not fit for the client (it describes another client's project, or most of it is internal notes), a version cannot fix it. Write `etat: "echec"` with that reason in `erreur`, which blocks the sending, and tell the person the dossier must be rewritten (skill `revue-dossier`).
   - **A source of the mockup** (a file under the folder the mockup is built from, e.g. `maquette/src/`): the version only changes the copy of the project. The built mockup is made from the original, so the passage must also be fixed in the project, by the person, before sending. `verifier-controle.mjs` says it in its remarks, which you show with the points, and `pourquoi` may say it too. A bundler drops comments, but not strings. Step 6 searches the built mockup.
4. **Write the versions for the client**, as the reference says:
   - every debrief of `a-relire.json` gets its summary at the path given (`version`), and a point `sorte: "debrief"`, `propose: "version-client"`;
   - every other file whose problem is a passage gets its copy without that passage at `.revue/<dossier>/versions-client/<chemin>`.
5. **Write `controle.json`** in `.revue/<dossier>/`: the `empreinte` of `a-relire.json`, `etat: "fini"`, `relu_le`, and the points numbered `p1`, `p2`… in the order of the batches. If you could not finish, write `etat: "echec"` with `erreur` in one sentence, and say so. A file that cannot be read is not a reason to fail: it is a point.
6. **Check.** Run `node <skill>/scripts/verifier-controle.mjs --projet .`.
   - Its `erreurs` are your mistakes: an imprint that differs, a missing version, a version that still carries the agency's vocabulary, a dossier set aside. Fix them and run it again.
   - Its `remarques` are said to the person with the points.

   The publication script only checks a version once its point is answered, so this check is the one that counts before step 5. Then run `liste --json`: `relecture.raisons` must only say that points wait for an answer.

**Again.** When `a-relire.json` is written again, keep the points (and the person's decisions) on files whose `sha256` did not change, review the files that are new or changed, and write `controle.json` again with the new imprint. Tell the person which decisions were kept. A file that changed also comes back to the amount control (its decision is kept with the file's imprint): go back to step 2c for it first.

### 5. The person decides, point by point

Show the points in a short table: id, file (as a title when you can), kind, the passage, your proposal and, for a version for the client, what it removes. Group them when several say the same thing, and add the remarks of the check (a source of the mockup to fix in the project, a file whose points differ). The person answers each one; run `choisir --point <id>=ecarter|garder|version-client|prix-du-client`. If the person sets aside one point of a file, the whole file stays out: say so when the other points of that file were answered with a version.

- A point `prix` cannot be kept: the answers are `ecarter`, `version-client`, or `prix-du-client` if the review was wrong and it is the client's price.
- A debrief cannot be kept as it is: `version-client` or `ecarter`.
- The dossier and the map are never set aside: `version-client` (or `garder` when the point was a doubt).
- If the person changes a version, edit the file in `versions-client/`, then run `verifier-controle.mjs` and `liste` again.

Then `liste` must end with "Prêt à publier." If it does not, say what is left, in the person's words.

### 6. Dry run, then the summary

1. Check that the mockup's output folder is ignored by git (see the rules), then build and assemble without sending, the archive in the temporary folder:
   `node <skill>/scripts/revue-publication.mjs publier --a-blanc "<temp>/<projet>-<dossier>.zip"` (add `--public`, `--sans-lecture-profonde` if the person asked).
2. **The built mockup is not reviewed by step 4**, which reads the project's files. Search its output folder for the agency's vocabulary and for secrets (`TJM`, `jours-homme`, `honoraires`, `chiffrage`, `Laizy` next to an amount, `sk-`, `-----BEGIN`, `password`, `client_secret`): a comment of the source can survive in a bundle. A match stops the publication: tell the person which file of the source it comes from; it is fixed in the project by them, not by you.
3. Tell the person what will go, from the dry run's output and `liste`:
   - for whom (`client`, `laizy` or `tous`) and whether the agent may read the copy of the project (lecture profonde);
   - the project key, and that it must match the project in Laizy Revue's back office;
   - the number of files and the size; the meetings that go; the questions, in order;
   - what was removed from the mockup; the review's points and their answers;
   - that the review arrives as a **draft** in Laizy Revue, and that a draft already there for this project will be replaced, its invitations moved to the new one.
4. Ask one question: "Je l'envoie à Laizy Revue ?" Wait for a yes.

### 7. Send

On a yes, send exactly what was checked, without building again:

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File "<skill>/scripts/publier.ps1" --sans-construire [--public …] [--sans-lecture-profonde]
```

`publier.ps1` reads the agency key from the Windows credential manager (entry `laizy-revue` of the service `Slipstream`, target `laizy-revue.Slipstream`, as Slipstream keeps its keys), sets `LAIZY_REVUE_CLE` for its own process only, runs `publier`, and removes it. If `LAIZY_REVUE_CLE` is already in the environment, it is used as is. If there is no key, it stops and says how the person stores it, in their own terminal, typed in a masked prompt:

```powershell
cmdkey /generic:laizy-revue.Slipstream /user:laizy-revue /pass
```

Then report the answer of the service as the script says it (the review id, "brouillon", what the sending replaced), and what the person does next: open the draft in Laizy Revue's back office, check it, invite the client. The service address is `LAIZY_REVUE_URL` or `https://revue.laizy.io/api`; `--service` overrides it.

A refusal of the service (`4xx`, `5xx`) is reported as the script prints it. A 401 means the key is wrong or revoked; never retry with another key on your own.

### 8. Report

End with what went (or what was checked, for a dry run), what was set aside and by whom, the code files that were neither read nor matched (`codeSansCorrespondance`), the files this skill wrote in `.revue/` (they belong to the agency's work: leave them uncommitted; `publication.json` may be committed by the person, the rest is local), and what was not checked.

## Provenance

- `scripts/revue-publication.mjs`: built from Slipstream `packages/revue-publication` 0.2.0, commit `1568e7d` of `main` (9 December 2026), which publishes an application review natively (no mockup, `revue/actions.json` read by `lireActions`). The script is edited in Slipstream, built there, and copied here; its tests live there.
- `scripts/lots-a-relire.mjs`, `scripts/publier.ps1`, this file and the reference are edited here.
- The bridge `scripts/revue-application.mjs` (ADR-008) was removed with 0.2.0: what it did is in the script, except the agreement of `actions.json` with the server code, which stays in `publier.ps1` and `actions-serveur.mjs --verifier`.
