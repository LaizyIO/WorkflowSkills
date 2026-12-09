# Filming the scenes

`scripts/journeys.mjs` holds one entry per filmed scene. The recorder opens a fresh browser for each scene (so demo data is never polluted by a previous scene), draws a visible cursor, and films a desktop window of 1920×1080 captured at 1.75× (3360×1890) so that zooms up to 2.5× stay sharp.

The window is always 1920×1080, a developer's screen: apps that are not responsive lose their layout in a smaller window, and zooms then land in the wrong place. If a project's `video.config.json` sets another `viewport`, put it back to 1920×1080 unless the user asks otherwise; the capture scale follows the width on its own (2× at 1280). Changing the window size re-films every scene and calls for checking the gestures again (a sticky header or a scroll can leave a zoom with an empty box).

```js
"07-panier": scene("07-panier", "club", "/panier", async (h, { p, sec, btn, notice }) => {
  await h.until(0.08);
  await h.zoom(p.locator("tbody tr").nth(2), { max: 1.25 });
  await h.until(0.3);
  await h.zoom(sec("Contrôles avant validation"), { max: 1.7 });
  await h.until(0.54);
  await h.click(btn(/Ajouter Bernard Lefèvre/), 900, { center: false });
  await h.until(0.86);
  await h.click(btn("Valider la commande"));
  await h.zoom(notice(), { max: 1.4 });
}),
```

`scene(id, profile, route, gestures)`: the id must match the script; the profile is written into the browser storage named by `profil` in the config before the app loads (pass `null` when the app has none).

## Timing on the voice

`await h.until(k)` waits until the share `k` of the scene's voice has been spoken. Place it before each gesture, at the position of the sentence it illustrates: read the text, find where the sentence starts (by character count is close enough), and use that share. A gesture that comes a little early is better than one that comes late.

The scene ends on its own: the helper waits for the end of the voice and zooms back out. Do not add a trailing wait.

## Helpers

| Helper | Use |
|---|---|
| `h.zoom(locator, { max })` | Frame a region (or the union of several: pass an array). `max` caps the magnification; 1.2 to 1.4 for a table, up to 1.9 for a small block. `h.zoom(null)` returns to the full page. |
| `h.click(locator, after, { center })` | Glide the cursor, click, wait `after` ms. `center: false` when the page must not scroll. |
| `h.moveTo(locator)` | Point at something without clicking. |
| `h.type(locator, text)` | Click then type at human speed. |
| `h.center(locator, { align })` | Scroll smoothly so the element is in view (`align: "top"` for tall blocks). |
| `h.scroll(dy)` | Scroll by a number of pixels. |
| `h.go(url)`, `h.profile(id, url)` | Navigate; switch demo profile inside a scene. |
| `sec(name)` | The `<section>` that contains a heading. |
| `btn(name)` | A button by its accessible name (string or regular expression). |
| `notice()` | The confirmation message (`role="status"`). |
| `p` | The Playwright page, for any other locator. |

Prefer locators based on roles and visible text; they survive restyling. Native `<select>` menus are not filmed (the dropdown is drawn by the system): point at the control with `h.moveTo`, then `selectOption`.

## What to show

- Zoom on what the voice is talking about, then zoom out before moving elsewhere. A scene with no zoom on a dense screen is unreadable in a video.
- Perform the action when the scene explains a behaviour (add to basket, validate, see the confirmation). A fresh browser per scene means every action can be played without consequence.
- Show the error and blocked states when the script mentions them: they are what a reviewer most needs to see.
- Do not chase everything: two to four framings per scene.

## Running

```bash
node scripts/record.mjs                 # only what changed, 3 at a time
node scripts/record.mjs 07-panier       # one scene
node scripts/record.mjs --force --jobs 2
```

Each line of output gives the scene, its length, and the longest gap without a new image during a movement. Above 100 ms the movement looks jerky: such scenes are filmed again alone, automatically. If a scene stays jerky, lower `--jobs`.

A scene marked ✗ failed on a gesture: the locator was not found. Open `public/clips/<id>-error.png` to see the page at that moment, fix the locator, and film that scene again.

## Requirements

- Chrome installed (or `"navigateur": "msedge"` in the config); no browser download is needed.
- `ffmpeg` on the PATH (or its path in the `FFMPEG` environment variable). The hardware encoder (AMD) is used when present, otherwise x264; force with `REC_ENCODER=x264`.
