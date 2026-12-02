import { Router } from 'express';
import {
  getAllProjectTasks,
  getTasks,
  createTask,
  updateTaskStatus,
  updateTask,
  deleteTask,
  getTaskDetails,
  addComment,
  uploadAttachment,
  downloadAttachment,
  getTasksQuerySchema,
  createTaskSchema,
  updateTaskStatusSchema,
  updateTaskSchema,
  addCommentSchema,
  uploadAttachmentSchema,
} from '../controllers/task.controller.js';
import { authenticate } from '../middleware/auth.middleware.js';
import { validateRequest } from '../middleware/validate.middleware.js';

const router = Router();

// All task endpoints require a valid, approved JWT token
router.use(authenticate);

// Consolidated REST & frontend-compat routes backed by unified controller + Zod validation
router.get('/all', validateRequest(getTasksQuerySchema), getAllProjectTasks);
router.get('/', validateRequest(getTasksQuerySchema), getTasks);
router.get('/:id', getTaskDetails);

router.post('/', validateRequest(createTaskSchema), createTask);
router.post('/sync-create', validateRequest(createTaskSchema), createTask);

router.patch('/:id/status', validateRequest(updateTaskStatusSchema), updateTaskStatus);
router.patch('/:id/sync-status', validateRequest(updateTaskStatusSchema), updateTaskStatus);

router.patch('/:id', validateRequest(updateTaskSchema), updateTask);
router.delete('/:id', deleteTask);

router.post('/:id/comments', validateRequest(addCommentSchema), addComment);
router.post('/:id/sync-comment', validateRequest(addCommentSchema), addComment);

router.post('/:id/attachments', validateRequest(uploadAttachmentSchema), uploadAttachment);
router.get('/:id/attachments/:attachmentId/download', downloadAttachment);

export default router;
