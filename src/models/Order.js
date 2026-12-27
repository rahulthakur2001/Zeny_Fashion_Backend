import crypto from 'node:crypto';
import mongoose from 'mongoose';

export const ORDER_STATUSES = [
  'awaiting_payment', // online payment started but not finished
  'placed',
  'packed',
  'shipped',
  'delivered',
  'cancelled',
  'returned',
];

// Orders with these statuses do not count in the sales numbers.
export const NOT_A_SALE = ['awaiting_payment', 'cancelled', 'returned'];

const PAYMENT_STATUSES = ['pending', 'paid', 'refund_due', 'refunded'];

// "ZNV-4829-1736": random, so nobody can guess how many orders the shop gets.
function newOrderNumber() {
  const digits = String(crypto.randomInt(0, 100_000_000)).padStart(8, '0');
  return `ZNV-${digits.slice(0, 4)}-${digits.slice(4)}`;
}

const orderSchema = new mongoose.Schema(
  {
    orderNumber: { type: String, unique: true, default: newOrderNumber },
    // Secret part of the order link, so guests can open their own order and nobody else's.
    accessKey: { type: String, default: () => crypto.randomBytes(16).toString('hex') },
    // Sent by the browser with a cash order. When the answer gets lost and the customer presses the
    // button again, we recognise the order instead of placing it twice.
    requestId: { type: String, unique: true, sparse: true },
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', index: true },

    // Name, price and picture are copied, so old orders stay correct when a product changes.
    items: [
      {
        _id: false,
        product: { type: mongoose.Schema.Types.ObjectId, ref: 'Product', required: true },
        name: String,
        slug: String,
        image: String,
        colour: String,
        size: String,
        price: Number,
        qty: Number,
      },
    ],

    email: { type: String, required: true, lowercase: true, trim: true },
    address: {
      name: String,
      phone: String,
      line1: String,
      line2: String,
      city: String,
      state: String,
      pincode: String,
    },
    note: { type: String, default: '' },

    subtotal: Number,
    discount: { type: Number, default: 0 },
    couponCode: { type: String, default: '' },
    shippingFee: { type: Number, default: 0 },
    codFee: { type: Number, default: 0 },
    total: Number,

    paymentMethod: { type: String, enum: ['cod', 'razorpay'], required: true },
    paymentStatus: { type: String, enum: PAYMENT_STATUSES, default: 'pending' },
    razorpayOrderId: { type: String, index: true },
    razorpayPaymentId: String,

    status: { type: String, enum: ORDER_STATUSES, default: 'placed', index: true },
    history: [{ _id: false, status: String, note: String, at: { type: Date, default: Date.now } }],
    courier: { type: String, default: '' },
    trackingNumber: { type: String, default: '' },

    // True while this order holds pieces from stock, so cancelling returns them exactly once.
    stockTaken: { type: Boolean, default: false },

    // Set when a payment arrives after the last piece was sold. The admin panel shows a warning.
    needsAttention: { type: String, default: '' },
  },
  { timestamps: true },
);

// "Has this customer ordered before?" is asked every time the checkout works out the shipping.
orderSchema.index({ email: 1 });
orderSchema.index({ 'address.phone': 1 });

orderSchema.methods.setStatus = function setStatus(status, note = '') {
  this.status = status;
  this.history.push({ status, note });
};

export default mongoose.model('Order', orderSchema);
