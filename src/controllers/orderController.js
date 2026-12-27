import { HttpError } from '../middleware/errors.js';
import Order from '../models/Order.js';
import Settings from '../models/Settings.js';
import { afterOrderPlaced, closeOrder } from '../utils/orderSteps.js';
import { priceBag } from '../utils/pricing.js';
import { createRazorpayOrder, razorpayReady } from '../utils/razorpay.js';
import { returnStock, takeStock } from '../utils/stock.js';

// Prices and stock for the bag and checkout pages.
export async function checkBag(req, res) {
  const { items, couponCode, paymentMethod } = req.body;
  // What was typed at the checkout counts. Before that we only know who is logged in.
  const customer = {
    email: req.body.email ?? req.user?.email,
    phone: req.body.phone ?? req.user?.phone,
  };
  const settings = await Settings.get();
  res.json(await priceBag({ items, couponCode, paymentMethod, settings, customer }));
}

function assertPaymentAllowed(method, settings) {
  if (method === 'cod' && !settings.codEnabled) {
    throw new HttpError(400, 'Cash on delivery is not available right now.');
  }
  if (method === 'razorpay' && !(settings.onlinePaymentEnabled && razorpayReady)) {
    throw new HttpError(400, 'Online payment is not available right now.');
  }
}

export async function createOrder(req, res) {
  const { items, email, address, couponCode, note, paymentMethod, requestId, total } = req.body;

  // The same cash order again, because the answer to the first try got lost on the way.
  const earlier = requestId && (await Order.findOne({ requestId, email }));
  if (earlier) return res.json({ order: orderKeys(earlier) });

  const settings = await Settings.get();
  assertPaymentAllowed(paymentMethod, settings);

  const customer = { email, phone: address.phone };
  const bag = await priceBag({ items, couponCode, paymentMethod, settings, customer });
  if (bag.hasProblems) {
    const firstProblem = bag.lines.find((line) => line.problem);
    throw new HttpError(409, firstProblem.problem, { lines: bag.lines });
  }
  // Prices can change while somebody types. Nobody should pay a total they have not seen.
  if (total !== undefined && total !== bag.total) {
    throw new HttpError(
      409,
      'Your bag has just changed. Please look at the new total and try again.',
    );
  }
  // Without a total we cannot know if the customer has seen that the coupon was refused.
  if (total === undefined && bag.couponError) throw new HttpError(400, bag.couponError);

  const order = new Order({
    user: req.user?._id,
    items: bag.lines,
    email,
    address,
    note,
    subtotal: bag.subtotal,
    discount: bag.discount,
    couponCode: bag.couponCode,
    shippingFee: bag.shippingFee,
    codFee: bag.codFee,
    total: bag.total,
    paymentMethod,
    requestId,
  });

  if (paymentMethod === 'cod') {
    await placeCashOrder(order);
    return res.status(201).json({ order: orderKeys(order) });
  }

  const payment = await startOnlinePayment(order);
  return res.status(201).json({ order: orderKeys(order), payment });
}

// What the browser needs to open the order page later.
const orderKeys = (order) => ({
  orderNumber: order.orderNumber,
  key: order.accessKey,
  total: order.total,
});

async function placeCashOrder(order) {
  await takeStock(order.items);
  order.stockTaken = true;
  order.setStatus('placed', 'Cash on delivery');
  try {
    await order.save();
  } catch (error) {
    await returnStock(order.items);
    throw error;
  }
  await afterOrderPlaced(order);
}

// Saves the order as "awaiting payment". Stock is only taken once the money arrives.
async function startOnlinePayment(order) {
  const razorpayOrder = await createRazorpayOrder(order);
  order.razorpayOrderId = razorpayOrder.id;
  order.setStatus('awaiting_payment');
  await order.save();
  return {
    orderId: razorpayOrder.id,
    amount: razorpayOrder.amount,
    currency: razorpayOrder.currency,
  };
}

export async function listMyOrders(req, res) {
  const orders = await Order.find({ user: req.user._id, status: { $ne: 'awaiting_payment' } })
    .select('orderNumber items total status paymentStatus paymentMethod createdAt')
    .sort({ createdAt: -1 })
    .lean();
  res.json({ orders });
}

// An order opens for its owner, for the admin, or for anyone holding the secret key from the link.
async function findAllowedOrder(req) {
  const order = await Order.findOne({ orderNumber: req.params.orderNumber });
  const isOwner = req.user && order?.user?.equals(req.user._id);
  const isAdmin = req.user?.role === 'admin';
  const hasKey = order && req.query.key === order.accessKey;

  if (!order || !(isOwner || isAdmin || hasKey)) throw new HttpError(404, 'Order not found.');
  return order;
}

const customerView = (order) => {
  const {
    accessKey,
    stockTaken,
    needsAttention,
    razorpayPaymentId,
    razorpayOrderId,
    requestId,
    __v,
    ...visible
  } = order.toObject();
  return visible;
};

export async function getOrder(req, res) {
  res.json({ order: customerView(await findAllowedOrder(req)) });
}

export async function cancelOrder(req, res) {
  const order = await findAllowedOrder(req);
  if (order.status !== 'placed') {
    throw new HttpError(400, 'This order is already being packed. Please contact us to change it.');
  }
  const cancelled = await closeOrder(order, 'cancelled', 'Cancelled by customer');
  res.json({ order: customerView(cancelled) });
}

// "Track order" page: order number plus the email or mobile number used for it.
export async function trackOrder(req, res) {
  const { orderNumber, contact } = req.body;
  const order = await Order.findOne({ orderNumber });

  const typedEmail = contact.toLowerCase();
  const typedPhone = contact.replace(/\D/g, '').slice(-10);
  const matches = order && (order.email === typedEmail || order.address.phone === typedPhone);

  if (!matches) throw new HttpError(404, 'We could not find an order with these details.');
  res.json({ order: orderKeys(order) });
}
