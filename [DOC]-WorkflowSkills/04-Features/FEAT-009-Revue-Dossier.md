---
title: FEAT-009 Revue dossier
type: feature
status: approved
created: 2026-11-30
updated: 2026-12-11
tags:
  - skill
  - revue
  - slipstream
---

# FEAT-009 : skill `revue-dossier`

## Ce que c'est

À la fin d'un lot (une maquette, une itération après un point client, un lot de développement), le skill écrit le **dossier de revue** du projet : une suite d'arrêts sur les vraies pages, chacun disant ce qui a changé, d'où ça vient et ce que personne n'a décidé. Slipstream le joue dans son mode Revue. Le skill tient aussi la carte du projet (`.revue/carte.json`) et vérifie avec Playwright que chaque arrêt pointe un élément qui existe.

Sortie : `<projet>/.revue/<date>-<lot>/dossier.json`, ses captures de vérification, et `.revue/carte.json`.

## D'où il vient

Écrit et mis au point dans le dépôt Slipstream pendant la FEAT-038 (mode Revue), du 20 au 23 novembre 2026, sur deux projets réels. Il y était rangé avec la documentation (`[DOC]-Slipstream/10-Archives/FEAT-038-Mode-Revue/revue-dossier/`) et n'était distribué nulle part : une conversation Claude ouverte dans un projet client ne le trouvait pas sans qu'on lui donne le chemin (constaté le 30 novembre).

## Ce qui est livré ici

- `revue-dossier/` : `SKILL.md`, `references/dossier-format.md`, six scripts (`verifier-dossier.mjs`, `verifier-carte.mjs`, `releve-ecrans.mjs`, `servir-avant.mjs`, `lancer-ensemble.mjs`, `connexion-recette.mjs`).
- La même copie pour Codex : `plugins/codex/workflow-skills/skills/revue-dossier/`.
- L'entrée dans `.claude-plugin/marketplace.json`, plugin 1.10.0.

Copie conforme de la version du dépôt Slipstream du 23 novembre 2026, sans modification.

## Mise à jour du 7 décembre 2026 (plugin 1.12.0)

Reprise des deux changements faits dans Slipstream le 6 décembre (`70b557e`, `ed96317`), pour Laizy Revue :

