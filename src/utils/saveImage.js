import crypto from 'node:crypto';
import sharp from 'sharp';
import { HttpError } from '../middleware/errors.js';
import Picture from '../models/Picture.js';

// Shrinks a picture, saves it in the database and returns its address and size.
export async function saveImage(file) {
  const { data, info } = await shrink(file);
  const name = `${Date.now()}-${crypto.randomBytes(5).toString('hex')}.webp`;
  await Picture.create({ name, data });
  return { url: `/uploads/${name}`, width: info.width, height: info.height };
}

// Making a new WebP file also throws away anything hidden inside the uploaded one.
async function shrink(file) {
  try {
    return await sharp(file.buffer)
      .rotate() // respect the orientation set by phone cameras
      .resize({ width: 1600, height: 2000, fit: 'inside', withoutEnlargement: true })
      .webp({ quality: 84 })
      .toBuffer({ resolveWithObject: true });
  } catch {
    throw new HttpError(400, `${file.originalname} is not a picture we can read.`);
  }
}
