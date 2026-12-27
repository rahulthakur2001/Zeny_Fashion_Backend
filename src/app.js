import cookieParser from 'cookie-parser';
import express from 'express';
import helmet from 'helmet';
import { connectDb } from './config/db.js';
import { config } from './config/env.js';
import { razorpayWebhook } from './controllers/paymentController.js';
import { showPicture } from './controllers/pictureController.js';
import { loadUser } from './middleware/auth.js';
import { errorHandler, notFound } from './middleware/errors.js';
import accountRoutes from './routes/accountRoutes.js';
import adminRoutes from './routes/adminRoutes.js';
import authRoutes from './routes/authRoutes.js';
import shopRoutes from './routes/shopRoutes.js';

export const app = express();
export default app; // Vercel starts the API with this file, src/index.js starts it everywhere else

// Visitors reach this server through the Next.js site, so their address is in a forwarded header.
app.set('trust proxy', config.proxyHops);
app.use(helmet());

// On Vercel the first request connects to the database. Everywhere else src/index.js has done it.
app.use(async (req, res, next) => {
  await connectDb();
  next();
});

// Razorpay signs the exact bytes it sends, so this route must see them before express.json() does.
app.post('/api/payments/webhook', express.raw({ type: 'application/json' }), razorpayWebhook);

app.use(express.json({ limit: '200kb' }));
app.use(cookieParser());

app.get('/uploads/:name', showPicture);

// Answers can be different for every visitor, so no cache on the way may keep them.
app.use('/api', (req, res, next) => {
  res.set('Cache-Control', 'no-store');
  next();
});
app.use('/api', loadUser);
app.use('/api/auth', authRoutes);
app.use('/api/account', accountRoutes);
app.use('/api/admin', adminRoutes);
app.use('/api', shopRoutes);

app.use(notFound);
app.use(errorHandler);