- **Tous les comptes de démonstration dans le dossier**, au moins tous les rôles de la carte, avec leur `accueil`, qu'un arrêt s'en serve ou non : l'agent et la visite guidée ne passent que sous un profil du dossier. `verifier-dossier.mjs` refuse un profil de la carte absent du dossier et ouvre chaque profil sans arrêt à son accueil ; `verifier-carte.mjs` en fait une erreur au lieu d'un avertissement.
- **Pages sans accès direct** : `"acces": "adresse"` sur un écran que rien n'ouvre dans l'application (modèle de mail, page d'erreur). `verifier-dossier.mjs` ouvre chacune par son adresse, sous son profil.

## Mise à jour du 9 décembre 2026 (plugin 1.13.0)

Revue de l'application réelle du client : déclaration `.revue/application.json`, relevé et vérification seulement sans données réelles, refus de ce qui dépend des données, rôles au lieu de comptes, `.revue/actions.json` tiré du code serveur. Deux scripts nouveaux (`application.mjs`, `actions-serveur.mjs`) et une référence (`references/revue-application.md`). Détail dans [[FEAT-011-Revue-Application]].

## Mise à jour du 9 décembre 2026 (plugin 1.13.2) : les arrêts à la suite

Cas réel (ML-Mlv) : deux arrêts de la même route visaient `[role=dialog]`. Joués à la suite, le second a gardé la fenêtre du premier ; la vérification, qui ouvrait chaque arrêt sur une page neuve, ne l'a pas vu.

- `references/dossier-format.md`, section « From one stop to the next » : ce que fait le lecteur entre deux arrêts (rechargement au seul changement de profil, retour à la route quand l'adresse l'a quittée, fermeture des fenêtres qui ne tiennent pas la cible), et ce que le dossier doit en tirer : une cible nomme sa fenêtre, un `saufSi` décrit l'état exact, aucun geste pour refermer.
- `SKILL.md`, étapes 3 et 7 : les mêmes règles, et la vérification en continu.
- `verifier-dossier.mjs` rejoue tous les arrêts dans l'ordre sur une seule page, comme le lecteur. Erreur : cible couverte, fenêtre étrangère ouverte, cible qui ne trouve pas le même élément que sur une page neuve. Essayé sur le dossier ML-Mlv : une copie avec les anciennes cibles échoue sur « papier », le dossier corrigé passe 48 arrêts sur 48.
- Décisions de Guillaume (9 décembre) : pas de nouveau geste ; Slipstream referme les fenêtres comme Laizy Revue ; chaque arrêt part de sa route dans les deux lecteurs. Les deux lecteurs restent à aligner sur ce comportement.

## Mise à jour du 11 décembre 2026 (plugin 1.16.0) : le chemin jouable des écrans hors menu

Laizy Revue montre chaque changement d'écran avec un curseur qui se déplace et clique (demande de Guillaume du 11 décembre 2026, FEAT-015 de Laizy Revue). Pour un écran hors menu, la carte déclare le clic qui l'ouvre : `depuis: { ecran, cible }`, ajouté au format dans visite-format 0.8.0 (FEAT-042 de Slipstream), à côté de la phrase `arrive`, qui reste.

- **`SKILL.md`, étape 6 ter** : écrire `depuis` pour chaque écran qui n'est au menu d'aucun de ses profils. Aucun clic n'y mène : pas de `depuis`, et le compte rendu le dit. Une carte d'avant se complète à la mise à jour suivante, même si les fichiers de l'écran n'ont pas changé.
- **`references/dossier-format.md`** : le champ, ses règles, et la fiche d'un licencié en exemple.
- **`scripts/verifier-carte.mjs`** :
  - Sans `--base` : `lireCarteEcrite` et `controlerCarteEcrite` de visite-format sont joués. Leurs erreurs sur `depuis` remontent, et un `depuis` que le lecteur écarterait est une erreur. Un écran hors menu sans `depuis` donne un avertissement.
  - Avec `--base` : chaque `depuis` est joué sous chaque profil de l'écran. La cible est trouvée et cliquée comme par le curseur de Laizy Revue (visible, pas couverte, clic sur ce qui est dessiné au point visé), puis l'adresse est comparée à l'`exemple` ou à la route. L'échec dit l'écran, le profil et la route obtenue.
  - Revue d'application : les clics suivent les règles des préparations (ni donnée, ni bouton qui écrit), sous la garde du réseau, et seulement à une adresse que la déclaration permet.
- **`scripts/visite-format.mjs`** (nouveau) : la lecture de la carte, tirée de l'archive `visite-format-0.8.0.tgz`. Fichier généré, qui ne se modifie pas ici ; son en-tête dit comment le refaire.
- **`scripts/page-rules.mjs`** (nouveau) : ce que les vérifications jouent dans la page, sorti de `verifier-dossier.mjs` sans changement et partagé avec `verifier-carte.mjs`.
- **Essais** : `clai/test/revue-carte.test.js`, sur une application d'essai servie en local. Ceux qui ouvrent une page demandent Playwright (`PLAYWRIGHT_DIR`, sinon celui de Laizy Revue sur le poste) et sont sautés sans lui.

Pas vérifié : une vraie application, le calque de Laizy Revue avec une carte écrite par le skill, et la version Codex.

## Source de vérité

À partir de cette version, le skill se modifie **ici**. La copie du dépôt Slipstream est une archive de sa mise au point ; la référence du format reste liée au lecteur de Slipstream (`packages/visite-format`), qui lit le dossier : un champ ajouté au format se décide là-bas et se reporte ici.

## Pas vérifié

- Le skill n'a pas été rejoué depuis ce dépôt ni depuis le plugin installé : seule la copie des fichiers est contrôlée.
- La version Codex n'a jamais été jouée.
