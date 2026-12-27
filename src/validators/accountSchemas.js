import { z } from 'zod';
import { address, email, objectId, optionalText, phone, requiredText } from './common.js';

const newPassword = z
  .string({ error: 'Please choose a password.' })
  .min(8, 'Use at least 8 characters for the password.')
  .max(72, 'Use at most 72 characters for the password.');

export const registerSchema = z.object({
  name: requiredText('Name', 80),
  email,
  phone: phone.or(z.literal('')).default(''),
  password: newPassword,
});

export const loginSchema = z.object({
  email,
  password: z
    .string({ error: 'Please enter your password.' })
    .min(1, 'Please enter your password.')
    .max(200),
});

export const profileSchema = z.object({
  name: requiredText('Name', 80),
  phone: phone.or(z.literal('')).default(''),
});

export const changePasswordSchema = z.object({
  currentPassword: z.string().min(1, 'Please enter your current password.').max(200),
  newPassword,
});

export const forgotPasswordSchema = z.object({ email });

export const resetPasswordSchema = z.object({
  token: z.string().regex(/^[0-9a-f]{64}$/, 'This link is not valid. Please ask for a new one.'),
  password: newPassword,
});

export const addressSchema = address.extend({ isDefault: z.boolean().default(false) });

export const wishlistSyncSchema = z.object({ ids: z.array(objectId()).max(200).default([]) });

export const reviewSchema = z.object({
  product: objectId(),
  rating: z.coerce.number().int().min(1, 'Please choose a star rating.').max(5),
  title: optionalText(80),
  comment: requiredText('Your review', 1500),
});

export const contactSchema = z.object({
  name: requiredText('Name', 80),
  email,
  phone: optionalText(20),
  orderNumber: optionalText(20),
  message: requiredText('Message', 3000),
});

export const subscribeSchema = z.object({ email });
