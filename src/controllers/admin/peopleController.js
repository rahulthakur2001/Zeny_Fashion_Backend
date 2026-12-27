import { HttpError } from '../../middleware/errors.js';
import Message from '../../models/Message.js';
import Order, { NOT_A_SALE } from '../../models/Order.js';
import Review from '../../models/Review.js';
import Subscriber from '../../models/Subscriber.js';
import User from '../../models/User.js';
import { refreshStorefront } from '../../utils/refreshStorefront.js';
import { searchPattern } from '../../utils/text.js';

const PAGE_SIZE = 20;

// ---------- Customers ----------

export async function listCustomers(req, res) {
  const page = Math.max(Number.parseInt(req.query.page, 10) || 1, 1);
  const filter = { role: 'customer' };
  if (req.query.q) {
    const pattern = searchPattern(req.query.q);
    filter.$or = [{ name: pattern }, { email: pattern }, { phone: pattern }];
  }

  const [customers, total] = await Promise.all([
    User.find(filter)
      .select('name email phone isBlocked createdAt')
      .sort({ createdAt: -1 })
      .skip((page - 1) * PAGE_SIZE)
      .limit(PAGE_SIZE)
      .lean(),
    User.countDocuments(filter),
  ]);

  const spending = await Order.aggregate([
    {
      $match: {
        user: { $in: customers.map((customer) => customer._id) },
        status: { $nin: NOT_A_SALE },
      },
    },
    { $group: { _id: '$user', orders: { $sum: 1 }, spent: { $sum: '$total' } } },
  ]);
  const spendingById = new Map(spending.map((row) => [String(row._id), row]));

  res.json({
    customers: customers.map((customer) => ({
      ...customer,
      orders: spendingById.get(String(customer._id))?.orders ?? 0,
      spent: spendingById.get(String(customer._id))?.spent ?? 0,
    })),
    total,
    page,
    pages: Math.max(Math.ceil(total / PAGE_SIZE), 1),
  });
}

export async function setCustomerBlocked(req, res) {
  const customer = await User.findOneAndUpdate(
    { _id: req.params.id, role: 'customer' },
    { isBlocked: req.body.isBlocked === true },
    { returnDocument: 'after' },
  );
  if (!customer) throw new HttpError(404, 'Customer not found.');
  res.json({ isBlocked: customer.isBlocked });
}

// ---------- Reviews ----------

export async function listReviews(req, res) {
  const filter = req.query.show === 'waiting' ? { isApproved: false } : {};
  const reviews = await Review.find(filter)
    .populate('product', 'name slug images colour')
    .sort({ createdAt: -1 })
    .limit(100)
    .lean();
  res.json({ reviews });
}

export async function setReviewApproved(req, res) {
  const review = await Review.findByIdAndUpdate(
    req.params.id,
    { isApproved: req.body.isApproved === true },
    { returnDocument: 'after' },
  );
  if (!review) throw new HttpError(404, 'Review not found.');
  await Review.updateProductRating(review.product);
  await refreshStorefront();
  res.json({ review });
}

export async function deleteReview(req, res) {
  const review = await Review.findByIdAndDelete(req.params.id);
  if (review) {
    await Review.updateProductRating(review.product);
    await refreshStorefront();
  }
  res.json({ message: 'Review deleted.' });
}

// ---------- Messages and newsletter ----------

export async function listMessages(req, res) {
  const [messages, subscribers] = await Promise.all([
    Message.find().sort({ createdAt: -1 }).limit(200).lean(),
    Subscriber.find().sort({ createdAt: -1 }).select('email createdAt').lean(),
  ]);
  res.json({ messages, subscribers });
}

export async function deleteSubscriber(req, res) {
  await Subscriber.deleteOne({ _id: req.params.id });
  res.json({ message: 'Taken off the list.' });
}

export async function setMessageRead(req, res) {
  await Message.updateOne({ _id: req.params.id }, { isRead: req.body.isRead === true });
  res.json({ message: 'Saved.' });
}

export async function deleteMessage(req, res) {
  await Message.deleteOne({ _id: req.params.id });
  res.json({ message: 'Message deleted.' });
}
