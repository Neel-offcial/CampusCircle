import { db } from '../db/db.js';
import { generateAnonymousTag } from '../utils/crypto.js';
import { isObjectStorageEnabled, deleteFromObjectStorage } from '../services/storageService.js';

// Random Offcampuz-style pseudonymous persona handles
const PERSONA_NAMES = [
  'Crimson Owl', 'Onyx 17', 'Nova 42', 'Kite 21', 'Byte Runner',
  'Cyber Phoenix', 'Echo Falcon', 'Phantom 09', 'Neon Lynx', 'Solaris 88',
  'Veloce 07', 'Zenith Spark', 'Aura 99', 'Pixel Ranger', 'Shadow Fox'
];

export function getRandomPersona() {
  const name = PERSONA_NAMES[Math.floor(Math.random() * PERSONA_NAMES.length)];
  const num = Math.floor(100 + Math.random() * 900);
  return `${name} #${num}`;
}

// -------------------------------------------------------------
// CAMPUS PULSES (Stories / Blinks)
// -------------------------------------------------------------
export async function getPulses(req, res) {
  try {
    let pulses = await db.find('pulses');
    pulses.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));

    const enriched = await Promise.all(
      pulses.map(async (p) => {
        if (p.creatorId) {
          const author = await db.findById('users', p.creatorId);
          if (author) {
            return {
              ...p,
              creatorUsername: author.username,
              creatorAlias: author.username,
              creatorAvatar: author.avatarUrl || p.creatorAvatar || ''
            };
          }
        }
        return p;
      })
    );

    res.json({ pulses: enriched });
  } catch (err) {
    console.error('[Feed] Get pulses error:', err);
    res.status(500).json({ message: 'Failed to fetch campus pulses.' });
  }
}

export async function createPulse(req, res) {
  try {
    const { title, content, tag, sticker } = req.body;
    if (!content || !content.trim()) {
      return res.status(400).json({ message: 'Pulse content is required.' });
    }

    const handle = req.user?.username || 'student';

    const pulse = await db.insertOne('pulses', {
      creatorId: req.user._id,
      creatorUsername: handle,
      creatorAlias: handle,
      creatorAvatar: req.user?.avatarUrl || '',
      title: title ? title.trim() : '',
      content: content.trim(),
      tag: tag || 'Campus Vibe',
      sticker: sticker || '📍 Atria Campus',
      reactions: { '🔥': 0, '⚡': 0, '😂': 0, '👀': 0 },
      expiresIn: '24 hours',
      createdAt: new Date().toISOString()
    });

    res.status(201).json({ message: 'Pulse posted to Campus Stories!', pulse });
  } catch (err) {
    console.error('[Feed] Create pulse error:', err);
    res.status(500).json({ message: 'Failed to post pulse.' });
  }
}

export async function reactPulse(req, res) {
  try {
    const { pulseId } = req.params;
    const { emoji } = req.body;

    const pulse = await db.findById('pulses', pulseId);
    if (!pulse) return res.status(404).json({ message: 'Pulse not found.' });

    const current = pulse.reactions || {};
    const updated = {
      ...current,
      [emoji]: (current[emoji] || 0) + 1
    };

    const updatedPulse = await db.updateById('pulses', pulseId, { reactions: updated });
    res.json({ reactions: updatedPulse.reactions });
  } catch (err) {
    console.error('[Feed] React pulse error:', err);
    res.status(500).json({ message: 'Failed to react to pulse.' });
  }
}

export async function createEvent(req, res) {
  try {
    const { title, category, date, time, location, description, linkUrl, groupId } = req.body;
    if (!title || !title.trim()) {
      return res.status(400).json({ message: 'Event title is required.' });
    }

    let groupName = 'Campus Club';
    if (groupId) {
      const group = await db.findById('groups', groupId);
      if (group) {
        groupName = group.name;
        const membership = await db.findOne('memberships', { groupId, userId: req.user._id });
        if (!membership || membership.role !== 'admin') {
          return res.status(403).json({ message: 'Only club/group admins can publish events.' });
        }
      }
    }

    const event = await db.insertOne('events', {
      title: title.trim(),
      category: category || 'Campus Event',
      date: date || 'Upcoming',
      time: time || '',
      location: location || 'Campus',
      description: description ? description.trim() : '',
      linkUrl: linkUrl ? linkUrl.trim() : null,
      groupId: groupId || null,
      groupName,
      creatorId: req.user._id,
      creatorName: req.user.fullName || req.user.username,
      goingCount: 1,
      interestedCount: 0,
      createdAt: new Date().toISOString()
    });

    res.status(201).json({ message: 'Event published successfully!', event });
  } catch (err) {
    console.error('[Feed] Create event error:', err);
    res.status(500).json({ message: 'Failed to create event.' });
  }
}

