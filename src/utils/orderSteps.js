import { waitUntil } from '@vercel/functions';
import { HttpError } from '../middleware/errors.js';
import Coupon from '../models/Coupon.js';
import Order from '../models/Order.js';
import { sendOrderPlacedEmail } from './email.js';
import { refreshStorefront } from './refreshStorefront.js';
import { returnStock, takeStock } from './stock.js';

// Things that happen once an order is certain, for both cash and online orders.
export async function afterOrderPlaced(order) {
  if (order.couponCode) {
    await Coupon.updateOne({ code: order.couponCode }, { $inc: { usedCount: 1 } });
  }
  // The customer should not wait for the mail server or the cache. Vercel stops working once the
  // answer is sent, except for what is in waitUntil. On other servers waitUntil does nothing.
  waitUntil(sendOrderPlacedEmail(order));
  waitUntil(refreshStorefront());
}

// Marks an online order as paid. The browser and the Razorpay webhook both call this,
// sometimes at the same moment. Only the first call finds paymentStatus "pending" and does the work.
export async function markOrderPaid(razorpayOrderId, razorpayPaymentId) {
  const order = await Order.findOneAndUpdate(
    { razorpayOrderId, paymentStatus: 'pending' },
    {
      $set: { paymentStatus: 'paid', razorpayPaymentId, status: 'placed' },
      $push: { history: { status: 'placed', note: 'Paid online' } },
    },
    { returnDocument: 'after' },
  );
  if (!order) return Order.findOne({ razorpayOrderId });

  try {
    await takeStock(order.items);
    order.stockTaken = true;
  } catch (error) {
    // The money is already here but the last piece is gone, so a person has to decide.
    order.needsAttention = `${error.message} Add it to the stock and then remove this warning, or cancel the order and refund the customer.`;
  }
  await order.save();
  await afterOrderPlaced(order);
  return order;
}

// Cancels or returns an order and puts its pieces back in stock.
// It only works while the order still has the status we have just read. So a double click cannot
// return stock twice, and a payment that arrives at the same moment is not overwritten.
export async function closeOrder(order, status, note) {
  const before = await Order.findOneAndUpdate(
    { _id: order._id, status: order.status },
    {
      $set: {
        status,
        stockTaken: false,
        paymentStatus: order.paymentStatus === 'paid' ? 'refund_due' : order.paymentStatus,
      },
      $push: { history: { status, note } },
      $unset: { requestId: 1 }, // the same bag can be ordered again
    },
    { returnDocument: 'before' },
  );
  if (!before) throw new HttpError(409, 'This order has just changed. Please open it again.');

  if (before.stockTaken) {
    await returnStock(before.items);
    waitUntil(refreshStorefront());
  }
  // A cancelled order gives its coupon back. An unpaid order never used it.
  if (status === 'cancelled' && before.status !== 'awaiting_payment' && before.couponCode) {
    await Coupon.updateOne(
      { code: before.couponCode, usedCount: { $gt: 0 } },
      { $inc: { usedCount: -1 } },
    );
  }
  return Order.findById(order._id);
}
