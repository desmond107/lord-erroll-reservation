// One-off: turns the restaurant's photography into web-sized files in public/images.
//   node scripts/process-photos.mjs "<folder with DSC_*.jpg>" "<folder with the other photos>"
import sharp from "sharp";
import path from "path";
import fs from "fs";

const [hi, other] = process.argv.slice(2);
const out = "public/images";
fs.mkdirSync(out, { recursive: true });
const map = {
  "hero": [hi, "DSC_4639.jpg"],
  "verandah-1": [hi, "DSC_4644.jpg"], "verandah-2": [hi, "DSC_4645.jpg"], "verandah-3": [hi, "DSC_4640.jpg"], "verandah-4": [hi, "DSC_4646.jpg"],
  "dining-round": [hi, "DSC_4650.jpg"], "dining-long": [hi, "DSC_4648.jpg"], "dining-family": [hi, "DSC_4638.jpg"], "dining-fireplace": [hi, "DSC_4636.jpg"],
  "dining-corner": [hi, "DSC_4670.jpg"], "dining-two": [hi, "DSC_4669.jpg"], "table-detail": [hi, "DSC_4627.jpg"],
  "bar-glasses": [hi, "DSC_4657.jpg"], "bar-shelves": [hi, "DSC_4662.jpg"], "bar-cocktails": [hi, "DSC_4652.jpg"], "bar-whisky": [hi, "DSC_4663.jpg"],
  "garden": [other, "WhatsApp Image 2026-09-24 at 08.16.05.jpeg"],
  "dining-hall": [other, "Lord_Erroll_Dining_Room_4K_with_logo.jpg", { cropBottom: 0.27 }],
};
for (const [name, [dir, file, opt]] of Object.entries(map)) {
  let img = sharp(path.join(dir, file)).rotate();
  if (opt?.cropBottom) {
    const m = await sharp(path.join(dir, file)).metadata();
    img = img.extract({ left: 0, top: 0, width: m.width, height: Math.round(m.height * (1 - opt.cropBottom)) });
  }
  const info = await img.resize({ width: 1920, withoutEnlargement: true }).jpeg({ quality: 78, mozjpeg: true }).toFile(path.join(out, `${name}.jpg`));
  console.log(name, `${info.width}x${info.height}`, `${Math.round(info.size / 1024)} KB`);
}
// Open Graph preview: the verandah, darkened, with the crest and name.
const crest = await sharp("public/brand/crest.png").resize({ height: 300 }).toBuffer();
const text = Buffer.from(`<svg width="1200" height="630" xmlns="http://www.w3.org/2000/svg"><rect width="1200" height="630" fill="#06170f" fill-opacity="0.72"/><rect x="24" y="24" width="1152" height="582" fill="none" stroke="#c9a24b" stroke-opacity="0.7"/><text x="600" y="470" text-anchor="middle" font-family="Georgia, serif" font-size="58" fill="#f6efe0">The Lord Erroll</text><text x="600" y="520" text-anchor="middle" font-family="Arial, sans-serif" font-size="20" letter-spacing="8" fill="#c9a24b">GOURMET RESTAURANT · NAIROBI</text><text x="600" y="566" text-anchor="middle" font-family="Georgia, serif" font-style="italic" font-size="26" fill="#efe7d3">Reserve your table</text></svg>`);
await sharp(path.join(out, "hero.jpg")).resize(1200, 630, { fit: "cover" }).composite([{ input: text }, { input: crest, top: 70, left: Math.round(600 - (300 * 328) / 372 / 2) }]).jpeg({ quality: 82 }).toFile(path.join(out, "og.jpg"));
console.log("og.jpg");
