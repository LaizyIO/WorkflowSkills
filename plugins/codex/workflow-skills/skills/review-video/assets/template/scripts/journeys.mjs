// Gestures of each filmed scene: one entry per scene of type "vue" in script/narration.json.
// h.until(k) waits for the voice, h.zoom(locator) frames a region (null: back to the full page),
// h.click / h.type / h.moveTo / h.center / h.scroll move a visible cursor smoothly.
import { scene } from "./scene.mjs";

export const J = {
  "01-accueil": scene("01-accueil", null, "/", async (h, { p }) => {
    await h.until(0.2);
    await h.zoom(p.locator("nav").first(), { max: 1.6 });
    await h.until(0.6);
    await h.zoom(null);
  }),
};
