import React, { useState, useEffect, useRef } from 'react';
import { Link, useSearchParams, useOutletContext } from 'react-router-dom';
import {
  Heart,
  MessageCircle,
  Send,
  Bookmark,
  Share2,
  Camera,
  BarChart2,
  MoreHorizontal,
  Plus,
  ShieldCheck,
  MapPin,
  Play,
  Pause,
  X,
  ChevronLeft,
  ChevronRight,
  TrendingUp,
  Sparkles,
  Smile,
  ExternalLink,
  Image as ImageIcon,
  Edit3,
  Trash2,
  Calendar,
  Users,
  RefreshCw,
  ArrowRight,
  CheckCircle2
} from 'lucide-react';
import api, { resolveAssetUrl } from '../services/api';
import { useAuth } from '../context/AuthContext';
import ShareSheetModal from '../components/ShareSheetModal';
import AtriaPortalSyncModal from '../components/AtriaPortalSyncModal';
import FeatureHint from '../components/FeatureHint';

export default function CampusPulsePage() {
  const { user, isVerified, isAuthenticated, requireAuthForAction } = useAuth();
  const outletCtx = useOutletContext() || {};
  const [searchParams, setSearchParams] = useSearchParams();
  const focusedPostId = searchParams.get('post');
  const focusedEventId = searchParams.get('event');
  const initialTabParam = searchParams.get('tab');

  // Home Section Tabs: 'feed' | 'events' | 'clubs'
  const [homeTab, setHomeTab] = useState(
    initialTabParam === 'events' || focusedEventId
      ? 'events'
      : initialTabParam === 'clubs'
      ? 'clubs'
      : 'feed'
  );

  // State
  const [pulses, setPulses] = useState([]);
  const [posts, setPosts] = useState([]);
  const [events, setEvents] = useState([]);
  const [clubs, setClubs] = useState([]);
  const [myGroups, setMyGroups] = useState([]);
  const [lastSyncedAt, setLastSyncedAt] = useState(null);
  const [syncModalOpen, setSyncModalOpen] = useState(false);
  const [syncBannerMsg, setSyncBannerMsg] = useState('');
  const [selectedEventDetail, setSelectedEventDetail] = useState(null);
  const [createEventOpen, setCreateEventOpen] = useState(false);
  const [evtForm, setEvtForm] = useState({
    title: '',
    category: 'Campus Event',
    date: '',
    location: '',
    linkUrl: '',
    groupId: '',
    description: ''
  });
  const [evtPosterFile, setEvtPosterFile] = useState(null);
  const [evtPosterPreview, setEvtPosterPreview] = useState(null);
  const [submittingEvt, setSubmittingEvt] = useState(false);

  const [loading, setLoading] = useState(true);
  const [savedPostIds, setSavedPostIds] = useState(new Set());
  const [sharePostModal, setSharePostModal] = useState(null);
  const [openMenuPostId, setOpenMenuPostId] = useState(null);
  const [editPostModal, setEditPostModal] = useState(null);
  const [editContent, setEditContent] = useState('');
  const [editLocation, setEditLocation] = useState('');
  const [editCategory, setEditCategory] = useState('Campus Buzz');
  const [savingEdit, setSavingEdit] = useState(false);
  const [brokenImages, setBrokenImages] = useState(new Set());

  // Instagram Story Viewer State
  const [activeStoryIdx, setActiveStoryIdx] = useState(null);
  const [storyProgress, setStoryProgress] = useState(0);
  const [isStoryPaused, setIsStoryPaused] = useState(false);
  const [storyReplyText, setStoryReplyText] = useState('');

  // Filters & Sorting
  const [selectedCategory, setSelectedCategory] = useState('all');
  const [sortBy, setSortBy] = useState('recent'); // 'recent' or 'top'

  // Modal States
  const [createPostOpen, setCreatePostOpen] = useState(false);
  const [createPulseOpen, setCreatePulseOpen] = useState(false);
  const [activeCommentPostId, setActiveCommentPostId] = useState(null);
  const [commentInputs, setCommentInputs] = useState({});

  // Post Creator State
  const [postContent, setPostContent] = useState('');
  const [postCategory, setPostCategory] = useState('Campus Buzz');
  const [postLocation, setPostLocation] = useState('');
  const [postImage, setPostImage] = useState(null);
  const [postImagePreview, setPostImagePreview] = useState(null);
  const [showPollCreator, setShowPollCreator] = useState(false);
  const [pollQuestion, setPollQuestion] = useState('');
  const [pollOptions, setPollOptions] = useState(['', '']);
  const [submittingPost, setSubmittingPost] = useState(false);

  // Pulse (Story) Creator State
  const [pulseContent, setPulseContent] = useState('');
  const [pulseTag, setPulseTag] = useState('Food Alert');
  const [pulseSticker, setPulseSticker] = useState('📍 Maggi Point');
  const [submittingPulse, setSubmittingPulse] = useState(false);

  const postImageInputRef = useRef(null);
  const lastLoadedProfileKeyRef = useRef('');

  const switchHomeTab = (tabId) => {
    setHomeTab(tabId);
    const next = new URLSearchParams(searchParams);
    if (tabId === 'feed') next.delete('tab');
    else next.set('tab', tabId);
    setSearchParams(next, { replace: true });
  };

  // Load Feed Data + Events + Clubs + Sync Timestamp cleanly without duplicate fetches
  const loadPulseData = async () => {
    try {
      const requests = [
        api.get('/feed/pulses'),
        api.get(`/feed/posts?category=${selectedCategory}&sort=${sortBy}`),
        api.get('/feed/events')
      ];
      if (isAuthenticated) {
        requests.push(api.get('/groups').catch(() => ({ data: { groups: [] } })));
        requests.push(api.get('/attendance').catch(() => ({ data: { lastSyncedAt: null } })));
      }
      const results = await Promise.all(requests);
      setPulses(results[0].data.pulses || []);
      setPosts(results[1].data.posts || []);
      setEvents(results[2].data.events || []);

      if (isAuthenticated && results[3]) {
        const allGrps = results[3].data.groups || [];
        setClubs(allGrps);
        setMyGroups(allGrps.filter((g) => g.isMember));
      } else {
        setClubs([]);
        setMyGroups([]);
      }

      if (isAuthenticated && results[4]) {
        setLastSyncedAt(results[4].data.lastSyncedAt || null);
      } else {
        setLastSyncedAt(null);
      }
    } catch (err) {
      console.error('[CampusPulse] Load error:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const tabParam = searchParams.get('tab');
    const evtParam = searchParams.get('event');
    if (evtParam || tabParam === 'events') setHomeTab('events');
    else if (tabParam === 'clubs') setHomeTab('clubs');
  }, [searchParams]);

  useEffect(() => {
    lastLoadedProfileKeyRef.current = `${user?.username || ''}|${user?.avatarUrl || ''}`;
    loadPulseData();
  }, [selectedCategory, sortBy, isAuthenticated]);

  useEffect(() => {
    const nextKey = `${user?.username || ''}|${user?.avatarUrl || ''}`;
    if (user?.username && lastLoadedProfileKeyRef.current && lastLoadedProfileKeyRef.current !== nextKey) {
      lastLoadedProfileKeyRef.current = nextKey;
      loadPulseData();
    }
  }, [user?.username, user?.avatarUrl]);

  useEffect(() => {
    if (!focusedEventId || events.length === 0) return;
    const match = events.find((e) => e._id === focusedEventId);
    if (match) {
      setHomeTab('events');
      setSelectedEventDetail(match);
    }
  }, [focusedEventId, events]);

  const handleEventRsvp = async (eventId, status, optionalApplyUrl = null) => {
    if (!requireAuthForAction('Sign in to register and participate in campus events.')) return;
    if (optionalApplyUrl && /^https?:\/\//i.test(optionalApplyUrl)) {
      window.open(optionalApplyUrl, '_blank', 'noopener,noreferrer');
    }
    try {
      const res = await api.post(`/feed/events/${eventId}/rsvp`, { status });
      setEvents((prev) =>
        prev.map((evt) =>
          evt._id === eventId
            ? {
                ...evt,
                userRsvp: res.data.userRsvp,
                goingCount: res.data.goingCount,
                interestedCount: res.data.interestedCount
              }
            : evt
        )
      );
      if (selectedEventDetail?._id === eventId) {
        setSelectedEventDetail((prev) => ({
          ...prev,
          userRsvp: res.data.userRsvp,
          goingCount: res.data.goingCount,
          interestedCount: res.data.interestedCount
        }));
      }
      if (res.data?.notificationCreated) {
        window.dispatchEvent(new CustomEvent('campuscircle:notifications-refresh'));
      }
    } catch (err) {
      console.error('[Events] RSVP error:', err);
    }
  };

  const handleCreateHomeEvent = async (e) => {
    e.preventDefault();
    if (!evtForm.title.trim()) return;
    setSubmittingEvt(true);
    try {
      const fd = new FormData();
      fd.append('title', evtForm.title.trim());
      fd.append('category', evtForm.groupId ? 'Club Event' : evtForm.category);
      fd.append('date', evtForm.date.trim() || 'Upcoming');
      fd.append('location', evtForm.location.trim() || 'Campus');
      fd.append('description', evtForm.description.trim());
      if (evtForm.linkUrl.trim()) fd.append('linkUrl', evtForm.linkUrl.trim());
      if (evtForm.groupId) fd.append('groupId', evtForm.groupId);
      if (evtPosterFile) fd.append('image', evtPosterFile);

      const res = await api.post('/feed/events', fd, {
        headers: { 'Content-Type': 'multipart/form-data' }
      });
      setEvents((prev) => [res.data.event, ...prev]);
      setCreateEventOpen(false);
      setEvtForm({ title: '', category: 'Campus Event', date: '', location: '', linkUrl: '', groupId: '', description: '' });
      setEvtPosterFile(null);
      setEvtPosterPreview(null);
      setHomeTab('events');
    } catch (err) {
      alert(err.response?.data?.message || 'Failed to publish event.');
    } finally {
      setSubmittingEvt(false);
    }
  };

  useEffect(() => {
    if (!focusedPostId || loading || posts.length === 0) return;
    const el = document.getElementById(`feed-post-${focusedPostId}`);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  }, [focusedPostId, loading, posts]);

  // Instagram Story Auto-Advancer
  useEffect(() => {
    if (activeStoryIdx === null || isStoryPaused || pulses.length === 0) return;

    const interval = 50;
    const step = (50 / 5000) * 100; // 5 seconds per story

    const timer = setInterval(() => {
      setStoryProgress((prev) => {
        if (prev >= 100) {
          if (activeStoryIdx < pulses.length - 1) {
            setActiveStoryIdx((curr) => curr + 1);
            return 0;
          } else {
            setActiveStoryIdx(null);
            return 0;
          }
        }
        return prev + step;
      });
    }, interval);

    return () => clearInterval(timer);
  }, [activeStoryIdx, isStoryPaused, pulses.length]);

  const openStoryAt = (idx) => {
    setActiveStoryIdx(idx);
    setStoryProgress(0);
    setIsStoryPaused(false);
  };

  const handleNextStory = () => {
    if (activeStoryIdx !== null && activeStoryIdx < pulses.length - 1) {
      setActiveStoryIdx((prev) => prev + 1);
      setStoryProgress(0);
    } else {
      setActiveStoryIdx(null);
    }
  };

  const handlePrevStory = () => {
    if (activeStoryIdx !== null && activeStoryIdx > 0) {
      setActiveStoryIdx((prev) => prev - 1);
      setStoryProgress(0);
    }
  };

  // Profile sync handled above without duplicate initial mount requests

  // Toggle Like (Instagram Heart)
  const handleToggleLike = async (post) => {
    if (!requireAuthForAction('Sign in to like campus posts.')) return;
    const isLiked = post.userVote === 1;
    const direction = isLiked ? 0 : 1;
    try {
      const res = await api.post(`/feed/posts/${post._id}/vote`, { direction });
      setPosts((prev) =>
        prev.map((p) =>
          p._id === post._id
            ? {
                ...p,
                score: res.data.score,
                upvotes: res.data.upvotes,
                downvotes: res.data.downvotes,
                userVote: res.data.userVote
              }
            : p
        )
      );
    } catch (err) {
      console.error(err);
    }
  };

  // Open Edit Post Modal
  const handleStartEditPost = (post) => {
    setEditPostModal(post);
    setEditContent(post.content || '');
    setEditLocation(post.location || '');
    setEditCategory(post.category || 'Campus Buzz');
    setOpenMenuPostId(null);
  };

  // Save Edited Post
  const handleSaveEditPost = async (e) => {
    e.preventDefault();
    if (!editPostModal) return;
    setSavingEdit(true);
    try {
      const res = await api.put(`/feed/posts/${editPostModal._id}`, {
        content: editContent,
        location: editLocation,
        category: editCategory
      });
      setPosts((prev) =>
        prev.map((p) => (p._id === editPostModal._id ? { ...p, ...res.data.post } : p))
      );
      setEditPostModal(null);
    } catch (err) {
      alert(err.response?.data?.message || 'Failed to update post.');
    } finally {
      setSavingEdit(false);
    }
  };

  // Delete Post
  const handleDeletePost = async (post) => {
    setOpenMenuPostId(null);
    if (!window.confirm('Delete this post permanently?')) return;
    try {
      await api.delete(`/feed/posts/${post._id}`);
      setPosts((prev) => prev.filter((p) => p._id !== post._id));
    } catch (err) {
      alert(err.response?.data?.message || 'Failed to delete post.');
    }
  };

  // Toggle Save Post (Bookmark)
  const toggleSavePost = (postId) => {
    if (!requireAuthForAction('Sign in to bookmark campus posts.')) return;
    setSavedPostIds((prev) => {
      const next = new Set(prev);
      if (next.has(postId)) {
        next.delete(postId);
      } else {
        next.add(postId);
      }
      return next;
    });
  };

  // React to a Story
  const handleReactPulse = async (pulseId, emoji) => {
    if (!requireAuthForAction('Sign in to react to campus stories.')) return;
    try {
      const res = await api.post(`/feed/pulses/${pulseId}/react`, { emoji });
      setPulses((prev) =>
        prev.map((p) => (p._id === pulseId ? { ...p, reactions: res.data.reactions } : p))
      );
    } catch (err) {
      console.error(err);
    }
  };

  // Vote on Poll
  const handleVotePoll = async (postId, optionId) => {
    if (!requireAuthForAction('Sign in to vote in campus polls.')) return;
    try {
      const res = await api.post(`/feed/posts/${postId}/poll/vote`, { optionId });
      setPosts((prev) =>
        prev.map((p) => (p._id === postId ? { ...p, poll: res.data.poll } : p))
      );
    } catch (err) {
      console.error(err);
    }
  };

  // Add Comment to Post
  const handleAddComment = async (postId) => {
    if (!requireAuthForAction('Sign in to comment on campus discussions.')) return;
    const text = (commentInputs[postId] || '').trim();
    if (!text) return;
    try {
      const res = await api.post(`/feed/posts/${postId}/comment`, {
        text
      });
      setPosts((prev) =>
        prev.map((p) =>
          p._id === postId
            ? {
                ...p,
                comments: [...(p.comments || []), res.data.comment],
                commentCount: res.data.commentCount
              }
            : p
        )
      );
      setCommentInputs((prev) => ({ ...prev, [postId]: '' }));
    } catch (err) {
      console.error(err);
    }
  };

  // Create Feed Post
  const handleCreatePost = async (e) => {
    e.preventDefault();
    if (!postContent.trim() && !postImage) return;

    setSubmittingPost(true);
    try {
      const formData = new FormData();
      formData.append('content', postContent.trim());
      formData.append('category', postCategory);
      if (postLocation.trim()) {
        formData.append('location', postLocation.trim());
      }

      if (showPollCreator && pollQuestion.trim()) {
        const validOpts = pollOptions.filter((o) => o.trim().length > 0);
        if (validOpts.length >= 2) {
          formData.append(
            'poll',
            JSON.stringify({ question: pollQuestion.trim(), options: validOpts })
          );
        }
      }

      if (postImage) {
        formData.append('image', postImage);
      }

      const res = await api.post('/feed/posts', formData, {
        headers: { 'Content-Type': 'multipart/form-data' }
      });

      setPosts((prev) => [res.data.post, ...prev]);
      setCreatePostOpen(false);
      setPostContent('');
      setPostLocation('');
      setPostImage(null);
      setPostImagePreview(null);
      setShowPollCreator(false);
      setPollQuestion('');
      setPollOptions(['', '']);
    } catch (err) {
      alert(err.response?.data?.message || 'Failed to post.');
    } finally {
      setSubmittingPost(false);
    }
  };

  // Create Pulse (Story)
  const handleCreatePulse = async (e) => {
    e.preventDefault();
    if (!pulseContent.trim()) return;

    setSubmittingPulse(true);
    try {
      const res = await api.post('/feed/pulses', {
        content: pulseContent.trim(),
        tag: pulseTag,
        sticker: pulseSticker
      });

      setPulses((prev) => [res.data.pulse, ...prev]);
      setCreatePulseOpen(false);
      setPulseContent('');
    } catch (err) {
      alert(err.response?.data?.message || 'Failed to share pulse.');
    } finally {
      setSubmittingPulse(false);
    }
  };

  const currentStoryPulse = activeStoryIdx !== null && pulses[activeStoryIdx] ? pulses[activeStoryIdx] : null;

  // Format relative time like Instagram
  const formatTimeAgo = (dateStr) => {
    if (!dateStr) return '';
    const diff = (Date.now() - new Date(dateStr).getTime()) / 1000;
    if (diff < 60) return 'JUST NOW';
    if (diff < 3600) return `${Math.floor(diff / 60)}M AGO`;
    if (diff < 86400) return `${Math.floor(diff / 3600)}H AGO`;
    return `${Math.floor(diff / 86400)}D AGO`;
  };

  return (
    <div className="max-w-2xl mx-auto pb-16 space-y-4">
      {/* ============================================================== */}
      {/* 0. HOME SCREEN NAVIGATION & ATRIA SYNC PORTAL BAR             */}
      {/* ============================================================== */}
      <div className="p-3 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 shadow-xs space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 flex-wrap">
            <button
              type="button"
              data-tour="discussions-posts"
              onClick={() => switchHomeTab('feed')}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-colors flex items-center gap-1.5 ${
                homeTab === 'feed'
                  ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900 shadow-xs'
                  : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200'
              }`}
            >
              <TrendingUp size={13} />
              <span>Feed &amp; Discussions</span>
            </button>
            <button
              type="button"
              data-tour="events-section"
              onClick={() => switchHomeTab('events')}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-colors flex items-center gap-1.5 ${
                homeTab === 'events'
                  ? 'bg-rose-600 text-white shadow-xs'
                  : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200'
              }`}
            >
              <Calendar size={13} />
              <span>Events ({events.length})</span>
            </button>
            <button
              type="button"
              onClick={() => switchHomeTab('clubs')}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-colors flex items-center gap-1.5 ${
                homeTab === 'clubs'
                  ? 'bg-indigo-600 text-white shadow-xs'
                  : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200'
              }`}
            >
              <Users size={13} />
              <span>Clubs &amp; Groups</span>
            </button>
          </div>
        </div>

        {/* Atria Sync Portal Quick Bar + Real Last Updated Timestamp */}
        <div
          data-tour="atria-sync"
          className="pt-2 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 text-xs"
        >
          <div className="flex items-center gap-2 min-w-0">
            <button
              type="button"
              onClick={() => {
                if (!requireAuthForAction('Sign in to sync your attendance from the Atria Portal.')) return;
                setSyncModalOpen(true);
              }}
              className="px-3 py-1.5 rounded-xl bg-indigo-50 dark:bg-indigo-950/60 hover:bg-indigo-100 text-indigo-700 dark:text-indigo-300 font-bold text-[11px] flex items-center gap-1.5 border border-indigo-200/70 dark:border-indigo-800/60 transition-colors"
            >
              <RefreshCw size={12} />
              <span>Atria Sync Portal</span>
            </button>
            <span className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
              Last Updated:{' '}
              <strong className="text-slate-700 dark:text-slate-200">
                {lastSyncedAt
                  ? new Date(lastSyncedAt).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' })
                  : 'Not synced yet'}
              </strong>
            </span>
          </div>
          <Link
            to="/attendance"
            className="text-[11px] font-bold text-indigo-600 dark:text-indigo-400 hover:underline flex items-center gap-0.5 shrink-0"
          >
            <span>View Attendance</span>
            <ArrowRight size={11} />
          </Link>
        </div>

        {syncBannerMsg && (
          <div className="p-2 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 text-[11px] font-semibold flex items-center gap-1.5">
            <CheckCircle2 size={13} />
            <span>{syncBannerMsg}</span>
          </div>
        )}
      </div>

      {/* ============================================================== */}
      {/* HOME TAB: EVENTS VIEW                                          */}
      {/* ============================================================== */}
      {homeTab === 'events' && (
        <div className="space-y-4">
          <FeatureHint
            hintId="events_tab"
            title="Campus & Club Events"
            description="See club-organized fests and workshops with posters, RSVP, or apply directly through attached forms—confirmed registrations trigger an in-app notification."
          />

          <div className="flex items-center justify-between px-1">
            <div>
              <h2 className="text-base font-black text-slate-900 dark:text-white flex items-center gap-1.5">
                <Calendar size={17} className="text-rose-500" />
                <span>Upcoming Campus Events</span>
              </h2>
              <p className="text-[11px] text-slate-400">Register or apply directly to campus and club events</p>
            </div>
            <button
              type="button"
              onClick={() => {
                if (!requireAuthForAction('Sign in to publish an event.')) return;
                setCreateEventOpen(true);
              }}
              className="px-3.5 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold flex items-center gap-1 shadow-xs"
            >
              <Plus size={14} />
              <span>Post Event</span>
            </button>
          </div>

          {events.length === 0 ? (
            <div className="p-10 text-center rounded-3xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 text-xs text-slate-400">
              No campus events scheduled yet.
            </div>
          ) : (
            <div className="space-y-3.5">
              {events.map((evt) => {
                const safeApplyUrl = evt.linkUrl && /^https?:\/\//i.test(evt.linkUrl) ? evt.linkUrl : null;
                return (
                  <div
                    key={evt._id}
                    id={`home-event-${evt._id}`}
                    className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 shadow-xs overflow-hidden"
                  >
                    {evt.imageUrl && (
                      <div
                        className="relative h-48 sm:h-56 w-full bg-slate-900 cursor-pointer"
                        onClick={() => setSelectedEventDetail(evt)}
                      >
                        <img
                          src={resolveAssetUrl(evt.imageUrl)}
                          alt={evt.title}
                          loading="lazy"
                          className="w-full h-full object-cover"
                        />
                        <div className="absolute inset-0 bg-gradient-to-t from-slate-950/75 via-transparent to-black/10" />
                        <span className="absolute top-3 left-3 px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase bg-rose-600 text-white">
                          {evt.category || 'Event'}
                        </span>
                      </div>
                    )}

                    <div className="p-4 sm:p-5 space-y-2.5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold ${
                          evt.organizerType === 'club'
                            ? 'bg-purple-50 dark:bg-purple-950/50 text-purple-700 dark:text-purple-300 border border-purple-200 dark:border-purple-800'
                            : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                        }`}>
                          {evt.organizerType === 'club'
                            ? `Club: ${evt.organizerName || evt.groupName}`
                            : `Organizer: ${evt.organizerName || evt.creatorName || 'Campus Student'}`}
                        </span>
                        <span className="text-[11px] font-mono font-bold text-rose-600 dark:text-rose-400">
                          {evt.date || 'Upcoming'} {evt.time ? `• ${evt.time}` : ''}
                        </span>
                      </div>

                      <h3
                        onClick={() => setSelectedEventDetail(evt)}
                        className="text-base font-bold text-slate-900 dark:text-white cursor-pointer hover:text-indigo-600"
                      >
                        {evt.title}
                      </h3>

                      {evt.description && (
                        <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                          {evt.description}
                        </p>
                      )}

                      <div className="pt-2.5 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
                        <span className="text-xs text-slate-500 flex items-center gap-1">
                          <MapPin size={13} className="text-rose-500" />
                          <span>{evt.venue || evt.location || 'Campus'}</span>
                          <span className="text-slate-300 dark:text-slate-700">·</span>
                          <span>{evt.goingCount || 0} registered</span>
                        </span>

                        <div className="flex items-center gap-2 flex-wrap">
                          <button
                            type="button"
                            onClick={() => handleEventRsvp(evt._id, 'going')}
                            className={`px-3.5 py-1.5 rounded-xl text-xs font-bold transition-colors ${
                              evt.userRsvp === 'going'
                                ? 'bg-emerald-600 text-white'
                                : 'bg-rose-600 hover:bg-rose-700 text-white'
                            }`}
                          >
                            {evt.userRsvp === 'going' ? '✓ Registered' : 'Register'}
                          </button>

                          {safeApplyUrl && (
                            <button
                              type="button"
                              onClick={() => handleEventRsvp(evt._id, 'going', safeApplyUrl)}
                              className="px-3.5 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold flex items-center gap-1"
                            >
                              <span>Apply via Form</span>
                              <ExternalLink size={12} />
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* ============================================================== */}
      {/* HOME TAB: CLUBS & GROUPS VIEW                                  */}
      {/* ============================================================== */}
      {homeTab === 'clubs' && (
        <div className="space-y-4">
          <FeatureHint
            hintId="clubs_groups"
            title="Clubs & Study Groups Hub"
            description="Open your joined clubs and groups directly from Home, create new student clubs, or explore open campus communities."
          />

          <div className="p-4 sm:p-5 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 shadow-xs space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-sm sm:text-base font-black text-slate-900 dark:text-white flex items-center gap-2">
                  <Users size={17} className="text-indigo-600" />
                  <span>Clubs &amp; Groups</span>
                </h2>
                <p className="text-[11px] text-slate-400">Your joined communities and open campus clubs</p>
              </div>
              <div className="flex items-center gap-2">
                {isAuthenticated && outletCtx.onOpenCreateGroup && (
                  <button
                    type="button"
                    onClick={outletCtx.onOpenCreateGroup}
                    className="px-3 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold flex items-center gap-1"
                  >
                    <Plus size={13} />
                    <span>Create</span>
                  </button>
                )}
                <Link
                  to="/explore"
                  className="px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 text-slate-700 dark:text-slate-200 text-xs font-semibold"
                >
                  Explore All
                </Link>
              </div>
            </div>

            {!isAuthenticated ? (
              <p className="text-xs text-slate-500 py-4 text-center">
                Sign in to view your clubs, join groups, and chat with members.
              </p>
            ) : clubs.length === 0 ? (
              <div className="py-8 text-center text-xs text-slate-400 space-y-2">
                <p>No clubs or groups created yet.</p>
                {outletCtx.onOpenCreateGroup && (
                  <button
                    type="button"
                    onClick={outletCtx.onOpenCreateGroup}
                    className="px-4 py-2 rounded-xl bg-indigo-600 text-white font-bold text-xs"
                  >
                    Create First Club or Group
                  </button>
                )}
              </div>
            ) : (
              <div className="space-y-3">
                {myGroups.length > 0 && (
                  <div className="space-y-2">
                    <h3 className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                      Joined ({myGroups.length})
                    </h3>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      {myGroups.map((g) => (
                        <Link
                          key={g._id}
                          to={`/groups/${g._id}`}
                          className="p-3 rounded-2xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200/70 dark:border-slate-700 hover:border-indigo-300 flex items-center gap-3"
                        >
                          <div className={`w-9 h-9 rounded-xl bg-gradient-to-tr ${g.iconBg || 'from-indigo-600 to-purple-600'} text-white font-bold text-sm flex items-center justify-center shrink-0`}>
                            {g.name?.charAt(0) || 'C'}
                          </div>
                          <div className="min-w-0 flex-1">
                            <p className="text-xs font-bold text-slate-900 dark:text-white truncate">{g.name}</p>
                            <p className="text-[10px] text-slate-400">{g.category} • {g.memberCount} members</p>
                          </div>
                        </Link>
                      ))}
                    </div>
                  </div>
                )}

                {clubs.filter((g) => !g.isMember).length > 0 && (
                  <div className="space-y-2 pt-1">
                    <h3 className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                      Discover More Clubs &amp; Groups
                    </h3>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      {clubs.filter((g) => !g.isMember).slice(0, 6).map((g) => (
                        <Link
                          key={g._id}
                          to="/explore"
                          className="p-3 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 hover:border-indigo-300 flex items-center justify-between gap-2"
                        >
                          <div className="min-w-0">
                            <p className="text-xs font-bold text-slate-900 dark:text-white truncate">{g.name}</p>
                            <p className="text-[10px] text-slate-400">{g.category} • {g.memberCount} members</p>
                          </div>
                          <ArrowRight size={13} className="text-indigo-500 shrink-0" />
                        </Link>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      )}

      {/* ============================================================== */}
      {/* HOME TAB: DISCUSSIONS & STORIES VIEW                           */}
      {/* ============================================================== */}
      {homeTab === 'feed' && (
        <div className="space-y-4">
      <FeatureHint
        hintId="campus_pulse"
        title="Campus Feed & 24h Stories"
        description="Share photos, polls, and quick 24h Campus Stories, or switch tabs above to browse Events and Clubs & Groups."
      />

      {/* ============================================================== */}
      {/* 1. COMPACT INSTAGRAM STORIES TRAY (TOP HORIZONTAL RAIL)        */}
      {/* ============================================================== */}
      <div className="px-3 py-2 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 shadow-xs">
        <div className="flex items-center gap-2.5 overflow-x-auto no-scrollbar py-0.5">
          {/* Add Your Story Bubble */}
          <button
            type="button"
            onClick={() => {
              if (!requireAuthForAction('Sign in to share a story on CampusCircle.')) return;
              setCreatePulseOpen(true);
            }}
            className="flex flex-col items-center gap-1 shrink-0 group focus:outline-none"
          >
            <div className="relative w-11 h-11 rounded-full p-[1.5px] border-2 border-dashed border-slate-300 dark:border-slate-700 group-hover:border-indigo-500 transition-colors flex items-center justify-center">
              {user?.avatarUrl ? (
                <img
                  src={user.avatarUrl}
                  alt={user.username}
                  className="w-full h-full rounded-full object-cover"
                />
              ) : (
                <div className="w-full h-full rounded-full bg-slate-100 dark:bg-slate-800 flex items-center justify-center text-slate-600 dark:text-slate-300 font-bold text-xs">
                  {user?.username?.charAt(0).toUpperCase() || 'U'}
                </div>
              )}
              <div className="absolute -bottom-0.5 -right-0.5 w-4 h-4 rounded-full bg-indigo-600 text-white flex items-center justify-center text-[10px] font-black shadow-xs border-2 border-white dark:border-slate-900">
                +
              </div>
            </div>
            <span className="text-[10px] font-medium text-slate-600 dark:text-slate-300 truncate max-w-[54px]">
              Your Story
            </span>
          </button>

          {/* Active 24h Campus Stories */}
          {pulses.map((pulse, idx) => (
            <button
              key={pulse._id}
              type="button"
              onClick={() => openStoryAt(idx)}
              className="flex flex-col items-center gap-1 shrink-0 group focus:outline-none"
            >
              <div className="w-11 h-11 rounded-full p-[2px] bg-gradient-to-tr from-amber-400 via-rose-500 to-fuchsia-600 group-hover:scale-105 transition-transform">
                <div className="w-full h-full rounded-full bg-white dark:bg-slate-900 p-[1.5px]">
                  {pulse.creatorAvatar ? (
                    <img
                      src={pulse.creatorAvatar}
                      alt={pulse.creatorAlias}
                      className="w-full h-full rounded-full object-cover"
                    />
                  ) : (
                    <div className="w-full h-full rounded-full bg-slate-100 dark:bg-slate-800 flex items-center justify-center text-[10px] font-bold text-slate-800 dark:text-slate-100 uppercase">
                      {pulse.creatorAlias?.slice(0, 2) || 'ST'}
                    </div>
                  )}
                </div>
              </div>
              <span className="text-[10px] font-medium text-slate-600 dark:text-slate-300 truncate max-w-[58px]">
                {pulse.creatorUsername || pulse.creatorAlias}
              </span>
            </button>
          ))}
        </div>
      </div>

      {/* ============================================================== */}
      {/* 2. MINIMALIST INSTAGRAM-STYLE POST COMPOSER                    */}
      {/* ============================================================== */}
      <div className="p-3.5 sm:p-4 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 shadow-xs space-y-3">
        <div className="flex items-center gap-3">
          {user?.avatarUrl ? (
            <img
              src={user.avatarUrl}
              alt={user.username}
              className="w-9 h-9 rounded-full object-cover shrink-0 border border-slate-200 dark:border-slate-700"
            />
          ) : (
            <div className="w-9 h-9 rounded-full bg-slate-100 dark:bg-slate-800 flex items-center justify-center text-xs font-bold text-slate-700 dark:text-slate-300 shrink-0">
              {user?.username?.charAt(0).toUpperCase() || 'U'}
            </div>
          )}
          <button
            type="button"
            onClick={() => {
              if (!requireAuthForAction('Sign in to publish a campus post.')) return;
              setCreatePostOpen(true);
            }}
            className="flex-1 text-left px-4 py-2 rounded-full bg-slate-100 dark:bg-slate-800/80 hover:bg-slate-200/70 dark:hover:bg-slate-700 text-xs text-slate-500 dark:text-slate-400 font-medium transition-colors"
          >
            {isAuthenticated
              ? `Share a photo or campus update as @${user?.username || 'student'}...`
              : 'Sign in to share a photo, poll, or campus update...'}
          </button>
        </div>

        <div className="flex items-center justify-between pt-2 border-t border-slate-100 dark:border-slate-800 text-xs text-slate-600 dark:text-slate-300">
          <div className="flex items-center gap-4">
            <button
              type="button"
              onClick={() => {
                if (!requireAuthForAction('Sign in to upload campus photos.')) return;
                setCreatePostOpen(true);
                setTimeout(() => postImageInputRef.current?.click(), 100);
              }}
              className="flex items-center gap-1.5 hover:text-indigo-600 dark:hover:text-indigo-400 font-semibold transition-colors"
            >
              <Camera size={16} className="text-rose-500" />
              <span>Photo</span>
            </button>

            <button
              type="button"
              onClick={() => {
                if (!requireAuthForAction('Sign in to create a campus poll.')) return;
                setShowPollCreator(true);
                setCreatePostOpen(true);
              }}
              className="flex items-center gap-1.5 hover:text-indigo-600 dark:hover:text-indigo-400 font-semibold transition-colors"
            >
              <BarChart2 size={16} className="text-indigo-500" />
              <span>Poll</span>
            </button>
          </div>

          <div className="text-[11px] text-slate-400 font-medium">
            {isAuthenticated ? (
              <>
                Posting as <span className="font-semibold text-slate-600 dark:text-slate-300">@{user?.username || 'student'}</span>
              </>
            ) : (
              <span>Guest preview mode</span>
            )}
          </div>
        </div>
      </div>

      {/* ============================================================== */}
      {/* 3. CATEGORY FILTER TABS & SORT                                 */}
      {/* ============================================================== */}
      <div className="flex items-center justify-between gap-2 px-1">
        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar py-0.5">
          {[
            { id: 'all', label: 'All' },
            { id: 'Campus Buzz', label: 'Campus Buzz' },
            { id: 'Tech & Hackathons', label: 'Tech & Fests' },
            { id: 'Academic SOS', label: 'Academic SOS' },
            { id: 'Lost & Found', label: 'Lost & Found' }
          ].map((cat) => (
            <button
              key={cat.id}
              type="button"
              onClick={() => setSelectedCategory(cat.id)}
              className={`px-3 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap transition-colors ${
                selectedCategory === cat.id
                  ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900 shadow-xs'
                  : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-400 border border-slate-200/80 dark:border-slate-800 hover:bg-slate-50'
              }`}
            >
              {cat.label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={() => setSortBy('recent')}
            className={`px-2 py-1 text-xs font-semibold rounded-lg transition-colors ${
              sortBy === 'recent'
                ? 'text-slate-900 dark:text-white font-bold'
                : 'text-slate-400 hover:text-slate-600'
            }`}
          >
            Recent
          </button>
          <span className="text-slate-300 dark:text-slate-700">·</span>
          <button
            type="button"
            onClick={() => setSortBy('top')}
            className={`px-2 py-1 text-xs font-semibold rounded-lg transition-colors ${
              sortBy === 'top'
                ? 'text-slate-900 dark:text-white font-bold'
                : 'text-slate-400 hover:text-slate-600'
            }`}
          >
            Top
          </button>
        </div>
      </div>

      {/* ============================================================== */}
      {/* 4. INSTAGRAM FEED STREAM                                       */}
      {/* ============================================================== */}
      {loading ? (
        <div className="text-center py-16 text-xs text-slate-400">Loading feed...</div>
      ) : posts.length === 0 ? (
        <div className="text-center py-14 px-4 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 text-xs text-slate-400 space-y-2">
          <p className="font-bold text-slate-700 dark:text-slate-300 text-sm">No posts yet in this category</p>
          <p className="max-w-sm mx-auto">Be the first to share an update, question, or fest photo with fellow students.</p>
          <button
            type="button"
            onClick={() => setCreatePostOpen(true)}
            className="mt-2 px-4 py-2 rounded-xl bg-slate-900 text-white dark:bg-white dark:text-slate-900 font-semibold text-xs"
          >
            Create First Post
          </button>
        </div>
      ) : (
        <div className="space-y-4">
          {posts.map((post) => {
            const isLiked = post.userVote === 1;
            const likeCount = Math.max(0, post.upvotes ?? post.score ?? 0);
            const isSaved = savedPostIds.has(post._id);
            const isCommentsExpanded = activeCommentPostId === post._id;
            const pollTotal = post.poll?.totalVotes || 0;
            const isMenuOpen = openMenuPostId === post._id;
            const canManagePost =
              (post.creatorId && user?._id && post.creatorId === user._id) ||
              (post.creatorUsername && user?.username && post.creatorUsername === user.username) ||
              (post.creatorAlias && user?.username && post.creatorAlias === user.username) ||
              user?.role === 'admin' ||
              user?.username === 'neel_dev';
            const hasValidImage = post.imageUrl && !brokenImages.has(post._id);

            return (
              <article
                id={`feed-post-${post._id}`}
                key={post._id}
                className={`rounded-3xl bg-white dark:bg-slate-900 border overflow-visible shadow-xs transition-all ${
                  focusedPostId === post._id
                    ? 'border-indigo-500 ring-2 ring-indigo-500/20'
                    : 'border-slate-200/80 dark:border-slate-800'
                }`}
              >
                {/* 1. Instagram Post Header */}
                <div className="p-3.5 sm:p-4 flex items-center justify-between relative">
                  <div className="flex items-center gap-3 min-w-0">
                    {/* Avatar with Instagram ring */}
                    <div className="w-9 h-9 rounded-full p-[2px] bg-gradient-to-tr from-amber-400 to-rose-500 shrink-0">
                      <div className="w-full h-full rounded-full bg-white dark:bg-slate-900 p-[1.5px]">
                        {post.creatorAvatar ? (
                          <img
                            src={post.creatorAvatar}
                            alt={post.creatorUsername || post.creatorAlias}
                            className="w-full h-full rounded-full object-cover"
                          />
                        ) : (
                          <div className="w-full h-full rounded-full bg-slate-100 dark:bg-slate-800 flex items-center justify-center text-xs font-bold text-slate-800 dark:text-slate-200 uppercase">
                            {(post.creatorUsername || post.creatorAlias || 'ST').slice(0, 2)}
                          </div>
                        )}
                      </div>
                    </div>

                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="text-xs font-bold text-slate-900 dark:text-white">
                          @{post.creatorUsername || post.creatorAlias}
                        </span>
                        <span className="text-[10px] text-slate-400 font-medium">· {formatTimeAgo(post.createdAt)}</span>
                      </div>
                      <div className="flex items-center gap-1.5 text-[11px] text-slate-500 dark:text-slate-400 font-medium truncate">
                        {post.location ? (
                          <span className="inline-flex items-center gap-0.5 text-slate-700 dark:text-slate-300 font-semibold">
                            <MapPin size={11} className="text-rose-500 shrink-0" />
                            <span>{post.location}</span>
                          </span>
                        ) : (
                          <span className="truncate">{post.department || 'Atria Student'}</span>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <span className="text-[10px] font-semibold text-slate-500 dark:text-slate-400 bg-slate-100 dark:bg-slate-800 px-2 py-0.5 rounded-full">
                      {post.category}
                    </span>
                    <div className="relative">
                      <button
                        type="button"
                        onClick={() => setOpenMenuPostId(isMenuOpen ? null : post._id)}
                        className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 p-1.5 rounded-full hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                        title="Post options"
                      >
                        <MoreHorizontal size={16} />
                      </button>

                      {isMenuOpen && (
                        <div className="absolute right-0 mt-1.5 w-44 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xl py-1.5 z-30 text-xs">
                          {canManagePost && (
                            <>
                              <button
                                type="button"
                                onClick={() => handleStartEditPost(post)}
                                className="w-full px-3.5 py-2 text-left flex items-center gap-2 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 font-medium"
                              >
                                <Edit3 size={14} className="text-indigo-500" />
                                <span>Edit Post</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDeletePost(post)}
                                className="w-full px-3.5 py-2 text-left flex items-center gap-2 text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30 font-medium"
                              >
                                <Trash2 size={14} />
                                <span>Delete Post</span>
                              </button>
                              <div className="my-1 border-t border-slate-100 dark:border-slate-800" />
                            </>
                          )}
                          <button
                            type="button"
                            onClick={() => {
                              setOpenMenuPostId(null);
                              setCopiedLink(false);
                              setSharePostModal(post);
                            }}
                            className="w-full px-3.5 py-2 text-left flex items-center gap-2 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 font-medium"
                          >
                            <Share2 size={14} className="text-slate-400" />
                            <span>Share to Apps...</span>
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                </div>

                {/* 2. Text Message / Caption (ALWAYS ABOVE Photo and Above Like & Comment) */}
                {(post.title || post.content) && (
                  <div className="px-3.5 sm:px-4 pb-3 space-y-1">
                    {post.title && (
                      <h3 className="text-sm font-bold text-slate-900 dark:text-white leading-snug">
                        {post.title}
                      </h3>
                    )}
                    {post.content && (
                      <p className="text-xs sm:text-sm text-slate-800 dark:text-slate-200 leading-relaxed whitespace-pre-line">
                        {post.content}
                      </p>
                    )}
                  </div>
                )}

                {/* 3. Photo / Media (Displayed below location & caption) */}
                {hasValidImage && (
                  <div className="w-full bg-slate-50 dark:bg-slate-950 border-y border-slate-100 dark:border-slate-800/80 overflow-hidden max-h-[520px] flex items-center justify-center">
                    <img
                      src={resolveAssetUrl(post.imageUrl)}
                      alt="Post attachment"
                      onError={() =>
                        setBrokenImages((prev) => {
                          const next = new Set(prev);
                          next.add(post._id);
                          return next;
                        })
                      }
                      className="w-full h-auto max-h-[520px] object-contain"
                    />
                  </div>
                )}

                {/* 4. Action Bar (Heart, Comment, Share, Bookmark) */}
                <div className="p-3.5 sm:p-4 space-y-2.5">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-4">
                      {/* Like Heart */}
                      <button
                        type="button"
                        onClick={() => handleToggleLike(post)}
                        className="flex items-center gap-1.5 transition-transform active:scale-125 focus:outline-none"
                        title={isLiked ? 'Unlike' : 'Like'}
                      >
                        <Heart
                          size={22}
                          className={
                            isLiked
                              ? 'text-rose-500 fill-rose-500'
                              : 'text-slate-700 dark:text-slate-200 hover:text-rose-500 transition-colors'
                          }
                        />
                      </button>

                      {/* Comment Bubble */}
                      <button
                        type="button"
                        onClick={() =>
                          setActiveCommentPostId(isCommentsExpanded ? null : post._id)
                        }
                        className="text-slate-700 dark:text-slate-200 hover:text-indigo-600 transition-colors focus:outline-none"
                        title="Comment"
                      >
                        <MessageCircle size={22} />
                      </button>

                      {/* Share / Send -> Opens App Share Sheet (WhatsApp, Telegram, Copy, etc.) */}
                      <button
                        type="button"
                        onClick={() => {
                          setCopiedLink(false);
                          setSharePostModal(post);
                        }}
                        className="text-slate-700 dark:text-slate-200 hover:text-indigo-600 transition-colors focus:outline-none"
                        title="Share to WhatsApp & other apps"
                      >
                        <Send size={20} />
                      </button>
                    </div>

                    {/* Bookmark */}
                    <button
                      type="button"
                      onClick={() => toggleSavePost(post._id)}
                      className="text-slate-700 dark:text-slate-200 hover:text-slate-900 dark:hover:text-white transition-colors focus:outline-none"
                      title={isSaved ? 'Unsave' : 'Save'}
                    >
                      <Bookmark
                        size={21}
                        className={isSaved ? 'text-indigo-600 fill-indigo-600' : ''}
                      />
                    </button>
                  </div>

                  {/* Likes Count */}
                  <div className="text-xs font-bold text-slate-900 dark:text-white">
                    {likeCount} {likeCount === 1 ? 'like' : 'likes'}
                  </div>

                  {/* Embedded Poll (if present) */}
                  {post.poll && (
                    <div className="p-3 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-800 space-y-2 mt-2">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                          <BarChart2 size={13} className="text-indigo-500" />
                          {post.poll.question}
                        </span>
                        <span className="text-[10px] text-slate-400 font-medium">
                          {pollTotal} {pollTotal === 1 ? 'vote' : 'votes'}
                        </span>
                      </div>

                      <div className="space-y-1.5">
                        {post.poll.options?.map((opt) => {
                          const pct = pollTotal > 0 ? Math.round(((opt.votes || 0) / pollTotal) * 100) : 0;
                          return (
                            <button
                              key={opt.id}
                              type="button"
                              onClick={() => handleVotePoll(post._id, opt.id)}
                              className="w-full text-left relative overflow-hidden rounded-xl border border-slate-200 dark:border-slate-700 p-2 bg-white dark:bg-slate-900 hover:border-indigo-400 transition-colors"
                            >
                              <div
                                className="absolute left-0 top-0 bottom-0 bg-indigo-50 dark:bg-indigo-950/60 transition-all duration-300"
                                style={{ width: `${pct}%` }}
                              />
                              <div className="relative flex items-center justify-between text-xs font-medium text-slate-800 dark:text-slate-200">
                                <span>{opt.text}</span>
                                <span className="font-mono text-[11px] text-slate-500 font-bold">
                                  {pct}% ({opt.votes || 0})
                                </span>
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {/* Tags */}
                  {post.tags && post.tags.length > 0 && (
                    <div className="flex items-center gap-1.5 flex-wrap pt-0.5">
                      {post.tags.map((tag, i) => (
                        <span
                          key={i}
                          className="text-[11px] text-indigo-600 dark:text-indigo-400 font-medium"
                        >
                          #{tag}
                        </span>
                      ))}
                    </div>
                  )}

                  {/* Comments Preview */}
                  {(post.comments?.length > 0 || (post.commentCount || 0) > 0) && (
                    <button
                      type="button"
                      onClick={() =>
                        setActiveCommentPostId(isCommentsExpanded ? null : post._id)
                      }
                      className="text-xs text-slate-400 hover:text-slate-600 dark:hover:text-slate-300 font-medium block pt-0.5"
                    >
                      {isCommentsExpanded
                        ? 'Hide comments'
                        : `View all ${post.commentCount || post.comments?.length || 0} comments`}
                    </button>
                  )}

                  {/* Expanded Comments List */}
                  {isCommentsExpanded && (
                    <div className="space-y-2 pt-2 border-t border-slate-100 dark:border-slate-800 animate-in fade-in">
                      {(post.comments || []).map((c) => (
                        <div key={c.id} className="text-xs space-y-0.5">
                          <span className="font-bold text-slate-900 dark:text-white mr-1.5">
                            @{c.authorAlias}
                          </span>
                          <span className="text-slate-700 dark:text-slate-300">{c.text}</span>
                        </div>
                      ))}
                    </div>
                  )}

                  {/* Inline Instagram Comment Composer */}
                  <div className="pt-2 border-t border-slate-100 dark:border-slate-800 flex items-center gap-2">
                    <input
                      type="text"
                      placeholder="Add a comment..."
                      value={commentInputs[post._id] || ''}
                      onChange={(e) =>
                        setCommentInputs({ ...commentInputs, [post._id]: e.target.value })
                      }
                      onKeyDown={(e) => e.key === 'Enter' && handleAddComment(post._id)}
                      className="flex-1 bg-transparent text-xs text-slate-800 dark:text-slate-200 placeholder-slate-400 focus:outline-none"
                    />
                    {(commentInputs[post._id] || '').trim() && (
                      <button
                        type="button"
                        onClick={() => handleAddComment(post._id)}
                        className="text-xs font-bold text-indigo-600 dark:text-indigo-400 hover:text-indigo-700 focus:outline-none"
                      >
                        Post
                      </button>
                    )}
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}
        </div>
      )}

      {/* ============================================================== */}
      {/* MODAL 1: AUTHENTIC FULLSCREEN INSTAGRAM STORY VIEWER           */}
      {/* ============================================================== */}
      {currentStoryPulse && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 bg-black/90 backdrop-blur-md animate-in fade-in"
          onClick={() => setActiveStoryIdx(null)}
        >
          {activeStoryIdx > 0 && (
            <button
              onClick={(e) => {
                e.stopPropagation();
                handlePrevStory();
              }}
              className="hidden md:flex absolute left-8 top-1/2 -translate-y-1/2 w-11 h-11 rounded-full bg-white/10 hover:bg-white/20 text-white items-center justify-center transition-all shadow-xl backdrop-blur-md z-50 group"
              title="Previous Story"
            >
              <ChevronLeft size={24} className="group-hover:-translate-x-0.5 transition-transform" />
            </button>
          )}

          {activeStoryIdx < pulses.length - 1 && (
            <button
              onClick={(e) => {
                e.stopPropagation();
                handleNextStory();
              }}
              className="hidden md:flex absolute right-8 top-1/2 -translate-y-1/2 w-11 h-11 rounded-full bg-white/10 hover:bg-white/20 text-white items-center justify-center transition-all shadow-xl backdrop-blur-md z-50 group"
              title="Next Story"
            >
              <ChevronRight size={24} className="group-hover:translate-x-0.5 transition-transform" />
            </button>
          )}

          <div
            className="w-full max-w-sm h-[85vh] max-h-[660px] rounded-3xl bg-gradient-to-b from-slate-900 via-slate-950 to-black border border-slate-800 p-5 text-white shadow-2xl relative flex flex-col justify-between overflow-hidden"
            onClick={(e) => e.stopPropagation()}
            onMouseEnter={() => setIsStoryPaused(true)}
            onMouseLeave={() => setIsStoryPaused(false)}
          >
            {/* Segmented Progress Bars */}
            <div className="flex items-center gap-1.5 z-20">
              {pulses.map((_, idx) => (
                <div
                  key={idx}
                  className="h-1 flex-1 bg-white/25 rounded-full overflow-hidden cursor-pointer"
                  onClick={() => openStoryAt(idx)}
                >
                  <div
                    className="h-full bg-white rounded-full transition-all duration-75"
                    style={{
                      width:
                        idx < activeStoryIdx
                          ? '100%'
                          : idx === activeStoryIdx
                          ? `${storyProgress}%`
                          : '0%'
                    }}
                  />
                </div>
              ))}
            </div>

            {/* Header */}
            <div className="flex items-center justify-between z-20 pt-2">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-full p-[2px] bg-gradient-to-tr from-amber-400 to-rose-500">
                  <div className="w-full h-full rounded-full bg-slate-900 flex items-center justify-center font-bold text-xs text-white">
                    {currentStoryPulse.creatorAlias?.slice(0, 2).toUpperCase() || 'ST'}
                  </div>
                </div>
                <div>
                  <div className="flex items-center gap-1.5">
                    <h3 className="text-xs font-bold text-white">
                      @{currentStoryPulse.creatorAlias}
                    </h3>
                    <span className="text-[10px] text-slate-400 font-mono">24h</span>
                  </div>
                  <span className="text-[10px] text-slate-300 block">
                    {currentStoryPulse.sticker}
                  </span>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <button
                  onClick={() => setIsStoryPaused(!isStoryPaused)}
                  className="w-8 h-8 rounded-full bg-white/10 text-white flex items-center justify-center hover:bg-white/20 text-xs"
                  title={isStoryPaused ? 'Resume' : 'Pause'}
                >
                  {isStoryPaused ? <Play size={14} /> : <Pause size={14} />}
                </button>
                <button
                  onClick={() => setActiveStoryIdx(null)}
                  className="w-8 h-8 rounded-full bg-white/10 text-white flex items-center justify-center hover:bg-white/20 text-base font-bold"
                  title="Close Story"
                >
                  ×
                </button>
              </div>
            </div>

            {/* Center Canvas */}
            <div className="my-auto py-8 text-center px-3 z-10 space-y-4">
              <div className="inline-block px-3 py-1 rounded-full text-[10px] font-bold uppercase tracking-wider bg-white/10 text-amber-300 border border-white/20">
                {currentStoryPulse.tag}
              </div>

              <h2 className="text-xl md:text-2xl font-bold leading-snug tracking-tight text-white drop-shadow-sm">
                "{currentStoryPulse.content}"
              </h2>

              <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-2xl bg-white/10 backdrop-blur-md text-xs font-medium text-slate-300">
                <MapPin size={13} className="text-rose-400" />
                <span>{currentStoryPulse.sticker}</span>
              </div>
            </div>

            {/* Bottom Reactions & Reply */}
            <div className="z-20 space-y-3 pt-3 border-t border-white/10">
              <div className="flex items-center justify-around">
                {['🔥', '⚡', '😂', '👀', '❤️'].map((emoji) => {
                  const count = currentStoryPulse.reactions?.[emoji] || 0;
                  return (
                    <button
                      key={emoji}
                      onClick={() => handleReactPulse(currentStoryPulse._id, emoji)}
                      className="flex items-center gap-1 px-3 py-1.5 rounded-full bg-white/10 hover:bg-white/20 text-sm font-bold transition-all hover:scale-110 active:scale-95"
                    >
                      <span>{emoji}</span>
                      <span className="text-[11px] font-mono text-slate-300">{count}</span>
                    </button>
                  );
                })}
              </div>

              <div className="flex items-center gap-2">
                <input
                  type="text"
                  placeholder={`Reply to @${currentStoryPulse.creatorAlias}...`}
                  value={storyReplyText}
                  onChange={(e) => setStoryReplyText(e.target.value)}
                  className="flex-1 px-3.5 py-2 text-xs rounded-full bg-white/10 border border-white/20 text-white placeholder-slate-400 focus:outline-none focus:border-white"
                />
                <button
                  onClick={() => {
                    if (storyReplyText.trim()) {
                      alert(`Reaction sent to @${currentStoryPulse.creatorAlias}!`);
                      setStoryReplyText('');
                    }
                  }}
                  className="p-2 rounded-full bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold transition-colors"
                >
                  <Send size={14} />
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ============================================================== */}
      {/* MODAL 2: CREATE INSTAGRAM-STYLE POST MODAL                     */}
      {/* ============================================================== */}
      {createPostOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/70 backdrop-blur-xs animate-in fade-in">
          <div className="w-full max-w-lg bg-white dark:bg-slate-900 rounded-3xl overflow-hidden shadow-2xl border border-slate-200 dark:border-slate-800 relative">
            <div className="px-5 py-3.5 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                {user?.avatarUrl ? (
                  <img
                    src={user.avatarUrl}
                    alt={user.username}
                    className="w-7 h-7 rounded-full object-cover"
                  />
                ) : (
                  <div className="w-7 h-7 rounded-full bg-slate-100 dark:bg-slate-800 flex items-center justify-center text-xs font-bold text-slate-700 dark:text-slate-200">
                    {user?.username?.charAt(0).toUpperCase() || 'U'}
                  </div>
                )}
                <div>
                  <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                    Create new post
                  </h2>
                  <p className="text-[11px] text-slate-400 font-medium">
                    @{user?.username || 'student'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setCreatePostOpen(false)}
                className="text-slate-400 hover:text-slate-600 p-1 text-lg font-bold"
              >
                ×
              </button>
            </div>

            <form onSubmit={handleCreatePost} className="p-5 space-y-3.5">
              {/* Photo Upload Dropzone / Preview */}
              {postImagePreview ? (
                <div className="relative rounded-2xl overflow-hidden max-h-64 bg-slate-950 border border-slate-200 dark:border-slate-700">
                  <img src={postImagePreview} alt="Preview" className="w-full h-full max-h-64 object-cover" />
                  <button
                    type="button"
                    onClick={() => {
                      setPostImage(null);
                      setPostImagePreview(null);
                    }}
                    className="absolute top-2.5 right-2.5 w-7 h-7 rounded-full bg-black/70 text-white flex items-center justify-center text-xs font-bold hover:bg-black"
                  >
                    ×
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => postImageInputRef.current?.click()}
                  className="w-full py-6 rounded-2xl border-2 border-dashed border-slate-200 dark:border-slate-700 hover:border-indigo-400 dark:hover:border-indigo-500 bg-slate-50/70 dark:bg-slate-800/40 flex flex-col items-center justify-center gap-1.5 text-slate-500 dark:text-slate-400 transition-colors"
                >
                  <ImageIcon size={24} className="text-slate-400" />
                  <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Add a photo from device
                  </span>
                  <span className="text-[10px] text-slate-400">Optional — or write a text post below</span>
                </button>
              )}

              <div>
                <textarea
                  rows={3}
                  required={!postImage}
                  value={postContent}
                  onChange={(e) => setPostContent(e.target.value)}
                  placeholder="Write a caption..."
                  className="w-full p-3.5 text-xs rounded-2xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 focus:outline-none focus:border-indigo-500"
                />
              </div>

              {/* Optional Location Input (free text + quick campus spots) */}
              <div>
                <label className="block text-[10px] font-semibold text-slate-500 mb-1">
                  Location on Campus (Optional)
                </label>
                <div className="relative">
                  <MapPin size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-rose-500" />
                  <input
                    type="text"
                    value={postLocation}
                    onChange={(e) => setPostLocation(e.target.value)}
                    placeholder="e.g. Canteen, Admin Block, Quadrangle, Lab 326..."
                    className="w-full pl-8 pr-3 py-1.5 text-xs rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100 focus:outline-none focus:border-indigo-500"
                  />
                </div>
                <div className="flex items-center gap-1.5 flex-wrap mt-1.5">
                  {['Canteen', 'Admin Block', 'Library', 'Quadrangle', 'Lab 326'].map((loc) => (
                    <button
                      key={loc}
                      type="button"
                      onClick={() => setPostLocation(postLocation === loc ? '' : loc)}
                      className={`px-2 py-0.5 rounded-full text-[10px] font-medium border transition-colors ${
                        postLocation === loc
                          ? 'bg-rose-50 border-rose-200 text-rose-600 dark:bg-rose-950/50 dark:border-rose-800 dark:text-rose-300'
                          : 'bg-slate-50 border-slate-200 text-slate-500 dark:bg-slate-800 dark:border-slate-700 dark:text-slate-400 hover:bg-slate-100'
                      }`}
                    >
                      {loc}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-[10px] font-semibold text-slate-500 mb-1">
                  Category
                </label>
                <select
                  value={postCategory}
                  onChange={(e) => setPostCategory(e.target.value)}
                  className="w-full px-3 py-1.5 text-xs rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100"
                >
                  <option value="Campus Buzz">Campus Buzz</option>
                  <option value="Tech & Hackathons">Tech & Hackathons</option>
                  <option value="Lost & Found">Lost & Found</option>
                  <option value="Academic SOS">Academic SOS</option>
                </select>
              </div>

              {/* Poll Builder Section */}
              {showPollCreator && (
                <div className="p-3 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 space-y-2">
                  <span className="text-[11px] font-bold text-slate-800 dark:text-slate-200 flex items-center gap-1">
                    <BarChart2 size={13} className="text-indigo-500" /> Embedded Poll
                  </span>
                  <input
                    type="text"
                    value={pollQuestion}
                    onChange={(e) => setPollQuestion(e.target.value)}
                    placeholder="Poll Question"
                    className="w-full px-3 py-1.5 text-xs rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700"
                  />
                  <div className="space-y-1.5">
                    {pollOptions.map((opt, i) => (
                      <input
                        key={i}
                        type="text"
                        value={opt}
                        onChange={(e) => {
                          const updated = [...pollOptions];
                          updated[i] = e.target.value;
                          setPollOptions(updated);
                        }}
                        placeholder={`Option ${i + 1}`}
                        className="w-full px-3 py-1 text-xs rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700"
                      />
                    ))}
                  </div>
                </div>
              )}

              {/* Action bar */}
              <div className="flex items-center justify-between pt-2">
                <div className="flex items-center gap-2">
                  <input
                    type="file"
                    ref={postImageInputRef}
                    accept="image/*"
                    onChange={(e) => {
                      const f = e.target.files[0];
                      if (f) {
                        setPostImage(f);
                        setPostImagePreview(URL.createObjectURL(f));
                      }
                    }}
                    className="hidden"
                  />
                  <button
                    type="button"
                    onClick={() => postImageInputRef.current?.click()}
                    className="p-2 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 text-xs flex items-center gap-1 font-semibold"
                  >
                    <Camera size={14} className="text-rose-500" />
                    <span>{postImage ? 'Photo Added' : 'Attach Photo'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowPollCreator(!showPollCreator)}
                    className="p-2 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 text-xs flex items-center gap-1 font-semibold"
                  >
                    <BarChart2 size={14} className="text-indigo-500" />
                    <span>Poll</span>
                  </button>
                </div>

                <button
                  type="submit"
                  disabled={submittingPost}
                  className="px-5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs shadow-xs"
                >
                  {submittingPost ? 'Sharing...' : 'Share'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ============================================================== */}
      {/* MODAL 3: SHARE 24H PULSE STORY                                 */}
      {/* ============================================================== */}
      {createPulseOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/70 backdrop-blur-xs animate-in fade-in">
          <div className="w-full max-w-md bg-white dark:bg-slate-900 rounded-3xl p-6 shadow-2xl border border-slate-200 dark:border-slate-800 relative">
            <button
              onClick={() => setCreatePulseOpen(false)}
              className="absolute top-5 right-5 text-slate-400 hover:text-slate-600 text-lg font-bold"
            >
              ×
            </button>

            <h2 className="text-base font-bold text-slate-900 dark:text-white mb-1">
              Add Campus Story
            </h2>
            <p className="text-xs text-slate-400 mb-4">
              Disappears after 24 hours. Seen in the top stories rail.
            </p>

            <form onSubmit={handleCreatePulse} className="space-y-3.5">
              <div>
                <label className="block text-[10px] font-semibold text-slate-500 mb-1">
                  Location Sticker
                </label>
                <select
                  value={pulseSticker}
                  onChange={(e) => setPulseSticker(e.target.value)}
                  className="w-full px-3 py-1.5 text-xs rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100"
                >
                  <option value="📍 Maggi Point / Canteen">📍 Maggi Point / Canteen</option>
                  <option value="📍 Central Library (3rd Floor)">📍 Central Library (3rd Floor)</option>
                  <option value="📍 Lab Room 326 / 508">📍 Lab Room 326 / 508</option>
                  <option value="📍 Main Quadrangle">📍 Main Quadrangle</option>
                  <option value="📍 LH-501 (5th Sem Block)">📍 LH-501 (5th Sem Block)</option>
                </select>
              </div>

              <div>
                <textarea
                  rows={3}
                  required
                  value={pulseContent}
                  onChange={(e) => setPulseContent(e.target.value)}
                  placeholder="What's happening right now? Free pizza in amphitheater, lab viva question tips..."
                  className="w-full p-3 text-xs rounded-2xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100"
                />
              </div>

              <button
                type="submit"
                disabled={submittingPulse}
                className="w-full py-2.5 rounded-xl bg-gradient-to-r from-amber-500 to-rose-500 hover:from-amber-600 hover:to-rose-600 text-white font-bold text-xs shadow-xs"
              >
                {submittingPulse ? 'Sharing...' : 'Share to Story'}
              </button>
            </form>
          </div>
        </div>
      )}
      {/* ============================================================== */}
      {/* MODAL 5: EDIT POST MODAL                                       */}
      {/* ============================================================== */}
      {editPostModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/70 backdrop-blur-xs animate-in fade-in">
          <div className="w-full max-w-md bg-white dark:bg-slate-900 rounded-3xl p-6 shadow-2xl border border-slate-200 dark:border-slate-800 relative">
            <button
              type="button"
              onClick={() => setEditPostModal(null)}
              className="absolute top-5 right-5 text-slate-400 hover:text-slate-600 text-lg font-bold"
            >
              ×
            </button>

            <h2 className="text-base font-bold text-slate-900 dark:text-white mb-4">
              Edit Post
            </h2>

            <form onSubmit={handleSaveEditPost} className="space-y-3.5">
              <div>
                <label className="block text-[10px] font-semibold text-slate-500 mb-1">
                  Caption / Text
                </label>
                <textarea
                  rows={4}
                  value={editContent}
                  onChange={(e) => setEditContent(e.target.value)}
                  placeholder="Write a caption..."
                  className="w-full p-3 text-xs rounded-2xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100"
                />
              </div>

              <div>
                <label className="block text-[10px] font-semibold text-slate-500 mb-1">
                  Location (Optional)
                </label>
                <div className="relative">
                  <MapPin size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-rose-500" />
                  <input
                    type="text"
                    value={editLocation}
                    onChange={(e) => setEditLocation(e.target.value)}
                    placeholder="e.g. Canteen, Admin Block..."
                    className="w-full pl-8 pr-3 py-1.5 text-xs rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[10px] font-semibold text-slate-500 mb-1">
                  Category
                </label>
                <select
                  value={editCategory}
                  onChange={(e) => setEditCategory(e.target.value)}
                  className="w-full px-3 py-1.5 text-xs rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100"
                >
                  <option value="Campus Buzz">Campus Buzz</option>
                  <option value="Tech & Hackathons">Tech & Hackathons</option>
                  <option value="Lost & Found">Lost & Found</option>
                  <option value="Academic SOS">Academic SOS</option>
                </select>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setEditPostModal(null)}
                  className="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-600 dark:text-slate-300"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingEdit}
                  className="px-5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs shadow-xs"
                >
                  {savingEdit ? 'Saving...' : 'Save Changes'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ============================================================== */}
      {/* MODAL 4: SHARE TO OTHER APPS (WHATSAPP, TELEGRAM, COPY, ETC.)  */}
      {/* ============================================================== */}
      {/* ============================================================== */}
      {/* MODAL 4: DYNAMIC WHATSAPP & SOCIAL SHARE SHEET                 */}
      {/* ============================================================== */}
      <ShareSheetModal
        isOpen={Boolean(sharePostModal)}
        onClose={() => setSharePostModal(null)}
        kind="post"
        item={sharePostModal}
      />

      <AtriaPortalSyncModal
        isOpen={syncModalOpen}
        onClose={() => setSyncModalOpen(false)}
        onSuccess={(data) => {
          setLastSyncedAt(data?.extractedAt || new Date().toISOString());
          setSyncBannerMsg(data?.message || 'Atria portal records synced successfully!');
          setTimeout(() => setSyncBannerMsg(''), 4500);
        }}
      />

      {/* Create Event Modal (with Poster Image Upload + Club Association + Google Form Link) */}
      {createEventOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs">
          <div className="w-full max-w-md bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 p-5 shadow-2xl space-y-3 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-slate-900 dark:text-white">Post Campus / Club Event</h3>
              <button type="button" onClick={() => setCreateEventOpen(false)} className="text-slate-400 hover:text-slate-600">
                <X size={18} />
              </button>
            </div>
            <form onSubmit={handleCreateHomeEvent} className="space-y-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">Event Title *</label>
                <input
                  type="text"
                  required
                  value={evtForm.title}
                  onChange={(e) => setEvtForm({ ...evtForm, title: e.target.value })}
                  placeholder="e.g. AI Hackathon 2026"
                  className="w-full px-3 py-2 text-xs rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700"
                />
              </div>

              {clubs.filter((g) => g.myRole === 'admin').length > 0 && (
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Organizing Club / Group (Optional)
                  </label>
                  <select
                    value={evtForm.groupId}
                    onChange={(e) => setEvtForm({ ...evtForm, groupId: e.target.value })}
                    className="w-full px-3 py-2 text-xs rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700"
                  >
                    <option value="">Independent Student Organizer</option>
                    {clubs.filter((g) => g.myRole === 'admin').map((g) => (
                      <option key={g._id} value={g._id}>
                        {g.name}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">Date</label>
                  <input
                    type="text"
                    value={evtForm.date}
                    onChange={(e) => setEvtForm({ ...evtForm, date: e.target.value })}
                    placeholder="e.g. Dec 20, 2026"
                    className="w-full px-3 py-2 text-xs rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">Location</label>
                  <input
                    type="text"
                    value={evtForm.location}
                    onChange={(e) => setEvtForm({ ...evtForm, location: e.target.value })}
                    placeholder="e.g. Main Auditorium"
                    className="w-full px-3 py-2 text-xs rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Application / Google Form Link (Optional)
                </label>
                <input
                  type="url"
                  value={evtForm.linkUrl}
                  onChange={(e) => setEvtForm({ ...evtForm, linkUrl: e.target.value })}
                  placeholder="https://forms.gle/..."
                  className="w-full px-3 py-2 text-xs rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Event Poster Image (Optional)
                </label>
                <input
                  type="file"
                  accept="image/*"
                  onChange={(e) => {
                    const f = e.target.files?.[0] || null;
                    setEvtPosterFile(f);
                    setEvtPosterPreview(f ? URL.createObjectURL(f) : null);
                  }}
                  className="w-full text-xs text-slate-500 file:mr-2.5 file:py-1.5 file:px-3 file:rounded-xl file:border-0 file:text-xs file:font-semibold file:bg-rose-50 file:text-rose-700 dark:file:bg-rose-950/50 dark:file:text-rose-300"
                />
                {evtPosterPreview && (
                  <img
                    src={evtPosterPreview}
                    alt="Poster preview"
                    className="mt-2 h-28 w-full object-cover rounded-xl border border-slate-200 dark:border-slate-700"
                  />
                )}
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">Description</label>
                <textarea
                  rows={3}
                  value={evtForm.description}
                  onChange={(e) => setEvtForm({ ...evtForm, description: e.target.value })}
                  placeholder="Event details, schedule, and eligibility..."
                  className="w-full px-3 py-2 text-xs rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700"
                />
              </div>

              <button
                type="submit"
                disabled={submittingEvt}
                className="w-full py-2.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold disabled:opacity-50"
              >
                {submittingEvt ? 'Publishing...' : 'Publish Event'}
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Event Details Modal */}
      {selectedEventDetail && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-xs"
          onClick={() => setSelectedEventDetail(null)}
        >
          <div
            className="w-full max-w-lg bg-white dark:bg-slate-900 rounded-3xl overflow-hidden shadow-2xl border border-slate-200 dark:border-slate-800"
            onClick={(e) => e.stopPropagation()}
          >
            {selectedEventDetail.imageUrl && (
              <img
                src={resolveAssetUrl(selectedEventDetail.imageUrl)}
                alt={selectedEventDetail.title}
                className="w-full h-48 object-cover"
              />
            )}
            <div className="p-5 space-y-3">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <span className="text-[10px] font-bold uppercase text-purple-600 dark:text-purple-400">
                    {selectedEventDetail.organizerType === 'club'
                      ? `Club: ${selectedEventDetail.organizerName || selectedEventDetail.groupName}`
                      : `Organizer: ${selectedEventDetail.organizerName || selectedEventDetail.creatorName || 'Campus Student'}`}
                  </span>
                  <h3 className="text-base font-bold text-slate-900 dark:text-white mt-0.5">
                    {selectedEventDetail.title}
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedEventDetail(null)}
                  className="text-slate-400 hover:text-slate-600"
                >
                  <X size={18} />
                </button>
              </div>
              <p className="text-xs text-slate-600 dark:text-slate-300 whitespace-pre-line">
                {selectedEventDetail.description || 'Campus event.'}
              </p>
              <div className="text-[11px] text-slate-500 flex items-center gap-3">
                <span>📅 {selectedEventDetail.date || 'Upcoming'}</span>
                <span>📍 {selectedEventDetail.venue || selectedEventDetail.location || 'Campus'}</span>
              </div>
              <div className="flex items-center gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => handleEventRsvp(selectedEventDetail._id, 'going')}
                  className={`flex-1 py-2 rounded-xl text-xs font-bold ${
                    selectedEventDetail.userRsvp === 'going' ? 'bg-emerald-600 text-white' : 'bg-rose-600 text-white'
                  }`}
                >
                  {selectedEventDetail.userRsvp === 'going' ? '✓ Registered' : 'Register for Event'}
                </button>
                {selectedEventDetail.linkUrl && /^https?:\/\//i.test(selectedEventDetail.linkUrl) && (
                  <button
                    type="button"
                    onClick={() => handleEventRsvp(selectedEventDetail._id, 'going', selectedEventDetail.linkUrl)}
                    className="px-4 py-2 rounded-xl bg-indigo-600 text-white text-xs font-bold flex items-center gap-1"
                  >
                    <span>Open Form</span>
                    <ExternalLink size={12} />
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
