import "server-only";
import fs from "fs/promises";
import path from "path";
import crypto from "crypto";
import sharp from "sharp";
import { UserError } from "./errors";

export const uploadDir = () => path.resolve(process.env.UPLOAD_DIR || "./storage/uploads");

/**
 * Stores an uploaded photo. The image is decoded and re-encoded with sharp (which strips
 * metadata such as GPS and anything that is not image data) and resized for the web.
 */
export async function savePhoto(file: File): Promise<string> {
  if (!file || file.size === 0) throw new UserError("Choose a photo to upload.");
  if (file.size > 15 * 1024 * 1024) throw new UserError("That photo is larger than 15 MB. Please choose a smaller one.");
  let out: Buffer;
  try {
    out = await sharp(Buffer.from(await file.arrayBuffer()), { limitInputPixels: 80_000_000 }).rotate().resize({ width: 2000, height: 2000, fit: "inside", withoutEnlargement: true }).webp({ quality: 80 }).toBuffer();
  } catch {
    throw new UserError("That file is not a photo we can read. Please upload a JPG, PNG or WebP image.");
  }
  const name = `${crypto.randomBytes(12).toString("hex")}.webp`;
  await fs.mkdir(uploadDir(), { recursive: true });
  await fs.writeFile(path.join(uploadDir(), name), out);
  return `/media/${name}`;
}

export async function deletePhotoFile(url: string) {
  if (!url.startsWith("/media/")) return;
  await fs.unlink(path.join(uploadDir(), path.basename(url))).catch(() => {});
}
