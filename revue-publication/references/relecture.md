# The review before publication

What the skill reads, what it looks for, and the two files it shares with the publication script. The script's side is in Slipstream, `[DOC]-Slipstream/03-Architecture/ARCH-Envoi-d-une-revue.md`; a field added there is reported here.

## The script

```
node revue-publication.mjs liste    [--projet .] [--dossier <id>] [--ecrire] [--montants <groupe>|tout] [--json]
node revue-publication.mjs choisir  [--cocher <chemin>] [--decocher <chemin>] [--reunion <dossier>=oui|non]
                                    [--reunions-par-defaut] [--question <id>]…
                                    [--garder-montants <fichier>|<dossier>|<groupe>|code|tout]
                                    [--point <id>=ecarter|garder|version-client|prix-du-client]
node revue-publication.mjs publier  [--public client|laizy|tous] [--sans-lecture-profonde] [--sans-construire]
                                    [--passer-outre "<raison>"] [--a-blanc <archive.zip>] [--service <url>] [--json]
```

- `liste` says what goes, what is set aside and why, the amounts found, the state of the review, the candidate questions and what still prevents sending. `--ecrire` writes `a-relire.json`.
- `choisir` keeps the choices in `.revue/publication.json` and the answers to the review's points in `controle.json`. Options can be repeated; `--question` replaces the list of questions with the ones given, in order.
- `publier` builds the mockup, applies the review, assembles the archive and sends it to `POST <service>/envois` with `LAIZY_REVUE_CLE`. `--a-blanc` writes the archive and sends nothing.

### What goes: three ranks

Every element of the project (root, the vault `[DOC]-*`, `.meetings/`, `.revue/`) gets a rank from its name:

- **jamais** (never, cannot be ticked): secrets (`.env*`, keys, certificates, "secret", "password", test accounts), `.git`, `.suivi`, `.claude`, `CLAUDE.md`, `AGENTS.md`, the agency's estimate ("estimation", "chiffrage", "proposition commerciale"), the backstage of a meeting (`cards.json`, `chat.jsonl`, `prises/`, `repetitions/`, `script.json`…), build and work folders, the publication's own files;
- **écarté d'office** (set aside, can be ticked): outside the client's code, a name that says offre, devis, tarif, budget, pricing, quote; `backend`, `server`; infrastructure, tests, `scripts`, `tools`, `poc`; videos; the vault's `08-Dev` and `10-Archives`; a meeting's preparation and debrief; **any unknown folder or file**;
- **emporté d'office** (goes, can be unticked): the vault `01` to `07`, `09`, `11`; `reference`, `maquette`, `.revue`, `DESIGN.md`; a meeting's transcript and `meeting.json`.

In the client's code (`maquette`, `reference`, and `backend` or `server` when ticked) and in the review dossier, a name that says offre, devis, tarif or budget follows its folder and goes: it is a function of the client. Everywhere it is **flagged**, and listed in `signales` for the review.

## What to look for

Read every file as if the client's manager, and their IT provider, will read it next to the agency's name. Each finding is a **point**. A point quotes the passage as it is, says why in one sentence, and proposes what to do.

| `sorte` | What it is | Examples | Usual proposal |
|---|---|---|---|
| `prix` | **A price or the pricing of Laizy**: what the agency bills or counts | the project's price, a day rate (TJM), the agency's margin or discount, man-days, an estimate, the agency's offer or quote to the client, the project's budget on the agency's side, "on a chiffré ça à…" in a meeting | `ecarter`, or `version-client` when the rest of the file must go |
| `aparte` | Something said or written for the team only | "entre nous", "note pour l'équipe", "ne pas leur dire", a remark before or after the meeting while the client was not listening, a strategy to sell more | `version-client` |
| `jugement` | A judgment on the client, their people or their organisation | "le bureau est mal organisé", "la présidente hésite", "client difficile" | `version-client` |
| `secret` | Anything that opens a door | an API key, a token, a password, a connection string, a private key, a test account with its password | `ecarter` (or `version-client` without it); tell the person the secret must also be revoked if it was ever shared |
| `autre-client` | Another client of the agency, or their data | "comme chez Menuiseries Arvor", another client's screens, names or figures | `version-client` |
| `donnee-personnelle` | Personal data of people outside the client's project, and any real data of an application review | a candidate's CV, a personal phone number of someone who is not the client's contact, the agency's staffing notes; a real name, address, file number or amount copied from the application into the dossier | `version-client` or `ecarter` |
| `debrief` | Every debrief listed in `a-relire.json` | | `version-client` (always) |
| `autre` | Anything else that is not for the client, and anything you could not read | a file you could not open ("pas relu"), an image named like an offer of the agency, internal tooling notes | `ecarter`, or `garder` with the reason of the doubt |

