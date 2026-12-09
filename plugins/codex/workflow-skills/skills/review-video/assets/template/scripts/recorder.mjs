// Recording engine: drives the installed Chrome on the running app and films one clip per scene.
// Smoothness: the cursor and the scrolls are animated at 60 Hz in real time, and Chrome's
// screencast (one frame per repaint) is resampled to a constant 30 fps.
import fs from "node:fs/promises";
import path from "node:path";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
const run = promisify(execFile);

import { chromium } from "playwright-core";
import { config, root } from "./config.mjs";
export { root };
export const out = path.resolve(root, "public/clips");
export const base = config.baseUrl;
// A developer's screen in 1080p, always: the app is laid out exactly as on a real desktop
// (breakpoints, columns, wrapping). A smaller window breaks the layout of apps that are not
// responsive, and films a layout nobody uses.
export const DESKTOP = config.viewport ?? { width: 1920, height: 1080 };
export const PHONE = { width: 390, height: 844 };
// Capture density: enough pixels for a 2.5× zoom in the 1320-px frame of the montage, at most 2×.
// 1920 px wide → 1.75× (3360×1890); 1280 → 2×. A 1080p window at 2× (3840×2160) was measured too
// heavy: scenes stayed jerky even filmed alone. The screencast ignores the context's deviceScaleFactor
// and sends CSS-sized images: the browser-wide flag fixes it.
const SCALE = Math.min(2, Math.ceil((4 * 3300) / DESKTOP.width) / 4);

let browser;
export async function start() {
  await fs.mkdir(out, { recursive: true });
  browser = await chromium.launch({
    headless: true,
    channel: config.navigateur ?? "chrome", // navigateur installé : "chrome" ou "msedge"
    args: [`--force-device-scale-factor=${SCALE}`],
  });
}
export const stop = () => browser.close();

export const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const ease = (k) => (k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2);

/** Visible cursor drawn in the top document only, kept across navigations. */
function cursorScript(accent) {
  if (window.top !== window) return;
  const draw = () => {
    if (document.getElementById("__cursor")) return;
    const c = document.createElement("div");
    c.id = "__cursor";
    Object.assign(c.style, {
      position: "fixed",
      left: "0",
      top: "0",
      width: "24px",
      height: "24px",
      borderRadius: "50%",
      background: accent + "47",
      border: "3px solid " + accent,
      boxShadow: "0 2px 10px rgba(0,0,0,.28)",
      pointerEvents: "none",
      zIndex: "2147483647",
      willChange: "transform",
    });
    let { x, y } = JSON.parse(sessionStorage.getItem("__cursor") || '{"x":640,"y":420}');
    let pressed = false;
    const place = () =>
      (c.style.transform = `translate(${x - 12}px, ${y - 12}px) scale(${pressed ? 0.65 : 1})`);
    place();
    document.documentElement.appendChild(c);
    addEventListener(
      "mousemove",
      (e) => {
        x = e.clientX;
        y = e.clientY;
        place();
        sessionStorage.setItem("__cursor", JSON.stringify({ x, y }));
      },
      true,
    );
    addEventListener("mousedown", () => ((pressed = true), place()), true);
    addEventListener("mouseup", () => ((pressed = false), place()), true);
  };
  if (document.readyState === "loading") addEventListener("DOMContentLoaded", draw);
  else draw();
}

