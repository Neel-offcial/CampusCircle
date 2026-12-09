import express from 'express';
import {
  getFeedBootstrap,
  getDashboardBootstrap,
  getPulses,
  createPulse,
  reactPulse,
  getEvents,
  createEvent,
  rsvpEvent,
  getFeedPosts,
  createFeedPost,
  updateFeedPost,
  deleteFeedPost,
  voteFeedPost,
  voteFeedPoll,
  commentFeedPost
} from '../controllers/feedController.js';
import { authenticate, authenticateReadPreview, requireVerified } from '../middleware/auth.js';
import { upload } from '../middleware/upload.js';

const router = express.Router();

// Combined single-roundtrip Home & Dashboard bootstraps
router.get('/bootstrap', authenticateReadPreview, getFeedBootstrap);
router.get('/dashboard', authenticateReadPreview, getDashboardBootstrap);

// Campus Pulses (Stories / Blinks)
router.get('/pulses', authenticateReadPreview, getPulses);
router.post('/pulses', authenticate, requireVerified, upload.single('image'), createPulse);
router.post('/pulses/:pulseId/react', authenticate, reactPulse);

// Campus Events & Fests
router.get('/events', authenticateReadPreview, getEvents);
router.post('/events', authenticate, requireVerified, upload.single('image'), createEvent);
router.post('/events/:eventId/rsvp', authenticate, rsvpEvent);

// Newsfeed Posts & Polls
router.get('/posts', authenticateReadPreview, getFeedPosts);
router.post('/posts', authenticate, requireVerified, upload.single('image'), createFeedPost);
router.put('/posts/:postId', authenticate, updateFeedPost);
router.delete('/posts/:postId', authenticate, deleteFeedPost);
router.post('/posts/:postId/vote', authenticate, voteFeedPost);
router.post('/posts/:postId/poll/vote', authenticate, voteFeedPoll);
router.post('/posts/:postId/comment', authenticate, commentFeedPost);

export default router;
