import { db } from '../db/db.js';
import { v4 as uuidv4 } from 'uuid';

export async function getGroups(req, res) {
  try {
    const myOnly = req.query.my === 'true';
    const search = req.query.search;
    const category = req.query.category;

    // Fetch memberships, groups, and assignment counts in parallel (eliminates N+1 queries)
    const [allMemberships, allGroups, allAssignments] = await Promise.all([
      db.find('memberships'),
      db.find('groups'),
      db.find('assignments')
    ]);

    const myMembershipByGroup = new Map();
    const memberCounts = new Map();
    for (const m of allMemberships) {
      memberCounts.set(m.groupId, (memberCounts.get(m.groupId) || 0) + 1);
      if (m.userId === req.user._id) {
        myMembershipByGroup.set(m.groupId, m);
      }
    }

    const assignmentCounts = new Map();
    for (const a of allAssignments) {
      if (a.groupId) {
        assignmentCounts.set(a.groupId, (assignmentCounts.get(a.groupId) || 0) + 1);
      }
    }

    let groups = allGroups;
    if (myOnly) {
      groups = groups.filter(g => myMembershipByGroup.has(g._id));
    }

    if (category && category !== 'All') {
      groups = groups.filter(g => g.category?.toLowerCase() === category.toLowerCase());
    }

    if (search) {
      const q = search.toLowerCase();
      groups = groups.filter(g =>
        g.name.toLowerCase().includes(q) ||
        (g.description && g.description.toLowerCase().includes(q))
      );
    }

    const enriched = groups.map((g) => {
      const membership = myMembershipByGroup.get(g._id);
      const { accessCode, ...safeGroup } = g;
      return {
        ...safeGroup,
        ...(membership?.role === 'admin' && accessCode ? { accessCode } : {}),
        isMember: Boolean(membership),
        myRole: membership ? membership.role : null,
        memberCount: memberCounts.get(g._id) || 0,
        assignmentCount: assignmentCounts.get(g._id) || 0
      };
    });

    res.json({ groups: enriched });
  } catch (err) {
    console.error('[Groups] Get groups error:', err);
    res.status(500).json({ message: 'Failed to fetch groups.' });
  }
}

export async function createGroup(req, res) {
  try {
    const { name, description, category, isPrivate, accessCode, iconBg } = req.body;

    if (!name || name.trim().length < 3) {
      return res.status(400).json({ message: 'Group name must be at least 3 characters long.' });
    }

    const generatedCode = isPrivate
      ? (accessCode ? accessCode.trim().toUpperCase() : uuidv4().substring(0, 6).toUpperCase())
      : null;

    const group = await db.insertOne('groups', {
      name: name.trim(),
      description: description ? description.trim() : '',
      category: category || 'Academic',
      isPrivate: Boolean(isPrivate),
      accessCode: generatedCode,
      creatorId: req.user._id,
      iconBg: iconBg || 'from-indigo-500 to-purple-600'
    });

    // Creator automatically becomes Admin
    await db.insertOne('memberships', {
      groupId: group._id,
      userId: req.user._id,
      role: 'admin',
      joinedAt: new Date().toISOString()
    });

    res.status(201).json({
      message: 'Group created successfully!',
      group: {
        ...group,
        isMember: true,
        myRole: 'admin',
        memberCount: 1,
        assignmentCount: 0
      }
    });
  } catch (err) {
    console.error('[Groups] Create group error:', err);
    res.status(500).json({ message: 'Failed to create group.' });
  }
}

