---
title: ADR-008 Un pont pour publier une revue d'application sans maquette
type: adr
status: review
created: 2026-12-09
updated: 2026-12-09
tags:
  - revue
  - laizy-revue
  - architecture
---

# ADR-008 — Publier une revue d'application par un pont

## Contexte

`revue-publication/scripts/revue-publication.mjs` est construit dans Slipstream (`packages/revue-publication`) et copié ici. Il construit toujours une maquette et écrit toujours `manifest.maquette`. Laizy Revue refuse une archive qui porte `application` et `maquette` ensemble, ou des entrées `maquette/` dans une revue d'application. Slipstream ne peut pas être modifié dans ce lot (P6).

## Décision

`revue-publication/scripts/revue-application.mjs` charge le texte du script de Slipstream, remplace **la seule ligne** du manifeste qui décrit la maquette par une ligne conditionnelle (`application: {}`, `maquette: null` pour une revue d'application), ajoute l'export de ses fonctions internes (`preparer`, `assembler`, `envoyer`…), et les appelle sans construire de maquette. Les choix, la relecture, `controle.json`, l'empreinte et l'envoi restent ceux du script de Slipstream.

Si la ligne ou une des fonctions change dans Slipstream, le pont refuse de publier et le dit. `actions.json` voyage dans la copie du projet (`projet/.revue/actions.json`), parce que le service n'accepte pas d'autre entrée sous `revue/`.

## Conséquences

- Une revue de maquette ne passe jamais par le pont : rien ne change pour elle.
- Le correctif durable appartient à Slipstream (`packages/revue-publication`, option `application` de `publier`, lecture de `.gitignore`) ; le pont sera retiré alors.
- Le script de Slipstream ne lit pas `.gitignore` : le pont ajoute un obstacle pour tout fichier ignoré par git qui partirait.
