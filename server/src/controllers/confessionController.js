import { db } from '../db/db.js';
import {
  getPersistentAnonId,
  getConfessionActorHash,
  hashConfessionTargetActor,
  sanitizePublicAnonLabel,
  encryptIdentityToken,
  createMediaAccessToken,
  verifyMediaAccessToken
} from '../utils/confessionCrypto.js';
import { isSuperAdmin } from '../middleware/auth.js';
import {
  storePrivateConfessionImage,
  readPrivateConfessionImage
} from '../services/imagePrivacyService.js';
import { moderateConfessionContent } from '../services/confessionModerationService.js';
import { sendNotificationToUser } from '../services/pushNotificationService.js';
import jwt from 'jsonwebtoken';
import { CONFIG } from '../config/index.js';

const ADMIN_USERNAMES = ['neel_dev', 'neel', 'neel_cse22'];

export async function notifyConfessionAdmins(req, { title, body, eventName, data = {} }) {
  try {
    if (req?.io) {
      req.io.emit(eventName || 'admin:confession-alert', {
        title,
        body,
        ...data,
        timestamp: new Date().toISOString()
      });
    }
    const users = await db.find('users');
    const admins = users.filter((u) => u.role === 'admin' || ADMIN_USERNAMES.includes(u.username));
    for (const admin of admins) {
      await sendNotificationToUser(admin._id, {
        title,
        body,
        url: '/my-tab'
      });
    }
  } catch (err) {
    console.warn('[Confessions] Admin notify warning:', err.message);
  }
}

export async function writeConfessionAudit({ action, targetType, targetId, targetAnonId, admin, details = '' }) {
  await db.insertOne('confessionAuditLogs', {
    action,
    targetType,
    targetId,
    targetAnonId: targetAnonId || 'Unknown',
    adminId: admin?._id || 'system',
    adminUsername: admin?.username || 'system',
    details,
    createdAt: new Date().toISOString()
  });
}

async function getActiveSuspension(actorHash) {
  const records = await db.find('confessionSuspensions', { actorHash, active: true });
  const now = Date.now();
  return records.find((r) => !r.suspendedUntil || new Date(r.suspendedUntil).getTime() > now) || null;
}

function buildPublicMediaUrl(confession, actorHash = 'public', scope = 'public') {
  if (confession.imageAsset?.key && confession.imageAsset.status !== 'DELETED') {
    const mt = createMediaAccessToken({ confessionId: confession._id, actorHash, scope });
    return `/api/confessions/media/${confession._id}?mt=${encodeURIComponent(mt)}`;
  }
  return confession.imageUrl || null;
}

function toPublicConfession(c, userId) {
  const actorHash = hashConfessionTargetActor(userId, c._id);
  const {
    reactorHashes,
    voters,
    encryptedIdentityToken,
    authorHash,
    imageAsset,
    moderationMeta,
    moderationNote,
    ...rest
  } = c;

  const publicComments = (c.comments || [])
    .filter((cm) => !cm.moderationStatus || cm.moderationStatus === 'APPROVED')
    .map((cm) => ({
      id: cm.id,
      anonId: sanitizePublicAnonLabel(cm.anonId),
      content: cm.content,
      createdAt: cm.createdAt
    }));

  return {
    ...rest,
    anonId: sanitizePublicAnonLabel(c.anonId || c.tag),
    tag: sanitizePublicAnonLabel(c.anonId || c.tag),
    imageUrl: buildPublicMediaUrl(c, 'public', 'public'),
    comments: publicComments,
    commentCount: publicComments.length,
    userVote: c.voters?.[userId] || 0,
    userVotedOption: c.poll?.voters?.[userId] || null,
    userReaction: reactorHashes?.[actorHash] || null,
    poll: c.poll
      ? {
          question: c.poll.question,
          totalVotes: c.poll.totalVotes || 0,
          options: c.poll.options || []
        }
      : null
  };
}