**What is not a point.** The agency's own people as the client knows them (the organiser of a meeting, an `@laizy.io` address in `meeting.json`). The client's own business is theirs: the prices of their products, their offers and quotes generator, sample amounts in the mockup, a margin the application computes for them, the names and roles of their staff, decisions taken with them, open questions to them. Do not raise a point to be safe: every point costs the person a decision. A doubt is a point whose `pourquoi` says the doubt.

### Laizy's prices and the client's

This is the rule of Laizy Revue's specification, §7: a price of Laizy never leaves, the client's prices do. Neither a file name nor the amount control decides it; you do, from what the text says.

- **Ask who pays whom.** An amount the agency charges or counts (days, rates, an envelope, a discount granted to the client) is Laizy's. An amount the client charges its own customers, or that its application computes, is the client's.
- **Files listed in `signales`** (a name that says offre, devis, tarif or budget) are read in full, even in the code. A flagged folder is flagged for everything it holds.
- **A file the amount control locked** (it carries TJM, jours-homme, honoraires, or "Laizy" or "chiffrage" next to an amount) and that the person kept alone is read in full.
- **The person's choices at the amount control do not count.** Keeping a file there means "seen", not "no price of Laizy".
- **A point `prix` means "a price of Laizy".** The script refuses to keep it as it is. When you are not sure, still use `prix` and say the doubt in `pourquoi`; the person answers `prix-du-client` if it is the client's.
- **In a meeting transcript**, the agency's side speaks as `Agence` (`speaker: "me"` in the JSON lines), the client as `Réunion` (`them`). An amount said by the agency about its own work is Laizy's, even if the client heard it: the transcript goes to more people than were in the room.

### Where problems hide

- **Meeting reports and debriefs**: a "pour l'équipe" section, a note at the end, a remark on a person.
- **Transcripts**: the minutes before the client joins and after they leave, a side remark, the agency's figures.
- **The vault**: decision records that compare suppliers, features named after a person, resources folders with documents of another client.
- **Code**: comments (`// Laizy`, `// TODO facturer`), seed data copied from another client, a key in a configuration file, a real e-mail address in test data.
- **The dossier** (`.revue/<dossier>/dossier.json`): its texts were written for the agency's own review, and the client will play it stop by stop. A stop can say "nobody decided this, we added it to sell the premium option", speak to the person ("à toi de dire si tu la présentes comme acquise"), or say who made it ("Claude l'a intégrée", "une proposition de Claude"). Words addressed to the agency's person are `aparte`. Naming Claude or the agent as the author is `aparte` as well: the client deals with the agency, and the version says "une proposition de l'agence, à valider" instead. Its questions to the client (`ouvert`) are sent as questions: read them as the client will.
- **The server code of an application review** (it goes only then, see the skill): connection strings and passwords in `appsettings*.json`, a design-time factory or a default value in code (`?? "Host=…;Password=…"`), keys in configuration, a local file of test accounts, seed data with real people. A wrong password in a test that checks a refusal is not a secret. Internal asides in comments read as in any code.
- **Real data in an application review.** The dossier, the map, `actions.json` and the agency's notes were written while surveying an application: a survey, a screenshot or a copied text may carry a real person's name, an e-mail address, a phone number, a file number, an amount or an address of a real study. The publication script lists the traces it finds (notes of `liste` and of the dry run); read them and the dossier's texts. Each real data is a point `donnee-personnelle`, proposed `version-client` (the dossier and the map cannot be set aside); the version writes what the screen does, without the value. The data of a sandbox or of a local test base (accounts on `.test`, the sandbox's fixed cases) is not real data.

## `a-relire.json` (written by the script)

```jsonc
{
  "version": 1,
  "dossier": "2026-12-01-presentation-client",
  "ecrit_le": "2026-12-04T10:00:00.000Z",
  "empreinte": "<sha256 of what goes>",               // copy it as is into controle.json
  "fichiers": [
    { "chemin": "[DOC]-Projet/01-Specs/CDC-001.md",   // where it will be in the copy: cite this in a point
      "source": "[DOC]-Projet/01-Specs/CDC-001.md",   // where to read it, relative to the project
      "sha256": "…", "octets": 1234, "sorte": "copie" },
    { "chemin": ".meetings/2026-11-18-atelier-client/transcription.md",
      "source": ".meetings/2026-11-18-atelier-client/transcript.jsonl",
      "sha256": "…", "octets": 456, "sorte": "transcription" }   // JSON lines {t, speaker, text}
  ],
  "debriefs": [
    { "reunion": "2026-11-18-atelier-client",
      "source": ".meetings/2026-11-18-atelier-client/debrief.md",
      "version": ".revue/2026-12-01-presentation-client/versions-client/.meetings/2026-11-18-atelier-client/resume.md" }
  ],
  "signales": [
    { "chemin": "maquette/src/pages/devis.tsx", "dossier": false, "code": true, "signal": "…" }
  ]
}
```

