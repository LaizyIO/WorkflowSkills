// Converts brand SVG files to PNG: the browser renderer draws SVG images incompletely.
// Usage: node scripts/rasterize.mjs public/brand/logo.svg:990 public/brand/motif.svg:2500
// (file:width in pixels; write about 3 times the displayed width). The PNG is written next to the SVG.
import { readFileSync } from "node:fs";
import { chromium } from "playwright-core";
import { config } from "./config.mjs";

const browser = await chromium.launch({ channel: config.navigateur ?? "chrome" });
for (const arg of process.argv.slice(2)) {
  const [file, width = "1200"] = arg.split(":");
  const svg = readFileSync(file, "utf8").replace(/<\?xml[^>]*>/, "").replace("<svg ", `<svg style="display:block;width:${width}px;height:auto" `);
  const page = await browser.newPage();
  await page.setContent(`<body style="margin:0;background:transparent">${svg}</body>`);
  const out = file.replace(/\.svg$/i, ".png");
  await page.locator("svg").screenshot({ path: out, omitBackground: true });
  await page.close();
  console.log("→", out);
}
await browser.close();