export async function getConfessions(req, res) {
  try {
    const filter = req.query.filter || 'recent';
    const userId = req.user._id;
    const myActorHash = getConfessionActorHash(userId);
    const myAnonId = getPersistentAnonId(userId);

    const allConfessions = await db.find('confessions');

    const approved = allConfessions.filter(
      (c) => !c.moderationStatus || c.moderationStatus === 'APPROVED'
    );

    if (filter === 'top') {
      approved.sort((a, b) => (b.score || 0) - (a.score || 0));
    } else if (filter === 'popular') {
      approved.sort((a, b) => {
        const totalA = Object.values(a.reactions || {}).reduce((s, cnt) => s + cnt, 0);
        const totalB = Object.values(b.reactions || {}).reduce((s, cnt) => s + cnt, 0);
        return totalB - totalA;
      });
    } else {
      approved.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
    }

    const publicFeed = approved.map((c) => toPublicConfession(c, userId));

    // Author's own pending / under_review / rejected items (strictly never leaks encrypted token or other users' items)
    const mySubmissions = allConfessions
      .filter(
        (c) =>
          c.authorHash === myActorHash &&
          c.moderationStatus &&
          c.moderationStatus !== 'APPROVED' &&
          c.moderationStatus !== 'REMOVED'
      )
      .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt))
      .map((c) => ({
        _id: c._id,
        anonId: sanitizePublicAnonLabel(c.anonId || c.tag),
        content: c.content,
        poll: c.poll ? { question: c.poll.question, options: c.poll.options } : null,
        imageUrl: null,
        hasImage: Boolean(c.imageAsset?.key),
        moderationStatus: c.moderationStatus,
        moderationReason: c.moderationNote || c.moderationMeta?.reason || '',
        createdAt: c.createdAt
      }));

    const suspension = await getActiveSuspension(myActorHash);

    res.json({
      confessions: publicFeed,
      myAnonId,
      mySubmissions,
      suspension: suspension
        ? {
            suspended: true,
            reason: suspension.reason || 'Suspended by administrator moderation.',
            suspendedUntil: suspension.suspendedUntil || null
          }
        : null
    });
  } catch (err) {
    console.error('[Confessions] Get error:', err);
    res.status(500).json({ message: 'Failed to load confessions.' });
  }
}

export async function createConfession(req, res) {
  try {
    const actorHash = getConfessionActorHash(req.user._id);
    const suspension = await getActiveSuspension(actorHash);
    if (suspension) {
      return res.status(403).json({
        message: `Anonymous posting privileges are currently suspended (${suspension.reason || 'policy violation'}).`
      });
    }

    const { content, poll } = req.body;
    let parsedPoll = null;
    if (poll) {
      try {
        parsedPoll = typeof poll === 'string' ? JSON.parse(poll) : poll;
      } catch {
        parsedPoll = null;
      }
    }

    if ((!content || !content.trim()) && !req.file && !parsedPoll) {
      return res.status(400).json({ message: 'Confession text, photo, or poll is required.' });
    }

    let formattedPoll = null;
    if (parsedPoll && parsedPoll.question && Array.isArray(parsedPoll.options)) {
      const cleanOpts = parsedPoll.options.map((o) => String(o || '').trim()).filter(Boolean);
      if (cleanOpts.length >= 2) {
        formattedPoll = {
          question: parsedPoll.question.trim(),
          totalVotes: 0,
          options: cleanOpts.map((optText, index) => ({
            id: index + 1,
            text: optText,
            votes: 0
          }))
        };
      }
    }

    const anonId = getPersistentAnonId(req.user._id);
    const encryptedIdentityToken = encryptIdentityToken(req.user, anonId);

    // Strip EXIF/GPS and store uploaded image privately BEFORE moderation decision
    let privateAsset = null;
    if (req.file?.buffer) {
      privateAsset = await storePrivateConfessionImage({
        buffer: req.file.buffer,
        mimeType: req.file.mimetype,
        originalName: req.file.originalname
      });
    }

    // Run hybrid moderation (never passes user identity or encrypted token!)
    const modResult = await moderateConfessionContent({
      text: content ? content.trim() : '',
      poll: formattedPoll,
      imageBuffer: privateAsset?.sanitizedBuffer || null,
      mimeType: req.file?.mimetype || ''
    });

    const imageAsset = privateAsset
      ? {
          backend: privateAsset.backend,
          key: privateAsset.key,
          mimeType: privateAsset.mimeType,
          exifStripped: privateAsset.exifStripped,
          status: modResult.moderationStatus === 'APPROVED' ? 'PUBLIC_APPROVED' : 'PRIVATE_PENDING'
        }
      : null;

    const record = await db.insertOne('confessions', {
      anonId,
      tag: anonId,
      authorHash: actorHash,
      encryptedIdentityToken,
      content: content ? content.trim() : '',
      imageUrl: null, // Never expose raw public S3 URLs
      imageAsset,
      poll: formattedPoll,
      moderationStatus: modResult.moderationStatus,
      moderationMeta: {
        source: modResult.source,
        decision: modResult.decision,
        categories: modResult.categories,
        severity: modResult.severity,
        reason: modResult.reason,
        confidence: modResult.confidence,
        ruleHits: modResult.ruleHits,
        ocrHasPII: modResult.ocrHasPII,
        hasFaceOrPerson: modResult.hasFaceOrPerson,
        csamEscalation: modResult.csamEscalation,
        moderatedAt: new Date().toISOString()
      },
      comments: [],
      reportsCount: 0,
      upvotes: 0,
      downvotes: 0,
      score: 0,
      reactions: {
        '❤️': 0,
        '😂': 0,
        '💀': 0,
        '🫂': 0,
        '🎯': 0
      }
    });

    if (modResult.moderationStatus !== 'APPROVED') {
      await notifyConfessionAdmins(req, {
        title: `Confession Flagged (${modResult.severity})`,
        body: `${anonId} submitted content held for review: ${modResult.reason}`,
        eventName: 'admin:confession-flagged',
        data: { confessionId: record._id, anonId, severity: modResult.severity }
      });

      return res.status(202).json({
        message: 'Your post is pending administrator moderation review before appearing publicly.',
        moderationStatus: record.moderationStatus,
        anonId,
        submission: {
          _id: record._id,
          anonId,
          content: record.content,
          moderationStatus: record.moderationStatus,
          moderationReason: modResult.reason,
          createdAt: record.createdAt
        }
      });
    }

    res.status(201).json({
      message: 'Confession published anonymously!',
      moderationStatus: 'APPROVED',
      anonId,
      confession: toPublicConfession(record, req.user._id)
    });
  } catch (err) {
    console.error('[Confessions] Create error:', err);
    res.status(500).json({ message: err.message || 'Failed to submit confession.' });
  }
}

