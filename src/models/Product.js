import mongoose from 'mongoose';

// From this number of pieces on, a size is listed as "low on stock" in the admin panel.
export const LOW_STOCK = 3;

const productSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    slug: { type: String, required: true, unique: true },
    category: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Category',
      required: true,
      index: true,
    },

    // Products with the same style code are one design in different colours.
    styleCode: { type: String, default: '', index: true },
    colour: {
      name: { type: String, default: '' }, // "Washed charcoal"
      hex: { type: String, default: '#14110D' },
      family: { type: String, default: '' }, // "Black", used by the colour filter
    },

    description: { type: String, default: '' },
    details: [String],
    fabric: { type: String, default: '' },
    fit: { type: String, default: '' },
    care: { type: String, default: '' },

    price: { type: Number, required: true, min: 0 }, // selling price in rupees, tax included
    mrp: { type: Number, default: 0, min: 0 }, // printed price, shown struck through when higher

    images: [
      { _id: false, url: { type: String, required: true }, alt: { type: String, default: '' } },
    ],

    // Pictures with a transparent background, used on the clothing rail and in the 3D turn view.
    // hookX and hookY say where the hanger hook is, in percent of the picture.
    cutout: {
      url: { type: String, default: '' },
      backUrl: { type: String, default: '' },
      width: { type: Number, default: 0 },
      height: { type: Number, default: 0 },
      hookX: { type: Number, default: 50 },
      hookY: { type: Number, default: 0 },
      heightCm: { type: Number, default: 0 },
    },

    sizes: [
      {
        _id: false,
        size: { type: String, required: true },
        stock: { type: Number, required: true, min: 0, default: 0 },
      },
    ],

    tags: [String],
    isActive: { type: Boolean, default: true, index: true },
    isNewArrival: { type: Boolean, default: false },
    isFeatured: { type: Boolean, default: false },
    showOnRail: { type: Boolean, default: false },

    sold: { type: Number, default: 0 },
    ratingAverage: { type: Number, default: 0 },
    ratingCount: { type: Number, default: 0 },

    seoTitle: { type: String, default: '' },
    seoDescription: { type: String, default: '' },
  },
  { timestamps: true },
);

export default mongoose.model('Product', productSchema);
