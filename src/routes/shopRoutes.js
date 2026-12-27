import { Router } from 'express';
import * as catalog from '../controllers/catalogController.js';
import * as contact from '../controllers/contactController.js';
import * as orders from '../controllers/orderController.js';
import { verifyPayment } from '../controllers/paymentController.js';
import * as reviews from '../controllers/reviewController.js';
import { requireLogin } from '../middleware/auth.js';
import { customerCheckLimit, formLimit, orderLimit } from '../middleware/limits.js';
import { validate } from '../middleware/validate.js';
import { contactSchema, reviewSchema, subscribeSchema } from '../validators/accountSchemas.js';
import {
  checkBagSchema,
  createOrderSchema,
  trackOrderSchema,
  verifyPaymentSchema,
} from '../validators/orderSchemas.js';

const router = Router();

// Catalogue
router.get('/home', catalog.getHome);
router.get('/settings', catalog.getSettings);
router.get('/categories', catalog.listCategories);
router.get('/products', catalog.listProducts);
router.get('/products/:slug', catalog.getProduct);

// Reviews
router.get('/reviews/:productId', reviews.listReviews);
router.post('/reviews', requireLogin, formLimit, validate(reviewSchema), reviews.addReview);

// Bag and orders
router.post('/bag/check', validate(checkBagSchema), customerCheckLimit, orders.checkBag);
router.post('/orders', orderLimit, validate(createOrderSchema), orders.createOrder);
router.post('/orders/track', formLimit, validate(trackOrderSchema), orders.trackOrder);
router.get('/orders/:orderNumber', orders.getOrder);
router.post('/orders/:orderNumber/cancel', formLimit, orders.cancelOrder);
router.post('/payments/verify', validate(verifyPaymentSchema), verifyPayment);

// Forms
router.post('/contact', formLimit, validate(contactSchema), contact.sendMessage);
router.post('/newsletter', formLimit, validate(subscribeSchema), contact.subscribe);

export default router;
