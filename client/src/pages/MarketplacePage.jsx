import React, { useState, useEffect, useRef } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  ShoppingBag,
  Tag,
  Search,
  Plus,
  MessageSquare,
  Lock,
  Sparkles,
  Zap,
  Star,
  Clock,
  ShieldCheck,
  Send,
  X,
  FileCode,
  Layers,
  Paperclip,
  CheckCircle2,
  DollarSign,
  AlertCircle,
  HelpCircle,
  Eye,
  Filter,
  Share2
} from 'lucide-react';
import api, { resolveAssetUrl } from '../services/api';
import { useAuth } from '../context/AuthContext';
import ShareSheetModal from '../components/ShareSheetModal';
import { MarketplaceSkeleton } from '../components/SkeletonCards';
import { getTabCache, setTabCache } from '../utils/tabCache';

export default function MarketplacePage() {
  const { user, isAuthenticated, requireAuthForAction } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  const selectedListingId = searchParams.get('listing');

  const initialMarketplaceCache = isAuthenticated ? getTabCache('marketplace_all__recent') : null;

  const [listings, setListings] = useState(() => initialMarketplaceCache?.listings || []);
  const [selectedListingModal, setSelectedListingModal] = useState(null);
  const [shareListingModal, setShareListingModal] = useState(null);
  const [loading, setLoading] = useState(() => !initialMarketplaceCache);
  const [selectedCategory, setSelectedCategory] = useState('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [sortBy, setSortBy] = useState('recent');

  // Create Listing Modal
  const [createModalOpen, setCreateModalOpen] = useState(false);
  const [newTitle, setNewTitle] = useState('');
  const [newCategory, setNewCategory] = useState('Projects');
  const [newPrice, setNewPrice] = useState('');
  const [newPriceType, setNewPriceType] = useState('fixed');
  const [newDelivery, setNewDelivery] = useState('⚡ Within 24-48 Hours');
  const [newDescription, setNewDescription] = useState('');
  const [newTags, setNewTags] = useState('');
  const [newAlias, setNewAlias] = useState('');
  const [newImage, setNewImage] = useState(null);
  const [submittingListing, setSubmittingListing] = useState(false);

  // Inquiries & Blind Chat State
  const [inboxOpen, setInboxOpen] = useState(false);
  const [conversations, setConversations] = useState([]);
  const [activeConvo, setActiveConvo] = useState(null);
  const [convoMessages, setConvoMessages] = useState([]);
  const [chatInput, setChatInput] = useState('');
  const [chatSending, setChatSending] = useState(false);
  const messagesEndRef = useRef(null);

  // Load Listings
  const loadListings = async () => {
    const cacheKey = `marketplace_${selectedCategory}_${searchQuery}_${sortBy}`;
    if (isAuthenticated) {
      const cached = getTabCache(cacheKey);
      if (cached?.listings) {
        setListings(cached.listings);
        setLoading(false);
      }
    }
    try {
      const res = await api.get(`/marketplace/listings?category=${selectedCategory}&search=${searchQuery}&sort=${sortBy}`);
      const nextListings = res.data.listings || [];
      setListings(nextListings);
      if (isAuthenticated) {
        setTabCache(cacheKey, { listings: nextListings });
      }
    } catch (err) {
      console.error('[Marketplace] Load error:', err);
    } finally {
      setLoading(false);
    }
  };

  // Load Active Inquiries / Conversations
  const loadConversations = async () => {
    try {
      const res = await api.get('/marketplace/conversations');
      setConversations(res.data.conversations || []);
    } catch (err) {
      console.error('[Marketplace] Convos error:', err);
    }
  };

  useEffect(() => {
    loadListings();
  }, [selectedCategory, searchQuery, sortBy, isAuthenticated]);

  useEffect(() => {
    if (isAuthenticated) {
      loadConversations();
    } else {
      setConversations([]);
    }
  }, [isAuthenticated]);

  useEffect(() => {
    if (!selectedListingId) {
      setSelectedListingModal(null);
      return;
    }
    const inList = listings.find((item) => item._id === selectedListingId);
    if (inList) {
      setSelectedListingModal(inList);
      return;
    }
    api.get(`/marketplace/listings/${selectedListingId}`)
      .then((res) => {
        if (res.data.listing) setSelectedListingModal(res.data.listing);
      })
      .catch(() => {});
  }, [selectedListingId, listings]);

  // Open / Start an Anonymous Inquiry with Seller
  const handleStartInquiry = async (listing) => {
    if (!requireAuthForAction('Sign in to message campus sellers anonymously.')) return;
    try {
      const res = await api.post(`/marketplace/listings/${listing._id}/inquire`, {
        initialMessage: `Hi! I am interested in your listing: "${listing.title}". Is it available?`
      });
      loadConversations();
      // Open active chat drawer
      openConversation(res.data.conversation._id);
    } catch (err) {
      alert(err.response?.data?.message || 'Failed to start inquiry.');
    }
  };

  // Open an existing conversation
  const openConversation = async (conversationId) => {
    try {
      const res = await api.get(`/marketplace/conversations/${conversationId}/messages`);
      setActiveConvo(res.data);
      setConvoMessages(res.data.messages || []);
      setInboxOpen(true);
    } catch (err) {
      alert(err.response?.data?.message || 'Failed to open conversation.');
    }
  };

  // Send message in blind relay chat
  const handleSendMessage = async (e) => {
    e.preventDefault();
    if (!chatInput.trim() || !activeConvo) return;

    setChatSending(true);
    try {
      const res = await api.post(`/marketplace/conversations/${activeConvo.conversationId}/messages`, {
        content: chatInput.trim()
      });
      setConvoMessages((prev) => [...prev, res.data.message]);
      setChatInput('');
      loadConversations();
    } catch (err) {
      alert('Failed to send message.');
    } finally {
      setChatSending(false);
    }
  };

  useEffect(() => {
    if (activeConvo) {
      messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [convoMessages, activeConvo]);

  // Handle Post Listing Submit
  const handleCreateListing = async (e) => {
    e.preventDefault();
    if (!newTitle.trim()) return;

    setSubmittingListing(true);
    try {
      const formData = new FormData();
      formData.append('title', newTitle.trim());
      formData.append('category', newCategory);
      formData.append('price', newPrice);
      formData.append('priceType', newPriceType);
      formData.append('deliveryTime', newDelivery);
      formData.append('description', newDescription.trim());
      formData.append('tags', newTags);
      if (newAlias.trim()) formData.append('sellerAlias', newAlias.trim());
      if (newImage) formData.append('image', newImage);

      await api.post('/marketplace/listings', formData, {
        headers: { 'Content-Type': 'multipart/form-data' }
      });

      setCreateModalOpen(false);
      setNewTitle('');
      setNewDescription('');
      setNewPrice('');
      setNewTags('');
      setNewImage(null);
      loadListings();
    } catch (err) {
      alert(err.response?.data?.message || 'Failed to publish gig.');
    } finally {
      setSubmittingListing(false);
    }
  };

  return (
    <div className="space-y-5 max-w-6xl mx-auto pb-12">
      {/* Sleek Minimal Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-black text-slate-900 dark:text-white tracking-tight flex items-center gap-2">
            <ShoppingBag size={22} className="text-blue-600" />
            Student Marketplace
          </h1>
          <p className="text-[11px] sm:text-xs text-slate-400 font-medium mt-0.5">
            Peer projects, handwritten records, kits & study material
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <button
            onClick={() => {
              if (!requireAuthForAction('Sign in to post an item or gig in the Campus Marketplace.')) return;
              setCreateModalOpen(true);
            }}
            className="px-3.5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs shadow-sm transition-all flex items-center gap-1.5"
          >
            <Plus size={14} />
            <span>Post Gig / Item</span>
          </button>

          <button
            onClick={() => {
              if (!requireAuthForAction('Sign in to view your anonymous seller inquiries.')) return;
              setInboxOpen(true);
            }}
            className="px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300 font-semibold text-xs transition-colors flex items-center gap-1.5"
          >
            <Lock size={13} className="text-emerald-500" />
            <span>Inquiries</span>
            {conversations.length > 0 && (
              <span className="px-1.5 py-0.2 rounded-full bg-blue-600 text-white text-[10px] font-mono font-bold">
                {conversations.length}
              </span>
            )}
          </button>
        </div>
      </div>

      {/* FILTER & SEARCH BAR */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3.5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 shadow-sm">
        {/* Category Pills */}
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1 sm:pb-0">
          {[
            { id: 'all', label: 'All Gigs & Items' },
            { id: 'Projects', label: '💻 Projects & Code' },
            { id: 'Records', label: '✍️ Records & Drafting' },
            { id: 'Hardware', label: '🔌 Hardware & Kits' },
            { id: 'Notes', label: '📚 Topper Notes' },
            { id: 'Gigs', label: '🛠️ Student Services' }
          ].map((cat) => (
            <button
              key={cat.id}
              onClick={() => setSelectedCategory(cat.id)}
              className={`px-3 py-1.5 rounded-xl text-xs font-semibold whitespace-nowrap transition-colors ${
                selectedCategory === cat.id
                  ? 'bg-blue-600 text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
            >
              {cat.label}
            </button>
          ))}
        </div>

        {/* Search Input */}
        <div className="relative min-w-[240px]">
          <Search size={14} className="absolute left-3 top-2.5 text-slate-400" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search projects, records, or kits..."
            className="w-full pl-9 pr-3 py-1.5 text-xs rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-200 focus:outline-none"
          />
        </div>
      </div>

      {/* MARKETPLACE LISTINGS GRID */}
      {loading ? (
        <MarketplaceSkeleton count={6} />
      ) : listings.length === 0 ? (
        <div className="text-center py-12 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-xs text-slate-400">
          No listings found in this category. Be the first to post a project, record service, or lab kit!
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {listings.map((item) => (
            <div
              key={item._id}
              className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 shadow-sm flex flex-col justify-between overflow-hidden hover:border-blue-400 dark:hover:border-blue-600 transition-all group"
            >
              <div
                onClick={() => setSearchParams({ listing: item._id })}
                className="cursor-pointer"
              >
                {/* Cover Image Banner */}
                {item.imageUrl ? (
                  <div className="relative h-44 w-full overflow-hidden bg-slate-800">
                    <img
                      src={resolveAssetUrl(item.imageUrl)}
                      alt={item.title}
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-slate-950/80 via-transparent to-black/20" />

                    {/* Price Pill */}
                    <div className="absolute top-3 right-3">
                      <span className="px-3 py-1 rounded-full text-xs font-black bg-blue-600 text-white shadow-md">
                        {item.price > 0 ? `₹${item.price}` : 'Free / Barter'}
                      </span>
                    </div>

                    <div className="absolute bottom-2.5 left-3">
                      <span className="px-2 py-0.5 rounded-full text-[9px] font-bold uppercase tracking-wider bg-black/60 backdrop-blur-sm text-blue-300 border border-white/10">
                        {item.category}
                      </span>
                    </div>
                  </div>
                ) : (
                  <div className="h-28 w-full bg-gradient-to-br from-blue-900/30 to-indigo-900/30 p-4 flex flex-col justify-between">
                    <div className="flex items-center justify-between">
                      <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider bg-blue-100 text-blue-800 dark:bg-blue-900 dark:text-blue-200">
                        {item.category}
                      </span>
                      <span className="text-xs font-black text-blue-600 dark:text-blue-400">
                        {item.price > 0 ? `₹${item.price}` : 'Quote / Free'}
                      </span>
                    </div>
                  </div>
                )}

                {/* Content */}
                <div className="p-5 space-y-2.5">
                  <div className="flex items-center justify-between text-[11px] text-slate-400">
                    <span className="font-semibold text-indigo-600 dark:text-indigo-400 flex items-center gap-1">
                      {item.sellerAlias}
                    </span>
                    <span className="flex items-center gap-1 text-amber-500 font-bold">
                      <Star size={11} fill="currentColor" /> {item.sellerRating || 4.9}
                    </span>
                  </div>

                  <h3 className="text-sm font-bold text-slate-900 dark:text-white line-clamp-2 leading-snug">
                    {item.title}
                  </h3>

                  <p className="text-xs text-slate-500 dark:text-slate-400 line-clamp-2 leading-relaxed">
                    {item.description}
                  </p>

                  <div className="flex items-center gap-1 text-[10px] text-slate-400 font-medium">
                    <Clock size={11} className="text-blue-500" />
                    <span>{item.deliveryTime}</span>
                  </div>

                  {/* Tags */}
                  {item.tags && item.tags.length > 0 && (
                    <div className="flex items-center gap-1.5 flex-wrap pt-1">
                      {item.tags.slice(0, 3).map((tag, i) => (
                        <span
                          key={i}
                          className="text-[9px] font-semibold text-slate-500 dark:text-slate-400 bg-slate-100 dark:bg-slate-800 px-2 py-0.5 rounded"
                        >
                          {tag}
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              </div>

              {/* Action Button */}
              <div className="p-4 pt-0 flex items-center gap-2">
                <button
                  onClick={() => handleStartInquiry(item)}
                  className="flex-1 py-2.5 rounded-xl bg-slate-900 dark:bg-blue-600 hover:bg-blue-600 dark:hover:bg-blue-700 text-white font-bold text-xs transition-colors flex items-center justify-center gap-2 shadow-sm"
                >
                  <Lock size={12} className="text-blue-400 dark:text-white" />
                  <span>Inquire / Chat Anonymously</span>
                </button>
                <button
                  type="button"
                  onClick={() => setShareListingModal(item)}
                  className="p-2.5 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300 transition-colors shrink-0"
                  title="Share listing preview on WhatsApp & more"
                >
                  <Share2 size={14} />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* ============================================================== */}
      {/* MODAL 1: POST A PROJECT OR GIG */}
      {/* ============================================================== */}
      {createModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/70 backdrop-blur-sm animate-in fade-in">
          <div className="w-full max-w-lg bg-white dark:bg-slate-900 rounded-3xl p-6 shadow-2xl border border-slate-200 dark:border-slate-800 relative max-h-[90vh] overflow-y-auto">
            <button
              onClick={() => setCreateModalOpen(false)}
              className="absolute top-5 right-5 text-slate-400 hover:text-slate-600 text-lg font-bold"
            >
              ×
            </button>

            <h2 className="text-base font-bold text-slate-900 dark:text-white mb-2 flex items-center gap-2">
              <ShoppingBag size={18} className="text-blue-600" />
              List an Academic Project, Gig or Record Service
            </h2>
            <p className="text-xs text-slate-400 mb-4">
              Your real student name is never revealed. Buyers will only see your custom alias.
            </p>

            <form onSubmit={handleCreateListing} className="space-y-3.5">
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Title *
                </label>
                <input
                  type="text"
                  required
                  value={newTitle}
                  onChange={(e) => setNewTitle(e.target.value)}
                  placeholder="e.g. Complete React Sem 5 Lab Mini-Project (Hospital Management)"
                  className="w-full px-3.5 py-2 text-xs rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Category *
                  </label>
                  <select
                    value={newCategory}
                    onChange={(e) => setNewCategory(e.target.value)}
                    className="w-full px-3 py-2 text-xs rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100"
                  >
                    <option value="Projects">Projects & Source Code</option>
                    <option value="Records">Handwritten Records & Observation</option>
                    <option value="Hardware">Hardware & Lab Kits (Arduino/Sensors)</option>
                    <option value="Notes">Topper Notes & Solved Question Banks</option>
                    <option value="Gigs">Student Freelance Services</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Price in INR (₹)
                  </label>
                  <input
                    type="number"
                    value={newPrice}
                    onChange={(e) => setNewPrice(e.target.value)}
                    placeholder="e.g. 350 (0 for Free/Barter)"
                    className="w-full px-3 py-2 text-xs rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100 font-bold"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Estimated Turnaround / Delivery
                  </label>
                  <input
                    type="text"
                    value={newDelivery}
                    onChange={(e) => setNewDelivery(e.target.value)}
                    placeholder="e.g. ⚡ Within 24 Hours"
                    className="w-full px-3 py-2 text-xs rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Your Confidential Alias
                  </label>
                  <input
                    type="text"
                    value={newAlias}
                    onChange={(e) => setNewAlias(e.target.value)}
                    placeholder="e.g. @code_ninja_v"
                    className="w-full px-3 py-2 text-xs rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Description & What's Included
                </label>
                <textarea
                  rows={3}
                  required
                  value={newDescription}
                  onChange={(e) => setNewDescription(e.target.value)}
                  placeholder="Detail the deliverable, tech stack, documentation, or hardware condition..."
                  className="w-full p-3 text-xs rounded-2xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Tags (comma separated)
                </label>
                <input
                  type="text"
                  value={newTags}
                  onChange={(e) => setNewTags(e.target.value)}
                  placeholder="e.g. React, Node.js, VTU Format, BRALB507"
                  className="w-full px-3.5 py-2 text-xs rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Cover Photo / Project Screenshot
                </label>
                <input
                  type="file"
                  accept="image/*"
                  onChange={(e) => setNewImage(e.target.files[0] || null)}
                  className="w-full text-xs text-slate-500 file:mr-4 file:py-1.5 file:px-3 file:rounded-xl file:border-0 file:text-xs file:font-semibold file:bg-blue-50 file:text-blue-700 hover:file:bg-blue-100"
                />
              </div>

              <div className="pt-2">
                <button
                  type="submit"
                  disabled={submittingListing}
                  className="w-full py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs shadow-md shadow-blue-500/20"
                >
                  {submittingListing ? 'Publishing...' : 'Publish to Student Marketplace'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ============================================================== */}
      {/* DRAWER / MODAL 2: CONFIDENTIAL INBOX & BLIND CHAT RELAY */}
      {/* ============================================================== */}
      {inboxOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/70 backdrop-blur-sm animate-in fade-in">
          <div className="w-full max-w-4xl h-[600px] bg-white dark:bg-slate-900 rounded-3xl shadow-2xl border border-slate-200 dark:border-slate-800 flex overflow-hidden relative">
            <button
              onClick={() => {
                setInboxOpen(false);
                setActiveConvo(null);
              }}
              className="absolute top-4 right-4 z-10 text-slate-400 hover:text-slate-600 text-lg font-bold"
            >
              ×
            </button>

            {/* Left Sidebar: Conversations List */}
            <div className="w-1/3 border-r border-slate-100 dark:border-slate-800 flex flex-col justify-between bg-slate-50/50 dark:bg-slate-800/40">
              <div className="p-4 border-b border-slate-100 dark:border-slate-800">
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
                  <Lock size={13} className="text-emerald-500" /> Masked Inquiries
                </h3>
                <p className="text-[10px] text-slate-400 mt-0.5">End-to-End Anonymous Relay</p>
              </div>

              <div className="flex-1 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800">
                {conversations.length === 0 ? (
                  <div className="p-6 text-center text-xs text-slate-400">
                    No active inquiries. Click "Inquire" on any marketplace listing to start.
                  </div>
                ) : (
                  conversations.map((c) => {
                    const isSelected = activeConvo?.conversationId === c._id;
                    return (
                      <div
                        key={c._id}
                        onClick={() => openConversation(c._id)}
                        className={`p-3.5 cursor-pointer transition-colors ${
                          isSelected
                            ? 'bg-blue-50 dark:bg-blue-950/50 border-l-4 border-blue-600'
                            : 'hover:bg-slate-100 dark:hover:bg-slate-800/60'
                        }`}
                      >
                        <div className="flex items-center justify-between text-[11px] mb-1">
                          <span className="font-bold text-slate-800 dark:text-slate-200 truncate max-w-[120px]">
                            {c.counterpartyAlias}
                          </span>
                          <span className="text-[10px] text-slate-400">
                            {new Date(c.lastMessageAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                          </span>
                        </div>
                        <p className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                          {c.listingTitle}
                        </p>
                        <p className="text-[11px] text-slate-400 truncate mt-0.5">
                          {c.lastMessage}
                        </p>
                      </div>
                    );
                  })
                )}
              </div>
            </div>

            {/* Right Pane: Active Blind Relay Messages */}
            <div className="w-2/3 flex flex-col justify-between bg-white dark:bg-slate-900">
              {activeConvo ? (
                <>
                  {/* Chat Header */}
                  <div className="p-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-bold text-slate-900 dark:text-white">
                          Chat with {activeConvo.counterpartyAlias}
                        </span>
                        <span className="px-2 py-0.2 rounded-full text-[9px] font-mono font-bold bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300">
                          {activeConvo.myRole === 'seller' ? 'You: Seller' : 'You: Buyer'}
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-400 truncate max-w-sm mt-0.5">
                        Item: {activeConvo.listingTitle} ({activeConvo.listingPrice > 0 ? `₹${activeConvo.listingPrice}` : 'Barter'})
                      </p>
                    </div>
                  </div>

                  {/* Message Stream */}
                  <div className="flex-1 p-4 overflow-y-auto space-y-3">
                    {convoMessages.map((m, i) => {
                      const isMine = m.senderId === user?._id;
                      return (
                        <div
                          key={m.id || i}
                          className={`flex flex-col ${isMine ? 'items-end' : 'items-start'}`}
                        >
                          <span className="text-[10px] text-slate-400 mb-0.5">
                            {m.senderAlias} • {new Date(m.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                          </span>
                          <div
                            className={`p-3 rounded-2xl text-xs max-w-[80%] leading-relaxed ${
                              isMine
                                ? 'bg-blue-600 text-white rounded-tr-none'
                                : 'bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-100 rounded-tl-none'
                            }`}
                          >
                            {m.content}
                          </div>
                        </div>
                      );
                    })}
                    <div ref={messagesEndRef} />
                  </div>

                  {/* Chat Input */}
                  <form
                    onSubmit={handleSendMessage}
                    className="p-3 border-t border-slate-100 dark:border-slate-800 flex items-center gap-2 bg-slate-50/50 dark:bg-slate-800/30"
                  >
                    <input
                      type="text"
                      placeholder={`Reply as ${activeConvo.myAlias}...`}
                      value={chatInput}
                      onChange={(e) => setChatInput(e.target.value)}
                      className="flex-1 px-4 py-2 text-xs rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100 focus:outline-none focus:border-blue-500"
                    />
                    <button
                      type="submit"
                      disabled={!chatInput.trim() || chatSending}
                      className="p-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white transition-all disabled:opacity-40"
                    >
                      <Send size={15} />
                    </button>
                  </form>
                </>
              ) : (
                <div className="h-full flex flex-col items-center justify-center text-center p-8 text-slate-400 text-xs">
                  <Lock size={36} className="text-slate-300 dark:text-slate-700 mb-2" />
                  <p className="font-bold text-slate-700 dark:text-slate-300">Confidential Student Relay</p>
                  <p className="max-w-xs mt-1">
                    Select an inquiry from the left or browse listings to inquire about a project or record drafting service.
                  </p>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ============================================================== */}
      {/* MODAL 3: LISTING DETAIL VIEW (FROM BANNER OR CARD CLICK)       */}
      {/* ============================================================== */}
      {selectedListingModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/70 backdrop-blur-sm animate-in fade-in"
          onClick={() => {
            setSelectedListingModal(null);
            setSearchParams({});
          }}
        >
          <div
            className="w-full max-w-lg bg-white dark:bg-slate-900 rounded-3xl overflow-hidden shadow-2xl border border-slate-200 dark:border-slate-800 relative max-h-[90vh] flex flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            {selectedListingModal.imageUrl && (
              <div className="relative h-52 w-full bg-slate-900 shrink-0">
                <img
                  src={resolveAssetUrl(selectedListingModal.imageUrl)}
                  alt={selectedListingModal.title}
                  className="w-full h-full object-cover"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-slate-950/80 via-transparent to-black/20" />
              </div>
            )}

            <button
              type="button"
              onClick={() => {
                setSelectedListingModal(null);
                setSearchParams({});
              }}
              className="absolute top-3 right-3 w-8 h-8 rounded-full bg-black/60 text-white flex items-center justify-center hover:bg-black/85 transition-colors"
            >
              <X size={16} />
            </button>

            <div className="p-5 space-y-3 overflow-y-auto text-xs">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase bg-blue-100 text-blue-800 dark:bg-blue-950 dark:text-blue-300">
                  {selectedListingModal.category}
                </span>
                <span className="text-sm font-black text-blue-600 dark:text-blue-400">
                  {selectedListingModal.price > 0 ? `₹${selectedListingModal.price}` : 'Free / Barter'}
                </span>
              </div>

              <h3 className="text-base font-bold text-slate-900 dark:text-white">
                {selectedListingModal.title}
              </h3>

              <p className="text-slate-600 dark:text-slate-300 leading-relaxed whitespace-pre-line">
                {selectedListingModal.description}
              </p>

              <div className="flex items-center justify-between pt-2 border-t border-slate-100 dark:border-slate-800 text-[11px] text-slate-400">
                <span className="font-semibold text-indigo-600 dark:text-indigo-400">
                  Seller: {selectedListingModal.sellerAlias}
                </span>
                <span>{selectedListingModal.deliveryTime}</span>
              </div>

              {selectedListingModal.tags?.length > 0 && (
                <div className="flex items-center gap-1.5 flex-wrap">
                  {selectedListingModal.tags.map((tag, idx) => (
                    <span
                      key={idx}
                      className="text-[10px] font-semibold px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300"
                    >
                      {tag}
                    </span>
                  ))}
                </div>
              )}

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    const target = selectedListingModal;
                    setSelectedListingModal(null);
                    setSearchParams({});
                    handleStartInquiry(target);
                  }}
                  className="flex-1 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs flex items-center justify-center gap-2 shadow-sm"
                >
                  <Lock size={13} />
                  <span>Inquire / Chat Anonymously</span>
                </button>
                <button
                  type="button"
                  onClick={() => setShareListingModal(selectedListingModal)}
                  className="px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 font-bold text-xs flex items-center gap-1.5 transition-colors"
                >
                  <Share2 size={13} />
                  <span>Share</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Marketplace Listing Share Sheet */}
      <ShareSheetModal
        isOpen={Boolean(shareListingModal)}
        onClose={() => setShareListingModal(null)}
        kind="listing"
        item={shareListingModal}
      />
    </div>
  );
}
