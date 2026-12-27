import { rateLimit } from 'express-rate-limit';
import { isProduction } from '../config/env.js';

const MINUTE = 60 * 1000;

const limiter = (minutes, limit, message, options) =>
  rateLimit({
    windowMs: minutes * MINUTE,
    limit: isProduction ? limit : 5000, // while developing you should not lock yourself out
    ...options,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    message: { message },
  });

// Only forms are limited. Page views come from the Next.js server, which shares one address.
export const loginLimit = limiter(
  15,
  20,
  'Too many attempts. Please wait 15 minutes and try again.',
);
export const formLimit = limiter(10, 20, 'Too many requests. Please try again in a few minutes.');
export const orderLimit = limiter(
  10,
  30,
  'Too many orders from this device. Please wait a few minutes.',
);

// The price of a bag tells whether an email or mobile number has ordered before. So nobody may try
// out long lists of them. A normal checkout asks about ten times, a bag without them is not counted.
export const customerCheckLimit = limiter(
  10,
  200,
  'Too many requests. Please try again in a few minutes.',
  { skip: ({ body }) => !body.email && !body.phone },
);