/** Smooth scroll of the element's scroll container so that it sits in the middle of the screen. */
function centerScript([sel, idx, align, duration, ifNeeded]) {
  const el = document.querySelectorAll(sel)[idx];
  const scroller = (() => {
    for (let p = el.parentElement; p; p = p.parentElement) {
      const s = getComputedStyle(p);
      if (/(auto|scroll)/.test(s.overflowY) && p.scrollHeight > p.clientHeight + 4) return p;
    }
    return document.scrollingElement;
  })();
  const isPage = scroller === document.scrollingElement;
  const view = isPage
    ? { top: 0, height: innerHeight }
    : (() => {
        const r = scroller.getBoundingClientRect();
        return { top: r.top, height: r.height };
      })();
  // Sticky headers hide the top of the page: keep clear of them.
  let hb = 0;
  if (isPage)
    for (const x of [0.3, 0.5, 0.8].map((k) => innerWidth * k))
      for (let e of document.elementsFromPoint(x, 4))
        for (; e && e !== document.body; e = e.parentElement)
          if (/sticky|fixed/.test(getComputedStyle(e).position) && e.id !== "__cursor") {
            const b = e.getBoundingClientRect();
            if (b.top <= 4 && b.height < innerHeight / 3) hb = Math.max(hb, b.bottom);
          }
  // Room above the target for the small label that often sits over a heading.
  const top = Math.max(view.top, hb) + (align === "top" ? 44 : 16);
  const height = view.top + view.height - top - 12;
  const r = el.getBoundingClientRect();
  // Already fully visible: a click does not need the page to move.
  if (ifNeeded && r.top >= top && r.bottom <= top + height) return Promise.resolve(0);
  let delta =
    align === "top" || r.height > height ? r.top - top : r.top + r.height / 2 - (top + height / 2);
  const max = scroller.scrollHeight - scroller.clientHeight;
  const from = scroller.scrollTop;
  const to = Math.max(0, Math.min(max, from + delta));
  if (Math.abs(to - from) < 6) return Promise.resolve(0);
  const d = duration ?? Math.min(1400, 500 + Math.abs(to - from) * 0.9);
  return new Promise((done) => {
    const t0 = performance.now();
    const step = (t) => {
      const k = Math.min(1, (t - t0) / d);
      const e = k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2;
      scroller.scrollTop = from + (to - from) * e;
      if (k < 1) requestAnimationFrame(step);
      else done(d);
    };
    requestAnimationFrame(step);
  });
}

function scrollByScript([dy, duration]) {
  const s = document.scrollingElement;
  const from = s.scrollTop;
  const to = Math.max(0, Math.min(s.scrollHeight - s.clientHeight, from + dy));
  return new Promise((done) => {
    const t0 = performance.now();
    const step = (t) => {
      const k = Math.min(1, (t - t0) / duration);
      const e = k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2;
      s.scrollTop = from + (to - from) * e;
      if (k < 1) requestAnimationFrame(step);
      else done();
    };
    requestAnimationFrame(step);
  });
}

/**
 * Films one journey. `run(h)` drives the page with the helpers below; `h.mark` adds a caption,
 * `h.zoom` frames a region (the montage zooms on it until the next zoom, scroll or navigation).
 */
