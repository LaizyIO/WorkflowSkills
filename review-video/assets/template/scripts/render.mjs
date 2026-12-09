// Renders the final MP4 in Chrome itself (Remotion web renderer): the browser decodes the
// clips and encodes the video itself, with the graphics card. Measured about 5 times faster than
// the classic renderer, which photographs every image.
// This is the renderer to use, always. `--classique` exists only as a last resort if Chrome
// fails on the montage: say so to the user before using it.
// Usage: node scripts/render.mjs [--frames 0-599] [--muet] [--fenetre]
import { execSync } from "node:child_process";
import { copyFileSync, createReadStream, existsSync, mkdirSync, statSync } from "node:fs";
import http from "node:http";
import path from "node:path";
import { config, root } from "./config.mjs";

const args = process.argv.slice(2);
const opt = (name) => (args.includes(name) ? args[args.indexOf(name) + 1] : null);
const frames = opt("--frames")?.split("-").map(Number) ?? null;
const out = path.join(root, "out");
mkdirSync(out, { recursive: true });
const file = path.join(out, `${config.sortie}.mp4`);
const t0 = Date.now();

if (args.includes("--classique")) {
  // Fallback: slower, but renders SVG and every CSS feature exactly like the Studio.
  const range = frames ? ` --frames=${frames[0]}-${frames[1]}` : "";
  execSync(`npx remotion render ReviewVideo "${file}" --concurrency=4${range}`, { cwd: root, stdio: "inherit" });
} else {
  // Laizy is a company of up to 3 people: Remotion's free licence applies, no key is needed.
  const licence = config.licenceRemotion || "free-license";
  const svg = [config.marque.logo, config.marque.motif].filter((f) => f?.endsWith(".svg"));
  if (svg.length) throw new Error(`Images de marque en SVG (${svg.join(", ")}) : ce moteur les rend mal. Les convertir avec scripts/rasterize.mjs et pointer la config sur les PNG.`);

  execSync(`npx esbuild web/entry.tsx --bundle --format=esm --outfile=out/web/bundle.js --loader:.json=json --jsx=automatic --define:process.env.NODE_ENV=\\"production\\" --log-level=error`, { cwd: root, stdio: "inherit" });
  copyFileSync(path.join(root, "web", "index.html"), path.join(out, "web", "index.html"));

  // Static server: the page and its bundle, then the project's public/ folder (clips, voices, brand).
  const types = { ".html": "text/html", ".js": "text/javascript", ".mp4": "video/mp4", ".svg": "image/svg+xml", ".png": "image/png", ".jpg": "image/jpeg", ".ttf": "font/ttf", ".otf": "font/otf", ".woff2": "font/woff2", ".wav": "audio/wav" };
  const server = http.createServer((req, res) => {
    const url = decodeURIComponent(req.url.split("?")[0]);
    const f = [path.join(out, "web", url), path.join(root, "public", url)].find((p) => existsSync(p) && statSync(p).isFile());
    if (!f) return res.writeHead(404).end();
    const size = statSync(f).size;
    const type = types[path.extname(f)] || "application/octet-stream";
    const m = /bytes=(\d+)-(\d*)/.exec(req.headers.range || "");
    if (!m) return createReadStream(f).pipe(res.writeHead(200, { "Content-Type": type, "Content-Length": size, "Accept-Ranges": "bytes" }));
    const a = Number(m[1]);
    const b = m[2] ? Number(m[2]) : size - 1;
    createReadStream(f, { start: a, end: b }).pipe(res.writeHead(206, { "Content-Type": type, "Content-Range": `bytes ${a}-${b}/${size}`, "Accept-Ranges": "bytes", "Content-Length": b - a + 1 }));
  });
  await new Promise((ok) => server.listen(0, "127.0.0.1", ok));

  const { chromium } = await import("playwright-core");
  // Headless by default (measured as fast as a visible window); --fenetre shows the browser.
  const browser = await chromium.launch({ channel: config.navigateur ?? "chrome", headless: !args.includes("--fenetre"), args: ["--ignore-gpu-blocklist"] });
  try {
    const page = await browser.newPage();
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    await page.goto(`http://127.0.0.1:${server.address().port}/index.html`);
    await page.waitForFunction(() => typeof window.render === "function");
    const progress = setInterval(async () => {
      const p = await page.evaluate(() => window.progress?.progress ?? 0).catch(() => 0);
      process.stdout.write(`\r${Math.round(p * 100)} %  `);
    }, 2000);
    let result;
    try {
      result = await page.evaluate(([range, muted, key]) => window.render(range, muted, key), [frames, args.includes("--muet"), licence]);
    } catch (e) {
      throw new Error(`Rendu navigateur en échec : ${e.message.slice(0, 600)} ${errors.join(" | ").slice(0, 600)}\nEn dernier recours : --classique (environ 5 fois plus lent).`);
    } finally {
      clearInterval(progress);
    }
    const [download] = await Promise.all([page.waitForEvent("download"), page.evaluate(() => window.save())]);
    await download.saveAs(file);
    console.log(`\r${result.frames} images en ${Math.round(result.ms / 1000)} s (${(result.frames / (result.ms / 1000)).toFixed(1)} images/s)`);
  } finally {
    await browser.close();
    server.close();
  }
}

if (frames) console.log(`Extrait rendu → ${file}`);
else {
  const dest = path.resolve(root, config.dossierSortie ?? "../../design/video");
  mkdirSync(dest, { recursive: true });
  const final = path.join(dest, `${config.sortie}-${new Date().toISOString().slice(0, 10)}.mp4`);
  copyFileSync(file, final);
  console.log(`Rendu en ${Math.round((Date.now() - t0) / 1000)} s → ${final}`);
}
