import React, { useState, useEffect } from 'react';
import { Link, useOutletContext } from 'react-router-dom';
import {
  Users,
  Plus,
  Lock,
  Globe,
  FileText,
  Search,
  CheckCheck,
  MessageSquare,
  MessageSquarePlus,
  ShieldCheck,
  ChevronRight,
  Sparkles
} from 'lucide-react';
import api from '../services/api';
import { getTabCache, setTabCache } from '../utils/tabCache';

export default function GroupsPage() {
  const { onOpenCreateGroup } = useOutletContext();
  const initialGroupsCache = getTabCache('groups_my');
  const [groups, setGroups] = useState(() => initialGroupsCache?.groups || []);
  const [loading, setLoading] = useState(() => !initialGroupsCache);
  const [filterCategory, setFilterCategory] = useState('All'); // 'All' | 'Academic' | 'Club' | 'Unread'
  const [searchQuery, setSearchQuery] = useState('');

  const loadGroups = async () => {
    try {
      const res = await api.get('/groups?my=true');
      const nextGroups = res.data.groups || [];
      setGroups(nextGroups);
      setTabCache('groups_my', { groups: nextGroups });
    } catch (err) {
      console.error('Failed to load groups:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadGroups();
  }, []);

  // Format WhatsApp-style timestamp
  const formatChatTime = (dateStr) => {
    if (!dateStr) return '10:45 AM';
    const date = new Date(dateStr);
    const now = new Date();
    const diffDays = Math.floor((now - date) / (1000 * 60 * 60 * 24));

    if (diffDays === 0) {
      return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    }
    if (diffDays === 1) return 'Yesterday';
    if (diffDays < 7) {
      return date.toLocaleDateString([], { weekday: 'short' });
    }
    return date.toLocaleDateString([], { month: 'short', day: 'numeric' });
  };

  // Filter groups
  const filteredGroups = groups.filter((group) => {
    // 1. Search Query
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      const matchName = (group.name || '').toLowerCase().includes(q);
      const matchDesc = (group.description || '').toLowerCase().includes(q);
      const matchCat = (group.category || '').toLowerCase().includes(q);
      if (!matchName && !matchDesc && !matchCat) return false;
    }

    // 2. Category Filter
    if (filterCategory === 'Club') {
      const cat = (group.category || '').toLowerCase();
      return cat.includes('club') || cat.includes('society');
    }
    if (filterCategory === 'Academic') {
      const cat = (group.category || '').toLowerCase();
      return !cat.includes('club') && !cat.includes('society');
    }
    if (filterCategory === 'Unread') {
      return (group.assignmentCount || 0) > 0 || (group.unreadCount || 0) > 0;
    }
    return true;
  });

  const clubCount = groups.filter((g) => (g.category || '').toLowerCase().includes('club') || (g.category || '').toLowerCase().includes('society')).length;
  const academicCount = groups.length - clubCount;

  return (
    <div className="max-w-3xl mx-auto pb-24 space-y-3.5">
      {/* ============================================================== */}
      {/* 1. WHATSAPP-STYLE HEADER                                       */}
      {/* ============================================================== */}
      <div className="flex items-center justify-between px-1">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-white tracking-tight">
            Campus Circles
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 font-medium">
            {groups.length} active group chats & section channels
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Link
            to="/explore"
            className="px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300 text-xs font-semibold transition-colors"
          >
            Explore All
          </Link>
          <button
            type="button"
            onClick={onOpenCreateGroup}
            className="px-3.5 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-semibold text-xs transition-colors flex items-center gap-1.5 shadow-xs"
          >
            <Plus size={15} />
            <span>New Circle</span>
          </button>
        </div>
      </div>

      {/* ============================================================== */}
      {/* 2. WHATSAPP SEARCH BAR                                         */}
      {/* ============================================================== */}
      <div className="relative">
        <Search
          size={16}
          className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400"
        />
        <input
          type="text"
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          placeholder="Search groups, clubs & class circles..."
          className="w-full pl-10 pr-4 py-2.5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 text-xs text-slate-900 dark:text-white placeholder-slate-400 focus:outline-none focus:border-emerald-500 shadow-xs"
        />
        {searchQuery && (
          <button
            type="button"
            onClick={() => setSearchQuery('')}
            className="absolute right-3.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 text-xs"
          >
            Clear
          </button>
        )}
      </div>

      {/* ============================================================== */}
      {/* 3. WHATSAPP FILTER CHIPS (All, Academic, Clubs, Unread)        */}
      {/* ============================================================== */}
      <div className="flex items-center gap-2 overflow-x-auto no-scrollbar py-0.5 px-0.5">
        {[
          { id: 'All', label: 'All', count: groups.length },
          { id: 'Academic', label: 'Academic Sections', count: academicCount },
          { id: 'Club', label: 'Clubs & Societies', count: clubCount },
          { id: 'Unread', label: 'Unread / Files', count: groups.filter(g => (g.assignmentCount || 0) > 0).length }
        ].map((cat) => {
          const isActive = filterCategory === cat.id;
          return (
            <button
              key={cat.id}
              type="button"
              onClick={() => setFilterCategory(cat.id)}
              className={`px-3 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap transition-colors flex items-center gap-1.5 ${
                isActive
                  ? 'bg-emerald-600 text-white shadow-xs'
                  : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-400 border border-slate-200/80 dark:border-slate-800 hover:bg-slate-50'
              }`}
            >
              <span>{cat.label}</span>
              <span
                className={`text-[10px] px-1.5 py-0.2 rounded-full ${
                  isActive
                    ? 'bg-white/20 text-white'
                    : 'bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400'
                }`}
              >
                {cat.count}
              </span>
            </button>
          );
        })}
      </div>

      {/* ============================================================== */}
      {/* 4. WHATSAPP CHAT LIST STREAM                                   */}
      {/* ============================================================== */}
      {loading ? (
        <div className="text-center py-16 text-xs text-slate-400">Loading chats...</div>
      ) : filteredGroups.length === 0 ? (
        <div className="text-center py-16 px-4 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 text-xs text-slate-400 space-y-2">
          <div className="w-12 h-12 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-400 flex items-center justify-center mx-auto mb-2">
            <MessageSquare size={22} />
          </div>
          <p className="font-bold text-slate-700 dark:text-slate-300 text-sm">
            No chats found
          </p>
          <p className="max-w-sm mx-auto">
            {searchQuery
              ? `No circles matched "${searchQuery}".`
              : 'Join academic sections or campus clubs to start participating.'}
          </p>
          <div className="pt-2 flex justify-center gap-2">
            <Link
              to="/explore"
              className="px-4 py-2 rounded-xl bg-emerald-600 text-white font-semibold text-xs hover:bg-emerald-700 shadow-xs"
            >
              Explore Campus Circles
            </Link>
          </div>
        </div>
      ) : (
        <div className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 overflow-hidden divide-y divide-slate-100 dark:divide-slate-800/80 shadow-xs">
          {filteredGroups.map((group) => {
            const isClub =
              (group.category || '').toLowerCase().includes('club') ||
              (group.category || '').toLowerCase().includes('society');

            return (
              <Link
                key={group._id}
                to={`/groups/${group._id}`}
                className="p-3.5 sm:p-4 flex items-center gap-3.5 hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors group cursor-pointer"
              >
                {/* 1. WhatsApp Monogram Circular Avatar */}
                <div
                  className={`w-12 h-12 rounded-full bg-gradient-to-tr ${
                    group.iconBg || (isClub ? 'from-purple-600 to-indigo-600' : 'from-emerald-600 to-teal-600')
                  } text-white font-bold text-base flex items-center justify-center shrink-0 shadow-xs group-hover:scale-105 transition-transform`}
                >
                  {group.name?.charAt(0).toUpperCase() || 'G'}
                </div>

                {/* 2. Middle Info (Group Name & Last Message Snippet) */}
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <h3 className="text-sm font-bold text-slate-900 dark:text-white truncate group-hover:text-emerald-600 dark:group-hover:text-emerald-400 transition-colors">
                      {group.name}
                    </h3>

                    {group.isPrivate && (
                      <Lock size={12} className="text-slate-400 shrink-0" title="Private Group" />
                    )}

                    {group.myRole === 'admin' && (
                      <span className="text-[9px] font-bold text-amber-700 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/40 px-1.5 py-0.2 rounded-md border border-amber-200/60 dark:border-amber-800/60">
                        Admin
                      </span>
                    )}
                  </div>

                  <div className="flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
                    <span className="truncate">
                      {group.description || `${group.memberCount || 1} members · Class discussion & updates`}
                    </span>
                  </div>
                </div>

                {/* 3. WhatsApp Right Side (Timestamp & Unread Count Badge) */}
                <div className="flex flex-col items-end justify-between self-stretch shrink-0 min-w-[60px] py-0.5">
                  <span className="text-[11px] font-medium text-slate-400">
                    {formatChatTime(group.updatedAt || group.createdAt)}
                  </span>

                  <div className="flex items-center gap-1.5 mt-auto">
                    {group.assignmentCount > 0 ? (
                      <span className="text-[10px] font-bold bg-emerald-500 text-white px-2 py-0.5 rounded-full min-w-[20px] text-center shadow-xs">
                        {group.assignmentCount} files
                      </span>
                    ) : (
                      <span className="text-[11px] text-slate-400 flex items-center gap-0.5">
                        <CheckCheck size={14} className="text-emerald-500" />
                      </span>
                    )}
                  </div>
                </div>
              </Link>
            );
          })}
        </div>
      )}

      {/* ============================================================== */}
      {/* 5. WHATSAPP FLOATING ACTION BUTTON (FAB)                        */}
      {/* ============================================================== */}
      <button
        type="button"
        onClick={onOpenCreateGroup}
        className="fixed bottom-20 sm:bottom-8 right-6 w-13 h-13 rounded-2xl bg-emerald-600 hover:bg-emerald-700 text-white flex items-center justify-center shadow-lg shadow-emerald-600/30 transition-all hover:scale-105 z-30 focus:outline-none"
        title="Create New Group / Club"
      >
        <MessageSquarePlus size={22} />
      </button>
    </div>
  );
}
