---
title: FEAT-010 Revue publication
type: feature
status: review
created: 2026-12-05
updated: 2026-12-11
tags:
  - skill
  - revue
  - laizy-revue
  - slipstream
---

# FEAT-010 : skill `revue-publication`

## Ce que c'est

Le skill publie une revue pour le client dans Laizy Revue, depuis un projet qui a un dossier de revue (`.revue/<dossier>/dossier.json`, écrit par `revue-dossier`, FEAT-009). Il guide la personne dans les choix de ce qui part :
- les réunions, une par une ;
- ce qui est écarté d'office mais peut partir ;
- les montants, par groupe ;
- les questions à poser au client.

Il relit ensuite tout ce qui quitterait l'agence : prix et devis de Laizy, secrets, apartés et jugements dans les réunions, autres clients, données personnelles, ce qui n'est pas pour le client. Il écrit `controle.json` et les versions pour le client, fait trancher chaque point par la personne, vérifie l'archive à blanc, et n'envoie qu'après un oui explicite.

Contrat avec le script : `[DOC]-Slipstream/03-Architecture/ARCH-Envoi-d-une-revue.md` (dépôt Slipstream). Règles de fond : cahier des charges de Laizy Revue, CDC-001, §3.7 et §7.

## Ce qui est livré

- `revue-publication/SKILL.md` : le déroulé en huit étapes et les règles qui tiennent partout :
  - n'écrire que dans `.revue/`, sauf la construction de la maquette, annoncée et vérifiée ignorée par git ;
  - la personne décide ;
  - un oui explicite avant l'envoi ;
  - jamais de passage outre proposé ;
  - la clé jamais montrée.
- `revue-publication/references/relecture.md` : ce que la relecture cherche (les huit sortes de points), comment distinguer les prix de Laizy de ceux du client, les formats `a-relire.json` et `controle.json`, et comment écrire une version pour le client (fichier, transcription, JSON, débrief).
- `revue-publication/scripts/` :
  - `revue-publication.mjs` : le script de publication, construit dans Slipstream et copié ici ;
  - `lots-a-relire.mjs` : découpe la relecture en lots à lire en entier, code à balayer, documents et binaires, et rend les transcriptions lisibles dans le dossier temporaire ;
  - `verifier-controle.mjs` : contrôle le rapport avant que la personne réponde, puisque le script ne vérifie une version qu'une fois son point répondu ;
  - `publier.ps1` : lit la clé de l'agence dans le Gestionnaire d'identifiants de Windows (`laizy-revue.Slipstream`) et envoie.
- La même copie pour Codex : `plugins/codex/workflow-skills/skills/revue-publication/`.
- L'entrée dans `.claude-plugin/marketplace.json`, plugin 1.11.0.
## Mise à jour du 9 décembre 2026 (plugin 1.13.0)

Publication d'une revue d'application : sans maquette, par le pont `scripts/revue-application.mjs` ([[ADR-008-Pont-Publication-Application]]), code serveur après relecture, origine rappelée, fichiers ignorés par git refusés, recherche de données réelles. `publier.ps1 --application`. Détail dans [[FEAT-011-Revue-Application]].

## Mise à jour du 9 décembre 2026 (plugin 1.15.0)

`scripts/revue-publication.mjs` repris de Slipstream `revue-publication` 0.2.0 (`1568e7d`), qui publie lui-même une revue d'application avec `revue/actions.json` ; le pont est retiré ([[ADR-008-Pont-Publication-Application]] remplacé). `publier.ps1` vérifie `actions.json` contre le code du serveur avant d'envoyer une revue d'application ; `--application` est accepté et ignoré. Une revue de maquette part comme avant (archive identique à blanc).

## Mise à jour du 11 décembre 2026 (plugin 1.16.0)

`scripts/revue-publication.mjs` reconstruit avec visite-format 0.8.0 (sources de `revue-publication` 0.2.0 inchangées) : seule différence, la lecture du champ `depuis` de la carte ([[FEAT-009-Revue-Dossier]]). La carte part comme avant, telle qu'elle est dans le projet.

## Source de vérité

Le skill, sa référence et ses trois scripts propres se modifient ici. `revue-publication.mjs` se modifie dans Slipstream (`packages/revue-publication`, avec ses tests), se construit là-bas (`pnpm --filter revue-publication build`), puis se recopie ici.

## Vérifié

Essai de bout en bout le 5 décembre 2026, sur deux projets d'essai montés dans un dossier temporaire, jamais sur un projet client. Le projet d'essai est une association de randonneurs avec une maquette, un vault, une réunion avec le client et une réunion interne. Ses pièges :
- un `.env` ;
- un TJM laissé en commentaire dans la maquette ;
- un compte rendu avec un aparté, un jugement, un prix de Laizy et un autre client ;
- une transcription où l'agence donne son chiffrage ;
- un débrief avec une partie « pour l'équipe ».

**La relecture a été faite deux fois par une session neuve qui ne connaissait que le skill.**
- La première a relevé trois fuites dans le script de Slipstream, corrigées là-bas (`fix/revue-publication-fuites`) :
  - le dossier joué chez le client partait dans sa version d'origine ;
  - le rapport partait avec les passages qu'il cite ;
  - un fichier écarté revenait selon l'ordre des réponses.
- Elle a aussi relevé une dizaine d'imprécisions du skill, corrigées ici, et a conduit à écrire `verifier-controle.mjs`.
- La seconde n'a laissé que des points de rédaction, corrigés.

**La suite a été jouée en tenant le rôle de la personne :**
- les réponses aux points ;
- l'envoi à blanc ;
- le TJM retrouvé dans la maquette construite à l'étape 6 ;
- la source corrigée dans le projet, la relecture reprise, le montant revenu au contrôle puis gardé ;
- un nouvel envoi à blanc, sans rien de Laizy ni de secret dans l'archive.

**Ce que contient l'archive :**
- le dossier joué est la version pour le client ;
- le rapport est sans passages ;
- la transcription est sans le chiffrage ;
- le débrief part en résumé.

**L'envoi par `publier.ps1` contre un faux service local :**
- la clé est lue dans une entrée d'essai du coffre, posée puis retirée ;
- le service reçoit la bonne clé, l'en-tête `x-envoi-format` et `manifest.json` en première entrée ;
- la réponse est dite, avec le brouillon remplacé ;
- une clé absente donne le message qui dit comment l'enregistrer ;
- une mauvaise clé donne un 401 dit sans la clé.

**Seuls fichiers écrits dans le projet d'essai :** ceux de `.revue/`, et la sortie de la maquette, ignorée par git.

## Pas vérifié

- Un vrai service Laizy Revue : l'envoi est essayé contre un faux service local.
- Un projet réel : l'essai porte sur un projet d'essai, pas sur un projet client.
- La version Codex, jamais jouée.
- Un projet dont la relecture demande plusieurs lots, donc des sous-agents en parallèle.