export async function journey(id, { profile, seconds = 20, size = DESKTOP, phone = false }, run) {
  const context = await browser.newContext({
    viewport: size,
    deviceScaleFactor: SCALE,
    locale: "fr-FR",
    ...(phone ? { isMobile: true, hasTouch: false } : {}),
  });
  // Profil de démonstration : écrit une fois dans le stockage du navigateur, avant le chargement de l'app.
  if (profile && config.profil)
    await context.addInitScript(
      ([p, store, key]) => {
        try {
          if (!sessionStorage.getItem("__profile")) {
            window[store].setItem(key, p);
            sessionStorage.setItem("__profile", "1");
          }
        } catch {}
      },
      [profile, config.profil.storage, config.profil.key],
    );
  await context.addInitScript(cursorScript, config.marque.couleurs.accent);
  const page = await context.newPage();
  page.setDefaultTimeout(10000);
  const frames = [];
  const cdp = await context.newCDPSession(page);
  cdp.on("Page.screencastFrame", async ({ data, metadata, sessionId }) => {
    frames.push({ t: metadata.timestamp, data });
    await cdp.send("Page.screencastFrameAck", { sessionId }).catch(() => {});
  });
  await cdp.send("Page.startScreencast", {
    format: "jpeg",
    quality: 90,
    maxWidth: Math.round(size.width * SCALE),
    maxHeight: Math.round(size.height * SCALE),
    everyNthFrame: 1,
  });
  const t0 = Date.now();
  const now = () => (Date.now() - t0) / 1000;
  const marks = [];
  const camera = [];
  const motions = []; // [start, end] of animated moves, in seconds since epoch, to check smoothness
  const moving = async (fn) => {
    const a = Date.now() / 1000;
    const r = await fn();
    motions.push([a, Date.now() / 1000]);
    return r;
  };
  let zoomed = false;
  let readyAt = null;
  const mouse = { x: size.width / 2, y: size.height / 2 };
  const visible = (l) => l.filter({ visible: true }).first();
  const unzoom = () => {
    if (zoomed) camera.push({ t: now(), box: null });
    zoomed = false;
  };
  const h = {
    page,
    wait,
    /** Waits until the given share of the voice-over has elapsed since the page was ready. */
    async until(k) {
      const left = (readyAt + k * seconds - now()) * 1000;
      if (left > 0) await wait(left);
    },
    mark(text) {
      marks.push({ t: now(), text });
    },
    /** Zoom the montage on the union of the given locators (null: back to the full page). */
    async zoom(targets, { pad = 24, max = 1.7 } = {}) {
      if (!targets) return unzoom();
      const boxes = [];
      for (const l of [targets].flat()) boxes.push(await visible(l).boundingBox());
      const x = Math.max(0, Math.min(...boxes.map((b) => b.x)) - pad);
      const y = Math.max(0, Math.min(...boxes.map((b) => b.y)) - pad);
      const r = Math.min(size.width, Math.max(...boxes.map((b) => b.x + b.width)) + pad);
      const b = Math.min(size.height, Math.max(...boxes.map((b) => b.y + b.height)) + pad);
      camera.push({ t: now(), box: { x, y, w: r - x, h: b - y }, max });
      zoomed = true;
    },
    async settle(ms = 900) {
      await page.waitForLoadState("domcontentloaded");
      await page.evaluate(() => document.fonts.ready);
      // The app focuses the page title after a navigation: hide that ring, nobody is using a keyboard.
      await page.evaluate(() => document.activeElement?.matches("h1, h2, main") && document.activeElement.blur());
      await wait(ms);
    },
    async go(url) {
      unzoom();
      await page.goto(base + url);
      await page.locator(config.selecteurPret ?? "body").first().waitFor();
      await h.settle(readyAt === null ? 500 : 900);
      if (readyAt === null) readyAt = now();
    },
    async profile(id, url) {
      await page.evaluate(([p, store, key]) => window[store].setItem(key, p), [id, config.profil.storage, config.profil.key]);
      await h.go(url);
    },
    /** Smoothly scrolls so that the element is in view (centered, or at the top when tall). */
    async center(target, { align = "center", duration, ifNeeded = false } = {}) {
      const l = visible(target);
      await l.waitFor();
      const handle = await l.elementHandle();
      const [sel, idx] = await handle.evaluate((el) => {
        el.setAttribute("data-rec-target", "1");
        const all = [...document.querySelectorAll("[data-rec-target]")];
        return ["[data-rec-target]", all.indexOf(el)];
      });
      const moved = await moving(() => page.evaluate(centerScript, [sel, idx, align, duration, ifNeeded]));
      await handle.evaluate((el) => el.removeAttribute("data-rec-target"));
      if (moved) {
        unzoom();
        await wait(250);
      }
    },
    async scroll(dy, duration = Math.min(1500, 450 + Math.abs(dy) * 0.9)) {
      unzoom();
      await moving(() => page.evaluate(scrollByScript, [dy, duration]));
      await wait(350);
    },
    /** Eased cursor move at 60 Hz, so that the pointer glides instead of jumping. */
    async glide(x, y) {
      const dx = x - mouse.x,
        dy = y - mouse.y;
      const dist = Math.hypot(dx, dy);
      const ms = Math.min(950, 320 + dist * 0.75);
      const start = { ...mouse };
      const t = Date.now();
      const a = t / 1000;
      for (;;) {
        const k = Math.min(1, (Date.now() - t) / ms);
        const e = ease(k);
        await page.mouse.move(start.x + dx * e, start.y + dy * e);
        if (k >= 1) break;
        await wait(14);
      }
      mouse.x = x;
      mouse.y = y;
      motions.push([a, Date.now() / 1000]);
    },
    async moveTo(target, { center = true } = {}) {
      const l = visible(target);
      if (center) await h.center(l, { ifNeeded: true });
      const b = await l.boundingBox();
      await h.glide(b.x + Math.min(b.width / 2, 160), b.y + Math.min(b.height / 2, 22));
      await wait(260);
    },
    async click(target, after = 1100, opts) {
      await h.moveTo(target, opts);
      await page.mouse.down();
      await wait(110);
      await page.mouse.up();
      await wait(after);
    },
    async choose(label, option) {
      await h.click(page.getByLabel(label, { exact: true }), 700);
      const opt =
        typeof option === "number"
          ? page.getByRole("option").nth(option)
          : page.getByRole("option", { name: option }).first();
      await h.click(opt, 1000, { center: false });
    },
    async type(target, text, delay = 55) {
      await h.click(target, 300);
      await visible(target).pressSequentially(text, { delay });
      await wait(700);
    },
  };
  console.log("▶", id);
  let ok = true;
  try {
    await run(h);
  } catch (e) {
    ok = false;
    console.error("✗", id, e.message.split("\n").slice(0, 4).join(" | "));
    await page.screenshot({ path: path.join(out, `${id}-error.png`) });
  }
  await wait(600);
  await cdp.send("Page.stopScreencast").catch(() => {});
  const end = Date.now() / 1000;
  await context.close();
  const encoded = encode(id, frames, t0 / 1000, end);
  const duration = end - t0 / 1000;
  // Longest interval without a new image during a cursor move or a scroll.
  let worst = 0;
  let worstAt = 0;
  for (const [a, b] of motions) {
    const ts = frames.map((f) => f.t).filter((t) => t >= a && t <= b);
    for (let i = 1; i < ts.length; i++)
      if (ts[i] - ts[i - 1] > worst) {
        worst = ts[i] - ts[i - 1];
        worstAt = ts[i - 1] - t0 / 1000;
      }
  }
  console.log(ok ? "✓" : "⚠", id, duration.toFixed(1) + "s", marks.length, "repères", frames.length, "images", `pire écart en mouvement ${Math.round(worst * 1000)} ms (à ${worstAt.toFixed(1)} s)`);
  return {
    id,
    encoded,
    worst: Math.round(worst * 1000),
    file: `clips/${id}.mp4`,
    duration,
    start: readyAt ?? 0,
    width: size.width,
    height: size.height,
    phone,
    marks,
    camera,
    ok,
  };
}

