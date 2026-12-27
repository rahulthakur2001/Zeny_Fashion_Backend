import { z } from 'zod';
import { address, email, objectId, optionalText, phone, requiredText } from './common.js';

const bagItem = z.object({
  product: objectId(),
  size: requiredText('Size', 10),
  qty: z.coerce.number().int().min(1).max(10, 'You can buy up to 10 of one size at a time.'),
});

const paymentMethod = z.enum(['cod', 'razorpay'], { error: 'Please choose how you want to pay.' });

export const checkBagSchema = z.object({
  items: z.array(bagItem).max(50).default([]),
  couponCode: optionalText(30),
  paymentMethod: paymentMethod.optional(),
  // Who is ordering, as soon as the checkout knows it. Something half typed counts as not known yet.
  email: email.optional().catch(undefined),
  phone: phone.optional().catch(undefined),
});

export const createOrderSchema = z.object({
  items: z.array(bagItem).min(1, 'Your bag is empty.').max(50),
  email,
  address,
  couponCode: optionalText(30),
  note: optionalText(300),
  paymentMethod,
  requestId: z.string().min(20).max(60).optional(),
  total: z.number().optional(), // what the order button said
});

export const verifyPaymentSchema = z.object({
  razorpay_order_id: z.string().min(1).max(60),
  razorpay_payment_id: z.string().min(1).max(60),
  razorpay_signature: z.string().min(1).max(200),
});

export const trackOrderSchema = z.object({
  orderNumber: requiredText('Order number', 20).transform((value) => value.toUpperCase()),
  contact: requiredText('Email or mobile number', 120),
});
