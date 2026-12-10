import React, { useState, useEffect, useRef } from 'react';
import {
  Sparkles,
  ShieldCheck,
  Send,
  AlertCircle,
  Lock,
  Flame,
  ChevronUp,
  ChevronDown,
  Camera,
  BarChart2,
  X,
  Plus,
  Flag,
  MessageCircle,
  Clock,
  Ban
} from 'lucide-react';
import api, { resolveAssetUrl } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { ConfessionsSkeleton } from '../components/SkeletonCards';
import { getTabCache, setTabCache } from '../utils/tabCache';

export default function ConfessionsPage() {
  const { isVerified, isAuthenticated } = useAuth();
  const initialConfCache = isAuthenticated ? getTabCache('confessions_recent') : null;

  const [confessions, setConfessions] = useState(() => initialConfCache?.confessions || []);
  const [myAnonId, setMyAnonId] = useState(() => initialConfCache?.myAnonId || '');
  const [mySubmissions, setMySubmissions] = useState(() => initialConfCache?.mySubmissions || []);
  const [suspension, setSuspension] = useState(() => initialConfCache?.suspension || null);
  const [loading, setLoading] = useState(() => !initialConfCache);
  const [filter, setFilter] = useState('recent'); // 'recent', 'top', 'popular'
  const [content, setContent] = useState('');
  const [imageFile, setImageFile] = useState(null);
  const [imagePreview, setImagePreview] = useState(null);

  // Poll Creator State
  const [showPollCreator, setShowPollCreator] = useState(false);
  const [pollQuestion, setPollQuestion] = useState('');
  const [pollOptions, setPollOptions] = useState(['', '']);

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  // Comments State
  const [expandedCommentsId, setExpandedCommentsId] = useState(null);
  const [commentInputs, setCommentInputs] = useState({});
  const [commentSubmittingId, setCommentSubmittingId] = useState(null);

  // Report Modal State
  const [reportTarget, setReportTarget] = useState(null); // { confessionId, commentId, label }
  const [reportReason, setReportReason] = useState('');
  const [reportSubmitting, setReportSubmitting] = useState(false);

  // Lightbox Modal
  const [lightboxImage, setLightboxImage] = useState(null);

  const fileInputRef = useRef(null);

  const loadConfessions = async () => {
    const cacheKey = `confessions_${filter}`;
    if (isAuthenticated) {
      const cached = getTabCache(cacheKey);
      if (cached) {
        setConfessions(cached.confessions || []);
        if (cached.myAnonId) setMyAnonId(cached.myAnonId);
        setMySubmissions(cached.mySubmissions || []);
        setSuspension(cached.suspension || null);
        setLoading(false);
      }
    }
    try {
      const res = await api.get(`/confessions?filter=${filter}`);
      const nextConfessions = res.data.confessions || [];
      setConfessions(nextConfessions);
      if (res.data.myAnonId) setMyAnonId(res.data.myAnonId);
      setMySubmissions(res.data.mySubmissions || []);
      setSuspension(res.data.suspension || null);
      if (isAuthenticated) {
        setTabCache(cacheKey, {
          confessions: nextConfessions,
          myAnonId: res.data.myAnonId || '',
          mySubmissions: res.data.mySubmissions || [],
          suspension: res.data.suspension || null
        });
      }
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadConfessions();
  }, [filter]);

  // Handle Image Selection
  const handleImageChange = (e) => {
    const file = e.target.files[0];
    if (file) {
      setImageFile(file);
      setImagePreview(URL.createObjectURL(file));
    }
  };

  const removeImage = () => {
    setImageFile(null);
    setImagePreview(null);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  // Poll Option Handlers
  const handleAddPollOption = () => {
    if (pollOptions.length < 4) {
      setPollOptions([...pollOptions, '']);
    }
  };

  const handleRemovePollOption = (idx) => {
    if (pollOptions.length > 2) {
      setPollOptions(pollOptions.filter((_, i) => i !== idx));
    }
  };

  const handlePollOptionChange = (idx, val) => {
    const updated = [...pollOptions];
    updated[idx] = val;
    setPollOptions(updated);
  };

  // Submit Confession
  const handlePostConfession = async (e) => {
    e.preventDefault();

    if (!content.trim() && !imageFile && !showPollCreator) {
      setError('Please write a message, attach an image, or create a poll.');
      return;
    }

    if (!isVerified) {
      setError('You must be a verified Atria student to post in Anonymous Campus Chat.');
      return;
    }

    if (suspension?.suspended) {
      setError(suspension.reason || 'Your anonymous posting privileges are currently suspended.');
      return;
    }

    let pollPayload = null;
    if (showPollCreator) {
      if (!pollQuestion.trim()) {
        setError('Please enter a poll question.');
        return;
      }
      const validOptions = pollOptions.filter(o => o.trim().length > 0);
      if (validOptions.length < 2) {
        setError('Please provide at least 2 poll options.');
        return;
      }
      pollPayload = {
        question: pollQuestion.trim(),
        options: validOptions
      };
    }

    setSubmitting(true);
    setError('');
    setSuccess('');

    try {
      const data = new FormData();
      if (content.trim()) data.append('content', content.trim());
      if (imageFile) data.append('image', imageFile);
      if (pollPayload) data.append('poll', JSON.stringify(pollPayload));

      const res = await api.post('/confessions', data, {
        headers: { 'Content-Type': 'multipart/form-data' }
      });

      setContent('');
      removeImage();
      setShowPollCreator(false);
      setPollQuestion('');
      setPollOptions(['', '']);

      if (res.status === 202 || res.data.moderationStatus === 'PENDING_REVIEW') {
        setSuccess(
          res.data.message ||
            'Submitted for safety review. Your post stays hidden until approved by an administrator.'
        );
      } else {
        setSuccess(res.data.message || 'Confession published under your persistent anonymous ID.');
      }

      loadConfessions();
      setTimeout(() => setSuccess(''), 6000);
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to submit confession.');
    } finally {
      setSubmitting(false);
    }
  };

  // Add Comment Handler
  const handleAddComment = async (confessionId) => {
    const text = (commentInputs[confessionId] || '').trim();
    if (!text) return;
    setCommentSubmittingId(confessionId);
    setError('');
    setSuccess('');
    try {
      const res = await api.post(`/confessions/${confessionId}/comments`, { content: text });
      setCommentInputs((prev) => ({ ...prev, [confessionId]: '' }));
      if (res.status === 202 || res.data.moderationStatus === 'PENDING_REVIEW') {
        setSuccess(res.data.message || 'Comment held for admin safety review before appearing publicly.');
      } else if (res.data.comment) {
        setConfessions((prev) =>
          prev.map((c) =>
            c._id === confessionId
              ? {
                  ...c,
                  comments: [...(c.comments || []), res.data.comment],
                  commentCount: (c.commentCount ?? c.comments?.length ?? 0) + 1
                }
              : c
          )
        );
      }
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to post comment.');
    } finally {
      setCommentSubmittingId(null);
    }
  };

  // Student Report Handler (Quarantines immediately on backend)
  const handleSubmitReport = async (e) => {
    e.preventDefault();
    if (!reportTarget) return;
    const trimmed = reportReason.trim();
    if (trimmed.length < 4) return;
    setReportSubmitting(true);
    try {
      const res = await api.post(`/confessions/${reportTarget.confessionId}/report`, {
        reason: trimmed,
        ...(reportTarget.commentId ? { commentId: reportTarget.commentId } : {})
      });
      if (reportTarget.commentId) {
        setConfessions((prev) =>
          prev.map((c) =>
            c._id === reportTarget.confessionId
              ? {
                  ...c,
                  comments: (c.comments || []).filter((cm) => cm.id !== reportTarget.commentId),
                  commentCount: Math.max(0, (c.commentCount ?? c.comments?.length ?? 1) - 1)
                }
              : c
          )
        );
      } else {
        setConfessions((prev) => prev.filter((c) => c._id !== reportTarget.confessionId));
      }
      setReportTarget(null);
      setReportReason('');
      setSuccess(res.data?.message || 'Reported and quarantined for administrator review.');
      setTimeout(() => setSuccess(''), 6000);
    } catch (err) {
      setError(err.response?.data?.message || 'Could not submit report.');
      setReportTarget(null);
    } finally {
      setReportSubmitting(false);
    }
  };

  // Upvote / Downvote Handler
  const handleVote = async (confessionId, direction) => {
    try {
      const res = await api.post(`/confessions/${confessionId}/vote`, { direction });
      setConfessions(prev =>
        prev.map(c => (c._id === confessionId ? { ...c, score: res.data.score, upvotes: res.data.upvotes, downvotes: res.data.downvotes, userVote: res.data.userVote } : c))
      );
    } catch (err) {
      console.error(err);
    }
  };

  // Vote on a Poll
  const handlePollVote = async (confessionId, optionId) => {
    try {
      const res = await api.post(`/confessions/${confessionId}/poll/vote`, { optionId });
      setConfessions(prev =>
        prev.map(c => (c._id === confessionId ? { ...c, poll: res.data.poll } : c))
      );
    } catch (err) {
      console.error(err);
    }
  };

  // Reaction Handler (1 toggleable/switchable reaction per user)
  const handleReact = async (confessionId, emoji) => {
    try {
      const res = await api.post(`/confessions/${confessionId}/react`, { emoji });
      setConfessions(prev =>
        prev.map(c =>
          c._id === confessionId
            ? { ...c, reactions: res.data.reactions, userReaction: res.data.userReaction }
            : c
        )
      );
    } catch (err) {
      console.error(err);
    }
  };

  return (
    <div className="space-y-6 max-w-4xl mx-auto">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-black text-slate-900 dark:text-white tracking-tight flex items-center gap-2">
            <Sparkles size={24} className="text-pink-500" />
            Campus Confessions & Polls
          </h1>
          <p className="text-xs text-slate-400 font-medium mt-0.5">
            Safe, verified, and 100% anonymous college community discussions & polls
          </p>
        </div>

        {/* Filter Pills */}
        <div className="flex items-center gap-1.5 bg-white dark:bg-slate-900 p-1 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm">
          <button
            onClick={() => setFilter('recent')}
            className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition-all ${
              filter === 'recent'
                ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-900 shadow-sm'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            Recent
          </button>
          <button
            onClick={() => setFilter('top')}
            className={`px-3 py-1.5 rounded-xl text-xs font-semibold flex items-center gap-1 transition-all ${
              filter === 'top'
                ? 'bg-indigo-600 text-white shadow-sm'
                : 'text-slate-600 dark:text-slate-400 hover:text-indigo-600'
            }`}
          >
            <ChevronUp size={14} />
            <span>Top Voted</span>
          </button>
          <button
            onClick={() => setFilter('popular')}
            className={`px-3 py-1.5 rounded-xl text-xs font-semibold flex items-center gap-1 transition-all ${
              filter === 'popular'
                ? 'bg-rose-500 text-white shadow-sm'
                : 'text-slate-600 dark:text-slate-400 hover:text-rose-500'
            }`}
          >
            <Flame size={13} />
            <span>Popular</span>
          </button>
        </div>
      </div>

      {/* Pseudonymous Identity & Safety Notice */}
      <div className="p-4 rounded-3xl bg-gradient-to-r from-pink-500/10 via-purple-500/10 to-indigo-500/10 border border-pink-200 dark:border-pink-900/40 flex items-start gap-3">
        <Lock size={18} className="text-pink-600 dark:text-pink-400 flex-shrink-0 mt-0.5" />
        <div className="text-xs text-slate-700 dark:text-slate-300 space-y-1.5 flex-1 min-w-0">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <strong className="text-slate-900 dark:text-white">
              Pseudonymous Identity & Safety Moderation
            </strong>
            {myAnonId && (
              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-white/80 dark:bg-slate-900/80 border border-pink-200 dark:border-pink-800/60 text-[11px] font-mono font-bold text-pink-600 dark:text-pink-400">
                Your Persistent ID: {myAnonId}
              </span>
            )}
          </div>
          <p className="text-[11px] text-slate-600 dark:text-slate-400 leading-relaxed">
            Other students only see your persistent pseudonymous ID (never your name, academic year, section, or department). All posts, comments, polls, and images undergo automated safety moderation, and an encrypted accountability token (decryptable only offline by campus administrators for serious safety violations or reports) is attached to each submission.
          </p>
        </div>
      </div>

      {/* Suspension Notice */}
      {suspension?.suspended && (
        <div className="p-4 rounded-2xl bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-800/60 flex items-start gap-2.5 text-xs text-rose-700 dark:text-rose-300">
          <Ban size={16} className="flex-shrink-0 mt-0.5" />
          <div>
            <p className="font-bold">Anonymous posting & commenting suspended</p>
            <p className="text-[11px] mt-0.5">
              {suspension.reason || 'Restricted due to moderation policy violation.'}
              {suspension.suspendedUntil
                ? ` · Until ${new Date(suspension.suspendedUntil).toLocaleDateString('en-IN')}`
                : ''}
            </p>
          </div>
        </div>
      )}

      {/* Post Confession Box */}
      <div className="p-5 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 shadow-sm">
        <form onSubmit={handlePostConfession} className="space-y-3.5">
          <textarea
            rows={3}
            maxLength={600}
            value={content}
            onChange={(e) => setContent(e.target.value)}
            placeholder="Share an anonymous thought, campus confession, poll, or photo..."
            className="w-full p-3.5 text-xs rounded-2xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-pink-500/20 focus:border-pink-500"
          />

          {/* Attached Image Preview */}
          {imagePreview && (
            <div className="relative inline-block rounded-2xl overflow-hidden border border-slate-200 dark:border-slate-700">
              <img
                src={imagePreview}
                alt="Selected upload"
                className="h-32 object-cover rounded-2xl"
              />
              <button
                type="button"
                onClick={removeImage}
                className="absolute top-2 right-2 p-1 rounded-full bg-slate-900/70 text-white hover:bg-rose-600 transition-colors"
                title="Remove image"
              >
                <X size={14} />
              </button>
            </div>
          )}

          {/* Poll Builder Section */}
          {showPollCreator && (
            <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
                  <BarChart2 size={14} className="text-indigo-500" /> Anonymous Poll Builder
                </span>
                <button
                  type="button"
                  onClick={() => setShowPollCreator(false)}
                  className="text-slate-400 hover:text-slate-600 text-xs"
                >
                  <X size={15} />
                </button>
              </div>

              <div>
                <input
                  type="text"
                  value={pollQuestion}
                  onChange={(e) => setPollQuestion(e.target.value)}
                  placeholder="Poll Question (e.g. Which lab is toughest in Sem 5?)"
                  className="w-full px-3 py-2 text-xs rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100"
                />
              </div>

              <div className="space-y-2">
                {pollOptions.map((opt, idx) => (
                  <div key={idx} className="flex items-center gap-2">
                    <span className="text-[11px] font-mono text-slate-400 w-5 text-right">{idx + 1}.</span>
                    <input
                      type="text"
                      value={opt}
                      onChange={(e) => handlePollOptionChange(idx, e.target.value)}
                      placeholder={`Option ${idx + 1}`}
                      className="flex-1 px-3 py-1.5 text-xs rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100"
                    />
                    {pollOptions.length > 2 && (
                      <button
                        type="button"
                        onClick={() => handleRemovePollOption(idx)}
                        className="text-slate-400 hover:text-rose-500 p-1"
                      >
                        <X size={13} />
                      </button>
                    )}
                  </div>
                ))}
              </div>

              {pollOptions.length < 4 && (
                <button
                  type="button"
                  onClick={handleAddPollOption}
                  className="text-xs text-indigo-600 dark:text-indigo-400 font-semibold hover:underline flex items-center gap-1"
                >
                  <Plus size={13} />
                  <span>Add another option (up to 4)</span>
                </button>
              )}
            </div>
          )}

          {error && (
            <p className="text-xs text-rose-500 font-semibold flex items-center gap-1">
              <AlertCircle size={13} /> {error}
            </p>
          )}

          {success && (
            <p className="text-xs text-emerald-600 font-semibold flex items-center gap-1">
              <ShieldCheck size={13} /> {success}
            </p>
          )}

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1">
            <div className="flex items-center gap-2">
              {/* Image upload button */}
              <input
                type="file"
                ref={fileInputRef}
                accept="image/*"
                onChange={handleImageChange}
                className="hidden"
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className={`px-3 py-1.5 rounded-xl border text-xs font-semibold flex items-center gap-1.5 transition-colors ${
                  imageFile
                    ? 'bg-pink-50 border-pink-300 text-pink-700 dark:bg-pink-950/40 dark:border-pink-800 dark:text-pink-300'
                    : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
                }`}
                title="Attach Photo / Image"
              >
                <Camera size={14} />
                <span>{imageFile ? 'Photo Attached' : 'Add Photo'}</span>
              </button>

              {/* Poll button */}
              <button
                type="button"
                onClick={() => setShowPollCreator(!showPollCreator)}
                className={`px-3 py-1.5 rounded-xl border text-xs font-semibold flex items-center gap-1.5 transition-colors ${
                  showPollCreator
                    ? 'bg-indigo-50 border-indigo-300 text-indigo-700 dark:bg-indigo-950/40 dark:border-indigo-800 dark:text-indigo-300'
                    : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
                }`}
              >
                <BarChart2 size={14} />
                <span>Create Poll</span>
              </button>
            </div>

            <div className="flex items-center justify-between sm:justify-end gap-3">
              <span className="text-[11px] text-slate-400 font-mono">
                {content.length} / 600
              </span>
              <button
                type="submit"
                disabled={submitting || suspension?.suspended || (!content.trim() && !imageFile && !showPollCreator)}
                className="px-4 py-2 rounded-xl bg-pink-600 hover:bg-pink-700 text-white font-semibold text-xs shadow-sm shadow-pink-500/20 transition-all flex items-center gap-1.5 disabled:opacity-40"
              >
                <Send size={13} />
                <span>{submitting ? 'Posting Anonymously...' : 'Post Confession'}</span>
              </button>
            </div>
          </div>
        </form>
      </div>

      {/* Author's Held / Flagged / Rejected Submissions Tracker */}
      {mySubmissions.length > 0 && (
        <div className="p-4 rounded-3xl bg-amber-50/70 dark:bg-amber-950/20 border border-amber-200/80 dark:border-amber-900/50 space-y-2.5">
          <div className="flex items-center gap-2 text-xs font-bold text-amber-800 dark:text-amber-300">
            <Clock size={14} />
            <span>Your Submissions Under Review / Not Published ({mySubmissions.length})</span>
          </div>
          <div className="space-y-2">
            {mySubmissions.map((sub) => (
              <div
                key={sub._id}
                className="p-3 rounded-2xl bg-white/80 dark:bg-slate-900/80 border border-amber-200/60 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
              >
                <div className="min-w-0 space-y-0.5">
                  <p className="text-slate-800 dark:text-slate-200 font-medium truncate">
                    {sub.content || (sub.poll?.question ? `Poll: ${sub.poll.question}` : 'Image attachment')}
                  </p>
                  {sub.moderationReason && (
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      Note: {sub.moderationReason}
                    </p>
                  )}
                </div>
                <span
                  className={`self-start sm:self-center flex-shrink-0 px-2.5 py-0.5 rounded-full text-[10px] font-bold ${
                    sub.moderationStatus === 'REJECTED' || sub.moderationStatus === 'REMOVED'
                      ? 'bg-rose-100 text-rose-700 dark:bg-rose-950/50 dark:text-rose-300'
                      : 'bg-amber-100 text-amber-800 dark:bg-amber-950/50 dark:text-amber-300'
                  }`}
                >
                  {sub.moderationStatus.replace('_', ' ')}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Confessions Stream */}
      {loading ? (
        <ConfessionsSkeleton count={3} />
      ) : confessions.length === 0 ? (
        <div className="text-center py-12 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-xs text-slate-400">
          No confessions posted yet. Be the first to post anonymously!
        </div>
      ) : (
        <div className="space-y-4">
          {confessions.map((c) => {
            const pollTotalVotes = c.poll?.totalVotes || 0;

            return (
              <div
                key={c._id}
                className="p-4 md:p-5 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 shadow-sm transition-colors space-y-3"
              >
                {/* Main Confession Content (100% Full Width) */}
                <div className="space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-mono font-bold text-pink-600 dark:text-pink-400 bg-pink-50 dark:bg-pink-950/40 px-2.5 py-0.5 rounded-full">
                      {c.anonId || c.tag}
                    </span>
                    <div className="flex items-center gap-2">
                      <span className="text-[11px] text-slate-400">
                        {new Date(c.createdAt).toLocaleDateString('en-IN', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })}
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          setReportTarget({
                            confessionId: c._id,
                            commentId: null,
                            label: c.imageUrl ? 'Report confession or photo' : 'Report confession'
                          });
                          setReportReason('');
                        }}
                        className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/30 transition-colors"
                        title="Report inappropriate content"
                      >
                        <Flag size={13} />
                      </button>
                    </div>
                  </div>

                  {c.content && (
                    <p className="text-xs leading-relaxed text-slate-800 dark:text-slate-100 whitespace-pre-line font-medium">
                      {c.content}
                    </p>
                  )}

                  {/* Uploaded Photo Attachment */}
                  {c.imageUrl && (
                    <div
                      className="rounded-2xl overflow-hidden border border-slate-200 dark:border-slate-700 cursor-pointer max-w-md"
                      onClick={() => setLightboxImage(c.imageUrl)}
                    >
                      <img
                        src={resolveAssetUrl(c.imageUrl)}
                        alt="Confession attachment"
                        className="max-h-72 w-full object-cover hover:opacity-95 transition-opacity"
                      />
                    </div>
                  )}

                  {/* Interactive Poll Display */}
                  {c.poll && (
                    <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 space-y-2.5">
                      <div className="flex items-center justify-between">
                        <h4 className="text-xs font-bold text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
                          <BarChart2 size={13} className="text-indigo-500" />
                          {c.poll.question}
                        </h4>
                        <span className="text-[10px] text-slate-400 font-medium">
                          {pollTotalVotes} {pollTotalVotes === 1 ? 'vote' : 'votes'}
                        </span>
                      </div>

                      <div className="space-y-2">
                        {c.poll.options?.map((opt) => {
                          const pct = pollTotalVotes > 0 ? Math.round(((opt.votes || 0) / pollTotalVotes) * 100) : 0;
                          return (
                            <button
                              key={opt.id}
                              onClick={() => handlePollVote(c._id, opt.id)}
                              className="w-full text-left relative overflow-hidden rounded-xl border border-slate-200 dark:border-slate-700 p-2.5 bg-white dark:bg-slate-900 hover:border-indigo-400 transition-colors group"
                            >
                              {/* Background vote progress bar */}
                              <div
                                className="absolute left-0 top-0 bottom-0 bg-indigo-50 dark:bg-indigo-950/60 transition-all duration-500"
                                style={{ width: `${pct}%` }}
                              />
                              <div className="relative flex items-center justify-between text-xs font-medium text-slate-800 dark:text-slate-200">
                                <span>{opt.text}</span>
                                <span className="font-mono text-[11px] text-slate-500 group-hover:text-indigo-600 font-bold">
                                  {pct}% ({opt.votes || 0})
                                </span>
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {/* Emoji Reaction Bar + Vote + Comments Toggle */}
                  <div className="pt-2 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2 flex-wrap">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <div className="inline-flex items-center rounded-xl border border-slate-200/70 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 overflow-hidden mr-1">
                        <button
                          type="button"
                          onClick={() => handleVote(c._id, 'up')}
                          className={`p-1.5 transition-colors ${
                            c.userVote === 'up'
                              ? 'text-indigo-600 bg-indigo-50 dark:bg-indigo-950/50'
                              : 'text-slate-500 hover:text-indigo-600'
                          }`}
                          title="Upvote"
                        >
                          <ChevronUp size={13} />
                        </button>
                        <span className="px-1.5 text-[11px] font-bold text-slate-700 dark:text-slate-300 font-mono">
                          {c.score ?? 0}
                        </span>
                        <button
                          type="button"
                          onClick={() => handleVote(c._id, 'down')}
                          className={`p-1.5 transition-colors ${
                            c.userVote === 'down'
                              ? 'text-rose-600 bg-rose-50 dark:bg-rose-950/50'
                              : 'text-slate-500 hover:text-rose-600'
                          }`}
                          title="Downvote"
                        >
                          <ChevronDown size={13} />
                        </button>
                      </div>

                      {[
                        { emoji: '❤️', label: 'Love' },
                        { emoji: '😂', label: 'Haha' },
                        { emoji: '💀', label: 'Dead' },
                        { emoji: '🫂', label: 'Hugs' },
                        { emoji: '🎯', label: 'Accurate' }
                      ].map((r) => {
                        const count = c.reactions?.[r.emoji] || 0;
                        const isActive = c.userReaction === r.emoji;
                        return (
                          <button
                            key={r.emoji}
                            onClick={() => handleReact(c._id, r.emoji)}
                            className={`px-2.5 py-1 rounded-xl border text-xs flex items-center gap-1.5 transition-colors ${
                              isActive
                                ? 'bg-pink-50 dark:bg-pink-950/40 border-pink-300 dark:border-pink-700 text-pink-700 dark:text-pink-300 shadow-xs'
                                : 'bg-slate-50 dark:bg-slate-800 hover:bg-pink-50 dark:hover:bg-pink-950/30 border-slate-200/60 dark:border-slate-700'
                            }`}
                            title={`${r.label}${isActive ? ' (Your reaction · click to remove)' : ' (1 reaction per post)'}`}
                          >
                            <span>{r.emoji}</span>
                            <span className={`text-[11px] font-bold ${isActive ? 'text-pink-700 dark:text-pink-300' : 'text-slate-600 dark:text-slate-300'}`}>
                              {count}
                            </span>
                          </button>
                        );
                      })}
                    </div>

                    <button
                      type="button"
                      onClick={() => setExpandedCommentsId(expandedCommentsId === c._id ? null : c._id)}
                      className="px-2.5 py-1 rounded-xl border border-slate-200/70 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-xs font-semibold text-slate-600 dark:text-slate-300 flex items-center gap-1.5 transition-colors"
                    >
                      <MessageCircle size={13} />
                      <span>{c.commentCount ?? c.comments?.length ?? 0}</span>
                      <span>Comments</span>
                    </button>
                  </div>

                  {/* Collapsible Comments Thread */}
                  {expandedCommentsId === c._id && (
                    <div className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-2.5">
                      {(c.comments || []).length === 0 ? (
                        <p className="text-[11px] text-slate-400">No comments yet. Reply with your persistent anonymous ID.</p>
                      ) : (
                        <div className="space-y-2">
                          {(c.comments || []).map((cm) => (
                            <div
                              key={cm.id}
                              className="p-2.5 rounded-2xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200/60 dark:border-slate-700/70 flex items-start justify-between gap-2"
                            >
                              <div className="min-w-0 space-y-0.5">
                                <div className="flex items-center gap-2">
                                  <span className="text-[10px] font-mono font-bold text-pink-600 dark:text-pink-400">
                                    {cm.anonId}
                                  </span>
                                  <span className="text-[10px] text-slate-400">
                                    {new Date(cm.createdAt).toLocaleDateString('en-IN', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })}
                                  </span>
                                </div>
                                <p className="text-xs text-slate-700 dark:text-slate-200 break-words">
                                  {cm.content}
                                </p>
                              </div>
                              <button
                                type="button"
                                onClick={() => {
                                  setReportTarget({
                                    confessionId: c._id,
                                    commentId: cm.id,
                                    label: `Report comment by ${cm.anonId}`
                                  });
                                  setReportReason('');
                                }}
                                className="p-1 rounded-lg text-slate-400 hover:text-rose-600 flex-shrink-0"
                                title="Report comment"
                              >
                                <Flag size={12} />
                              </button>
                            </div>
                          ))}
                        </div>
                      )}

                      {!suspension?.suspended && (
                        <div className="flex items-center gap-2">
                          <input
                            type="text"
                            maxLength={400}
                            value={commentInputs[c._id] || ''}
                            onChange={(e) => setCommentInputs((prev) => ({ ...prev, [c._id]: e.target.value }))}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') {
                                e.preventDefault();
                                handleAddComment(c._id);
                              }
                            }}
                            placeholder="Write an anonymous comment..."
                            className="flex-1 px-3 py-2 text-xs rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 focus:outline-none focus:border-pink-500"
                          />
                          <button
                            type="button"
                            disabled={commentSubmittingId === c._id || !(commentInputs[c._id] || '').trim()}
                            onClick={() => handleAddComment(c._id)}
                            className="px-3 py-2 rounded-xl bg-pink-600 hover:bg-pink-700 text-white text-xs font-semibold disabled:opacity-40 transition-colors flex items-center gap-1"
                          >
                            <Send size={12} />
                            <span>Reply</span>
                          </button>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Report Modal */}
      {reportTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 shadow-2xl space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-white">
                <Flag size={16} className="text-rose-500" />
                <span>{reportTarget.label}</span>
              </div>
              <button
                type="button"
                onClick={() => setReportTarget(null)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-600"
              >
                <X size={16} />
              </button>
            </div>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
              Reporting immediately hides this item from public view and places it under administrator review.
            </p>
            <form onSubmit={handleSubmitReport} className="space-y-3">
              <textarea
                rows={3}
                required
                minLength={4}
                maxLength={300}
                value={reportReason}
                onChange={(e) => setReportReason(e.target.value)}
                placeholder="Reason for reporting (e.g. harassment, doxxing, vulgarity, inappropriate photo, hate speech)..."
                className="w-full p-3 text-xs rounded-2xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 focus:outline-none focus:border-rose-500"
              />
              <div className="flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setReportTarget(null)}
                  className="px-3.5 py-2 rounded-xl text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={reportSubmitting || reportReason.trim().length < 4}
                  className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold disabled:opacity-40"
                >
                  {reportSubmitting ? 'Quarantining...' : 'Report & Hide'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Lightbox Modal */}
      {lightboxImage && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/85 backdrop-blur-sm cursor-pointer"
          onClick={() => setLightboxImage(null)}
        >
          <div className="relative max-w-4xl max-h-[90vh]">
            <img
              src={resolveAssetUrl(lightboxImage)}
              alt="Preview"
              className="max-h-[85vh] max-w-full rounded-2xl object-contain shadow-2xl"
            />
            <button
              onClick={() => setLightboxImage(null)}
              className="absolute -top-3 -right-3 w-8 h-8 rounded-full bg-slate-800 text-white flex items-center justify-center hover:bg-slate-700"
            >
              ×
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
