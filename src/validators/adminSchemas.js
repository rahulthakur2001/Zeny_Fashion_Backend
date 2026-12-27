import { z } from 'zod';
import { ORDER_STATUSES } from '../models/Order.js';
import { objectId, optionalText, requiredText } from './common.js';

// Pictures must be our own files or Unsplash, because next/image only loads from allowed places.
const IMAGE_ADDRESS = /^(\/(?!\/)|https:\/\/images\.unsplash\.com\/)/;
const imageUrl = z
  .string()
  .trim()
  .max(500)
  .regex(IMAGE_ADDRESS, 'Upload a picture, or paste an images.unsplash.com address.');

const optionalImage = imageUrl.or(z.literal('')).default('');
const money = (label) =>
  z.coerce
    .number({ error: `${label} must be a number.` })
    .min(0)
    .max(1_000_000);
const percent = z.coerce.number().min(0).max(100);
const flag = z.boolean().default(false);
const siteLink = z
  .string()
  .trim()
  .max(300)
  .regex(/^(\/(?!\/)|https:\/\/)/, 'Links start with / or https://');

export const productSchema = z.object({
  name: requiredText('Product name'),
  slug: optionalText(140),
  category: objectId('Please choose a category.'),
  styleCode: optionalText(40),
  colour: z
    .object({
      name: optionalText(40),
      hex: z
        .string()
        .regex(/^#[0-9a-f]{6}$/i, 'Colour must look like #14110D.')
        .default('#14110D'),
      family: optionalText(20),
    })
    .prefault({}),

  description: optionalText(3000),
  details: z.array(z.string().trim().min(1).max(200)).max(12).default([]),
  fabric: optionalText(120),
  fit: optionalText(40),
  care: optionalText(300),

  price: money('Price').min(1, 'Please enter a price.'),
  mrp: money('MRP').default(0),
  images: z
    .array(z.object({ url: imageUrl, alt: optionalText(160) }))
    .max(8)
    .default([]),
  cutout: z
    .object({
      url: optionalImage,
      backUrl: optionalImage,
      width: z.coerce.number().min(0).default(0),
      height: z.coerce.number().min(0).default(0),
      hookX: percent.default(50),
      hookY: percent.default(0),
      heightCm: z.coerce.number().min(0).max(300).default(0),
    })
    .prefault({}),
  sizes: z
    .array(
      z.object({
        size: requiredText('Size', 10),
        stock: z.coerce.number().int().min(0).max(100_000),
      }),
    )
    .min(1, 'Please add at least one size.')
    .max(15)
    .refine(
      (sizes) => new Set(sizes.map((s) => s.size)).size === sizes.length,
      'A size is listed twice.',
    ),

  tags: z.array(z.string().trim().min(1).max(40)).max(20).default([]),
  isActive: z.boolean().default(true),
  isNewArrival: flag,
  isFeatured: flag,
  showOnRail: flag,
  seoTitle: optionalText(70),
  seoDescription: optionalText(170),
});

export const categorySchema = z.object({
  name: requiredText('Category name', 60),
  slug: optionalText(80),
  description: optionalText(600),
  image: optionalImage,
  order: z.coerce.number().int().default(0),
  isActive: z.boolean().default(true),
});

export const lookSchema = z.object({
  title: requiredText('Title', 80),
  note: optionalText(160),
  image: imageUrl,
  pieces: z
    .array(z.object({ product: objectId(), x: percent.default(50), y: percent.default(50) }))
    .min(1, 'Please add at least one product to the look.')
    .max(5),
  order: z.coerce.number().int().default(0),
  isActive: z.boolean().default(true),
});

export const couponSchema = z
  .object({
    code: requiredText('Code', 30)
      .transform((code) => code.toUpperCase())
      .refine((code) => /^[A-Z0-9]+$/.test(code), 'Use only letters and numbers in the code.'),
    description: optionalText(160),
    type: z.enum(['percent', 'flat']),
    value: z.coerce.number().min(1, 'Please enter the discount.').max(100_000),
    minOrder: money('Minimum order').default(0),
    maxDiscount: money('Maximum discount').default(0),
    expiresAt: z.coerce.date().nullable().default(null),
    usageLimit: z.coerce.number().int().min(0).default(0),
    firstOrderOnly: flag,
    isActive: z.boolean().default(true),
  })
  .refine((coupon) => coupon.type === 'flat' || coupon.value <= 90, {
    message: 'A percent discount can be at most 90.',
    path: ['value'],
  });

export const orderUpdateSchema = z.object({
  status: z.enum(ORDER_STATUSES.filter((status) => status !== 'awaiting_payment')).optional(),
  note: optionalText(300),
  courier: z.string().trim().max(60).optional(),
  trackingNumber: z.string().trim().max(60).optional(),
  markRefunded: flag,
  clearAttention: flag,
});

export const settingsSchema = z.object({
  announcements: z.array(z.string().trim().min(1).max(90)).max(6),
  hero: z.object({
    heading: requiredText('Heading', 80),
    text: optionalText(240),
    image: optionalImage,
    buttonText: requiredText('Button text', 40),
    buttonLink: siteLink,
  }),
  lookbook: z
    .array(z.object({ image: imageUrl, text: optionalText(60), link: siteLink }))
    .max(6, 'The lookbook has room for 6 photos.')
    .optional(),
  shippingFee: money('Shipping fee'),
  freeShippingForAll: z.boolean().optional(),
  freeShippingFirstOrder: z.boolean().optional(),
  freeShippingByAmount: z.boolean().optional(),
  freeShippingAbove: money('Free shipping limit'),
  codEnabled: z.boolean(),
  codFee: money('Cash on delivery fee'),
  onlinePaymentEnabled: z.boolean(),
  returnDays: z.coerce.number().int().min(0).max(60),
  contact: z.object({
    email: z.email('Please enter a valid contact email.').or(z.literal('')),
    phone: optionalText(20),
    whatsapp: optionalText(20),
    address: optionalText(300),
    hours: optionalText(80),
  }),
  social: z.object({
    instagram: siteLink.or(z.literal('')),
    facebook: siteLink.or(z.literal('')),
    youtube: siteLink.or(z.literal('')),
  }),
});
