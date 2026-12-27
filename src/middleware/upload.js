import multer from 'multer';
import { HttpError } from './errors.js';

const ALLOWED = ['image/jpeg', 'image/png', 'image/webp', 'image/avif'];

// Pictures stay in memory only until utils/saveImage.js has resized them.
export const uploadImages = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 8 * 1024 * 1024, files: 8 },
  fileFilter(req, file, done) {
    if (ALLOWED.includes(file.mimetype)) return done(null, true);
    done(new HttpError(400, 'Please upload JPG, PNG, WebP or AVIF pictures.'));
  },
}).array('images');
