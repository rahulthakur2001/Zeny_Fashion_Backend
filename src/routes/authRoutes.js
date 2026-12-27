import { Router } from 'express';
import * as auth from '../controllers/authController.js';
import { requireLogin } from '../middleware/auth.js';
import { formLimit, loginLimit } from '../middleware/limits.js';
import { validate } from '../middleware/validate.js';
import * as schemas from '../validators/accountSchemas.js';

const router = Router();

router.get('/me', auth.getMe);
router.post('/register', loginLimit, validate(schemas.registerSchema), auth.register);
router.post('/login', loginLimit, validate(schemas.loginSchema), auth.login);
router.post('/logout', auth.logout);
router.post(
  '/forgot-password',
  loginLimit,
  validate(schemas.forgotPasswordSchema),
  auth.forgotPassword,
);
router.post(
  '/reset-password',
  loginLimit,
  validate(schemas.resetPasswordSchema),
  auth.resetPassword,
);

router.put(
  '/profile',
  requireLogin,
  formLimit,
  validate(schemas.profileSchema),
  auth.updateProfile,
);
router.put(
  '/password',
  requireLogin,
  loginLimit,
  validate(schemas.changePasswordSchema),
  auth.changePassword,
);

export default router;
