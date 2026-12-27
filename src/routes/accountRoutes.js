import { Router } from 'express';
import * as account from '../controllers/accountController.js';
import { listMyOrders } from '../controllers/orderController.js';
import { requireLogin } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { addressSchema, wishlistSyncSchema } from '../validators/accountSchemas.js';

const router = Router();
router.use(requireLogin);

router.get('/orders', listMyOrders);

router.get('/addresses', account.listAddresses);
router.post('/addresses', validate(addressSchema), account.addAddress);
router.put('/addresses/:id', validate(addressSchema), account.updateAddress);
router.delete('/addresses/:id', account.deleteAddress);

router.post('/wishlist/sync', validate(wishlistSyncSchema), account.syncWishlist);
router.put('/wishlist/:productId', account.addToWishlist);
router.delete('/wishlist/:productId', account.removeFromWishlist);

export default router;
