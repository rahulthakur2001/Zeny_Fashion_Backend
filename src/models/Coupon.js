import mongoose from 'mongoose';

const couponSchema = new mongoose.Schema(
  {
    code: { type: String, required: true, unique: true, uppercase: true, trim: true },
    description: { type: String, default: '' },
    type: { type: String, enum: ['percent', 'flat'], required: true },
    value: { type: Number, required: true, min: 1 },
    minOrder: { type: Number, default: 0 },
    maxDiscount: { type: Number, default: 0 }, // only for percent coupons, 0 means no limit
    expiresAt: Date,
    usageLimit: { type: Number, default: 0 }, // 0 means no limit
    usedCount: { type: Number, default: 0 },
    firstOrderOnly: { type: Boolean, default: false }, // refused when someone has ordered before
    isActive: { type: Boolean, default: true },
  },
  { timestamps: true },
);

export default mongoose.model('Coupon', couponSchema);
