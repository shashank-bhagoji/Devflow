import { Router } from 'express';
import {
  getTeams,
  createTeam,
  inviteMember,
  createInvitationLink,
  acceptInvitation,
  createTeamSchema,
  inviteMemberSchema,
  acceptInviteSchema,
} from '../controllers/team.controller.js';
import { authenticate } from '../middleware/auth.middleware.js';
import { validateRequest } from '../middleware/validate.middleware.js';

const router = Router();

router.use(authenticate);

router.get('/', getTeams);
router.post('/', validateRequest(createTeamSchema), createTeam);
router.post('/:teamId/invite', validateRequest(inviteMemberSchema), inviteMember);
router.post('/:teamId/invite-link', validateRequest(inviteMemberSchema), createInvitationLink);
router.post('/invitations/accept', validateRequest(acceptInviteSchema), acceptInvitation);

export default router;
