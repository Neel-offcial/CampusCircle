import express from 'express';
import {
  getListings,
  getListingById,
  createListing,
  startInquiry,
  getConversations,
  getConversationMessages,
  sendInquiryMessage
} from '../controllers/marketplaceController.js';
import { authenticate, authenticateReadPreview, requireVerified } from '../middleware/auth.js';
import { upload } from '../middleware/upload.js';

const router = express.Router();

// Public Student Listings (Read-only during 15s guest preview; full access when authenticated)
router.get('/listings', authenticateReadPreview, getListings);
router.get('/listings/:id', authenticateReadPreview, getListingById);
router.post('/listings', authenticate, requireVerified, upload.single('image'), createListing);

// Blind Anonymous Inquiries & Relay Chat (Strictly authenticated)
router.post('/listings/:listingId/inquire', authenticate, startInquiry);
router.get('/conversations', authenticate, getConversations);
router.get('/conversations/:conversationId/messages', authenticate, getConversationMessages);
router.post('/conversations/:conversationId/messages', authenticate, upload.single('file'), sendInquiryMessage);

export default router;
