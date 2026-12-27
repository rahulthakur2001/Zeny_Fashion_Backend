import mongoose from 'mongoose';
import Product from './Product.js';

const reviewSchema = new mongoose.Schema(
  {
    product: { type: mongoose.Schema.Types.ObjectId, ref: 'Product', required: true },
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    name: { type: String, required: true },
    rating: { type: Number, required: true, min: 1, max: 5 },
    title: { type: String, default: '', trim: true },
    comment: { type: String, required: true, trim: true },
    isVerifiedBuyer: { type: Boolean, default: false },
    isApproved: { type: Boolean, default: false }, // the admin approves reviews before they show
  },
  { timestamps: true },
);

// One review per customer per product.
reviewSchema.index({ product: 1, user: 1 }, { unique: true });

// Keeps the star rating on the product in step with its approved reviews.
reviewSchema.statics.updateProductRating = async function updateProductRating(productId) {
  const [result] = await this.aggregate([
    { $match: { product: productId, isApproved: true } },
    { $group: { _id: null, average: { $avg: '$rating' }, count: { $sum: 1 } } },
  ]);
  await Product.updateOne(
    { _id: productId },
    {
      ratingAverage: result ? Math.round(result.average * 10) / 10 : 0,
      ratingCount: result?.count ?? 0,
    },
  );
};

export default mongoose.model('Review', reviewSchema);
