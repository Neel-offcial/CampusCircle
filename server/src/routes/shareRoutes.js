import express from 'express';
import { renderSharePage, renderShareOgImage } from '../controllers/shareController.js';

const router = express.Router();

router.get('/og-image/:kind/:id', renderShareOgImage);
router.get('/:kind/:id', renderSharePage);

export default router;
