import express from 'express';
import { getGroups, createGroup, getGroupById, joinGroup, leaveGroup, manageMember } from '../controllers/groupController.js';
import { authenticate, requireGroupAdmin } from '../middleware/auth.js';

const router = express.Router();

router.use(authenticate);

router.get('/', getGroups);
router.get('/my-groups', (req, res, next) => {
  req.query.my = 'true';
  return getGroups(req, res, next);
});
router.post('/', createGroup);
router.get('/:groupId', getGroupById);
router.post('/:groupId/join', joinGroup);
router.post('/:groupId/leave', leaveGroup);
router.put('/:groupId/members/:memberId', requireGroupAdmin, manageMember);

export default router;
