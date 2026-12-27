import { HttpError } from '../middleware/errors.js';
import { markOrderPaid } from '../utils/orderSteps.js';
import { isPaymentGenuine, isWebhookGenuine, razorpayReady } from '../utils/razorpay.js';

// The browser calls this right after the customer pays.
export async function verifyPayment(req, res) {
  if (!razorpayReady) throw new HttpError(400, 'Online payment is not set up.');

  const { razorpay_order_id, razorpay_payment_id, razorpay_signature } = req.body;
  if (!isPaymentGenuine(razorpay_order_id, razorpay_payment_id, razorpay_signature)) {
    throw new HttpError(
      400,
      'We could not confirm this payment. If money was taken, please contact us.',
    );
  }

  const order = await markOrderPaid(razorpay_order_id, razorpay_payment_id);
  if (!order) throw new HttpError(404, 'Order not found.');
  res.json({ order: { orderNumber: order.orderNumber, key: order.accessKey } });
}

// Razorpay calls this itself, so an order is confirmed even if the customer closes the page too early.
export async function razorpayWebhook(req, res) {
  if (!isWebhookGenuine(req.body, req.get('x-razorpay-signature'))) {
    throw new HttpError(400, 'Wrong signature.');
  }

  const event = JSON.parse(req.body);
  if (event.event === 'payment.captured' || event.event === 'order.paid') {
    const payment = event.payload.payment.entity;
    // Money that did not come from this shop, for example from a QR code, has no order.
    if (payment.order_id) await markOrderPaid(payment.order_id, payment.id);
  }
  res.json({ received: true });
}
