import { emailReady } from '../../utils/email.js';
import { razorpayReady } from '../../utils/razorpay.js';
import Message from '../../models/Message.js';
import Order, { NOT_A_SALE } from '../../models/Order.js';
import Product, { LOW_STOCK } from '../../models/Product.js';
import Review from '../../models/Review.js';
import Settings from '../../models/Settings.js';
import User from '../../models/User.js';

const TIME_ZONE = 'Asia/Kolkata';
const DAY = 24 * 60 * 60 * 1000;

// "2026-12-27" in Indian time
const dayKey = (date) => new Intl.DateTimeFormat('en-CA', { timeZone: TIME_ZONE }).format(date);

async function salesByDay(days) {
  const from = new Date(Date.now() - (days - 1) * DAY);
  const rows = await Order.aggregate([
    {
      $match: {
        createdAt: { $gte: new Date(`${dayKey(from)}T00:00:00+05:30`) },
        status: { $nin: NOT_A_SALE },
      },
    },
    {
      $group: {
        _id: { $dateToString: { format: '%Y-%m-%d', date: '$createdAt', timezone: TIME_ZONE } },
        revenue: { $sum: '$total' },
        orders: { $sum: 1 },
      },
    },
  ]);
  const rowByDay = new Map(rows.map((row) => [row._id, row]));

  // Days without orders still need a zero on the chart.
  return Array.from({ length: days }, (_, i) => {
    const day = dayKey(new Date(from.getTime() + i * DAY));
    const row = rowByDay.get(day);
    return { day, revenue: row?.revenue ?? 0, orders: row?.orders ?? 0 };
  });
}

const sum = (rows, field) => rows.reduce((total, row) => total + row[field], 0);

export async function getDashboard(req, res) {
  const [last60Days, recentOrders, lowStock, topProducts, settings, counts] = await Promise.all([
    salesByDay(60),
    Order.find({ status: { $ne: 'awaiting_payment' } })
      .select(
        'orderNumber address.name total status paymentMethod paymentStatus needsAttention createdAt',
      )
      .sort({ createdAt: -1 })
      .limit(8)
      .lean(),
    Product.find({ isActive: true, 'sizes.stock': { $lte: LOW_STOCK } })
      .select('name slug images sizes colour')
      .limit(8)
      .lean(),
    Product.find({ sold: { $gt: 0 } })
      .select('name slug images price sold colour')
      .sort({ sold: -1 })
      .limit(5)
      .lean(),
    Settings.get(),
    countWork(),
  ]);

  const before = last60Days.slice(0, 30);
  const now = last60Days.slice(30);

  res.json({
    sales: now,
    totals: {
      revenue: sum(now, 'revenue'),
      revenueBefore: sum(before, 'revenue'),
      orders: sum(now, 'orders'),
      ordersBefore: sum(before, 'orders'),
    },
    counts,
    recentOrders,
    lowStock,
    topProducts,
    setup: {
      razorpay: razorpayReady,
      email: emailReady,
      contact: Boolean(settings.contact.email || settings.contact.phone),
    },
  });
}

// Small numbers next to the menu items.
async function countWork() {
  const [
    newOrders,
    needAttention,
    refundsDue,
    unreadMessages,
    reviewsToCheck,
    customers,
    products,
  ] = await Promise.all([
    Order.countDocuments({ status: 'placed' }),
    Order.countDocuments({ needsAttention: { $ne: '' } }),
    Order.countDocuments({ paymentStatus: 'refund_due' }),
    Message.countDocuments({ isRead: false }),
    Review.countDocuments({ isApproved: false }),
    User.countDocuments({ role: 'customer' }),
    Product.countDocuments(),
  ]);
  return {
    newOrders,
    needAttention,
    refundsDue,
    unreadMessages,
    reviewsToCheck,
    customers,
    products,
  };
}

export async function getCounts(req, res) {
  res.json({ counts: await countWork() });
}