// -------------------------------------------------------------
// CAMPUS EVENTS & FESTS (Offcampuz Style)
// -------------------------------------------------------------
export async function getEvents(req, res) {
  try {
    const events = await db.find('events');
    const rsvps = req.user?._id ? (await db.find('eventRsvps', { userId: req.user._id })) || [] : [];
    const rsvpMap = new Map(rsvps.map(r => [r.eventId, r.status]));

    const enriched = events.map(evt => ({
      ...evt,
      userRsvp: rsvpMap.get(evt._id) || null // 'going', 'interested', or null
    }));

    res.json({ events: enriched });
  } catch (err) {
    console.error('[Feed] Get events error:', err);
    res.status(500).json({ message: 'Failed to load events.' });
  }
}

export async function rsvpEvent(req, res) {
  try {
    const { eventId } = req.params;
    const { status } = req.body; // 'going', 'interested', or 'cancel'

    const event = await db.findById('events', eventId);
    if (!event) return res.status(404).json({ message: 'Event not found.' });

    let goingCount = event.goingCount || 0;
    let interestedCount = event.interestedCount || 0;

    const existing = await db.findOne('eventRsvps', { eventId, userId: req.user._id });

    if (existing) {
      if (existing.status === 'going') goingCount = Math.max(0, goingCount - 1);
      if (existing.status === 'interested') interestedCount = Math.max(0, interestedCount - 1);

      if (status === 'cancel' || existing.status === status) {
        // Toggle off
        await db.deleteById('eventRsvps', existing._id);
        const updated = await db.updateById('events', eventId, { goingCount, interestedCount });
        return res.json({ eventId, userRsvp: null, goingCount: updated.goingCount, interestedCount: updated.interestedCount });
      } else {
        // Switch status
        if (status === 'going') goingCount += 1;
        if (status === 'interested') interestedCount += 1;
        await db.updateById('eventRsvps', existing._id, { status });
      }
    } else {
      if (status === 'going') goingCount += 1;
      if (status === 'interested') interestedCount += 1;
      await db.insertOne('eventRsvps', { eventId, userId: req.user._id, status });
    }

    const updated = await db.updateById('events', eventId, { goingCount, interestedCount });
    res.json({ eventId, userRsvp: status, goingCount: updated.goingCount, interestedCount: updated.interestedCount });
  } catch (err) {
    console.error('[Feed] RSVP error:', err);
    res.status(500).json({ message: 'Failed to update RSVP.' });
  }
}

// -------------------------------------------------------------
// NEWSFEED POSTS & POLLS
// -------------------------------------------------------------
export async function getFeedPosts(req, res) {
  try {
    const category = req.query.category || 'all';
    const userId = req.user?._id || req.user?.id || req.user?.username || 'anonymous_user';
    let posts = await db.find('feedPosts');

    if (category && category !== 'all') {
      posts = posts.filter(p => p.category?.toLowerCase() === category.toLowerCase());
    }

    // Sort by recent or trending
    if (req.query.sort === 'top') {
      posts.sort((a, b) => (b.score || 0) - (a.score || 0));
    } else {
      posts.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
    }

    const enriched = await Promise.all(
      posts.map(async (p) => {
        const author = p.creatorId ? await db.findById('users', p.creatorId) : null;
        const resolvedComments = await Promise.all(
          (p.comments || []).map(async (c) => {
            if (c.authorId) {
              const commentUser = await db.findById('users', c.authorId);
              if (commentUser) {
                return { ...c, authorAlias: commentUser.username };
              }
            }
            return c;
          })
        );
        const { voters, poll, ...safePost } = p;
        const safePoll = poll
          ? {
              ...poll,
              ...(req.isGuest ? { voters: undefined } : {})
            }
          : null;

        return {
          ...safePost,
          ...(req.isGuest ? {} : { voters }),
          poll: safePoll,
          creatorUsername: author?.username || p.creatorUsername || p.creatorAlias,
          creatorAlias: author?.username || p.creatorAlias,
          creatorAvatar: author?.avatarUrl || p.creatorAvatar || '',
          comments: resolvedComments,
          userVote: req.user?._id ? p.voters?.[userId] || 0 : 0,
          userVotedOption: req.user?._id ? p.poll?.voters?.[userId] || null : null
        };
      })
    );

    res.json({ posts: enriched });
  } catch (err) {
    console.error('[Feed] Get posts error:', err);
    res.status(500).json({ message: 'Failed to load newsfeed posts.' });
  }
}

