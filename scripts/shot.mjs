// Dev helper: node scripts/shot.mjs <out-dir> <width> <path> [<path>...]
// Full-page screenshots; tall pages are laid out as side-by-side columns so they stay legible.
import { chromium } from "playwright-core";
import sharp from "sharp";
const [out, width, ...paths] = process.argv.slice(2);
const W = Number(width);
const b = await chromium.launch({ channel: "chrome" });
const ctx = await b.newContext({ viewport: { width: W, height: W < 600 ? 800 : 900 }, deviceScaleFactor: 1, reducedMotion: "reduce" });
const page = await ctx.newPage();
const errors = [];
page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
page.on("pageerror", (e) => errors.push(String(e)));
for (const p of paths) {
  const r = await page.goto(`http://localhost:3231${p}`, { waitUntil: "networkidle", timeout: 120000 });
  await page.evaluate(async () => { for (let y = 0; y < document.body.scrollHeight; y += 500) { window.scrollTo(0, y); await new Promise((r) => setTimeout(r, 120)); } window.scrollTo(0, 0); });
  await page.waitForLoadState("networkidle");
  const buf = await page.screenshot({ fullPage: true, type: "png" });
  const meta = await sharp(buf).metadata();
  const colH = W < 600 ? 1700 : 1400;
  const cols = Math.ceil(meta.height / colH);
  const name = (p.replace(/[^a-z0-9]+/gi, "_").replace(/^_|_$/g, "") || "home") + `-${W}`;
  if (cols <= 1) await sharp(buf).jpeg({ quality: 70 }).toFile(`${out}/${name}.jpg`);
  else {
    const per = W < 600 ? 5 : 2;
    for (let s = 0; s * per < cols; s++) {
      const parts = [];
      for (let c = s * per; c < Math.min(cols, (s + 1) * per); c++) parts.push({ input: await sharp(buf).extract({ left: 0, top: c * colH, width: W, height: Math.min(colH, meta.height - c * colH) }).toBuffer(), left: (c - s * per) * (W + 12), top: 0 });
      await sharp({ create: { width: parts.length * (W + 12), height: colH, channels: 3, background: "#888" } }).composite(parts).jpeg({ quality: 70 }).toFile(`${out}/${name}${s ? `-${s + 1}` : ""}.jpg`);
    }
  }
  console.log(r.status(), p, "→", name, `${meta.height}px`);
}
if (errors.length) console.log("CONSOLE ERRORS:\n" + errors.join("\n"));
await b.close();
