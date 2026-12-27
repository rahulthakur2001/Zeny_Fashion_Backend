import crypto from 'node:crypto';
import Razorpay from 'razorpay';
import { config } from '../config/env.js';
import { HttpError } from '../middleware/errors.js';

const { keyId, keySecret, webhookSecret } = config.razorpay;

// Without keys the shop still works, it just offers cash on delivery only.
export const razorpayReady = Boolean(keyId && keySecret);
const razorpay = razorpayReady ? new Razorpay({ key_id: keyId, key_secret: keySecret }) : null;

export async function createRazorpayOrder(order) {
  try {
    return await razorpay.orders.create({
      amount: Math.round(order.total * 100), // Razorpay counts in paise
      currency: 'INR',
      receipt: order.orderNumber,
      notes: { orderNumber: order.orderNumber },
    });
  } catch (error) {
    console.error('Razorpay order failed:', error?.error?.description ?? error);
    throw new HttpError(502, 'Online payment is not answering right now. Please try again.');
  }
}

function hasValidSignature(content, signature, secret) {
  const expected = Buffer.from(crypto.createHmac('sha256', secret).update(content).digest('hex'));
  const received = Buffer.from(String(signature ?? ''));
  return expected.length === received.length && crypto.timingSafeEqual(expected, received);
}

// Razorpay signs "orderId|paymentId" with our secret key. A wrong signature means a fake payment.
export function isPaymentGenuine(razorpayOrderId, paymentId, signature) {
  return hasValidSignature(`${razorpayOrderId}|${paymentId}`, signature, keySecret);
}

export function isWebhookGenuine(rawBody, signature) {
  return Boolean(webhookSecret) && hasValidSignature(rawBody, signature, webhookSecret);
}
