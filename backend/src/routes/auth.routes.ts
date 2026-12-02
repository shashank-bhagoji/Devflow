import { Router } from 'express';
import {
  register,
  login,
  refresh,
  logout,
  me,
  getPendingUsers,
  getApprovedUsers,
  approveUser,
  rejectUser,
  registerSchema,
  loginSchema,
  refreshTokenSchema,
} from '../controllers/auth.controller.js';
import { validateRequest } from '../middleware/validate.middleware.js';
import { authenticate, authorize } from '../middleware/auth.middleware.js';
import { authLimiter } from '../middleware/rateLimit.middleware.js';

const router = Router();

router.post('/register', authLimiter, validateRequest(registerSchema), register);
router.post('/login', authLimiter, validateRequest(loginSchema), login);
router.post('/refresh', validateRequest(refreshTokenSchema), refresh);
router.post('/logout', logout);
router.get('/me', authenticate, me);
router.get('/pending', authenticate, authorize('ADMIN'), getPendingUsers);
router.get('/approved', authenticate, authorize('ADMIN'), getApprovedUsers);
router.patch('/approve/:userId', authenticate, authorize('ADMIN'), approveUser);
router.delete('/reject/:userId', authenticate, authorize('ADMIN'), rejectUser);

export default router;
