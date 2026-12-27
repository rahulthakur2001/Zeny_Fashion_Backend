import { z } from 'zod';

export const objectId = (message = 'Invalid id') => z.string().regex(/^[0-9a-f]{24}$/i, message);

export const email = z.email('Please enter a valid email address.').trim().toLowerCase();

// Accepts "+91 98765 43210", "098765-43210" and so on, and keeps the 10 digits.
export const phone = z
  .string({ error: 'Please enter your mobile number.' })
  .transform((value) => value.replace(/\D/g, '').slice(-10))
  .refine((value) => /^[6-9]\d{9}$/.test(value), 'Please enter a 10 digit mobile number.');

export const requiredText = (label, max = 120) =>
  z
    .string({ error: `${label} is required.` })
    .trim()
    .min(1, `${label} is required.`)
    .max(max, `${label} is too long.`);

export const optionalText = (max = 200) => z.string().trim().max(max).default('');

export const address = z.object({
  name: requiredText('Full name', 80),
  phone,
  line1: requiredText('House and street', 160),
  line2: optionalText(160),
  city: requiredText('City', 60),
  state: requiredText('State', 60),
  pincode: z
    .string({ error: 'Pincode is required.' })
    .trim()
    .regex(/^[1-9]\d{5}$/, 'Please enter a 6 digit pincode.'),
});
