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

## Pas vérifié

- Le bac à sable réel de la machine d'essai (la même machine porte une étude aux données réelles) : ni relevé ni vérifié, par construction.
- Un envoi réel à Laizy Revue, et la lecture de l'archive par `lireEnvoi` du service (seules ses règles d'entrées ont été comparées à la main).
- Les champs du lot P4 (pas livrés).
- La version Codex (copie conforme, jamais jouée).
- Le classement complet de `actions.json` du premier projet : propositions du script et corrections ponctuelles, pas une lecture de chaque point d'entrée.
