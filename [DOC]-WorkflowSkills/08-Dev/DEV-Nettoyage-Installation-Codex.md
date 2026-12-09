---
title: Nettoyage du marketplace et des skills personnels Codex
type: dev
status: approved
created: 2026-09-09
updated: 2026-09-09
tags:
  - codex
  - marketplace
  - maintenance
---

# Installation Codex remise en ordre

## Cause de l'erreur

Le marketplace enregistre localement sous `feature-implementation-skills` datait de mai 2026. Le depot actuel declare `workflow-skills`. La commande upgrade refuse explicitement cette difference de nom.

L'import Git doit porter sur la racine, sans chemin partiel : `.agents/plugins/marketplace.json` fournit le manifest Codex et pointe vers `plugins/codex/workflow-skills`. Le chemin partiel `plugins/codex` ne permettait pas a cette CLI de decouvrir le manifest.

## Correction validee

```powershell
codex plugin marketplace add git@github.com:LaizyIO/WorkflowSkills.git --ref main
codex plugin add workflow-skills@workflow-skills
codex plugin marketplace remove feature-implementation-skills
codex plugin marketplace upgrade workflow-skills --json
codex plugin list --marketplace workflow-skills --json
```

Resultat : version 1.5.0 installee, enabled=true, aucune erreur de mise a jour.

## Organisation

Les skills du plugin restent geres par le marketplace. L'onglet Skills contient les skills personnels independants ; les deux vues ne representent pas deux copies obligatoires du meme contenu.

Huit anciens skills UX personnels concurrents ont ete archives hors des repertoires de decouverte, dans `~/.codex/skill-archives/workflow-cleanup-20260909/`. Le vieux `source-command-doc-manager` local du depot est egalement archive et retire. Rien n'a ete detruit.

Commit Message et Make Interfaces Feel Better sont conserves. Les trois skills Magicpath independants, deja desactives, sont conserves dans leur etat.

Une nouvelle conversation charge le catalogue nettoye ; une conversation deja ouverte peut encore afficher les anciennes instructions dans son contexte. Aucun besoin de copier les skills du plugin dans les repertoires personnels.

## Liens

- [[MOC-Principal]]
- [[ADR-005-Maquettes-Images-Codex]]
