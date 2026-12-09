---
name: review-video
description: Produce a narrated walkthrough video of a running web app or mockup so that someone can review it without clicking through it — each screen is filmed in the real app, framed with zooms, and explained by a voice-over (what the screen is for, how it works). Use when the user asks for a video, a walkthrough, a guided tour or a "vidéo de revue / présentation" of a mockup, a feature, a finished implementation or a colleague's work, at any stage of an audit or a project.
---

# Review video

A review video lets a person understand a piece of software in a few minutes instead of exploring it: after a mockup built from a requirements document, at the end of an implementation, in the middle of a project, or when taking over a colleague's work. It is an explanation, not a demo reel: every scene says **what the screen is for** and **how it works**, while the real application is filmed doing it.

The format is fixed for now: animated title card, one scene per screen (the app on the left with zooms, title / profile / current sentence on the right), closing card. Other formats will be added once this one is proven; do not invent a new one unless the user asks.

## Before starting

1. Resolve the project's `[DOC]-*` vault and read what defines the subject: the requirements (`01-Specs/CDC-*`), the feature (`04-Features/FEAT-*`), the flows in `11-UX-DesignOps/06-Flows/`, `DESIGN.md`. For a colleague's work, read the diff and the related docs instead. The video explains the product against these sources; it does not invent rules.
2. The application must run locally and be reachable in a browser. Start it with the project's own launch configuration; never film a production site with real data.
3. Ask only what you cannot find: the audience (the user reviewing alone, the team, the client), and how deep to go when the scope is large. Default: internal review, every screen, about 20 seconds per screen.
4. The voice-over is the only step that costs money. **Never synthesize before the user has seen the estimated cost and agreed.**

## Workflow

Work in `video/<slug>/` of the host project. Each step produces a file the next one reads, so a change only redoes what depends on it.

| Step | Command | Output |
|---|---|---|
| 1. Scaffold | copy `assets/template/` to `video/<slug>/`, rename `gitignore` to `.gitignore`, `npm install` | project |
| 2. Configure | edit `video.config.json` | app URL, brand, profiles, voice |
| 3. Write the script | edit `script/narration.json` | spoken text and filmed gestures, per scene |
| 4. Estimate | `node scripts/estimate-cost.mjs --live` | `script/cout-estime.md` |
| 5. **Stop: show the cost, wait for agreement** | | |
| 6. Voice | `node scripts/synthesize.mjs --yes` | `public/voix/*.wav`, `src/voix.json` |
| 7. Gestures | edit `scripts/journeys.mjs` | one entry per filmed scene |
| 8. Film | `node scripts/record.mjs` | `public/clips/*.mp4`, `src/clips.json` |
| 9. Check | `npx remotion studio`, or stills | — |
| 10. Render | `node scripts/render.mjs` | `out/<name>.mp4`, copied to `design/video/` |

Read [script-writing.md](references/script-writing.md) before step 3, [filming.md](references/filming.md) before step 7, and [voice-azure.md](references/voice-azure.md) before step 4.

### Configure

`video.config.json` holds everything project-specific: `baseUrl` and `selecteurPret` (an element present once a page is ready), `bandeau` (label of the browser frame, say that the data is fictitious when it is), `marque` (logo, optional motif, font files and six colours, all taken from the project's own brand: copy the assets into `public/brand/`, never restyle them; logo and motif must be PNG, convert SVG files with `node scripts/rasterize.mjs public/brand/logo.svg:990`), `viewport` (leave 1920×1080, see below), `licenceRemotion` (leave `"free-license"`, see below), `profil` and `personnes` when the app has demo profiles, and `voix`.

Use the project's design contract for the colours. A brand motif that the charter forbids altering must be shown unaltered (no opacity, no recolouring).

### Film in a 1080p browser window

Always film in a desktop browser window of 1920×1080, the screen of a developer: the app is laid out as on a real desktop. A smaller window breaks the layout of apps that are not responsive (columns squeezed, elements overlapping, misplaced zooms), and even a responsive app would show a layout nobody uses. Do not reduce the window to make text bigger in the video: zooms are there for that. The recorder captures at 1.75× (3360×1890), enough for a sharp 2.5× zoom; 2× at this size is too heavy and makes scenes jerky. Gestures written for another window size must be checked again: positions and scrolling change.

### Order matters: voice before filming

The voice sets the length of every scene. Filming reads `src/voix.json` and each gesture waits for its moment in the narration (`h.until(0.4)` = 40 % of the voice). So: script → voice → gestures → film. Changing a sentence means re-synthesizing that scene, then re-filming it; the scripts detect both on their own.

### Everything is incremental

- `synthesize.mjs` only sends scenes whose text changed (and prints the cost first; nothing is sent without `--yes`).
- `record.mjs` only films scenes whose voice length, gestures or recorder changed; `--force` films everything. It films 3 scenes at a time and re-films alone any scene where the machine dropped images.
- `render.mjs` always renders the whole video, in Chrome itself (Remotion's web renderer, about 6 minutes for 9 minutes of video on the reference machine). `--frames 3000-3599 --muet` renders an excerpt in seconds to check one scene.

Because of this, iterate freely on one scene, and render only when the montage is right. To look at the montage without rendering, use `npx remotion studio`: it plays the video live with the voice.

### Render in Chrome, always

The final MP4 is always rendered in Chrome (`node scripts/render.mjs`), never with the classic Remotion renderer: it is about 5 times faster for the same picture. Laizy is a small company (up to 3 people), so Remotion's free licence applies: `licenceRemotion` stays `"free-license"` and no key is needed (https://remotion.dev/license). If the skill is used by a larger company, it needs its own licence key in that field.

`--classique` remains only as a last resort, if Chrome fails on the montage; say so to the user before using it.

## Verify before delivering

A render that finished is not a video that is right. Check, and report what you could not check:

- `npx tsc --noEmit` passes; every scene of the script has a voice and, for filmed scenes, a clip.
- `record.mjs` reports no failed scene (a failed gesture leaves `<id>-error.png` in `public/clips/`) and no jerky scene left.
- Extract stills at several moments (`npx remotion still ReviewVideo out/f.jpg --frame=N --scale=0.5`, or `ffmpeg -ss T -i video -frames:v 1`) and look at them: zoom on the right region, nothing cut off, subtitle readable, card content complete.
- Duration, video and audio streams of the final file (`ffprobe`), and audio level (`ffmpeg -af volumedetect`).
- **You cannot listen.** Say so, and name what the user must check by ear: pronunciation of product names, acronyms and foreign words, and whether gestures land on the right sentence.

## Deliver and document

- The video goes to `design/video/<name>-<date>.mp4` of the host project. Clips, voices and renders are not versioned (they are rebuilt); the script, the gestures and the config are.
- Write `[DOC]-*/08-Dev/DEV-Video-<Sujet>.md` (French, frontmatter, linked from the MOC): what the video covers, real cost of the voice, what was verified and what was not, known limits, how to regenerate.
- Tell the user the real cost, the duration, where the file is, and the unverified points. If filming revealed defects in the app (broken link, overflowing column, missing state), list them: a review video is also a test pass.

## Limits

- Web applications only; a native app needs a device recorder this skill does not have.
- Subtitles follow the length of the sentences, not the actual speech, so they can be slightly off.
- The Chrome renderer draws SVG images incompletely (hence the PNG rule) and may not support every CSS feature: after changing the montage, compare a still from `render.mjs --frames` with the Studio. See [performance.md](references/performance.md) for measured figures and what does and does not help.
