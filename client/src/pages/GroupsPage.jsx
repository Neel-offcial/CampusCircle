import React, { useState, useEffect } from 'react';
import { Link, useOutletContext } from 'react-router-dom';
import {
  Users,
  Plus,
  Lock,
  Globe,
  FileText,
  Filter,
  Sparkles,
  ArrowUpDown,
  BookOpen,
  Calendar
} from 'lucide-react';
import api from '../services/api';

export default function GroupsPage() {
  const { onOpenCreateGroup } = useOutletContext();
  const [groups, setGroups] = useState([]);
  const [loading, setLoading] = useState(true);
  const [filterCategory, setFilterCategory] = useState('All'); // 'All' | 'Academic' | 'Club'
  const [sortBy, setSortBy] = useState('members'); // 'members' | 'alpha' | 'files'

  const loadGroups = async () => {
    try {
      const res = await api.get('/groups?my=true');
      setGroups(res.data.groups || []);
    } catch (err) {
      console.error('Failed to load groups:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadGroups();
  }, []);

  const filteredGroups = groups
    .filter((group) => {
      if (filterCategory === 'Club') {
        const cat = (group.category || '').toLowerCase();
        return cat.includes('club') || cat.includes('society');
      }
      if (filterCategory === 'Academic') {
        const cat = (group.category || '').toLowerCase();
        return !cat.includes('club') && !cat.includes('society');
      }
      return true;
    })
    .sort((a, b) => {
      if (sortBy === 'members') return (b.memberCount || 0) - (a.memberCount || 0);
      if (sortBy === 'alpha') return (a.name || '').localeCompare(b.name || '');
      if (sortBy === 'files') return (b.assignmentCount || 0) - (a.assignmentCount || 0);
      return 0;
    });

  const clubCount = groups.filter((g) => (g.category || '').toLowerCase().includes('club')).length;
  const academicCount = groups.length - clubCount;

  return (
    <div className="space-y-5">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-black text-slate-900 dark:text-white tracking-tight flex items-center gap-2">
            <Users size={22} className="text-indigo-600" />
            Enrolled Groups & Clubs
          </h1>
          <p className="text-[11px] sm:text-xs text-slate-400 font-medium mt-0.5">
            Academic sections, lab teams & campus clubs (Group admins directly coordinate events & schedules)
          </p>
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          <Link
            to="/explore"
            className="px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300 text-xs font-semibold transition-colors"
          >
            Explore All
          </Link>
          <button
            onClick={onOpenCreateGroup}
            className="px-3.5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-semibold text-xs transition-colors flex items-center gap-1.5 shadow-sm shadow-indigo-500/20"
          >
            <Plus size={15} />
            <span>Create Group / Club</span>
          </button>
        </div>
      </div>

      {/* FILTER & SORT BAR */}
      <div className="p-3 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        {/* Category Filter Pills */}
        <div className="flex items-center gap-1.5 overflow-x-auto">
          {[
            { id: 'All', label: 'All Circles', count: groups.length },
            { id: 'Academic', label: 'Academic Sections', count: academicCount },
            { id: 'Club', label: 'Clubs & Societies', count: clubCount }
          ].map((cat) => (
            <button
              key={cat.id}
              type="button"
              onClick={() => setFilterCategory(cat.id)}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all whitespace-nowrap flex items-center gap-1.5 ${
                filterCategory === cat.id
                  ? 'bg-indigo-600 text-white shadow-xs'
                  : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
            >
              <span>{cat.label}</span>
              <span className={`text-[10px] px-1.5 py-0.2 rounded-full ${
                filterCategory === cat.id ? 'bg-white/20 text-white' : 'bg-slate-200 dark:bg-slate-700 text-slate-600 dark:text-slate-300'
              }`}>
                {cat.count}
              </span>
            </button>
          ))}
        </div>

        {/* Sort Selector */}
        <div className="flex items-center gap-2 self-end sm:self-auto shrink-0">
          <span className="text-[11px] font-bold text-slate-400 flex items-center gap-1">
            <ArrowUpDown size={12} /> Sort:
          </span>
          <select
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value)}
            className="px-2.5 py-1 text-xs font-bold rounded-xl bg-slate-100 dark:bg-slate-800 border-none text-slate-800 dark:text-slate-200 focus:ring-1 focus:ring-indigo-500"
          >
            <option value="members">Most Members</option>
            <option value="alpha">Alphabetical (A - Z)</option>
            <option value="files">Most Active / Files</option>
          </select>
        </div>
      </div>

      {loading ? (
        <div className="text-center py-12 text-xs text-slate-400">Loading your groups...</div>
      ) : filteredGroups.length === 0 ? (
        <div className="text-center py-14 px-4 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800">
          <div className="w-12 h-12 rounded-2xl bg-indigo-50 dark:bg-indigo-950/40 text-indigo-500 flex items-center justify-center mx-auto mb-3">
            <Users size={24} />
          </div>
          <h3 className="text-sm font-bold text-slate-800 dark:text-slate-200">
            No {filterCategory === 'Club' ? 'Clubs' : filterCategory === 'Academic' ? 'Academic Groups' : 'Groups'} Found
          </h3>
          <p className="text-xs text-slate-400 max-w-sm mx-auto mt-1 mb-4">
            {filterCategory === 'Club'
              ? 'Join student clubs like Web Builders, Robotics, or cultural societies, or create one.'
              : 'Join academic section circles or start a group for your class.'}
          </p>
          <div className="flex justify-center gap-2">
            <Link
              to="/explore"
              className="px-3.5 py-1.5 rounded-xl bg-indigo-600 text-white text-xs font-semibold hover:bg-indigo-700 shadow-xs"
            >
              Browse Campus
            </Link>
            <button
              onClick={onOpenCreateGroup}
              className="px-3.5 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold hover:bg-slate-50 dark:hover:bg-slate-800"
            >
              Create New
            </button>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {filteredGroups.map((group) => {
            const isClub = (group.category || '').toLowerCase().includes('club') || (group.category || '').toLowerCase().includes('society');
            return (
              <Link
                key={group._id}
                to={`/groups/${group._id}`}
                className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 hover:border-indigo-300 dark:hover:border-indigo-800 shadow-xs hover:shadow-md transition-all group flex flex-col justify-between"
              >
                <div>
                  <div className="flex items-center justify-between mb-2.5">
                    <span className={`text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full ${
                      isClub
                        ? 'bg-purple-100 text-purple-800 dark:bg-purple-950/70 dark:text-purple-300'
                        : 'bg-indigo-50 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-400'
                    }`}>
                      {isClub ? 'Club / Society' : (group.category || 'Academic')}
                    </span>
                    <div className="flex items-center gap-1.5">
                      {group.isPrivate ? (
                        <span className="text-slate-400 flex items-center gap-1 text-[11px]" title="Private Group">
                          <Lock size={12} />
                        </span>
                      ) : (
                        <span className="text-slate-400 flex items-center gap-1 text-[11px]" title="Public Group">
                          <Globe size={12} />
                        </span>
                      )}
                      {group.myRole === 'admin' && (
                        <span className="text-[10px] font-bold text-amber-700 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/40 px-2 py-0.5 rounded-full">
                          Admin
                        </span>
                      )}
                    </div>
                  </div>

                  <h3 className="text-sm font-bold text-slate-900 dark:text-white group-hover:text-indigo-600 dark:group-hover:text-indigo-400 transition-colors line-clamp-1">
                    {group.name}
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400 line-clamp-2 mt-1 leading-relaxed">
                    {group.description || 'Campus academic & extracurricular circle.'}
                  </p>
                </div>

                <div className="mt-4 pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-xs text-slate-400">
                  <div className="flex items-center gap-2.5">
                    <span className="flex items-center gap-1 font-medium text-slate-600 dark:text-slate-300 text-[11px]">
                      <Users size={12} /> {group.memberCount} members
                    </span>
                    <span className="flex items-center gap-1 font-medium text-slate-600 dark:text-slate-300 text-[11px]">
                      <FileText size={12} /> {group.assignmentCount} files
                    </span>
                  </div>
                  <span className="text-indigo-600 dark:text-indigo-400 font-bold group-hover:translate-x-0.5 transition-transform text-xs">
                    Enter →
                  </span>
                </div>
              </Link>
            );
          })}
        </div>
      )}
    </div>
  );
}