## `controle.json` (written by the skill)

```jsonc
{
  "version": 1,
  "empreinte": "<the one of a-relire.json>",
  "etat": "fini",                        // or "echec", with "erreur": "<one sentence>"
  "relu_le": "2026-12-04T10:05:00.000Z",
  "points": [
    { "id": "p1",
      "fichier": "[DOC]-Projet/07-Meetings/CR-2026-11-18-atelier.md",   // the `chemin` of a-relire.json
      "passage": "le client semble pressé",                              // as it is in the file, 300 characters at most
      "sorte": "jugement",
      "pourquoi": "Un jugement de l'équipe sur le client.",              // French, one sentence, for the person
      "propose": "version-client",                                        // ecarter | garder | version-client
      "version": ".revue/2026-12-01-presentation-client/versions-client/[DOC]-Projet/07-Meetings/CR-2026-11-18-atelier.md" },
    { "id": "p2", "fichier": ".meetings/2026-11-18-atelier-client/debrief.md", "passage": "…",
      "sorte": "debrief", "pourquoi": "…", "propose": "version-client",
      "version": ".revue/2026-12-01-presentation-client/versions-client/.meetings/2026-11-18-atelier-client/resume.md" }
  ]
}
```

- Ids are `p1`, `p2`… in the order of the batches given by `lots-a-relire.mjs`. Never write `decision` or `decide_le`: they are the person's, written by `choisir --point`.
- **One passage, one point.** Several passages of the same kind in one file (three sentences that name Claude as the author) may share one point that quotes the first and says "et N autres passages du même genre". When one sentence is several things at once (an aside that gives a price of Laizy and names another client), write one point with the most serious kind, in this order: `prix`, `secret`, `autre-client`, `donnee-personnelle`, `aparte`, `jugement`, `autre`. Name the others in `pourquoi`.
- **A debrief's point** quotes the first passage its summary leaves out. When there was nothing internal to leave out, it quotes the debrief's first line and `pourquoi` says "Le débrief ne part qu'en résumé ; rien d'interne n'y était.".
- `controle.json` is sent with the archive **without** `passage` and `pourquoi` (the script strips them): quote freely, the passages stay on the agency's machine.
- `fichier` is the `chemin` of `a-relire.json` (for a debrief, its `source`). For a transcript, `chemin` is `.meetings/<r>/transcription.md` and the passage is quoted from the `text` of a line.
- Several points of one file that need a version share that one `version`.
- Write the file as UTF-8 without a byte order mark, with `JSON.stringify(…, null, 2)` formatting.

## A version for the client

It replaces the file in the copy of the project, at the same path. It is the file **minus** what must not go, not a rewrite.

- **Any file**: copy it to `.revue/<dossier>/versions-client/<chemin>` and remove only the passages of its points (a sentence, a bullet, a section). Keep titles, structure and everything else word for word. When a removed sentence carried something the client needs (a decision taken with them), keep that part in neutral words. Never add anything new.
- **A transcript** (`chemin` ends in `transcription.md`): copy the file at `lire` (the transcript as the script renders it: front matter, title, one `[HH:MM:SS] Agence|Réunion : texte` line per sentence, blank lines between) and delete the lines of the points, nothing else. Write it at `.revue/<dossier>/versions-client/.meetings/<r>/transcription.md`.
- **A JSON file** (the dossier, the map, a data file): edit the strings in place, and keep keys, ids, targets (`cible`), order and the 2-space formatting. Never remove a stop or change where it points. When removing a passage would leave a required text empty or broken (a stop's text, an alert that is entirely an internal note), replace it with a short neutral wording that adds no fact ("une proposition de l'agence, à valider", "à confirmer avec vous"). That is the only place where words may be added. The version must still parse; the script refuses a dossier or a map that does not read.
- **A debrief**: write the summary at the `version` path of `a-relire.json` (`…/versions-client/.meetings/<r>/resume.md`), in French: a first line `# <meeting title>, <date as in the folder name, AAAA-MM-JJ>`, then `## Décisions`, `## Ce qui est convenu pour la suite` (who does what, when), `## Questions encore ouvertes`. Only what the debrief says and was said with the client: no internal notes, no judgment, no price of Laizy, no staffing. Leave out a section the debrief has nothing for; never fill it.
- **No version may carry the agency's pricing vocabulary** (TJM, taux journalier, jours-homme, j/h, honoraires, or "Laizy" or "chiffrage" next to an amount): the script refuses it.
