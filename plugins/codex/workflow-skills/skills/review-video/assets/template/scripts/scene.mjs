// A filmed scene lasts as long as its voice-over: `h.until(k)` waits until the share k (0 to 1)
// of the narration has been spoken, so that each gesture lands on the sentence that explains it.
import { journey } from "./recorder.mjs";

/**
 * @param id      scene id, the same as in script/narration.json
 * @param profile demo profile to open the app with (null: none)
 * @param route   first page of the scene
 * @param run     gestures: async (h, tools) => {}
 */
export const scene = (id, profile, route, run) => {
  const film = (seconds) =>
    journey(id, { profile, seconds }, async (h) => {
      const p = h.page;
      const tools = {
        p,
        /** Card or section that holds a heading. */
        sec: (name) => p.locator("section").filter({ has: p.getByRole("heading", { name }) }).first(),
        btn: (name) => p.getByRole("button", { name }).first(),
        /** Confirmation message shown in the page. */
        notice: () => p.locator("[role=status]").first(),
      };
      await h.go(route);
      await run(h, tools);
      await h.until(0.97);
      await h.zoom(null);
      await h.until(1);
      await h.wait(1500);
    });
  // What, once changed, requires filming the scene again.
  film.source = [profile, route, run.toString()].join("|");
  return film;
};
