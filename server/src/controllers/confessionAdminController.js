import { db } from '../db/db.js';
import {
  createMediaAccessToken,
  sanitizePublicAnonLabel
} from '../utils/confessionCrypto.js';
import { deletePrivateConfessionImage } from '../services/imagePrivacyService.js';
import { writeConfessionAudit } from './confessionController.js';

export async function getModerationDashboard(req, res) {
  try {
    const [confessions, reports, suspensions, auditLogs] = await Promise.all([
      db.find('confessions'),
      db.find('confessionReports'),
      db.find('confessionSuspensions'),
      db.find('confessionAuditLogs')
    ]);

    const activeSuspendedHashes = new Set(
      suspensions
        .filter((s) => s.active && (!s.suspendedUntil || new Date(s.suspendedUntil) > new Date()))
        .map((s) => s.actorHash)
    );

    const openReportsByTarget = new Map();
    for (const r of reports) {
      if (r.status === 'OPEN') {
        const list = openReportsByTarget.get(r.targetKey) || [];
        list.push(r.reason);
        openReportsByTarget.set(r.targetKey, list);
      }
    }

    const items = [];
    let autoApproved = 0;
    let pendingModeration = 0;
    let reportedContent = 0;
    let rejectedContent = 0;
    let flaggedImages = 0;

    for (const c of confessions) {
      const status = c.moderationStatus || 'APPROVED';
      if (status === 'APPROVED') autoApproved += 1;
      if (status === 'PENDING_REVIEW') pendingModeration += 1;
      if (status === 'UNDER_REVIEW') reportedContent += 1;
      if (status === 'REJECTED' || status === 'REMOVED') rejectedContent += 1;
      if (c.imageAsset?.key && status !== 'APPROVED') flaggedImages += 1;

      const mt = c.imageAsset?.key && c.imageAsset.status !== 'DELETED'
        ? createMediaAccessToken({ confessionId: c._id, actorHash: req.user._id, scope: 'admin' })
        : null;

      items.push({
        id: c._id,
        confessionId: c._id,
        commentId: null,
        anonId: sanitizePublicAnonLabel(c.anonId || c.tag),
        content: c.content || (c.poll ? `[Poll] ${c.poll.question}` : '[Image attachment]'),
        contentType: c.imageAsset?.key ? 'Image + Confession' : c.poll ? 'Poll' : 'Confession',
        hasImage: Boolean(c.imageAsset?.key && c.imageAsset.status !== 'DELETED'),
        adminImageUrl: mt ? `/api/confessions/media/${c._id}?mt=${encodeURIComponent(mt)}` : c.imageUrl || null,
        moderationCategory: (c.moderationMeta?.categories || []).join(', ') || (status === 'UNDER_REVIEW' ? 'USER_REPORT' : 'GENERAL'),
        aiReason: c.moderationMeta?.reason || '',
        severity: c.moderationMeta?.severity || (status === 'UNDER_REVIEW' ? 'HIGH' : 'LOW'),
        reportReasons: openReportsByTarget.get(c._id) || (c.lastReportReason ? [c.lastReportReason] : []),
        moderationStatus: status,
        encryptedIdentityToken: c.encryptedIdentityToken || null,
        isAuthorSuspended: Boolean(c.authorHash && activeSuspendedHashes.has(c.authorHash)),
        createdAt: c.createdAt
      });

      // Also include flagged/reported comments inside queue
      for (const cm of c.comments || []) {
        const cmStatus = cm.moderationStatus || 'APPROVED';
        if (cmStatus === 'PENDING_REVIEW') pendingModeration += 1;
        if (cmStatus === 'UNDER_REVIEW') reportedContent += 1;
        if (cmStatus === 'REJECTED' || cmStatus === 'REMOVED') rejectedContent += 1;

        if (cmStatus !== 'APPROVED' || (cm.reportsCount || 0) > 0) {
          const targetKey = `${c._id}:${cm.id}`;
          items.push({
            id: targetKey,
            confessionId: c._id,
            commentId: cm.id,
            anonId: sanitizePublicAnonLabel(cm.anonId),
            content: cm.content,
            contentType: 'Comment',
            hasImage: false,
            adminImageUrl: null,
            moderationCategory: (cm.moderationMeta?.categories || []).join(', ') || (cmStatus === 'UNDER_REVIEW' ? 'USER_REPORT' : 'GENERAL'),
            aiReason: cm.moderationMeta?.reason || '',
            severity: cm.moderationMeta?.severity || (cmStatus === 'UNDER_REVIEW' ? 'HIGH' : 'LOW'),
            reportReasons: openReportsByTarget.get(targetKey) || (cm.lastReportReason ? [cm.lastReportReason] : []),
            moderationStatus: cmStatus,
            encryptedIdentityToken: cm.encryptedIdentityToken || null,
            isAuthorSuspended: Boolean(cm.authorHash && activeSuspendedHashes.has(cm.authorHash)),
            createdAt: cm.createdAt
          });
        }
      }
    }

    items.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
    auditLogs.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));

    res.json({
      stats: {
        totalConfessions: confessions.length,
        autoApproved,
        pendingModeration,
        reportedContent,
        rejectedContent,
        flaggedImages
      },
      items,
      auditLogs: auditLogs.slice(0, 60)
    });
  } catch (err) {
    console.error('[ConfessionAdmin] Dashboard error:', err);
    res.status(500).json({ message: 'Failed to load confession moderation dashboard.' });
  }
}

