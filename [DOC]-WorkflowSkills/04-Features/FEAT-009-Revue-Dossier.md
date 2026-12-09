---
title: FEAT-009 Revue dossier
type: feature
status: approved
created: 2026-11-30
updated: 2026-12-09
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


## Source de vérité

À partir de cette version, le skill se modifie **ici**. La copie du dépôt Slipstream est une archive de sa mise au point ; la référence du format reste liée au lecteur de Slipstream (`packages/visite-format`), qui lit le dossier : un champ ajouté au format se décide là-bas et se reporte ici.

## Pas vérifié

- Le skill n'a pas été rejoué depuis ce dépôt ni depuis le plugin installé : seule la copie des fichiers est contrôlée.
- La version Codex n'a jamais été jouée.
