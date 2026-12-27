import Coupon from '../models/Coupon.js';
import Order from '../models/Order.js';
import Product from '../models/Product.js';
import { rupees } from './text.js';

// The email or the mobile number is enough to recognise someone, because most people order as guests.
// Somebody who has given us neither yet counts as new.
async function hasOrderedBefore({ email, phone }) {
  const known = [email && { email }, phone && { 'address.phone': phone }].filter(Boolean);
  if (known.length === 0) return false;

  const order = await Order.exists({
    status: { $nin: ['awaiting_payment', 'cancelled'] },
    $or: known,
  });
  return Boolean(order);
}

// Works out the discount for a code. Returns { coupon, discount } or { error }.
async function checkCoupon(code, subtotal, customer) {
  const coupon = await Coupon.findOne({ code: code.toUpperCase(), isActive: true });

  if (!coupon) return { error: 'We do not know this code.' };
  if (coupon.expiresAt && coupon.expiresAt < new Date()) return { error: 'This code has expired.' };
  if (coupon.usageLimit && coupon.usedCount >= coupon.usageLimit) {
    return { error: 'This code has been fully used.' };
  }
  if (subtotal < coupon.minOrder) {
    return { error: `Add ${rupees(coupon.minOrder - subtotal)} more to use this code.` };
  }
  if (coupon.firstOrderOnly && (await hasOrderedBefore(customer))) {
    return { error: 'This code is only for a first order.' };
  }

  let discount = coupon.type === 'percent' ? (subtotal * coupon.value) / 100 : coupon.value;
  if (coupon.type === 'percent' && coupon.maxDiscount) {
    discount = Math.min(discount, coupon.maxDiscount);
  }
  // Leave at least one rupee to pay, because Razorpay cannot charge zero.
  return { coupon, discount: Math.min(Math.round(discount), subtotal - 1) };
}

// The amount from which every order ships free. 0 means always, undefined means that there is none.
// The website uses the same rule for its texts, see client/components/content/shopRules.js.
function freeShippingLimit(settings) {
  if (settings.shippingFee === 0 || settings.freeShippingForAll) return 0;
  return settings.freeShippingByAmount ? settings.freeShippingAbove : undefined;
}

// What shipping costs for this amount. The owner sets the rules under Admin > Settings.
async function priceShipping(amount, settings, customer) {
  const { shippingFee, freeShippingFirstOrder } = settings;
  if (amount === 0 || amount >= freeShippingLimit(settings)) return { shippingFee: 0 };
  if (!freeShippingFirstOrder) return { shippingFee };

  if (await hasOrderedBefore(customer)) {
    return {
      shippingFee,
      shippingNote:
        'We already have an order with this email or mobile number, so shipping is not free this time.',
    };
  }
  return { shippingFee: 0, firstOrderFree: true, shippingNote: 'Your first order ships free.' };
}

// The browser only tells us product, size and quantity.
// Names, prices and stock always come from the database.
async function priceLines(items) {
  const ids = items.map((item) => item.product);
  const products = await Product.find({ _id: { $in: ids }, isActive: true }).lean();
  const productById = new Map(products.map((product) => [String(product._id), product]));

  return items.map((item) => {
    const product = productById.get(item.product);
    const stock = product?.sizes.find((entry) => entry.size === item.size)?.stock ?? 0;

    let problem = '';
    if (!product) problem = 'This piece is no longer available.';
    else if (stock === 0) problem = `Size ${item.size} is sold out.`;
    else if (stock < item.qty) problem = `Only ${stock} left in size ${item.size}.`;

    return {
      product: item.product,
      size: item.size,
      qty: item.qty,
      name: product?.name ?? '',
      slug: product?.slug ?? '',
      image: product?.images[0]?.url ?? '',
      colour: product?.colour?.name ?? '',
      price: product?.price ?? 0,
      mrp: Math.max(product?.mrp ?? 0, product?.price ?? 0),
      stock,
      problem,
    };
  });
}

// Adds up a bag. Used by the bag page, the checkout page and when an order is placed,
// so the customer sees the same total everywhere.
// "customer" is { email, phone }. In the bag we often do not know them yet.
export async function priceBag({ items, couponCode, paymentMethod, settings, customer }) {
  const lines = await priceLines(items);
  const buyable = lines.filter((line) => !line.problem);

  const subtotal = buyable.reduce((sum, line) => sum + line.price * line.qty, 0);
  const mrpTotal = buyable.reduce((sum, line) => sum + line.mrp * line.qty, 0);

  const {
    coupon,
    discount = 0,
    error: couponError = '',
  } = couponCode && subtotal > 0 ? await checkCoupon(couponCode, subtotal, customer) : {};

  const afterDiscount = subtotal - discount;
  const {
    shippingFee,
    shippingNote = '',
    firstOrderFree = false,
  } = await priceShipping(afterDiscount, settings, customer);
  const codFee = paymentMethod === 'cod' && subtotal > 0 ? settings.codFee : 0;

  return {
    lines,
    hasProblems: buyable.length !== lines.length,
    subtotal,
    mrpTotal,
    discount,
    couponCode: coupon?.code ?? '',
    couponError,
    shippingFee,
    shippingNote, // why shipping is free or not, when the first order decides it
    firstOrderFree,
    freeShippingAbove: freeShippingLimit(settings),
    codFee,
    total: afterDiscount + shippingFee + codFee,
  };
}
