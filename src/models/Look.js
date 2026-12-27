import mongoose from 'mongoose';

// One full outfit in the "Runway" section of the home page.
const lookSchema = new mongoose.Schema(
  {
    title: { type: String, required: true, trim: true },
    note: { type: String, default: '' }, // "182 cm, 70 kg. Wears L on top, 32 below."
    image: { type: String, required: true },
    pieces: [
      {
        _id: false,
        product: { type: mongoose.Schema.Types.ObjectId, ref: 'Product', required: true },
        // Where the label sits on the picture, in percent from the top left corner.
        x: { type: Number, default: 50 },
        y: { type: Number, default: 50 },
      },
    ],
    order: { type: Number, default: 0 },
    isActive: { type: Boolean, default: true },
  },
  { timestamps: true },
);

export default mongoose.model('Look', lookSchema);
