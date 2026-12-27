import mongoose from 'mongoose';

// The pictures that the admin uploads. They are in the database, because hosts like Vercel do not
// keep files that the server writes.
const pictureSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, unique: true }, // "1798384000000-3f9a1c22b7.webp"
    data: { type: Buffer, required: true },
  },
  { timestamps: true },
);

export default mongoose.model('Picture', pictureSchema);
