import mongoose from 'mongoose';

// The shop has exactly one settings document. The admin edits it under Settings.
const settingsSchema = new mongoose.Schema(
  {
    announcements: {
      type: [String],
      default: [
        'Free shipping above ₹1,499',
        'Cash on delivery across India',
        '7 day easy returns',
      ],
    },

    hero: {
      heading: { type: String, default: 'Heavier cloth. Quieter clothes.' },
      text: {
        type: String,
        default: 'Menswear cut from cotton, denim and wool with some weight to it.',
      },
      image: { type: String, default: '' },
      buttonText: { type: String, default: 'Shop new arrivals' },
      buttonLink: { type: String, default: '/shop?sort=newest' },
    },

    // Photos of people wearing the clothes, on the landing page and the About page.
    lookbook: [
      {
        _id: false,
        image: { type: String, required: true },
        text: { type: String, default: '' }, // "Jackets"
        link: { type: String, default: '/shop' },
      },
    ],

    shippingFee: { type: Number, default: 79, min: 0 },
    // Who does not pay the fee. Each of these has its own switch in the admin panel.
    freeShippingForAll: { type: Boolean, default: false },
    freeShippingFirstOrder: { type: Boolean, default: true },
    freeShippingByAmount: { type: Boolean, default: true }, // from freeShippingAbove
    freeShippingAbove: { type: Number, default: 1499, min: 0 },
    codEnabled: { type: Boolean, default: true },
    codFee: { type: Number, default: 0, min: 0 },
    onlinePaymentEnabled: { type: Boolean, default: true },
    returnDays: { type: Number, default: 7, min: 0 },

    contact: {
      email: { type: String, default: '' },
      phone: { type: String, default: '' },
      whatsapp: { type: String, default: '' },
      address: { type: String, default: '' },
      hours: { type: String, default: '' },
    },
    social: {
      instagram: { type: String, default: '' },
      facebook: { type: String, default: '' },
      youtube: { type: String, default: '' },
    },
  },
  { timestamps: true },
);

settingsSchema.statics.get = async function get() {
  return (await this.findOne()) ?? this.create({});
};

export default mongoose.model('Settings', settingsSchema);
