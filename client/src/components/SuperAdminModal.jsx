import React, { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import {
  X,
  ShieldCheck,
  FileText,
  Upload,
  CheckCircle2,
  XCircle,
  Clock,
  Download,
  AlertCircle,
  RefreshCw,
  FolderOpen,
  Sparkles,
  Calendar,
  ShieldAlert,
  KeyRound,
  Ban,
  Copy,
  Eye,
  Trash2,
  RotateCcw,
  Plus,
  Edit2,
  BarChart3,
  Users
} from 'lucide-react';
import api, { resolveAssetUrl } from '../services/api';
import { useAuth } from '../context/AuthContext';
import TimetableImporterModal from './TimetableImporterModal';

export default function SuperAdminModal({ isOpen, onClose, initialTab = 'upload' }) {
  const { user } = useAuth();
  const [activeTab, setActiveTab] = useState(initialTab || 'upload'); // 'upload' | 'applications'
  const [applications, setApplications] = useState([]);
  const [documents, setDocuments] = useState([]);
  const [modStats, setModStats] = useState(null);
  const [modItems, setModItems] = useState([]);
  const [modAuditLogs, setModAuditLogs] = useState([]);
  const [modFilter, setModFilter] = useState('pending'); // 'all' | 'pending' | 'reported' | 'images' | 'approved' | 'rejected'
  const [copiedTokenInfo, setCopiedTokenInfo] = useState(null);
  const [loading, setLoading] = useState(true);
  const [actionLoading, setActionLoading] = useState(false);
  const [message, setMessage] = useState('');
  const [showTimetableEditor, setShowTimetableEditor] = useState(false);
  const [syncingDocId, setSyncingDocId] = useState(null);
  const [uploadMode, setUploadMode] = useState('timetable'); // 'timetable' | 'exam_circular'
  const [examCircularType, setExamCircularType] = useState('auto'); // 'auto' | 'theory_ia' | 'see' | 'lab_ia'
  const [timetableRequests, setTimetableRequests] = useState([]);
  const [analyticsData, setAnalyticsData] = useState(null);

  // Manual (No-AI) Exam Editor state
  const [manualSem, setManualSem] = useState('V');
  const [manualDept, setManualDept] = useState('All Departments');
  const [manualCategory, setManualCategory] = useState('theory_ia'); // 'theory_ia' | 'lab_ia' | 'see'
  const [manualSchedule, setManualSchedule] = useState(null);
  const [manualLoading, setManualLoading] = useState(false);
  const [manualSaving, setManualSaving] = useState(false);
  const [manualEditIndex, setManualEditIndex] = useState(null);
  const [manualEntry, setManualEntry] = useState({
    code: '',
    name: '',
    examDate: '',
    startTime: '',
    endTime: '',
    room: '',
    batch: 'ALL'
  });

  // Sync tab when initialTab changes or modal opens
  useEffect(() => {
    if (initialTab) {
      setActiveTab(initialTab);
    }
  }, [initialTab, isOpen]);

  // Upload Form State
  const [uploadData, setUploadData] = useState({
    title: '',
    type: 'timetable', // 'timetable' | 'calendar'
    department: 'All Departments',
    semester: 'V',
    section: 'ALL',
    academicYear: '2026-27',
    autoParseInteractive: true
  });
  const [selectedFile, setSelectedFile] = useState(null);
  const [uploading, setUploading] = useState(false);

  useEffect(() => {
    if (isOpen) {
      loadAdminData();
    }
  }, [activeTab, isOpen]);

  useEffect(() => {
    if (isOpen && activeTab === 'manual_exams') {
      loadManualSchedule(manualSem, manualDept);
    }
  }, [activeTab, isOpen, manualSem, manualDept]);

  if (!isOpen) return null;

  async function loadAdminData() {
    setLoading(true);
    setMessage('');
    try {
      if (activeTab === 'applications') {
        const res = await api.get('/admin/cr-applications');
        setApplications(res.data.applications || []);
      } else if (activeTab === 'moderation') {
        const res = await api.get('/admin/confessions/moderation');
        setModStats(res.data.stats || null);
        setModItems(res.data.items || []);
        setModAuditLogs(res.data.auditLogs || []);
      } else if (activeTab === 'manual_exams') {
        await loadManualSchedule(manualSem, manualDept);
      } else if (activeTab === 'analytics') {
        const res = await api.get('/admin/analytics');
        setAnalyticsData(res.data || null);
      } else {
        const [resDocs, resReqs] = await Promise.all([
          api.get('/admin/academic-documents'),
          api.get('/exams/requests').catch(() => ({ data: { requests: [] } }))
        ]);
        setDocuments(resDocs.data.documents || []);
        setTimetableRequests(resReqs.data.requests || []);
      }
    } catch (err) {
      console.error('[Admin] Load data error:', err);
    } finally {
      setLoading(false);
    }
  }

  async function loadManualSchedule(sem = manualSem, dept = manualDept) {
    setManualLoading(true);
    try {
      const res = await api.get(
        `/exams/admin/schedule?semester=${encodeURIComponent(sem)}&department=${encodeURIComponent(dept)}`
      );
      setManualSchedule(res.data.schedule || null);
    } catch (err) {
      setMessage(err.response?.data?.message || 'Failed to load exam schedule.');
    } finally {
      setManualLoading(false);
    }
  }

  function resetManualForm() {
    setManualEditIndex(null);
    setManualEntry({
      code: '',
      name: '',
      examDate: '',
      startTime: '',
      endTime: '',
      room: '',
      batch: 'ALL'
    });
  }

  async function handleManualSave(e) {
    e.preventDefault();
    setManualSaving(true);
    setMessage('');
    try {
      const action = manualEditIndex !== null ? 'update' : 'add';
      const res = await api.put('/exams/admin/manual', {
        semester: manualSem,
        department: manualDept,
        category: manualCategory,
        action,
        index: manualEditIndex,
        entry: manualEntry
      });
      setMessage(`✓ ${res.data.message}`);
      setManualSchedule(res.data.schedule || null);
      resetManualForm();
    } catch (err) {
      setMessage(err.response?.data?.message || 'Failed to save manual entry.');
    } finally {
      setManualSaving(false);
    }
  }

  async function handleManualDelete(idx) {
    setManualSaving(true);
    setMessage('');
    try {
      const res = await api.put('/exams/admin/manual', {
        semester: manualSem,
        department: manualDept,
        category: manualCategory,
        action: 'delete',
        index: idx
      });
      setMessage(`✓ ${res.data.message}`);
      setManualSchedule(res.data.schedule || null);
      if (manualEditIndex === idx) resetManualForm();
    } catch (err) {
      setMessage(err.response?.data?.message || 'Failed to delete entry.');
    } finally {
      setManualSaving(false);
    }
  }

  async function handleApprove(id) {
    setActionLoading(true);
    try {
      const res = await api.post(`/admin/cr-applications/${id}/approve`);
      setMessage(res.data.message);
      loadAdminData();
    } catch (err) {
      setMessage('Failed to approve application.');
    } finally {
      setActionLoading(false);
    }
  }

  async function handleReject(id) {
    setActionLoading(true);
    try {
      const res = await api.post(`/admin/cr-applications/${id}/reject`);
      setMessage(res.data.message);
      loadAdminData();
    } catch (err) {
      setMessage('Failed to reject application.');
    } finally {
      setActionLoading(false);
    }
  }

  async function handleFileUpload(e) {
    e.preventDefault();
    if (!selectedFile) {
      setMessage('Please choose a PDF file to upload.');
      return;
    }

    setUploading(true);
    setMessage('');

    try {
      if (uploadMode === 'exam_circular') {
        const formData = new FormData();
        formData.append('file', selectedFile);
        formData.append('examType', examCircularType);
        formData.append('department', uploadData.department);
        formData.append('semester', uploadData.semester);
        formData.append('academicYear', uploadData.academicYear);

        const res = await api.post('/exams/parse-circular', formData, {
          headers: { 'Content-Type': 'multipart/form-data' }
        });

        setMessage(res.data.message);
        setSelectedFile(null);
        setUploadData({ ...uploadData, title: '' });
        loadAdminData();
        return;
      }

      if (uploadData.type === 'timetable' && uploadData.autoParseInteractive) {
        const formData = new FormData();
        formData.append('file', selectedFile);
        formData.append('title', uploadData.title || selectedFile.name);
        formData.append('department', uploadData.department);
        formData.append('semester', uploadData.semester);
        formData.append('section', uploadData.section || 'C');
        formData.append('academicYear', uploadData.academicYear);
        formData.append('savePdfDocument', 'true');
        formData.append('autoPublish', 'true');

        const res = await api.post('/attendance/timetable/parse-pdf', formData, {
          headers: { 'Content-Type': 'multipart/form-data' }
        });

        setMessage(res.data.message);
        setSelectedFile(null);
        setUploadData({ ...uploadData, title: '' });
        loadAdminData();
        return;
      }

      const formData = new FormData();
      formData.append('file', selectedFile);
      formData.append('title', uploadData.title || selectedFile.name);
      formData.append('type', uploadData.type);
      formData.append('department', uploadData.department);
      formData.append('semester', uploadData.semester);
      formData.append('academicYear', uploadData.academicYear);

      const res = await api.post('/admin/academic-documents', formData, {
        headers: { 'Content-Type': 'multipart/form-data' }
      });

      setMessage('✓ ' + res.data.message);
      setSelectedFile(null);
      setUploadData({ ...uploadData, title: '' });
      loadAdminData();
    } catch (err) {
      setMessage(err.response?.data?.message || 'Upload failed.');
    } finally {
      setUploading(false);
    }
  }

  async function handleModerateItem(item, action) {
    setActionLoading(true);
    setMessage('');
    try {
      const payload = {
        action,
        ...(item.commentId ? { commentId: item.commentId } : {})
      };
      const res = await api.post(`/admin/confessions/${item.confessionId}/moderate`, payload);
      setMessage(`✓ ${res.data?.message || `Action "${action}" applied.`}`);
      await loadAdminData();
    } catch (err) {
      setMessage(err.response?.data?.message || `Failed to ${action} item.`);
    } finally {
      setActionLoading(false);
    }
  }

  async function handleToggleSuspend(item) {
    setActionLoading(true);
    setMessage('');
    try {
      const suspend = !item.isAuthorSuspended;
      const res = await api.post(`/admin/confessions/${item.confessionId}/suspend`, {
        ...(item.commentId ? { commentId: item.commentId } : {}),
        suspend,
        reason: suspend
          ? `Admin moderation (${item.moderationCategory || item.moderationStatus})`
          : 'Restored by administrator',
        days: 7
      });
      setMessage(`✓ ${res.data?.message || (suspend ? 'Author suspended.' : 'Author suspension lifted.')}`);
      await loadAdminData();
    } catch (err) {
      setMessage(err.response?.data?.message || 'Failed to update suspension.');
    } finally {
      setActionLoading(false);
    }
  }

  async function handleCopyEncryptedToken(item) {
    if (!item.encryptedIdentityToken) {
      setMessage('No encrypted identity token attached to this legacy item.');
      return;
    }
    try {
      await api.post(`/admin/confessions/${item.confessionId}/audit-token-access`, {
        ...(item.commentId ? { commentId: item.commentId } : {}),
        reason: 'Offline safety audit'
      });
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(item.encryptedIdentityToken);
      }
      setCopiedTokenInfo({
        anonId: item.anonId,
        token: item.encryptedIdentityToken
      });
      setMessage(`✓ Encrypted token for ${item.anonId} copied (logged to Audit Log). Decrypt locally offline.`);
      await loadAdminData();
    } catch (err) {
      setMessage(err.response?.data?.message || 'Failed to export encrypted token.');
    }
  }

  const filteredModItems = modItems.filter((it) => {
    if (modFilter === 'pending') {
      return it.moderationStatus === 'PENDING_REVIEW' || it.moderationStatus === 'UNDER_REVIEW';
    }
    if (modFilter === 'reported') {
      return (it.reportCount || 0) > 0 || it.moderationStatus === 'UNDER_REVIEW';
    }
    if (modFilter === 'images') {
      return Boolean(it.hasImage);
    }
    if (modFilter === 'approved') {
      return it.moderationStatus === 'APPROVED';
    }
    if (modFilter === 'rejected') {
      return it.moderationStatus === 'REJECTED' || it.moderationStatus === 'REMOVED';
    }
    return true;
  });

  return createPortal(
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/60 backdrop-blur-xs animate-in fade-in duration-150">
      <div className={`w-full ${activeTab === 'moderation' ? 'max-w-3xl' : 'max-w-2xl'} bg-white dark:bg-slate-900 rounded-3xl shadow-2xl border border-slate-200 dark:border-slate-800 p-4 sm:p-6 relative max-h-[90vh] flex flex-col`}>
        {/* Header */}
        <div className="flex items-center justify-between pb-4 border-b border-slate-100 dark:border-slate-800">
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-2xl bg-purple-600 text-white flex items-center justify-center shadow-md shadow-purple-500/20">
              <ShieldCheck size={22} />
            </div>
            <div>
              <h2 className="text-base font-black text-slate-900 dark:text-white flex items-center gap-2">
                <span>Super Admin Console</span>
                <span className="px-2 py-0.5 rounded-full text-[10px] font-black bg-purple-100 text-purple-700 dark:bg-purple-950 dark:text-purple-300">
                  Neel
                </span>
              </h2>
              <p className="text-xs text-slate-400">CR Permissions & Master Academic Document Registry</p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 text-lg font-bold"
          >
            <X size={18} />
          </button>
        </div>

        {/* Tab Controls */}
        <div className="flex flex-wrap sm:flex-nowrap rounded-2xl bg-slate-100 dark:bg-slate-800 p-1 mt-4 text-xs font-bold gap-1">
          <button
            onClick={() => setActiveTab('applications')}
            className={`flex-1 py-2 px-2 rounded-xl transition-all flex items-center justify-center gap-1.5 ${
              activeTab === 'applications'
                ? 'bg-white dark:bg-slate-700 text-purple-600 dark:text-purple-300 shadow-sm'
                : 'text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
            }`}
          >
            <Clock size={14} />
            <span>CR Apps ({applications.filter((a) => a.status === 'pending').length})</span>
          </button>
          <button
            onClick={() => setActiveTab('moderation')}
            className={`flex-1 py-2 px-2 rounded-xl transition-all flex items-center justify-center gap-1.5 ${
              activeTab === 'moderation'
                ? 'bg-white dark:bg-slate-700 text-purple-600 dark:text-purple-300 shadow-sm'
                : 'text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
            }`}
          >
            <ShieldAlert size={14} />
            <span>Anon Moderation</span>
          </button>
          <button
            onClick={() => setActiveTab('upload')}
            className={`flex-1 py-2 px-2 rounded-xl transition-all flex items-center justify-center gap-1.5 ${
              activeTab === 'upload'
                ? 'bg-white dark:bg-slate-700 text-purple-600 dark:text-purple-300 shadow-sm'
                : 'text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
            }`}
          >
            <Upload size={14} />
            <span>Timetable PDF</span>
          </button>
          <button
            onClick={() => setActiveTab('manual_exams')}
            className={`flex-1 py-2 px-2 rounded-xl transition-all flex items-center justify-center gap-1.5 ${
              activeTab === 'manual_exams'
                ? 'bg-white dark:bg-slate-700 text-purple-600 dark:text-purple-300 shadow-sm'
                : 'text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
            }`}
          >
            <Calendar size={14} />
            <span>Exam Editor</span>
          </button>
          <button
            onClick={() => setActiveTab('analytics')}
            className={`flex-1 py-2 px-2 rounded-xl transition-all flex items-center justify-center gap-1.5 ${
              activeTab === 'analytics'
                ? 'bg-white dark:bg-slate-700 text-purple-600 dark:text-purple-300 shadow-sm'
                : 'text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
            }`}
          >
            <BarChart3 size={14} />
            <span>Analytics</span>
          </button>
        </div>

        {message && (
          <div className="mt-3 p-2.5 rounded-xl bg-purple-50 dark:bg-purple-950/40 text-purple-800 dark:text-purple-200 text-xs font-semibold flex items-center justify-between border border-purple-200 dark:border-purple-800">
            <span>{message}</span>
            <button onClick={() => setMessage('')} className="text-purple-400 hover:text-purple-600">
              <X size={13} />
            </button>
          </div>
        )}

        {/* Content Body */}
        <div className="flex-1 overflow-y-auto mt-4 pr-1 space-y-4">
          {loading ? (
            <div className="py-12 text-center text-xs text-slate-400 flex flex-col items-center gap-2">
              <RefreshCw size={20} className="animate-spin text-purple-600" />
              <span>Loading admin records...</span>
            </div>
          ) : activeTab === 'applications' ? (
            /* TAB 1: CR APPLICATIONS */
            <div className="space-y-3">
              {applications.length === 0 ? (
                <div className="py-12 text-center text-xs text-slate-400">
                  No CR applications submitted yet.
                </div>
              ) : (
                applications.map((app) => (
                  <div
                    key={app._id}
                    className="p-4 rounded-2xl bg-white dark:bg-slate-800/80 border border-slate-200/80 dark:border-slate-700/60 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  >
                    <div className="space-y-1">
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-black text-slate-900 dark:text-white">
                          {app.fullName}
                        </span>
                        <span className="text-[10px] font-mono px-1.5 py-0.2 rounded-md bg-slate-100 dark:bg-slate-700 text-slate-700 dark:text-slate-300 font-bold">
                          {app.usn}
                        </span>
                        <span
                          className={`text-[9px] font-extrabold uppercase px-2 py-0.5 rounded-full ${
                            app.status === 'approved'
                              ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300'
                              : app.status === 'rejected'
                              ? 'bg-rose-100 text-rose-800 dark:bg-rose-950 dark:text-rose-300'
                              : 'bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300'
                          }`}
                        >
                          {app.status}
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-500 font-medium">
                        Target Section: <strong>{app.department} • Sem {app.semester} • Sec {app.section}</strong>
                      </p>
                      <p className="text-[11px] text-slate-400 italic">"{app.reason}"</p>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      {app.status === 'pending' ? (
                        <>
                          <button
                            disabled={actionLoading}
                            onClick={() => handleApprove(app._id)}
                            className="px-3 py-1.5 text-xs font-bold rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white shadow-xs flex items-center gap-1 transition-colors"
                          >
                            <CheckCircle2 size={13} />
                            <span>Grant CR Access</span>
                          </button>
                          <button
                            disabled={actionLoading}
                            onClick={() => handleReject(app._id)}
                            className="px-3 py-1.5 text-xs font-semibold rounded-xl border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 flex items-center gap-1 transition-colors"
                          >
                            <XCircle size={13} />
                            <span>Decline</span>
                          </button>
                        </>
                      ) : (
                        <span className="text-[11px] text-slate-400 font-medium">
                          {app.status === 'approved' ? '✓ Section Access Active' : 'Declined'}
                        </span>
                      )}
                    </div>
                  </div>
                ))
              )}
            </div>
          ) : activeTab === 'moderation' ? (
            /* TAB 2: ANONYMOUS CHAT SAFETY MODERATION */
            <div className="space-y-4">
              {/* Overview Stats */}
              {modStats && (
                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2">
                  {[
                    { label: 'Total Posts', val: modStats.totalConfessions, tone: 'text-slate-900 dark:text-white' },
                    { label: 'Auto-Approved', val: modStats.autoApproved, tone: 'text-emerald-600' },
                    { label: 'Pending Review', val: modStats.pendingModeration, tone: 'text-amber-600' },
                    { label: 'Reported', val: modStats.reportedContent, tone: 'text-rose-600' },
                    { label: 'Rejected/Rem', val: modStats.rejectedContent, tone: 'text-slate-500' },
                    { label: 'With Images', val: modStats.flaggedImages, tone: 'text-indigo-600' }
                  ].map((s) => (
                    <div
                      key={s.label}
                      className="p-2.5 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/70 dark:border-slate-700 text-center"
                    >
                      <div className={`text-base font-black ${s.tone}`}>{s.val ?? 0}</div>
                      <div className="text-[10px] font-semibold text-slate-500">{s.label}</div>
                    </div>
                  ))}
                </div>
              )}

              {/* Offline Decryption Instructions Banner */}
              <div className="p-3 rounded-2xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 text-[11px] text-slate-600 dark:text-slate-300 space-y-1">
                <div className="font-bold text-slate-800 dark:text-slate-100 flex items-center gap-1.5">
                  <KeyRound size={13} className="text-purple-600" />
                  <span>Offline Accountability Key Model</span>
                </div>
                <p>
                  No private key or student plaintext mapping is stored on the server. Copy an item's encrypted token and decrypt locally with your offline key via{' '}
                  <code className="px-1.5 py-0.5 rounded bg-slate-200 dark:bg-slate-900 font-mono text-[10px]">
                    node tools/decrypt-confession-identity.mjs --token "..."
                  </code>
                </p>
              </div>

              {copiedTokenInfo && (
                <div className="p-3 rounded-2xl bg-indigo-50 dark:bg-indigo-950/30 border border-indigo-200 dark:border-indigo-800 text-[11px] space-y-1">
                  <div className="flex items-center justify-between font-bold text-indigo-800 dark:text-indigo-200">
                    <span>Offline Decrypt Command for {copiedTokenInfo.anonId}</span>
                    <button onClick={() => setCopiedTokenInfo(null)} className="text-indigo-500">
                      <X size={13} />
                    </button>
                  </div>
                  <code className="block break-all p-2 rounded-xl bg-white dark:bg-slate-900 text-[10px] font-mono text-slate-700 dark:text-slate-300 select-all">
                    node tools/decrypt-confession-identity.mjs --token &quot;{copiedTokenInfo.token}&quot;
                  </code>
                </div>
              )}

              {/* Queue Filters */}
              <div className="flex items-center gap-1.5 flex-wrap">
                {[
                  { id: 'pending', label: 'Pending / Flagged' },
                  { id: 'reported', label: 'Reported' },
                  { id: 'images', label: 'Images' },
                  { id: 'approved', label: 'Approved' },
                  { id: 'rejected', label: 'Rejected / Removed' },
                  { id: 'all', label: 'All' }
                ].map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setModFilter(f.id)}
                    className={`px-2.5 py-1 rounded-xl text-[11px] font-bold transition-colors ${
                      modFilter === f.id
                        ? 'bg-purple-600 text-white'
                        : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200'
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>

              {/* Queue Items */}
              {filteredModItems.length === 0 ? (
                <div className="py-8 text-center text-xs text-slate-400">
                  No submissions in this moderation filter.
                </div>
              ) : (
                <div className="space-y-3">
                  {filteredModItems.map((item) => (
                    <div
                      key={item.id}
                      className="p-3.5 rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800/40 space-y-2.5 text-xs"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="font-mono font-bold text-pink-600 dark:text-pink-400 bg-pink-50 dark:bg-pink-950/40 px-2 py-0.5 rounded-full">
                            {item.anonId}
                          </span>
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                            {item.contentType}
                          </span>
                          <span
                            className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                              item.moderationStatus === 'APPROVED'
                                ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300'
                                : item.moderationStatus === 'REJECTED' || item.moderationStatus === 'REMOVED'
                                ? 'bg-rose-100 text-rose-700 dark:bg-rose-950/40 dark:text-rose-300'
                                : 'bg-amber-100 text-amber-800 dark:bg-amber-950/40 dark:text-amber-300'
                            }`}
                          >
                            {item.moderationStatus}
                          </span>
                          {item.severity && item.severity !== 'LOW' && (
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-rose-600 text-white">
                              {item.severity}
                            </span>
                          )}
                          {item.isAuthorSuspended && (
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-900 text-white">
                              SUSPENDED
                            </span>
                          )}
                        </div>
                        <span className="text-[10px] text-slate-400">
                          {new Date(item.createdAt).toLocaleDateString('en-IN', {
                            month: 'short',
                            day: 'numeric',
                            hour: '2-digit',
                            minute: '2-digit'
                          })}
                        </span>
                      </div>

                      {item.content && (
                        <p className="text-xs text-slate-800 dark:text-slate-100 whitespace-pre-line bg-slate-50 dark:bg-slate-900/60 p-2.5 rounded-xl border border-slate-100 dark:border-slate-800">
                          {item.content}
                        </p>
                      )}

                      {item.hasImage && item.adminImageUrl && (
                        <div className="space-y-1">
                          <div className="text-[10px] font-bold text-slate-500 flex items-center gap-1">
                            <Eye size={11} />
                            <span>Quarantined / Private Image Preview (Admin-Only Gated Endpoint)</span>
                          </div>
                          <img
                            src={resolveAssetUrl(item.adminImageUrl)}
                            alt="Moderated upload"
                            className="max-h-40 rounded-xl border border-slate-200 dark:border-slate-700 object-contain bg-slate-100 dark:bg-slate-900"
                          />
                        </div>
                      )}

                      {(item.aiReason || (item.reportReasons && item.reportReasons.length > 0)) && (
                        <div className="text-[11px] text-slate-500 dark:text-slate-400 space-y-0.5">
                          {item.aiReason && (
                            <div>
                              <strong>AI/Rule Flag ({item.moderationCategory || 'N/A'}):</strong> {item.aiReason}
                            </div>
                          )}
                          {item.reportReasons?.length > 0 && (
                            <div className="text-rose-600 dark:text-rose-400">
                              <strong>Reports ({item.reportCount}):</strong>{' '}
                              {item.reportReasons.map((r) => r.reason).join(' · ')}
                            </div>
                          )}
                        </div>
                      )}

                      <div className="flex flex-wrap items-center gap-1.5 pt-1">
                        {item.moderationStatus !== 'APPROVED' && (
                          <button
                            type="button"
                            disabled={actionLoading}
                            onClick={() => handleModerateItem(item, item.moderationStatus === 'UNDER_REVIEW' ? 'restore' : 'approve')}
                            className="px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold flex items-center gap-1"
                          >
                            {item.moderationStatus === 'UNDER_REVIEW' ? <RotateCcw size={11} /> : <CheckCircle2 size={11} />}
                            <span>{item.moderationStatus === 'UNDER_REVIEW' ? 'Restore' : 'Approve'}</span>
                          </button>
                        )}
                        {item.moderationStatus !== 'REJECTED' && (
                          <button
                            type="button"
                            disabled={actionLoading}
                            onClick={() => handleModerateItem(item, 'reject')}
                            className="px-2.5 py-1 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-[11px] font-bold flex items-center gap-1"
                          >
                            <XCircle size={11} />
                            <span>Reject</span>
                          </button>
                        )}
                        {item.moderationStatus !== 'REMOVED' && (
                          <button
                            type="button"
                            disabled={actionLoading}
                            onClick={() => handleModerateItem(item, 'remove')}
                            className="px-2.5 py-1 rounded-lg bg-slate-700 hover:bg-slate-800 text-white text-[11px] font-bold flex items-center gap-1"
                          >
                            <Trash2 size={11} />
                            <span>Remove</span>
                          </button>
                        )}
                        <button
                          type="button"
                          disabled={actionLoading}
                          onClick={() => handleToggleSuspend(item)}
                          className={`px-2.5 py-1 rounded-lg text-[11px] font-bold flex items-center gap-1 ${
                            item.isAuthorSuspended
                              ? 'bg-amber-100 text-amber-800 hover:bg-amber-200'
                              : 'bg-amber-600 hover:bg-amber-700 text-white'
                          }`}
                        >
                          <Ban size={11} />
                          <span>{item.isAuthorSuspended ? 'Unsuspend' : 'Suspend Anon'}</span>
                        </button>
                        {item.encryptedIdentityToken && (
                          <button
                            type="button"
                            disabled={actionLoading}
                            onClick={() => handleCopyEncryptedToken(item)}
                            className="px-2.5 py-1 rounded-lg bg-purple-50 dark:bg-purple-950/50 text-purple-700 dark:text-purple-300 border border-purple-200 dark:border-purple-800 text-[11px] font-bold flex items-center gap-1"
                          >
                            <Copy size={11} />
                            <span>Copy Encrypted Token</span>
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {/* Recent Audit Logs */}
              {modAuditLogs.length > 0 && (
                <div className="pt-2 border-t border-slate-100 dark:border-slate-800 space-y-2">
                  <h4 className="text-[11px] font-black uppercase tracking-wider text-slate-400">
                    Moderation & Token Access Audit Log
                  </h4>
                  <div className="space-y-1.5 max-h-40 overflow-y-auto pr-1">
                    {modAuditLogs.slice(0, 20).map((log) => (
                      <div
                        key={log._id}
                        className="p-2 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-100 dark:border-slate-800 text-[11px] flex items-center justify-between gap-2"
                      >
                        <div className="truncate">
                          <span className="font-bold text-slate-700 dark:text-slate-200">{log.action}</span>
                          {log.details && <span className="text-slate-500"> · {log.details}</span>}
                        </div>
                        <span className="text-[10px] text-slate-400 flex-shrink-0">
                          {new Date(log.createdAt).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          ) : activeTab === 'upload' ? (
            /* TAB 3: ADMIN-ONLY TIMETABLE & IA/SEE CIRCULAR EXTRACTOR */
            <div className="space-y-4">
              {timetableRequests.filter((r) => r.status === 'pending').length > 0 && (
                <div className="p-3.5 rounded-2xl bg-amber-50/90 dark:bg-amber-950/35 border border-amber-200 dark:border-amber-800/70 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-black uppercase tracking-wider text-amber-800 dark:text-amber-300">
                      Student Timetable Requests ({timetableRequests.filter((r) => r.status === 'pending').length} Pending)
                    </span>
                  </div>
                  <div className="space-y-1.5 max-h-32 overflow-y-auto">
                    {timetableRequests
                      .filter((r) => r.status === 'pending')
                      .map((req) => (
                        <div
                          key={req._id}
                          className="p-2 rounded-xl bg-white dark:bg-slate-900 border border-amber-200/70 dark:border-amber-800/60 flex items-center justify-between gap-2 text-[11px]"
                        >
                          <div className="min-w-0 truncate">
                            <span className="font-bold text-slate-900 dark:text-white">Sem {req.semester}</span>
                            <span className="text-slate-500"> · {req.department} · by @{req.requesterUsername}</span>
                          </div>
                          <button
                            type="button"
                            onClick={() => {
                              setUploadMode('exam_circular');
                              setUploadData((prev) => ({
                                ...prev,
                                semester: req.semester,
                                department: req.department || 'All Departments'
                              }));
                            }}
                            className="px-2 py-1 rounded-lg bg-purple-600 hover:bg-purple-700 text-white font-bold text-[10px] shrink-0"
                          >
                            Upload Now
                          </button>
                        </div>
                      ))}
                  </div>
                </div>
              )}

              <form onSubmit={handleFileUpload} className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-700 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h4 className="text-xs font-black text-slate-900 dark:text-white uppercase tracking-wider">
                    {uploadMode === 'exam_circular'
                      ? 'Upload IA / SEE Exam Circular (PDF or Image)'
                      : 'Upload Class Timetable (Admin Only)'}
                  </h4>
                  <div className="flex rounded-xl bg-slate-200/80 dark:bg-slate-800 p-0.5 text-[11px] font-bold">
                    <button
                      type="button"
                      onClick={() => setUploadMode('timetable')}
                      className={`px-2.5 py-1 rounded-lg transition-colors ${
                        uploadMode === 'timetable'
                          ? 'bg-white dark:bg-slate-700 text-purple-600 dark:text-white shadow-xs'
                          : 'text-slate-500'
                      }`}
                    >
                      Class Timetable
                    </button>
                    <button
                      type="button"
                      onClick={() => setUploadMode('exam_circular')}
                      className={`px-2.5 py-1 rounded-lg transition-colors ${
                        uploadMode === 'exam_circular'
                          ? 'bg-white dark:bg-slate-700 text-purple-600 dark:text-white shadow-xs'
                          : 'text-slate-500'
                      }`}
                    >
                      IA / SEE Circular
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                      Department
                    </label>
                    <select
                      value={uploadData.department}
                      onChange={(e) => setUploadData({ ...uploadData, department: e.target.value })}
                      className="w-full px-2.5 py-1.5 text-xs rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700"
                    >
                      <option value="All Departments">All Departments (Auto-Detect / Semester-Wide)</option>
                      <option value="Computer Science and Engineering">Computer Science & Engineering (CSE)</option>
                      <option value="Computer Science and Design">Computer Science & Design (CSD)</option>
                      <option value="Information Science and Engineering">Information Science & Engineering (ISE)</option>
                      <option value="Artificial Intelligence and Machine Learning">AI & Machine Learning (AIML)</option>
                      <option value="Electronics and Communication Engineering">Electronics & Communication (ECE)</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                      {uploadMode === 'exam_circular' ? 'Circular Exam Type' : 'Document Type'}
                    </label>
                    {uploadMode === 'exam_circular' ? (
                      <select
                        value={examCircularType}
                        onChange={(e) => setExamCircularType(e.target.value)}
                        className="w-full px-2.5 py-1.5 text-xs rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700"
                      >
                        <option value="auto">Auto-Detect (CIE / IA / SEE)</option>
                        <option value="theory_ia">Theory IA (CIE I / II / III)</option>
                        <option value="see">Semester End Exam (SEE)</option>
                        <option value="lab_ia">Lab IA Schedule</option>
                      </select>
                    ) : (
                      <input
                        type="text"
                        readOnly
                        value="Class Timetable (PDF/Image)"
                        className="w-full px-2.5 py-1.5 text-xs rounded-xl bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 font-semibold text-slate-600 dark:text-slate-300"
                      />
                    )}
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                      Semester
                    </label>
                    <select
                      value={uploadData.semester}
                      onChange={(e) => setUploadData({ ...uploadData, semester: e.target.value })}
                      className="w-full px-2.5 py-1.5 text-xs rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700"
                    >
                      <option value="All Semesters">All Semesters</option>
                      <option value="I">Semester I</option>
                      <option value="II">Semester II</option>
                      <option value="III">Semester III</option>
                      <option value="IV">Semester IV</option>
                      <option value="V">Semester V</option>
                      <option value="VI">Semester VI</option>
                      <option value="VII">Semester VII</option>
                      <option value="VIII">Semester VIII</option>
                    </select>
                  </div>

                  {uploadData.type === 'timetable' && (
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                        Section
                      </label>
                      <select
                        value={uploadData.section}
                        onChange={(e) => setUploadData({ ...uploadData, section: e.target.value })}
                        className="w-full px-2.5 py-1.5 text-xs rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700"
                      >
                        <option value="ALL">All Classes in PDF (Auto-Detect All Pages)</option>
                        <option value="A">Section A only</option>
                        <option value="B">Section B only</option>
                        <option value="C">Section C only</option>
                        <option value="D">Section D only</option>
                      </select>
                    </div>
                  )}

                  <div className={uploadData.type === 'timetable' ? '' : 'sm:col-span-2'}>
                    <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                      Document Title
                    </label>
                    <input
                      type="text"
                      placeholder="e.g. CSE Sem V Sec C Master Timetable"
                      value={uploadData.title}
                      onChange={(e) => setUploadData({ ...uploadData, title: e.target.value })}
                      className="w-full px-3 py-1.5 text-xs rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700"
                    />
                  </div>
                </div>

                {uploadData.type === 'timetable' && (
                  <div className="p-2.5 rounded-xl bg-indigo-50/70 dark:bg-indigo-950/30 border border-indigo-200/70 dark:border-indigo-800/60 flex flex-wrap items-center justify-between gap-2">
                    <label className="flex items-center gap-2 text-[11px] font-semibold text-indigo-800 dark:text-indigo-200 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={uploadData.autoParseInteractive}
                        onChange={(e) => setUploadData({ ...uploadData, autoParseInteractive: e.target.checked })}
                      />
                      <Sparkles size={13} className="text-indigo-600 dark:text-indigo-400" />
                      <span>Auto-extract periods with Gemini AI & update live website timetable</span>
                    </label>
                    <button
                      type="button"
                      onClick={() => setShowTimetableEditor(true)}
                      className="px-2.5 py-1 rounded-lg bg-white dark:bg-slate-800 border border-indigo-200 dark:border-indigo-700 text-[11px] font-bold text-indigo-600 dark:text-indigo-300 hover:bg-indigo-50 flex items-center gap-1"
                    >
                      <Calendar size={12} />
                      <span>Open Grid Preview / Editor</span>
                    </button>
                  </div>
                )}

                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                    {uploadMode === 'exam_circular'
                      ? 'Select IA or SEE Circular PDF / Image'
                      : uploadData.type === 'timetable'
                      ? 'Select Timetable PDF or Image'
                      : 'Select Official PDF File'}
                  </label>
                  <input
                    type="file"
                    accept={uploadMode === 'exam_circular' || uploadData.type === 'timetable' ? '.pdf,.png,.jpg,.jpeg,.webp' : '.pdf'}
                    onChange={(e) => setSelectedFile(e.target.files[0] || null)}
                    className="w-full text-xs text-slate-500 file:mr-3 file:py-1.5 file:px-3 file:rounded-xl file:border-0 file:text-xs file:font-semibold file:bg-purple-100 file:text-purple-700 dark:file:bg-purple-950 dark:file:text-purple-300 hover:file:bg-purple-200 cursor-pointer"
                  />
                </div>

                <button
                  type="submit"
                  disabled={uploading}
                  className="w-full py-2 rounded-xl bg-purple-600 hover:bg-purple-700 text-white font-bold text-xs shadow-md shadow-purple-500/20 disabled:opacity-50 transition-colors flex items-center justify-center gap-1.5"
                >
                  <Upload size={14} />
                  <span>
                    {uploading
                      ? uploadMode === 'exam_circular'
                        ? 'Extracting IA / SEE Circular...'
                        : 'Extracting Timetable...'
                      : uploadMode === 'exam_circular'
                      ? 'Extract & Publish IA / SEE Schedule'
                      : 'Upload & Extract Timetable'}
                  </span>
                </button>
              </form>

              {/* Published Documents List */}
              <div className="space-y-2 pt-2">
                <h4 className="text-xs font-black text-slate-900 dark:text-white uppercase tracking-wider flex items-center gap-1.5">
                  <FolderOpen size={14} className="text-purple-600" />
                  <span>Timetable Imports ({documents.filter((d) => d.type === 'timetable').length})</span>
                </h4>

                {documents.filter((d) => d.type === 'timetable').map((doc) => (
                  <div
                    key={doc._id}
                    className="p-3 rounded-2xl bg-white dark:bg-slate-800/80 border border-slate-200/80 dark:border-slate-700/60 shadow-xs flex items-center justify-between"
                  >
                    <div className="flex items-center gap-3">
                      <div className="w-8 h-8 rounded-xl bg-purple-50 dark:bg-purple-950/60 text-purple-600 dark:text-purple-400 flex items-center justify-center shrink-0">
                        <FileText size={16} />
                      </div>
                      <div>
                        <p className="text-xs font-bold text-slate-900 dark:text-white line-clamp-1">{doc.title}</p>
                        <p className="text-[10px] text-slate-400">
                          {doc.department} • {doc.semester} • TIMETABLE
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        disabled={syncingDocId === doc._id}
                        onClick={async () => {
                          setSyncingDocId(doc._id);
                          setMessage('');
                          try {
                            const res = await api.post(`/attendance/timetable/parse-document/${doc._id}`, {
                              allClasses: true
                            });
                            setMessage(res.data.message);
                          } catch (err) {
                            setMessage(err.response?.data?.message || 'Failed to extract timetable cards from PDF.');
                          } finally {
                            setSyncingDocId(null);
                          }
                        }}
                        className="px-2.5 py-1 text-[11px] font-bold rounded-lg bg-purple-600 hover:bg-purple-700 disabled:opacity-50 text-white flex items-center gap-1"
                      >
                        <Sparkles size={11} />
                        <span>{syncingDocId === doc._id ? 'Extracting All...' : 'Extract All Classes'}</span>
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ) : activeTab === 'manual_exams' ? (
            /* TAB 4: MANUAL (NO-AI) EXAM SCHEDULE EDITOR */
            <div className="space-y-4">
              <div className="p-3.5 rounded-2xl bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800/60 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h4 className="text-xs font-black text-emerald-900 dark:text-emerald-200">
                    Manual Exam Schedule Editor (No AI)
                  </h4>
                  <p className="text-[11px] text-emerald-700 dark:text-emerald-300/80">
                    Directly add, update, or remove Theory IA, Lab IA, or SEE dates and lab rooms in Neon DB.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => loadManualSchedule(manualSem, manualDept)}
                  className="px-2.5 py-1.5 rounded-xl bg-white dark:bg-slate-800 border border-emerald-200 dark:border-emerald-700 text-[11px] font-bold text-emerald-700 dark:text-emerald-300 flex items-center gap-1"
                >
                  <RefreshCw size={12} />
                  <span>Reload</span>
                </button>
              </div>

              {/* Filter selectors */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                    Semester
                  </label>
                  <select
                    value={manualSem}
                    onChange={(e) => {
                      setManualSem(e.target.value);
                      resetManualForm();
                    }}
                    className="w-full px-2.5 py-1.5 text-xs rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700"
                  >
                    {['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII'].map((s) => (
                      <option key={s} value={s}>Semester {s}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                    Exam Type
                  </label>
                  <select
                    value={manualCategory}
                    onChange={(e) => {
                      setManualCategory(e.target.value);
                      resetManualForm();
                    }}
                    className="w-full px-2.5 py-1.5 text-xs rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700"
                  >
                    <option value="theory_ia">Theory IA / CIE</option>
                    <option value="lab_ia">Lab IA / Practical</option>
                    <option value="see">Semester End Exam (SEE)</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                    Scope
                  </label>
                  <select
                    value={manualDept}
                    onChange={(e) => setManualDept(e.target.value)}
                    className="w-full px-2.5 py-1.5 text-xs rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700"
                  >
                    <option value="All Departments">All Departments (Master)</option>
                    <option value="Computer Science and Engineering">CSE</option>
                    <option value="Computer Science and Design">CSD</option>
                    <option value="Information Science and Engineering">ISE</option>
                    <option value="Artificial Intelligence and Machine Learning">AIML</option>
                    <option value="Electronics and Communication Engineering">ECE</option>
                    <option value="Mechanical Engineering">ME</option>
                    <option value="Civil Engineering">Civil</option>
                  </select>
                </div>
              </div>

              {/* Add / Edit Entry Form */}
              <form
                onSubmit={handleManualSave}
                className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700/60 space-y-3"
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs font-black text-slate-800 dark:text-white">
                    {manualEditIndex !== null ? 'Edit Existing Exam Entry' : 'Add New Exam Entry'}
                  </span>
                  {manualEditIndex !== null && (
                    <button
                      type="button"
                      onClick={resetManualForm}
                      className="text-[11px] font-bold text-slate-500 hover:text-slate-800"
                    >
                      Cancel Edit
                    </button>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  <input
                    type="text"
                    placeholder="Subject Code (e.g. BEFMK506)"
                    value={manualEntry.code}
                    onChange={(e) => setManualEntry({ ...manualEntry, code: e.target.value })}
                    className="px-2.5 py-1.5 text-xs rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700"
                  />
                  <input
                    type="text"
                    required
                    placeholder="Subject Name *"
                    value={manualEntry.name}
                    onChange={(e) => setManualEntry({ ...manualEntry, name: e.target.value })}
                    className="sm:col-span-2 px-2.5 py-1.5 text-xs rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-4 gap-2.5">
                  <input
                    type="date"
                    required
                    value={manualEntry.examDate}
                    onChange={(e) => setManualEntry({ ...manualEntry, examDate: e.target.value })}
                    className="px-2.5 py-1.5 text-xs rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700"
                  />
                  <input
                    type="text"
                    placeholder="Start (e.g. 10:00 AM)"
                    value={manualEntry.startTime}
                    onChange={(e) => setManualEntry({ ...manualEntry, startTime: e.target.value })}
                    className="px-2.5 py-1.5 text-xs rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700"
                  />
                  <input
                    type="text"
                    placeholder="End (e.g. 11:00 AM)"
                    value={manualEntry.endTime}
                    onChange={(e) => setManualEntry({ ...manualEntry, endTime: e.target.value })}
                    className="px-2.5 py-1.5 text-xs rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700"
                  />
                  {manualCategory === 'lab_ia' ? (
                    <input
                      type="text"
                      placeholder="Batch (ALL / B1 / B2)"
                      value={manualEntry.batch}
                      onChange={(e) => setManualEntry({ ...manualEntry, batch: e.target.value })}
                      className="px-2.5 py-1.5 text-xs rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700"
                    />
                  ) : (
                    <input
                      type="text"
                      placeholder="Rooms (optional)"
                      value={manualEntry.room}
                      onChange={(e) => setManualEntry({ ...manualEntry, room: e.target.value })}
                      className="px-2.5 py-1.5 text-xs rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700"
                    />
                  )}
                </div>

                {manualCategory === 'lab_ia' && (
                  <input
                    type="text"
                    placeholder="Lab Rooms (e.g. 310, 311, 312...)"
                    value={manualEntry.room}
                    onChange={(e) => setManualEntry({ ...manualEntry, room: e.target.value })}
                    className="w-full px-2.5 py-1.5 text-xs rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700"
                  />
                )}

                <button
                  type="submit"
                  disabled={manualSaving}
                  className="px-4 py-2 rounded-xl bg-purple-600 hover:bg-purple-700 disabled:opacity-50 text-white text-xs font-bold flex items-center gap-1.5"
                >
                  <Plus size={14} />
                  <span>
                    {manualSaving
                      ? 'Saving...'
                      : manualEditIndex !== null
                      ? 'Update Exam Entry'
                      : 'Add Exam Entry (Save Live)'}
                  </span>
                </button>
              </form>

              {/* Current Stored Entries List */}
              {(() => {
                const list =
                  manualCategory === 'lab_ia'
                    ? manualSchedule?.labIa || []
                    : manualCategory === 'see'
                    ? manualSchedule?.seeSchedule?.allExams || manualSchedule?.seeSchedule?.exams || []
                    : manualSchedule?.allCircularSubjects?.length > 0
                    ? manualSchedule.allCircularSubjects
                    : manualSchedule?.theoryIa || [];

                if (manualLoading) {
                  return <div className="py-6 text-center text-xs text-slate-400">Loading entries...</div>;
                }
                if (list.length === 0) {
                  return (
                    <div className="py-6 text-center text-xs text-slate-400 border border-dashed border-slate-200 dark:border-slate-700 rounded-2xl">
                      No entries stored yet for Sem {manualSem} ({manualCategory}). Use the form above to add manually.
                    </div>
                  );
                }
                return (
                  <div className="space-y-2 max-h-64 overflow-y-auto pr-1">
                    {list.map((item, idx) => (
                      <div
                        key={`${item.code || 'row'}-${idx}`}
                        className="p-2.5 rounded-xl bg-white dark:bg-slate-800 border border-slate-200/80 dark:border-slate-700 flex items-center justify-between gap-2"
                      >
                        <div className="min-w-0">
                          <p className="text-xs font-bold text-slate-900 dark:text-white truncate">
                            {item.code ? `${item.code} • ` : ''}
                            {item.name}
                          </p>
                          <p className="text-[11px] text-slate-500">
                            {item.examDate}
                            {item.startTime ? ` • ${item.startTime}${item.endTime ? ` - ${item.endTime}` : ''}` : ''}
                            {item.room ? ` • Rooms: ${item.room}` : ''}
                          </p>
                        </div>
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() => {
                              setManualEditIndex(idx);
                              setManualEntry({
                                code: item.code || '',
                                name: item.name || '',
                                examDate: item.examDate || '',
                                startTime: item.startTime || '',
                                endTime: item.endTime || '',
                                room:
                                  typeof item.room === 'string'
                                    ? item.room
                                    : item.labRoomsByDept?.[manualDept] ||
                                      item.labRoomsByDept?.['All Departments'] ||
                                      '',
                                batch: item.batch || 'ALL'
                              });
                            }}
                            className="p-1.5 rounded-lg bg-slate-100 dark:bg-slate-700 text-slate-600 dark:text-slate-200 hover:text-indigo-600"
                            title="Edit entry"
                          >
                            <Edit2 size={13} />
                          </button>
                          <button
                            type="button"
                            disabled={manualSaving}
                            onClick={() => handleManualDelete(idx)}
                            className="p-1.5 rounded-lg bg-rose-50 dark:bg-rose-950/50 text-rose-600 hover:bg-rose-100"
                            title="Delete entry"
                          >
                            <Trash2 size={13} />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                );
              })()}
            </div>
          ) : (
            /* TAB 5: SITE ANALYTICS & VISITORS */
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h4 className="text-xs font-black text-slate-900 dark:text-white uppercase tracking-wider flex items-center gap-1.5">
                    <BarChart3 size={14} className="text-purple-600" />
                    <span>Website Traffic &amp; Student Adoption</span>
                  </h4>
                  <p className="text-[11px] text-slate-400">
                    Tracking daily unique visitors (guests + signed-in users) since {analyticsData?.allTime?.trackingSince || 'today'}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={loadAdminData}
                  className="px-2.5 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-[11px] font-bold text-slate-600 dark:text-slate-300 hover:bg-slate-200 flex items-center gap-1"
                >
                  <RefreshCw size={12} />
                  <span>Refresh</span>
                </button>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                <div className="p-3 rounded-2xl bg-indigo-50/70 dark:bg-indigo-950/40 border border-indigo-200/70 dark:border-indigo-800/60">
                  <span className="text-[10px] font-bold uppercase text-indigo-600 dark:text-indigo-300">Today Visitors</span>
                  <p className="text-xl font-black text-slate-900 dark:text-white mt-0.5">
                    {analyticsData?.today?.uniqueVisitors ?? 0}
                  </p>
                  <span className="text-[10px] text-slate-500">
                    {analyticsData?.today?.signedInUsers ?? 0} signed-in • {analyticsData?.today?.guestVisitors ?? 0} guests
                  </span>
                </div>
                <div className="p-3 rounded-2xl bg-emerald-50/70 dark:bg-emerald-950/40 border border-emerald-200/70 dark:border-emerald-800/60">
                  <span className="text-[10px] font-bold uppercase text-emerald-600 dark:text-emerald-300">7-Day Visitors</span>
                  <p className="text-xl font-black text-slate-900 dark:text-white mt-0.5">
                    {analyticsData?.last7Days?.uniqueVisitors ?? 0}
                  </p>
                  <span className="text-[10px] text-slate-500">
                    {analyticsData?.last7Days?.pageViews ?? 0} page views
                  </span>
                </div>
                <div className="p-3 rounded-2xl bg-purple-50/70 dark:bg-purple-950/40 border border-purple-200/70 dark:border-purple-800/60">
                  <span className="text-[10px] font-bold uppercase text-purple-600 dark:text-purple-300">All-Time Visitors</span>
                  <p className="text-xl font-black text-slate-900 dark:text-white mt-0.5">
                    {analyticsData?.allTime?.uniqueVisitors ?? 0}
                  </p>
                  <span className="text-[10px] text-slate-500">
                    {analyticsData?.allTime?.pageViews ?? 0} total views
                  </span>
                </div>
                <div className="p-3 rounded-2xl bg-amber-50/70 dark:bg-amber-950/40 border border-amber-200/70 dark:border-amber-800/60">
                  <span className="text-[10px] font-bold uppercase text-amber-700 dark:text-amber-300">Accounts &amp; Syncs</span>
                  <p className="text-xl font-black text-slate-900 dark:text-white mt-0.5">
                    {analyticsData?.platform?.totalUsers ?? 0}
                  </p>
                  <span className="text-[10px] text-slate-500">
                    {analyticsData?.platform?.portalSyncs ?? 0} portal syncs • {analyticsData?.platform?.pushSubscribers ?? 0} push
                  </span>
                </div>
              </div>

              {/* Last 7 Days Daily Breakdown */}
              <div className="p-3.5 rounded-2xl bg-white dark:bg-slate-800/80 border border-slate-200/80 dark:border-slate-700 space-y-2">
                <h5 className="text-[11px] font-black uppercase tracking-wider text-slate-700 dark:text-slate-300">
                  Last 7 Days (IST)
                </h5>
                <div className="space-y-1.5">
                  {(analyticsData?.last7Days?.daily || []).map((d) => {
                    const maxV = Math.max(
                      1,
                      ...(analyticsData?.last7Days?.daily || []).map((x) => x.uniqueVisitors || 0)
                    );
                    const pct = Math.round(((d.uniqueVisitors || 0) / maxV) * 100);
                    return (
                      <div key={d.dateKey} className="flex items-center gap-2.5 text-[11px]">
                        <span className="w-20 font-mono text-slate-500 shrink-0">{d.dateKey.slice(5)}</span>
                        <div className="flex-1 h-2 rounded-full bg-slate-100 dark:bg-slate-700 overflow-hidden">
                          <div className="h-full bg-indigo-600 rounded-full" style={{ width: `${pct}%` }} />
                        </div>
                        <span className="w-28 text-right font-semibold text-slate-700 dark:text-slate-200 shrink-0">
                          {d.uniqueVisitors} uniq ({d.pageViews} views)
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Top Pages & Registered Users */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="p-3.5 rounded-2xl bg-white dark:bg-slate-800/80 border border-slate-200/80 dark:border-slate-700 space-y-2">
                  <h5 className="text-[11px] font-black uppercase tracking-wider text-slate-700 dark:text-slate-300">
                    Top Pages Visited
                  </h5>
                  {(analyticsData?.topPaths || []).length === 0 ? (
                    <p className="text-[11px] text-slate-400">Visits will appear here after deploy.</p>
                  ) : (
                    <div className="space-y-1">
                      {(analyticsData?.topPaths || []).map((p) => (
                        <div key={p.path} className="flex items-center justify-between text-xs">
                          <span className="font-mono text-[11px] text-slate-600 dark:text-slate-300 truncate">{p.path}</span>
                          <span className="font-bold text-indigo-600 dark:text-indigo-400">{p.views}</span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <div className="p-3.5 rounded-2xl bg-white dark:bg-slate-800/80 border border-slate-200/80 dark:border-slate-700 space-y-2">
                  <h5 className="text-[11px] font-black uppercase tracking-wider text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                    <Users size={12} className="text-purple-600" />
                    <span>Registered Users ({analyticsData?.platform?.totalUsers ?? 0})</span>
                  </h5>
                  <div className="space-y-1.5 max-h-36 overflow-y-auto pr-1">
                    {(analyticsData?.recentUsers || []).map((u) => (
                      <div key={u._id} className="flex items-center justify-between text-[11px] gap-2">
                        <span className="font-semibold text-slate-800 dark:text-slate-200 truncate">
                          {u.fullName || u.username} <span className="text-slate-400">@{u.username}</span>
                        </span>
                        <span className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-700 text-[9px] font-bold uppercase text-slate-600 dark:text-slate-300 shrink-0">
                          {u.role}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>

      <TimetableImporterModal
        isOpen={showTimetableEditor}
        onClose={() => setShowTimetableEditor(false)}
        user={user}
        onSaved={(tt) => {
          setMessage(`✓ Published live timetable for ${tt.department} • Sem ${tt.semester} • Sec ${tt.section}!`);
          loadAdminData();
        }}
      />
    </div>,
    document.body
  );
}