export async function getConfessionMedia(req, res) {
  try {
    const { confessionId } = req.params;
    const confession = await db.findById('confessions', confessionId);
    if (!confession || !confession.imageAsset?.key || confession.imageAsset.status === 'DELETED') {
      return res.status(404).json({ message: 'Media not found.' });
    }

    // Check caller identity via Bearer token OR HMAC media query token
    let callerUser = req.user || null;
    if (!callerUser && req.headers.authorization?.startsWith('Bearer ')) {
      try {
        const decoded = jwt.verify(req.headers.authorization.split(' ')[1], CONFIG.JWT_SECRET);
        callerUser = await db.findById('users', decoded.userId);
      } catch {
        callerUser = null;
      }
    }

    const mt = verifyMediaAccessToken(req.query.mt, confessionId);
    if (!callerUser && !mt) {
      return res.status(401).json({ message: 'Unauthorized media access.' });
    }

    const status = confession.moderationStatus || 'APPROVED';
    const isAdminCaller = (callerUser && isSuperAdmin(callerUser)) || mt?.sc === 'admin';

    if (status === 'REMOVED') {
      return res.status(404).json({ message: 'Media removed.' });
    }

    // Quarantined, pending, or rejected images are strictly inaccessible to non-administrators
    if (status !== 'APPROVED' && !isAdminCaller) {
      return res.status(403).json({ message: 'This media is under moderation review or restricted.' });
    }

    const media = await readPrivateConfessionImage(confession.imageAsset);
    if (!media) {
      return res.status(404).json({ message: 'Media file unavailable.' });
    }

    res.setHeader('Content-Type', media.mimeType || 'image/jpeg');
    res.setHeader('Cache-Control', status === 'APPROVED' ? 'private, max-age=120' : 'private, no-store');
    res.send(media.buffer);
  } catch (err) {
    console.error('[Confessions] Media fetch error:', err);
    res.status(500).json({ message: 'Failed to load media.' });
  }
}