export async function createFeedPost(req, res) {
  try {
    const { title, content, category, location, poll, tags } = req.body;
    const file = req.file;

    if (!content && !file && !poll) {
      return res.status(400).json({ message: 'Post content, photo, or poll is required.' });
    }

    const handle = req.user?.username || 'student';

    let imageUrl = null;
    if (file) {
      imageUrl = file.storageUrl || `/uploads/${file.filename}`;
    }

    let parsedPoll = null;
    if (poll) {
      try {
        const p = typeof poll === 'string' ? JSON.parse(poll) : poll;
        if (p.question && Array.isArray(p.options) && p.options.length >= 2) {
          parsedPoll = {
            question: p.question.trim(),
            totalVotes: 0,
            options: p.options.filter(o => o.trim()).map((opt, i) => ({
              id: i + 1,
              text: opt.trim(),
              votes: 0
            }))
          };
        }
      } catch (e) {
        parsedPoll = null;
      }
    }

    let parsedTags = [];
    if (tags) {
      parsedTags = Array.isArray(tags) ? tags : tags.split(',').map(t => t.trim().replace(/^#/, '')).filter(Boolean);
    }

    const post = await db.insertOne('feedPosts', {
      creatorId: req.user._id,
      creatorUsername: handle,
      creatorAlias: handle,
      creatorAvatar: req.user?.avatarUrl || '',
      college: 'Atria Institute of Technology',
      department: req.user.department || 'Computer Science and Engineering',
      title: title ? title.trim() : '',
      content: content ? content.trim() : '',
      location: location ? location.trim() : '',
      category: category || 'Campus Buzz',
      imageUrl,
      poll: parsedPoll,
      tags: parsedTags,
      upvotes: 0,
      downvotes: 0,
      score: 0,
      commentCount: 0,
      comments: [],
      createdAt: new Date().toISOString()
    });

    res.status(201).json({ message: 'Post published!', post });
  } catch (err) {
    console.error('[Feed] Create post error:', err);
    res.status(500).json({ message: 'Failed to create feed post.' });
  }
}

export async function updateFeedPost(req, res) {
  try {
    const { postId } = req.params;
    const { content, category, location } = req.body;

    const post = await db.findById('feedPosts', postId);
    if (!post) return res.status(404).json({ message: 'Post not found.' });

    const isOwner =
      post.creatorId === req.user._id ||
      post.creatorUsername === req.user.username ||
      post.creatorAlias === req.user.username;
    const isAdmin = req.user.role === 'admin' || req.user.username === 'neel_dev';

    if (!isOwner && !isAdmin) {
      return res.status(403).json({ message: 'You can only edit your own posts.' });
    }

    const update = {};
    if (content !== undefined) update.content = String(content).trim();
    if (category !== undefined) update.category = String(category).trim() || 'Campus Buzz';
    if (location !== undefined) update.location = String(location).trim();

    if (!update.content && !post.imageUrl && !post.poll) {
      return res.status(400).json({ message: 'Post content cannot be empty.' });
    }

    const updated = await db.updateById('feedPosts', postId, update);
    res.json({ message: 'Post updated!', post: updated });
  } catch (err) {
    console.error('[Feed] Update post error:', err);
    res.status(500).json({ message: 'Failed to update post.' });
  }
}

export async function deleteFeedPost(req, res) {
  try {
    const { postId } = req.params;
    const post = await db.findById('feedPosts', postId);
    if (!post) return res.status(404).json({ message: 'Post not found.' });

    const isOwner =
      post.creatorId === req.user._id ||
      post.creatorUsername === req.user.username ||
      post.creatorAlias === req.user.username;
    const isAdmin = req.user.role === 'admin' || req.user.username === 'neel_dev';

    if (!isOwner && !isAdmin) {
      return res.status(403).json({ message: 'You can only delete your own posts.' });
    }

    if (post.imageUrl && isObjectStorageEnabled() && post.imageUrl.includes('campuscircle-uploads')) {
      const key = post.imageUrl.split('/').pop();
      await deleteFromObjectStorage(key);
    }

    await db.deleteById('feedPosts', postId);
    res.json({ message: 'Post deleted!', postId });
  } catch (err) {
    console.error('[Feed] Delete post error:', err);
    res.status(500).json({ message: 'Failed to delete post.' });
  }
}

export async function voteFeedPost(req, res) {
  try {
    const { postId } = req.params;
    const rawDir = req.body.direction;
    let direction = 0;
    if (rawDir === 1 || rawDir === '1' || rawDir === 'up') direction = 1;
    else if (rawDir === -1 || rawDir === '-1' || rawDir === 'down') direction = -1;

    const userId = req.user?._id || req.user?.id || req.user?.username || 'anonymous_user';

    const post = await db.findById('feedPosts', postId);
    if (!post) return res.status(404).json({ message: 'Post not found.' });

    let voters = { ...(post.voters || {}) };
    let upvotes = post.upvotes || 0;
    let downvotes = post.downvotes || 0;

    const previousVote = voters[userId]; // undefined, 1, or -1

    if (direction === 0 || previousVote === direction) {
      // Toggle off / remove vote
      if (previousVote === 1) upvotes = Math.max(0, upvotes - 1);
      if (previousVote === -1) downvotes = Math.max(0, downvotes - 1);
      delete voters[userId];
    } else {
      if (previousVote === 1) upvotes = Math.max(0, upvotes - 1);
      if (previousVote === -1) downvotes = Math.max(0, downvotes - 1);

      if (direction === 1) upvotes += 1;
      if (direction === -1) downvotes += 1;
      voters[userId] = direction;
    }

    const score = upvotes - downvotes;

    const updated = await db.updateById('feedPosts', postId, { upvotes, downvotes, score, voters });
    res.json({
      postId,
      score: updated.score,
      upvotes: updated.upvotes,
      downvotes: updated.downvotes,
      userVote: voters[userId] || 0
    });
  } catch (err) {
    console.error('[Feed] Vote post error:', err);
    res.status(500).json({ message: 'Failed to vote on post.' });
  }
}

export async function voteFeedPoll(req, res) {
  try {
    const { postId } = req.params;
    const { optionId } = req.body;
    const userId = req.user?._id || req.user?.id || req.user?.username || 'anonymous_user';

    const post = await db.findById('feedPosts', postId);
    if (!post || !post.poll) return res.status(404).json({ message: 'Poll not found.' });

    let voters = { ...(post.poll.voters || {}) };
    const previousOptionId = voters[userId];

    if (previousOptionId === optionId) {
      // Already voted this option
      return res.json({ postId, poll: post.poll, alreadyVoted: true });
    }

    const options = post.poll.options.map(opt => {
      let v = opt.votes || 0;
      if (opt.id === previousOptionId) v = Math.max(0, v - 1);
      if (opt.id === optionId) v += 1;
      return { ...opt, votes: v };
    });

    voters[userId] = optionId;
    const totalVotes = options.reduce((sum, o) => sum + (o.votes || 0), 0);
    const updatedPoll = { ...post.poll, totalVotes, options, voters };

    await db.updateById('feedPosts', postId, { poll: updatedPoll });
    res.json({ postId, poll: updatedPoll, userVotedOption: optionId });
  } catch (err) {
    console.error('[Feed] Vote poll error:', err);
    res.status(500).json({ message: 'Failed to vote on poll.' });
  }
}

export async function commentFeedPost(req, res) {
  try {
    const { postId } = req.params;
    const text = req.body.text || req.body.content;

    if (!text || !text.trim()) {
      return res.status(400).json({ message: 'Comment text is required.' });
    }

    const post = await db.findById('feedPosts', postId);
    if (!post) return res.status(404).json({ message: 'Post not found.' });

    const comment = {
      id: `c_${Date.now()}`,
      authorId: req.user._id,
      authorAlias: req.user?.username || 'student',
      text: text.trim(),
      createdAt: new Date().toISOString()
    };

    const comments = [...(post.comments || []), comment];
    const commentCount = comments.length;

    await db.updateById('feedPosts', postId, { comments, commentCount });

    res.status(201).json({ comment, commentCount });
  } catch (err) {
    console.error('[Feed] Comment error:', err);
    res.status(500).json({ message: 'Failed to add comment.' });
  }
}
