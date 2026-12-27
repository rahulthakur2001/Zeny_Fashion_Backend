import { HttpError } from '../middleware/errors.js';
import Picture from '../models/Picture.js';

// Shows an uploaded picture. It never changes, so everybody may keep it for a year.
export async function showPicture(req, res) {
  const picture = await Picture.findOne({ name: req.params.name });
  if (!picture) throw new HttpError(404, 'Picture not found.');

  res.set('Cache-Control', 'public, max-age=31536000, immutable');
  res.type('webp').send(picture.data);
}