/** Frames → constant 30 fps MP4; each frame lasts until the next one arrives. */
async function encode(id, frames, start, end) {
  const dir = path.join(out, `.frames-${id}`);
  await fs.rm(dir, { recursive: true, force: true });
  await fs.mkdir(dir, { recursive: true });
  const lines = [];
  frames.forEach((f, i) => {
    const next = i + 1 < frames.length ? frames[i + 1].t : end;
    const from = i === 0 ? Math.min(start, f.t) : f.t;
    lines.push(`file 'f${i}.jpg'`, `duration ${Math.max(0.001, next - from).toFixed(4)}`);
  });
  await Promise.all(
    frames.map((f, i) => fs.writeFile(path.join(dir, `f${i}.jpg`), Buffer.from(f.data, "base64"))),
  );
  lines.push(`file 'f${frames.length - 1}.jpg'`);
  await fs.writeFile(path.join(dir, "list.txt"), lines.join("\n"));
  const file = path.join(out, `${id}.mp4`);
  const input = ["-y", "-f", "concat", "-safe", "0", "-i", path.join(dir, "list.txt"), "-fps_mode", "cfr", "-r", "30", "-pix_fmt", "yuv420p", "-g", "30"];
  const codecs = {
    amf: ["-c:v", "h264_amf", "-quality", "quality", "-rc", "cqp", "-qp_i", "18", "-qp_p", "18"],
    x264: ["-c:v", "libx264", "-crf", "17", "-preset", "medium"],
  };
  const ffmpeg = process.env.FFMPEG || "ffmpeg";
  let codec = process.env.REC_ENCODER || "amf";
  try {
    await run(ffmpeg, [...input, ...codecs[codec], file]);
  } catch (e) {
    if (codec === "x264") throw e;
    codec = "x264"; // pas d'encodeur matériel sur ce poste
    await run(ffmpeg, [...input, ...codecs.x264, file]);
  }
  await fs.rm(dir, { recursive: true, force: true });
  return { file, codec };
}