export async function getGroupById(req, res) {
  try {
    const { groupId } = req.params;
    const group = await db.findById('groups', groupId);
    if (!group) return res.status(404).json({ message: 'Group not found.' });

    const membership = await db.findOne('memberships', {
      groupId,
      userId: req.user._id
    });

    // Check private group access
    if (group.isPrivate && !membership) {
      return res.status(403).json({
        message: 'This group is private. You must enter the access code to join and view content.',
        isPrivate: true
      });
    }

    // Get members
    const memberships = await db.find('memberships', { groupId });
    const members = await Promise.all(
      memberships.map(async (m) => {
        const u = await db.findById('users', m.userId);
        return {
          _id: m._id,
          userId: m.userId,
          role: m.role,
          joinedAt: m.joinedAt,
          fullName: u ? u.fullName : 'Unknown User',
          username: u ? u.username : 'unknown',
          avatarUrl: u ? u.avatarUrl : null,
          department: u ? u.department : '',
          semester: u ? u.semester : ''
        };
      })
    );

    const memberCount = memberships.length;
    const [assignmentCount, announcementCount] = await Promise.all([
      db.countDocuments('assignments', { groupId }),
      db.countDocuments('announcements', { groupId })
    ]);

    const { accessCode, ...safeGroup } = group;
    res.json({
      group: {
        ...safeGroup,
        ...(membership?.role === 'admin' && accessCode ? { accessCode } : {}),
        isMember: Boolean(membership),
        myRole: membership ? membership.role : null,
        memberCount,
        assignmentCount,
        announcementCount,
        members
      }
    });
  } catch (err) {
    console.error('[Groups] Get group error:', err);
    res.status(500).json({ message: 'Failed to fetch group details.' });
  }
}

export async function joinGroup(req, res) {
  try {
    const { groupId } = req.params;
    const { accessCode } = req.body;

    const group = await db.findById('groups', groupId);
    if (!group) return res.status(404).json({ message: 'Group not found.' });

    const existing = await db.findOne('memberships', {
      groupId,
      userId: req.user._id
    });

    if (existing) {
      return res.status(400).json({ message: 'You are already a member of this group.' });
    }

    if (group.isPrivate) {
      if (!accessCode || accessCode.trim().toUpperCase() !== (group.accessCode || '').toUpperCase()) {
        return res.status(403).json({ message: 'Invalid group access code.' });
      }
    }

    const membership = await db.insertOne('memberships', {
      groupId,
      userId: req.user._id,
      role: 'member',
      joinedAt: new Date().toISOString()
    });

    res.json({
      message: `Welcome to ${group.name}!`,
      membership
    });
  } catch (err) {
    console.error('[Groups] Join group error:', err);
    res.status(500).json({ message: 'Failed to join group.' });
  }
}

export async function leaveGroup(req, res) {
  try {
    const { groupId } = req.params;
    const membership = await db.findOne('memberships', {
      groupId,
      userId: req.user._id
    });

    if (!membership) {
      return res.status(400).json({ message: 'You are not a member of this group.' });
    }

    await db.deleteById('memberships', membership._id);

    // If no admins left, promote another member if available
    const remainingAdmins = await db.find('memberships', { groupId, role: 'admin' });
    if (remainingAdmins.length === 0) {
      const nextMember = await db.findOne('memberships', { groupId });
      if (nextMember) {
        await db.updateById('memberships', nextMember._id, { role: 'admin' });
      }
    }

    res.json({ message: 'You have left the group.' });
  } catch (err) {
    console.error('[Groups] Leave group error:', err);
    res.status(500).json({ message: 'Failed to leave group.' });
  }
}

export async function manageMember(req, res) {
  try {
    const { groupId, memberId } = req.params;
    const { action } = req.body; // 'promote', 'demote', 'remove'

    const target = await db.findById('memberships', memberId);
    if (!target || target.groupId !== groupId) {
      return res.status(404).json({ message: 'Member not found in this group.' });
    }

    if (target.userId === req.user._id) {
      return res.status(400).json({ message: 'Cannot modify your own administrative privileges here.' });
    }

    if (action === 'remove') {
      await db.deleteById('memberships', target._id);
      return res.json({ message: 'Member removed from group.' });
    } else if (action === 'promote') {
      await db.updateById('memberships', target._id, { role: 'admin' });
      return res.json({ message: 'Member promoted to Group Administrator.' });
    } else if (action === 'demote') {
      await db.updateById('memberships', target._id, { role: 'member' });
      return res.json({ message: 'Administrator status revoked.' });
    }

    res.status(400).json({ message: 'Invalid action.' });
  } catch (err) {
    console.error('[Groups] Manage member error:', err);
    res.status(500).json({ message: 'Failed to update member role.' });
  }
}
