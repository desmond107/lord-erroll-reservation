// Dev helper: lays several screenshots side by side.  node scripts/sheet.mjs <out.jpg> <colWidth> <maxHeight> <file>...
import sharp from "sharp";
const [out, w, h, ...files] = process.argv.slice(2);
const W = Number(w), H = Number(h);
const parts = [];
for (const [i, f] of files.entries()) {
  const m = await sharp(f).metadata();
  const scaled = Math.round((m.height * W) / m.width);
  let img = sharp(f).resize({ width: W });
  if (scaled > H) img = sharp(await img.toBuffer()).extract({ left: 0, top: 0, width: W, height: H });
  parts.push({ input: await img.toBuffer(), left: i * (W + 10), top: 0 });
}
await sharp({ create: { width: files.length * (W + 10), height: H, channels: 3, background: "#777" } }).composite(parts).jpeg({ quality: 72 }).toFile(out);
