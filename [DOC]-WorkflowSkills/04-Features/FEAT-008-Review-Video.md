---
title: FEAT-008 Skill review-video, vidéo explicative de revue
type: feature
status: review
created: 2026-11-17
updated: 2026-11-17
tags:
  - skills
  - video
  - revue
  - remotion
  - azure-speech
---

# FEAT-008 — Skill `review-video`

## Demande

Guillaume, 17 novembre 2026 : disposer d'un skill qui produit une vidéo explicative d'une application ou d'une maquette en marche, pour la relire sans la parcourir à la main. Usages visés : fin de maquette après un cahier des charges (audit), revue d'une implémentation, reprise du travail d'un collègue, à n'importe quelle étape d'un projet. Le format de la première vidéo (projet iReseau, maquette NOVA) est conservé ; d'autres modes seront étudiés ensuite. La place du skill dans le workflow d'ensemble n'est pas encore décidée : il est utilisable seul.

## Contrat

- Skill `review-video/` à la racine, déclaré dans `.claude-plugin/marketplace.json`, avec copie identique pour Codex ; plugin 1.9.0.
- Une vidéo explique chaque écran : à quoi il sert, comment il fonctionne, d'où vient la règle, ce qui est supposé. L'application réelle est filmée, cadrée par des zooms, avec voix off et sous-titres.
- Tout ce qui dépend du projet tient dans `video.config.json` (adresse, marque, profils, voix) et `script/narration.json` (texte dit, gestes, cartons) ; le gabarit `assets/template/` ne contient aucun élément propre à un client.
- La voix est la seule étape payante : estimation, accord de l'utilisateur, puis synthèse ; `synthesize.mjs` n'envoie rien sans `--yes`.
- Voix et tournage sont incrémentaux (texte modifié ; voix, gestes ou moteur modifiés). Le rendu final se fait dans Chrome lui-même (moteur web de Remotion), avec repli `--classique`.
- Rendu toujours dans Chrome ; Laizy compte au plus 3 personnes, la licence gratuite de Remotion s'applique (`"free-license"`, pas de clé). `--classique` seulement en dernier recours.
- Tournage toujours dans une fenêtre de navigateur de bureau en 1920×1080 (écran de développeur), capturée à 1,75× : la présentation CNCJ, filmée dans une fenêtre plus petite, avait une mise en page fausse car l'application n'est pas responsive.
- Vérifications obligatoires avant livraison, et mention explicite de ce qui n'a pas pu être vérifié (écoute de la voix).

## Origine et mesures

Gabarit extrait du projet `D:\iReseau\video\nova-demo`, lui-même repris de l'enregistreur de la vidéo Campus (`D:\FFPGV\video\campus-demo`). Le projet NOVA a été rebasculé sur le gabarit pour le valider : 22 scènes filmées sans échec, vérification de types et estimation conformes.

Mesures du 17 novembre (i7-8700K, Radeon RX 9060 XT), détaillées dans `review-video/references/performance.md` :

- Tournage de 22 scènes : environ 15 min avant, 3 à 4 min à 3 scènes en parallèle avec encodage matériel en arrière-plan.
- Rendu classique : la carte graphique n'apporte rien et plus de 4 onglets ralentit.
- Rendu dans le navigateur : vidéo entière de 8 min 37 en 5 min 46, contre 20 à 30 min estimées ; image conforme sur les scènes filmées. Les images de marque doivent être en PNG (SVG mal rendus). Le cache de rendu par scène, écrit puis jamais validé, a été retiré.

- Fenêtre 1920×1080 (copie du projet CNCJ, 4 scènes, 3 en parallèle) : capture à 2× (3840×2160) saccadée même seule (120 à 199 ms), à 1,75× fluide (70 à 80 ms) et nette pour un zoom à 2,15×.

## Reste à faire

- Décider où le skill s'insère dans `feature-workflow` et dans le workflow d'audit.
- Autres formats (résumé court, revue d'un diff, version client) à explorer.
- Sous-titres calés sur la longueur des phrases, pas sur la voix réelle.