export async function moderateConfessionItem(req, res) {
  try {
    const { confessionId } = req.params;
    const { action, commentId, note } = req.body;
    const validActions = new Set(['approve', 'reject', 'remove', 'restore']);

    if (!validActions.has(action)) {
      return res.status(400).json({ message: 'Invalid moderation action.' });
    }

    const confession = await db.findById('confessions', confessionId);
    if (!confession) {
      return res.status(404).json({ message: 'Confession not found.' });
    }

    const nextStatus =
      action === 'approve' || action === 'restore'
        ? 'APPROVED'
        : action === 'reject'
        ? 'REJECTED'
        : 'REMOVED';

    if (commentId) {
      const updatedComments = (confession.comments || []).map((cm) =>
        cm.id === commentId
          ? {
              ...cm,
              moderationStatus: nextStatus,
              moderationNote: note ? String(note).trim() : cm.moderationNote
            }
          : cm
      );
      await db.updateById('confessions', confessionId, { comments: updatedComments });
    } else {
      let nextImageAsset = confession.imageAsset || null;
      if (nextStatus === 'APPROVED' && nextImageAsset) {
        nextImageAsset = { ...nextImageAsset, status: 'PUBLIC_APPROVED' };
      } else if ((nextStatus === 'REJECTED' || nextStatus === 'REMOVED') && nextImageAsset) {
        await deletePrivateConfessionImage(nextImageAsset);
        nextImageAsset = { ...nextImageAsset, status: 'DELETED' };
      }

      await db.updateById('confessions', confessionId, {
        moderationStatus: nextStatus,
        imageAsset: nextImageAsset,
        moderationNote: note ? String(note).trim() : confession.moderationNote,
        moderatedAt: new Date().toISOString()
      });
    }

    // Resolve open reports for this target
    const targetKey = commentId ? `${confessionId}:${commentId}` : confessionId;
    const openReports = await db.find('confessionReports', { targetKey, status: 'OPEN' });
    for (const r of openReports) {
      await db.updateById('confessionReports', r._id, {
        status: nextStatus === 'APPROVED' ? 'RESOLVED_RESTORED' : 'RESOLVED_REMOVED',
        resolvedAt: new Date().toISOString()
      });
    }

    await writeConfessionAudit({
      action: action.toUpperCase(),
      targetType: commentId ? 'comment' : 'confession',
      targetId: targetKey,
      targetAnonId: sanitizePublicAnonLabel(confession.anonId || confession.tag),
      admin: req.user,
      details: note ? String(note).trim().slice(0, 140) : `Set status to ${nextStatus}`
    });

    res.json({
      message: `✓ Submission ${action}d (${nextStatus}).`,
      moderationStatus: nextStatus
    });
  } catch (err) {
    console.error('[ConfessionAdmin] Moderate error:', err);
    res.status(500).json({ message: 'Failed to apply moderation action.' });
  }
}

export async function toggleAuthorSuspension(req, res) {
  try {
    const { confessionId } = req.params;
    const { commentId, suspend = true, reason = 'Moderation safety suspension', days = null } = req.body;

    const confession = await db.findById('confessions', confessionId);
    if (!confession) {
      return res.status(404).json({ message: 'Confession not found.' });
    }

    let targetHash = confession.authorHash;
    let targetAnonId = sanitizePublicAnonLabel(confession.anonId || confession.tag);

    if (commentId) {
      const cm = (confession.comments || []).find((c) => c.id === commentId);
      if (cm) {
        targetHash = cm.authorHash;
        targetAnonId = sanitizePublicAnonLabel(cm.anonId);
      }
    }

    if (!targetHash) {
      return res.status(400).json({ message: 'Legacy post has no revocable actor reference.' });
    }

    const existing = await db.find('confessionSuspensions', { actorHash: targetHash, active: true });
    for (const rec of existing) {
      await db.updateById('confessionSuspensions', rec._id, { active: false, liftedAt: new Date().toISOString() });
    }

    if (suspend) {
      const suspendedUntil = days
        ? new Date(Date.now() + Number(days) * 24 * 60 * 60 * 1000).toISOString()
        : null;

      await db.insertOne('confessionSuspensions', {
        actorHash: targetHash,
        anonId: targetAnonId,
        reason: String(reason).slice(0, 200),
        suspendedUntil,
        suspendedByAdminId: req.user._id,
        active: true,
        createdAt: new Date().toISOString()
      });
    }

    await writeConfessionAudit({
      action: suspend ? 'SUSPEND' : 'UNSUSPEND',
      targetType: 'author',
      targetId: confessionId,
      targetAnonId,
      admin: req.user,
      details: suspend ? String(reason).slice(0, 140) : 'Lifted anonymous posting suspension'
    });

    res.json({
      message: suspend
        ? `Suspended anonymous posting privileges for ${targetAnonId}.`
        : `Restored anonymous posting privileges for ${targetAnonId}.`,
      suspended: Boolean(suspend)
    });
  } catch (err) {
    console.error('[ConfessionAdmin] Suspend error:', err);
    res.status(500).json({ message: 'Failed to update suspension status.' });
  }
}

export async function logIdentityTokenExport(req, res) {
  try {
    const { confessionId } = req.params;
    const { commentId, reason } = req.body;
    const confession = await db.findById('confessions', confessionId);
    if (!confession) {
      return res.status(404).json({ message: 'Confession not found.' });
    }

    const targetAnonId = sanitizePublicAnonLabel(confession.anonId || confession.tag);
    await writeConfessionAudit({
      action: 'TOKEN_EXPORT',
      targetType: commentId ? 'comment' : 'confession',
      targetId: commentId ? `${confessionId}:${commentId}` : confessionId,
      targetAnonId,
      admin: req.user,
      details: reason ? String(reason).slice(0, 140) : 'Admin copied encrypted CCIDv1 token for offline verification'
    });

    res.json({ logged: true });
  } catch (err) {
    console.error('[ConfessionAdmin] Audit token export error:', err);
    res.status(500).json({ message: 'Failed to record audit log.' });
  }
}
