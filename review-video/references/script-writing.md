# Writing the script

`script/narration.json` is the source of the whole video: one entry per scene, in order.

```json
{
  "id": "07-panier",
  "type": "vue",
  "titre": "Panier",
  "profil": "club",
  "route": "/panier",
  "visuel": "Zoom sur la ligne en erreur, puis sur les trois contrôles ; clic sur « Valider ».",
  "texte": "Le panier est l'écran le plus important. Chaque ligne réserve la licence dès qu'elle y entre…"
}
```

- `id` orders the scenes (`00-`, `01-`…) and names the voice and clip files. Keep ids stable: renaming one re-bills its voice.
- `type`: `"vue"` for a filmed screen, `"carton"` for an animated card (introduction, section opening, conclusion).
- `texte` is what the voice says, and also the subtitles (one sentence at a time).
- `visuel` describes, in words, what must be seen while the text is spoken. Write it with the text: it is the brief for the gestures of `journeys.mjs`.
- `profil` is a key of `personnes` in the config; the frame shows who is logged in and highlights a change of profile.

## Structure of a video

1. **Introduction card**: what the product is, for whom, what the video covers, and what is fictitious (data, simulated date).
2. **Shared frame** (once): navigation, what stays visible everywhere, how to switch profile.
3. **One scene per screen**, in the order a user meets them, grouped by profile. Announce a change of profile in the sentence that opens it.
4. **Conclusion card**: the few ideas to keep, and what remains open.

Cover every screen the subject contains. For a review of a change rather than a whole product, keep the same structure but only the screens that changed, and say in the introduction what was there before.

## What each scene must say

A reviewer needs two things per screen, in this order:

1. **What it is for**: the question the screen answers or the task it serves, in one sentence. "This screen answers one question: where is my renewal?"
2. **How it works**: what triggers what, the rule behind it, and why it is built this way. Name the rule, not the widget: "a licence that fails leaves the basket without blocking the others", not "there is a red badge".

Then, when relevant:

- **Where it comes from**: the requirement it implements, said plainly ("the requirements ask for…").
- **What is assumed**: anything the source does not specify must be said as an assumption, so the reviewer knows what to challenge. A review video that hides its assumptions misleads.
- **What is elsewhere**: if a neighbouring responsibility lives in another module, one clause is enough.

## Writing for the ear

- Short sentences, one idea each, subject first. The listener cannot re-read.
- 35 to 70 words per screen (15 to 25 seconds). A screen that needs more is two scenes.
- Spell out what a voice would mangle: numbers in words when ambiguous ("quinze juin deux mille vingt-sept"), acronyms the way they are said.
- No element names nobody says aloud ("the CTA", "the sidebar component"). Describe by position or role: "à droite, la liste des choses à faire".
- Use the product's own vocabulary, exactly as in the requirements.
- No filler openings ("Dans cette vidéo, nous allons voir…" once, in the introduction, is enough) and no praise of the product: the reviewer is judging it.

## Cards

A card scene carries a `carton` object; every `at` is a share of the voice (0 to 1) at which the element appears, so that it shows up when the voice mentions it.

```json
"carton": {
  "titre": "NOVA", "grand": true,
  "sousTitre": "La maquette du moteur de licences, vue par vue",
  "blocs": [
    { "at": 0.30, "texte": "Vie des clubs", "detail": "développée par la fédération" },
    { "at": 0.39, "texte": "Moteur de licences", "detail": "cette maquette", "fort": true }
  ],
  "etiquettes": { "at": 0.58, "liste": ["Présidente de club", "Comptabilité"] },
  "note": { "at": 0.82, "texte": "Données fictives" }
}
```

Also available: `surtitre`, `liste` (numbered ideas, each with its `at`; used for conclusions) and `encadre` (a dashed box for a warning or an open question). Put on a card only what the voice says: a card is a visual echo of the narration, not a second message.

## Length

Count 165 to 170 words per minute for the French HD voice. `estimate-cost.mjs` prints the duration per scene and in total; above 10 minutes, split the subject into several videos (one per profile or per module).
