import { waitUntil } from '@vercel/functions';
import { HttpError } from '../../middleware/errors.js';
import Order from '../../models/Order.js';
import { sendOrderShippedEmail } from '../../utils/email.js';
import { closeOrder } from '../../utils/orderSteps.js';
import { refreshStorefront } from '../../utils/refreshStorefront.js';
import { takeStock } from '../../utils/stock.js';
import { searchPattern } from '../../utils/text.js';

const PAGE_SIZE = 20;
const CLOSED = ['cancelled', 'returned'];

export async function listOrders(req, res) {
  const { q = '', status = '' } = req.query;
  const page = Math.max(Number.parseInt(req.query.page, 10) || 1, 1);

  // Unfinished online payments are only shown when asked for.
  const filter = { status: { $ne: 'awaiting_payment' } };
  if (status === 'attention') filter.needsAttention = { $ne: '' };
  else if (status === 'refund_due') filter.paymentStatus = 'refund_due';
  else if (status) filter.status = String(status);

  if (q) {
    const pattern = searchPattern(q);
    filter.$or = [
      { orderNumber: pattern },
      { email: pattern },
      { 'address.name': pattern },
      { 'address.phone': pattern },
    ];
  }

  const [orders, total] = await Promise.all([
    Order.find(filter)
      .select(
        'orderNumber address email items total status paymentMethod paymentStatus needsAttention createdAt',
      )
      .sort({ createdAt: -1 })
      .skip((page - 1) * PAGE_SIZE)
      .limit(PAGE_SIZE)
      .lean(),
    Order.countDocuments(filter),
  ]);
  res.json({ orders, total, page, pages: Math.max(Math.ceil(total / PAGE_SIZE), 1) });
}

async function findOrder(orderNumber) {
  const order = await Order.findOne({ orderNumber });
  if (!order) throw new HttpError(404, 'Order not found.');
  return order;
}

export async function getOrder(req, res) {
  res.json({ order: await findOrder(req.params.orderNumber) });
}

export async function updateOrder(req, res) {
  const { status, note, courier, trackingNumber, markRefunded, clearAttention } = req.body;
  let order = await findOrder(req.params.orderNumber);
  const isStatusChange = status && status !== order.status;

  if (isStatusChange && CLOSED.includes(order.status)) {
    throw new HttpError(400, `This order is ${order.status}. It cannot be opened again.`);
  }
  if (isStatusChange && CLOSED.includes(status)) {
    order = await closeOrder(order, status, note);
  }

  if (courier !== undefined) order.courier = courier;
  if (trackingNumber !== undefined) order.trackingNumber = trackingNumber;
  if (clearAttention && order.needsAttention) {
    // The pieces were sold out when the payment came in. Now they are back, so take them.
    if (!order.stockTaken && !CLOSED.includes(order.status)) {
      await takeStock(order.items);
      order.stockTaken = true;
      await refreshStorefront();
    }
    order.needsAttention = '';
  }
  if (markRefunded && order.paymentStatus === 'refund_due') order.paymentStatus = 'refunded';

  if (isStatusChange && !CLOSED.includes(status)) {
    order.setStatus(status, note);
    // Cash is collected at the door. "Delivered" by mistake can be taken back.
    if (order.paymentMethod === 'cod') {
      order.paymentStatus = status === 'delivered' ? 'paid' : 'pending';
    }
  }
  await order.save();

  if (isStatusChange && status === 'shipped') waitUntil(sendOrderShippedEmail(order));
  res.json({ order });
}
