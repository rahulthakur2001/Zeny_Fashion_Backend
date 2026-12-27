import { HttpError } from '../middleware/errors.js';
import Order from '../models/Order.js';
import Product from '../models/Product.js';
import Review from '../models/Review.js';

export async function listReviews(req, res) {
  const reviews = await Review.find({ product: req.params.productId, isApproved: true })
    .select('name rating title comment isVerifiedBuyer createdAt')
    .sort({ createdAt: -1 })
    .limit(50)
    .lean();
  res.json({ reviews });
}

export async function addReview(req, res) {
  const { product, rating, title, comment } = req.body;
  if (!(await Product.exists({ _id: product }))) throw new HttpError(404, 'Product not found.');
  if (await Review.exists({ product, user: req.user._id })) {
    throw new HttpError(409, 'You have already reviewed this product.');
  }

  const hasBought = await Order.exists({
    user: req.user._id,
    status: 'delivered',
    'items.product': product,
  });
  await Review.create({
    product,
    rating,
    title,
    comment,
    user: req.user._id,
    name: req.user.name,
    isVerifiedBuyer: Boolean(hasBought),
  });
  res
    .status(201)
    .json({ message: 'Thank you. Your review will show here once we have checked it.' });
}
