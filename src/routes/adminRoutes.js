import { Router } from 'express';
import { getCounts, getDashboard } from '../controllers/admin/dashboardController.js';
import * as orders from '../controllers/admin/orderController.js';
import * as people from '../controllers/admin/peopleController.js';
import * as catalog from '../controllers/admin/productController.js';
import * as shop from '../controllers/admin/shopController.js';
import { requireAdmin } from '../middleware/auth.js';
import { uploadImages } from '../middleware/upload.js';
import { validate } from '../middleware/validate.js';
import * as schemas from '../validators/adminSchemas.js';

const router = Router();
router.use(requireAdmin); // every route below is for the admin only

router.get('/dashboard', getDashboard);
router.get('/counts', getCounts);

router.post('/upload', uploadImages, catalog.uploadPictures);

router.get('/products', catalog.listProducts);
router.get('/products/:id', catalog.getProduct);
router.post('/products', validate(schemas.productSchema), catalog.createProduct);
router.put('/products/:id', validate(schemas.productSchema), catalog.updateProduct);
router.delete('/products/:id', catalog.deleteProduct);

router.get('/categories', catalog.listCategories);
router.post('/categories', validate(schemas.categorySchema), catalog.createCategory);
router.put('/categories/:id', validate(schemas.categorySchema), catalog.updateCategory);
router.delete('/categories/:id', catalog.deleteCategory);

router.get('/looks', catalog.listLooks);
router.post('/looks', validate(schemas.lookSchema), catalog.createLook);
router.put('/looks/:id', validate(schemas.lookSchema), catalog.updateLook);
router.delete('/looks/:id', catalog.deleteLook);

router.get('/orders', orders.listOrders);
router.get('/orders/:orderNumber', orders.getOrder);
router.patch('/orders/:orderNumber', validate(schemas.orderUpdateSchema), orders.updateOrder);

router.get('/customers', people.listCustomers);
router.patch('/customers/:id', people.setCustomerBlocked);

router.get('/reviews', people.listReviews);
router.patch('/reviews/:id', people.setReviewApproved);
router.delete('/reviews/:id', people.deleteReview);

router.get('/messages', people.listMessages);
router.patch('/messages/:id', people.setMessageRead);
router.delete('/messages/:id', people.deleteMessage);
router.delete('/subscribers/:id', people.deleteSubscriber);

router.get('/coupons', shop.listCoupons);
router.post('/coupons', validate(schemas.couponSchema), shop.createCoupon);
router.put('/coupons/:id', validate(schemas.couponSchema), shop.updateCoupon);
router.delete('/coupons/:id', shop.deleteCoupon);

router.get('/settings', shop.getSettings);
router.put('/settings', validate(schemas.settingsSchema), shop.updateSettings);

export default router;