export async function addConfessionComment(req, res) {
  try {
    const actorHash = getConfessionActorHash(req.user._id);
    const suspension = await getActiveSuspension(actorHash);
    if (suspension) {
      return res.status(403).json({
        message: 'Anonymous commenting is suspended on your account.'
      });
    }

    const { confessionId } = req.params;
    const text = String(req.body.content || '').trim();
    if (!text) {
      return res.status(400).json({ message: 'Comment text is required.' });
    }

    const confession = await db.findById('confessions', confessionId);
    if (!confession || (confession.moderationStatus && confession.moderationStatus !== 'APPROVED')) {
      return res.status(404).json({ message: 'Confession not found or unavailable.' });
    }

    const anonId = getPersistentAnonId(req.user._id);
    const encryptedIdentityToken = encryptIdentityToken(req.user, anonId);
    const modResult = await moderateConfessionContent({ text });

    const commentId = `cm_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    const newComment = {
      id: commentId,
      anonId,
      authorHash: actorHash,
      encryptedIdentityToken,
      content: text,
      moderationStatus: modResult.moderationStatus,
      moderationMeta: {
        source: modResult.source,
        decision: modResult.decision,
        categories: modResult.categories,
        severity: modResult.severity,
        reason: modResult.reason,
        confidence: modResult.confidence,
        moderatedAt: new Date().toISOString()
      },
      reportsCount: 0,
      createdAt: new Date().toISOString()
    };

    const updatedComments = [...(confession.comments || []), newComment];
    await db.updateById('confessions', confessionId, { comments: updatedComments });

    if (modResult.moderationStatus !== 'APPROVED') {
      await notifyConfessionAdmins(req, {
        title: `Confession Comment Flagged (${modResult.severity})`,
        body: `${anonId} posted a comment held for moderation: ${modResult.reason}`,
        eventName: 'admin:confession-flagged',
        data: { confessionId, commentId, anonId }
      });

      return res.status(202).json({
        message: 'Your comment was held for moderator review before appearing publicly.',
        moderationStatus: 'PENDING_REVIEW'
      });
    }

    res.status(201).json({
      message: 'Comment added anonymously!',
      moderationStatus: 'APPROVED',
      comment: {
        id: newComment.id,
        anonId: newComment.anonId,
        content: newComment.content,
        createdAt: newComment.createdAt
      }
    });
  } catch (err) {
    console.error('[Confessions] Comment error:', err);
    res.status(500).json({ message: 'Failed to add comment.' });
  }
}

export async function reportConfession(req, res) {
  try {
    const { confessionId } = req.params;
    const { reason, commentId } = req.body;
    const cleanReason = String(reason || '').trim() || 'Inappropriate or harmful content';

    const confession = await db.findById('confessions', confessionId);
    if (!confession) {
      return res.status(404).json({ message: 'Confession not found.' });
    }

    const targetType = commentId ? 'comment' : confession.imageAsset?.key ? 'image' : 'confession';
    const targetKey = commentId ? `${confessionId}:${commentId}` : confessionId;
    const reporterHash = hashConfessionTargetActor(req.user._id, `report:${targetKey}`);

    const existingOpen = await db.findOne('confessionReports', {
      reporterHash,
      status: 'OPEN'
    });
    if (existingOpen) {
      return res.status(409).json({
        message: 'You have already submitted an active report for this item.'
      });
    }

    await db.insertOne('confessionReports', {
      confessionId,
      commentId: commentId || null,
      targetType,
      targetKey,
      reporterHash,
      reason: cleanReason.slice(0, 300),
      status: 'OPEN',
      createdAt: new Date().toISOString()
    });

    if (commentId) {
      const updatedComments = (confession.comments || []).map((cm) =>
        cm.id === commentId
          ? {
              ...cm,
              moderationStatus: 'UNDER_REVIEW',
              reportsCount: (cm.reportsCount || 0) + 1,
              lastReportReason: cleanReason.slice(0, 300)
            }
          : cm
      );
      await db.updateById('confessions', confessionId, { comments: updatedComments });
    } else {
      const updatedAsset = confession.imageAsset
        ? { ...confession.imageAsset, status: 'QUARANTINED' }
        : null;

      await db.updateById('confessions', confessionId, {
        moderationStatus: 'UNDER_REVIEW',
        imageAsset: updatedAsset,
        reportsCount: (confession.reportsCount || 0) + 1,
        lastReportReason: cleanReason.slice(0, 300),
        lastReportedAt: new Date().toISOString()
      });
    }

    await writeConfessionAudit({
      action: 'QUARANTINE_REPORT',
      targetType,
      targetId: targetKey,
      targetAnonId: sanitizePublicAnonLabel(confession.anonId || confession.tag),
      admin: { _id: 'system', username: 'student_report' },
      details: `Reported and immediately quarantined (${cleanReason.slice(0, 120)})`
    });

    await notifyConfessionAdmins(req, {
      title: 'Confession Reported & Quarantined',
      body: `Item ${targetType} hidden immediately for review: ${cleanReason.slice(0, 120)}`,
      eventName: 'admin:confession-reported',
      data: { confessionId, commentId: commentId || null, targetType }
    });

    res.json({
      message: 'Content reported and immediately hidden pending administrator review.',
      quarantined: true
    });
  } catch (err) {
    console.error('[Confessions] Report error:', err);
    res.status(500).json({ message: 'Failed to submit report.' });
  }
}

export async function voteConfession(req, res) {
  try {
    const { confessionId } = req.params;
    const { direction } = req.body;
    const userId = req.user._id;

    const confession = await db.findById('confessions', confessionId);
    if (!confession || (confession.moderationStatus && confession.moderationStatus !== 'APPROVED')) {
      return res.status(404).json({ message: 'Confession not found.' });
    }

    let voters = { ...(confession.voters || {}) };
    let upvotes = confession.upvotes || 0;
    let downvotes = confession.downvotes || 0;
    const previousVote = voters[userId];

    if (previousVote === direction) {
      if (direction === 1) upvotes = Math.max(0, upvotes - 1);
      if (direction === -1) downvotes = Math.max(0, downvotes - 1);
      delete voters[userId];
    } else {
      if (previousVote === 1) upvotes = Math.max(0, upvotes - 1);
      if (previousVote === -1) downvotes = Math.max(0, downvotes - 1);
      if (direction === 1) upvotes += 1;
      if (direction === -1) downvotes += 1;
      voters[userId] = direction;
    }

    const score = upvotes - downvotes;
    const updated = await db.updateById('confessions', confessionId, {
      upvotes,
      downvotes,
      score,
      voters
    });

    res.json({
      score: updated.score,
      upvotes: updated.upvotes,
      downvotes: updated.downvotes,
      userVote: voters[userId] || 0
    });
  } catch (err) {
    console.error('[Confessions] Vote error:', err);
    res.status(500).json({ message: 'Failed to vote.' });
  }
}

export async function votePoll(req, res) {
  try {
    const { confessionId } = req.params;
    const { optionId } = req.body;
    const userId = req.user._id;

    const confession = await db.findById('confessions', confessionId);
    if (!confession || !confession.poll || (confession.moderationStatus && confession.moderationStatus !== 'APPROVED')) {
      return res.status(404).json({ message: 'Poll not found.' });
    }

    let voters = { ...(confession.poll.voters || {}) };
    const previousOptionId = voters[userId];
    if (previousOptionId === optionId) {
      return res.json({
        poll: {
          question: confession.poll.question,
          totalVotes: confession.poll.totalVotes,
          options: confession.poll.options
        },
        alreadyVoted: true
      });
    }

    const options = confession.poll.options.map((opt) => {
      let v = opt.votes || 0;
      if (opt.id === previousOptionId) v = Math.max(0, v - 1);
      if (opt.id === optionId) v += 1;
      return { ...opt, votes: v };
    });

    voters[userId] = optionId;
    const totalVotes = options.reduce((sum, o) => sum + (o.votes || 0), 0);

    const updated = await db.updateById('confessions', confessionId, {
      poll: {
        ...confession.poll,
        totalVotes,
        options,
        voters
      }
    });

    res.json({
      poll: {
        question: updated.poll.question,
        totalVotes: updated.poll.totalVotes,
        options: updated.poll.options
      },
      userVotedOption: optionId
    });
  } catch (err) {
    console.error('[Confessions] Poll vote error:', err);
    res.status(500).json({ message: 'Failed to vote on poll.' });
  }
}

export async function reactConfession(req, res) {
  try {
    const { confessionId } = req.params;
    const { emoji } = req.body;
    const userId = req.user._id;

    const allowedEmojis = ['❤️', '😂', '💀', '🫂', '🎯'];
    if (!allowedEmojis.includes(emoji)) {
      return res.status(400).json({ message: 'Invalid emoji reaction.' });
    }

    const confession = await db.findById('confessions', confessionId);
    if (!confession || (confession.moderationStatus && confession.moderationStatus !== 'APPROVED')) {
      return res.status(404).json({ message: 'Confession not found.' });
    }

    const actorHash = hashConfessionTargetActor(userId, confessionId);
    const reactorHashes = { ...(confession.reactorHashes || {}) };
    const previousReaction = reactorHashes[actorHash] || null;
    const currentReactions = { ...(confession.reactions || {}) };

    let nextUserReaction = emoji;

    if (previousReaction === emoji) {
      currentReactions[emoji] = Math.max(0, (currentReactions[emoji] || 1) - 1);
      delete reactorHashes[actorHash];
      nextUserReaction = null;
    } else {
      if (previousReaction && currentReactions[previousReaction]) {
        currentReactions[previousReaction] = Math.max(0, currentReactions[previousReaction] - 1);
      }
      currentReactions[emoji] = (currentReactions[emoji] || 0) + 1;
      reactorHashes[actorHash] = emoji;
    }

    const updated = await db.updateById('confessions', confessionId, {
      reactions: currentReactions,
      reactorHashes
    });

    res.json({
      message: nextUserReaction ? 'Reaction saved!' : 'Reaction removed.',
      reactions: updated.reactions,
      userReaction: nextUserReaction
    });
  } catch (err) {
    console.error('[Confessions] React error:', err);
    res.status(500).json({ message: 'Failed to react.' });
  }
}
