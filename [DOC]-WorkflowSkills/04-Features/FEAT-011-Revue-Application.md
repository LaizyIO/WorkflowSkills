---
title: FEAT-011 Revue d'une application réelle (revue-dossier et revue-publication)
type: feature
status: review
created: 2026-12-09
updated: 2026-12-09
tags:
  - skill
  - revue
  - laizy-revue
  - slipstream
---

# FEAT-011 — Revue d'une application réelle

Lot P6 de Laizy Revue. Depuis le 9 décembre 2026, Laizy Revue joue une revue sur l'application réelle d'un client, sous le compte de la personne (SPEC-001 de Laizy Revue, §0 D10–D12, D19, D21–D23, §5.3, §7.3, §9 ; FEAT-012 ; API-Envois, « La revue d'application »). Le premier cas est l'application d'un client, dont le dossier a été écrit à la main. Ce lot fait de ce cas le cas normal des skills [[FEAT-009-Revue-Dossier]] et [[FEAT-010-Revue-Publication]]. Plugin 1.13.0.

## Ce qui change dans `revue-dossier`

- **Reconnaître la revue d'application** : `scripts/application.mjs <projet>` dit si le projet la déclare (`.revue/application.json`) et, sinon, sur quels indices il la soupçonne (balises Laizy Revue dans le site, entrée de serveur sans `maquette/`, dossiers sans `connexion` ni compte de démonstration). La déclaration se propose et s'écrit avec la réponse de la personne.
- **La déclaration** : `origine` attendue au back-office, `environnements` (origine, `donnees` fictives | mixtes | reelles, comptes de test par rôle, où lire le mot de passe), recette d'essai, emplacement du code serveur, données fixes d'un environnement (`fixes`). Aucun secret.
- **Relevé et vérification seulement sans données réelles** : une adresse marquée `reelles` ou non déclarée est refusée par `releve-ecrans.mjs`, `verifier-dossier.mjs`, `verifier-carte.mjs` et `connexion-recette.mjs`. Les comptes de test ne servent qu'aux scripts, dans une copie jetable du dossier. Une garde du réseau arrête toute requête qui écrit et tout GET que `actions.json` ne classe pas en lecture.
- **Refus de ce qui dépend des données (§9.1)** : cible donnée par un texte absent du code (une donnée), route avec un identifiant, `remplir`, clic sur un libellé qui écrit ou sur un mot rouge du projet, `connexion` ou compte sur un rôle. Chaque refus dit la forme neutre. Avertissements : `cocher`, nombres, dates, montants, données fixes déclarées.
- **Rôles, pas comptes** : `profils` sans `valeur` ni `compte` ; les arrêts des autres rôles vont dans `a-reprendre.md` ; la vérification liste les rôles de la carte sans arrêt.
- **`.revue/actions.json`** : `scripts/actions-serveur.mjs` relève les points d'entrée du serveur (API minimales ASP.NET avec `MapGroup` et `MapIdentityApi`, contrôleurs, Express/Fastify/Hono/Koa, NestJS, Next.js), propose une classe (`lecture`, `ecrit`, `sensible`, `rouge` avec sa famille), signale les GET qui semblent écrire, garde les classes existantes, ajoute les nouvelles routes en `sensible`, retire les disparues ; `--verifier` échoue quand le code et le fichier divergent. Ce qui n'est pas classé est `sensible`.
- **Pas de « zones non lues »** (abandonnées par D21–D23).
- Nouvelle référence `references/revue-application.md` ; `SKILL.md` et `dossier-format.md` le disent.

## Ce qui change dans `revue-publication`

- **`scripts/revue-application.mjs`** (`verifier`, `publier`) : pas de maquette, manifeste `application: {}` et `maquette: null`, archive = dossier, carte, copie du projet (avec `.revue/actions.json`) et index. Voir [[ADR-008-Pont-Publication-Application]].
- `verifier` refuse : dossier non déclaré, `connexion` ou compte dans le dossier, `actions.json` absent ou en désaccord avec le code, code serveur non coché, fichier ignoré par git qui partirait. Il rappelle l'origine attendue au back-office et liste les traces possibles de données réelles (adresses, téléphones, IBAN, numéros de dossier, montants précis, dates de naissance) dans le dossier, la carte, `actions.json` et `a-reprendre.md`.
- **Le code serveur part, après la relecture** (il est écarté d'office sinon) ; la relecture y cherche secrets, prix et devis de Laizy, apartés.
- **Données réelles** : point `donnee-personnelle`, version pour le client.
- `publier.ps1 --application` envoie par le pont, avec la même clé. Rien ne part sans le oui explicite de la personne. Une revue de maquette se comporte exactement comme avant.

## Ce qui attend le format de Slipstream (lot P4)

Le `visite-format` installé (0.5.1, dans `revue-publication.mjs` et dans Laizy Revue) ne lit pas `connexion.type: "personne"` (« connexion illisible »), les motifs de route ni `attendre` (ignorés), ni les classes d'action. Les skills n'écrivent donc aucun de ces champs ; un arrêt qui a besoin d'un enregistrement reste sur la liste et va dans `a-reprendre.md`. `application.mjs` sonde le lecteur installé (`capacitesDuFormat`) : la vérification accepte ces champs le jour où il les lit.

## Vérifié (9 décembre 2026)

Sur une copie de travail de ce premier projet (clone de la branche du dossier écrit à la main, sans remote, dans le dossier temporaire de la session), jamais sur les dépôts d'origine :

- `application.mjs` reconnaît la revue (déclarée) et dit que le format installé est d'avant P4.
- `actions-serveur.mjs --ecrire` relève 167 points d'entrée ; classement relu par échantillons ; `--verifier` passe.
- `verifier-dossier.mjs --base http://localhost:5190` sur le dossier écrit à la main (avec la déclaration) : 15 ou 16 arrêts sur 16 selon l'état de la base de développement (l'arrêt « bac » vise un cas qui doit être « En cours »), 0 requête d'écriture arrêtée ; les cas du bac à sable sont signalés comme données fixes ; huit rôles de la carte sans arrêt listés à part.
- `releve-ecrans.mjs` refuse l'adresse de la machine d'essai (marquée `reelles`).
- Publication à blanc : `verifier` a trouvé `src/backend/comptes-dev.local` (ignoré par git) qui serait parti ; relecture avec six points `ecarter` (fichier de comptes, chaînes de connexion de développement, notes de l'agence) ; archive de 289 fichiers, `application: {}`, `maquette: null`, aucune entrée `maquette/`, `projet/.revue/actions.json` présent, aucun mot de passe. **Rien n'a été envoyé.**
- Non-régression : les 15 dossiers de maquette disponibles sur le poste (six projets) donnent la même sortie et le même code de sortie avec l'ancien et le nouveau `verifier-dossier.mjs`.

## Corrections après relecture (9 décembre 2026, plugin 1.13.1)

La coordination de Laizy Revue a relu `36d9007` et trouvé des gardes qui tombaient en silence. Chaque point est rejoué par `clai/test/revue-application.test.js` (projets factices, à blanc, sans clé) : 13 échecs sur 16 sur `36d9007`, 16 sur 16 après.

- **Déclaration invalide** : elle arrête désormais tout script (`exigerApplication`), au lieu de faire passer le dossier pour une maquette sans garde.
- **Relevé des routes** : n'importe quel nom de routeur, `all`, `route().get()`, préfixe d'un routeur monté, `MapMethods`, groupes chaînés (lus à parenthèses équilibrées). Ce qui ressemble à une route sans pouvoir être lu est listé (`fichier:ligne`) et fait échouer `--verifier` tant que ses routes ne sont pas écrites à la main (`main: true`, `code`).
- **`--verifier`** échoue sur une route sans `raison` (personne ne l'a classée) ; `--ecrire` crée `.revue/` au besoin.
- **Garde du réseau** : un GET sans classe est arrêté (non classé vaut `sensible`).
- **Identifiants de route** : nombres courts et empreintes reconnus ; une route fixe que le code écrit ne l'est pas.
- **Secrets de la déclaration** : recherchés partout, une seule fois chacun ; `comptes` n'associe qu'un nom de compte.
- **Publication** : le code serveur est jugé sur les fichiers qui partent vraiment (commande corrigée, parents compris) ; hors git ou si la liste ne se calcule pas, c'est un obstacle ; `.revue/application.json` ne part pas.
- `publier.ps1` reconnaît `--application` à toute place ; `dossierPourEssai` sans déclaration dit ce qui manque.
- Noms réels retirés de la référence distribuée et de cette fiche.

## `actions.json` dans la forme que lit Laizy Revue (9 décembre 2026, plugin 1.14.0)

Laizy Revue lit `.revue/actions.json` avec `lireActions` de `visite-format` 0.7.0 (`ActionsDeclarees`) : la carte de confirmation y trouve quelle requête un bouton envoie et ce qu'elle fait, la garde du réseau ce qui peut partir. Le skill écrivait une autre forme. Il n'y en a plus qu'une, celle du paquet (SPEC-001 de Laizy Revue §7.3, D24, D25 ; FEAT-014 de Laizy Revue).

- **`scripts/actions-format.mjs`** (nouveau) porte la forme : les sept familles rouges du paquet (`sortir`, `engager`, `argent`, `detruire`, `comptes`, `donnees`, `fichier`), `masse` à part, la conversion de l'ancienne forme, et les contrôles de `lireActions` reproduits (le paquet n'est pas installé dans les projets).
- **`actions-serveur.mjs --ecrire`** écrit des chemins en `:nom` (ASP.NET `{id}`, `{id:int}`, `{*reste}`, Next.js `[id]`, `[...reste]`), `rouge: [{ famille, mots }]` au lieu de `mots`, et les identifiants de famille. Un fichier de l'ancienne forme est converti, classes gardées ; `--verifier` échoue tant qu'il ne l'est pas, et ce que `lireActions` écarterait est une erreur. Les champs propres au skill (`code`, `raison`, `base`, `projet`, `maj`, `main`, `soupcon`, `famille` sur une action) restent : le paquet les ignore sans avertissement.
- **`libelles` et `effet`** : `--verifier` avertit pour une action classée `ecrit`, `sensible` ou `rouge` sans `libelles` (le texte exact du bouton, relevé sur les écrans ; `[]` si aucun bouton de la revue ne l'envoie) ou sans `effet` (en français, en mots pour la personne).
- **Ce que l'application envoie d'elle-même** (jeton, battement, télémétrie, marquage « lu ») se classe `lecture` avec sa `raison`. La garde des scripts laisse passer ces écritures déclarées, comme celle de Laizy Revue (`requetesDeLaGarde`) ; `releve-ecrans.mjs` liste par écran ce qu'elle a arrêté sans geste et après un clic ; le script propose `lecture` pour une route qui en a l'air.
- **Agir en masse n'est plus rouge** (D25) : la famille est retirée de la liste commune ; une route qui en a l'air est proposée `sensible`. Un `rouge` de projet qui nomme `masse` est signalé, puisqu'il refuse tout geste en masse même confirmé.
- **Préparations** : un clic sur un mot rouge du projet ou sur un bouton que `libelles` relie à une écriture est refusé.
- **Publication** : le pont `revue-application.mjs` reste (ADR-008 toujours en vigueur) tant que Slipstream n'a pas reconstruit son script avec la publication native d'une revue d'application et `revue/actions.json`. Il passe par `--verifier` : un `actions.json` de l'ancienne forme bloque désormais la publication jusqu'à `--ecrire`.
- Tests ajoutés (`clai/test/revue-application.test.js`, M) : un fichier écrit par `--ecrire`, puis classé, est lu par le vrai `lireActions` de `visite-format` 0.7.0 (paquet vendu par Laizy Revue, lu sans rien y modifier) sans avertissement ; conversion d'un fichier de l'ancienne forme ; action qui écrit sans `libelles` signalée ; `masse` absente de la liste rouge, identique à celle du paquet ; garde qui laisse passer une écriture classée `lecture`.

## Publication native par Slipstream, le pont retiré (9 décembre 2026, plugin 1.15.0)

Slipstream publie lui-même une revue d'application depuis `packages/revue-publication` 0.2.0 (`1568e7d` sur son `main`). Le script, construit depuis ce commit dans une copie à part (rien n'est modifié dans Slipstream), remplace celui du 5 décembre dans les deux copies du skill ; `scripts/revue-application.mjs` est retiré et [[ADR-008-Pont-Publication-Application]] est remplacé.

Ce que vérifiait le pont, et ce que fait le script :

| Contrôle du pont | Script 0.2.0 |
|---|---|
| Déclaration présente, `"revue": "application"` | oui ; une déclaration illisible devient un obstacle (le pont la prenait pour une revue de maquette) |
| Dossier déclaré dans `dossiers`, `dossier.json` présent | oui |
| Ni `connexion` ni compte ou valeur sur un rôle | oui |
| `actions.json` présent | **non** : absent, c'est une note (« les cartes n'annonceront rien »). Gardé par `actions-serveur.mjs --verifier`, qui échoue sans fichier |
| `actions.json` d'accord avec le code du serveur | **non**, volontairement. Gardé dans le skill : `publier.ps1` lance `actions-serveur.mjs --verifier` avant de lire la clé et n'envoie rien s'il échoue ou s'il est introuvable |
| Origine attendue au back-office (note) | oui |
| Code du serveur qui part, jugé sur les fichiers qui partent, avec la commande `choisir` | oui |
| Liste des fichiers qui ne se calcule pas : obstacle | oui (le script s'arrête) |
| `.revue/application.json` qui partirait : obstacle, à décocher | mieux : jamais envoyée (rang « Jamais »), rien à décocher |
| Fichier ignoré par git qui partirait, git qui ne répond pas | oui |
| Traces de données réelles (note) | oui, mêmes motifs |
| `verification/` présent : note | note seulement s'il part |
| Manifeste sans `maquette/` ni `maquette` | oui, par construction |
| — | en plus : `actions.json` (ou sa version pour le client) passé par `lireActions`, un avertissement est un obstacle ; `actions.json` ne s'écarte pas à la relecture ; il part sous `revue/actions.json` |

- **`publier.ps1`** n'a plus qu'un chemin : `revue-publication.mjs publier`. Si le projet déclare une revue d'application, il exige d'abord `actions-serveur.mjs --verifier`. `--application` est accepté et ignoré.
- **SKILL et références** : `liste`, la marche à blanc et `actions-serveur.mjs --verifier` remplacent `revue-application.mjs verifier` ; la déclaration n'est plus à décocher.
- **Format installé** : le lecteur du script 0.2.0 lit `connexion « personne »` et le motif de route avec `attendre` ; `application.mjs` le dit et la vérification les accepte désormais (`capacitesDuFormat`). Le SKILL de `revue-dossier` ne les interdit plus.
- **Vérifié** : tests `clai/test/revue-application.test.js` (23 sur 23) — C, D, F rejoués sur `liste --json` du script, publication à blanc d'une revue d'application (`revue/actions.json` présent, ni `maquette/`, ni `.revue/application.json`, ni fichier ignoré), revue de maquette inchangée (maquette construite, pas de `revue/actions.json`), `publier.ps1` qui arrête un `actions.json` en désaccord avant d'envoyer et passe un projet d'accord au script. À la main, sur un projet de maquette fictif : archives à blanc de l'ancien et du nouveau script identiques (mêmes entrées, même manifeste hors date et nom du dossier).

## Pas vérifié

- Le bac à sable réel de la machine d'essai (la même machine porte une étude aux données réelles) : ni relevé ni vérifié, par construction.
- Un envoi réel à Laizy Revue (rien n'est envoyé à `revue.laizy.io` dans ces lots), et la lecture de l'archive par `lireEnvoi` du service (seules ses règles d'entrées ont été comparées à la main).
- Les champs du lot P4 sur un vrai dossier : le lecteur installé les lit, la vérification les accepte, aucun dossier ne les a encore joués.
- La version Codex (copie conforme, jamais jouée).
- Le classement complet de `actions.json` du premier projet : propositions du script et corrections ponctuelles, pas une lecture de chaque point d'entrée. Son fichier est encore dans l'ancienne forme : `--ecrire` le convertit, et ses `libelles` restent à relever sur les écrans du bac à sable.
- La séparation « sans geste / après un clic » du relevé sur une vraie application (seule la garde est testée, sur une page simulée).
