import React, { useState, useEffect } from 'react';
import {
  TrendingUp,
  Calculator,
  Save,
  CheckCircle2,
  RefreshCw,
  History,
  Lock,
  Check,
  BarChart3
} from 'lucide-react';
import api from '../services/api';
import AtriaPortalSyncModal from '../components/AtriaPortalSyncModal';
import { getTabCache, setTabCache } from '../utils/tabCache';

const SHORT_COURSE_NAMES = {
  'BAICB501': 'AI & Applications',
  'BCNSB502': 'Networks & Security',
  'BIDAB503': 'Data Analytics',
  'BSTQAB515A': 'Testing & QA',
  'BSTQB515A': 'Testing & QA',
  'BEFMK506': 'Economics & Mgmt',
  'BRMIK504': 'Research & IPR',
  'BRALB507': 'React & Node Lab'
};

export default function GpaPredictorPage() {
  const initialGpaCache = getTabCache('gpa_v1');
  const [courses, setCourses] = useState(() => initialGpaCache?.courses || []);
  const [pastSemesters, setPastSemesters] = useState(() =>
    initialGpaCache?.pastSemesters && initialGpaCache.pastSemesters.length > 0
      ? initialGpaCache.pastSemesters
      : [
          { semester: 'Sem 1', sgpa: 8.20, credits: 20 },
          { semester: 'Sem 2', sgpa: 8.45, credits: 20 },
          { semester: 'Sem 3', sgpa: 8.60, credits: 22 },
          { semester: 'Sem 4', sgpa: 8.52, credits: 22 }
        ]
  );
  const [useDetailedPastSemesters, setUseDetailedPastSemesters] = useState(() =>
    Boolean(initialGpaCache?.useDetailedPastSemesters)
  );
  const [previousCgpaInput, setPreviousCgpaInput] = useState(() => initialGpaCache?.previousCgpa ?? 8.45);
  const [previousCreditsInput, setPreviousCreditsInput] = useState(() => initialGpaCache?.previousCredits ?? 84);
  const [targetGpa, setTargetGpa] = useState(() => initialGpaCache?.targetGpa || 8.5);
  const [analysis, setAnalysis] = useState(() => initialGpaCache?.analysis || null);
  const [loading, setLoading] = useState(() => !initialGpaCache);
  const [saving, setSaving] = useState(false);
  const [syncModalOpen, setSyncModalOpen] = useState(false);
  const [successMsg, setSuccessMsg] = useState('');
  const [isPortalSynced, setIsPortalSynced] = useState(() => initialGpaCache?.isPortalSynced ?? true);

  const loadGpaProfile = async () => {
    try {
      const res = await api.get('/gpa');
      const loadedCourses = res.data.courses || [];
      setCourses(loadedCourses);
      if (res.data.pastSemesters && res.data.pastSemesters.length > 0) {
        setPastSemesters(res.data.pastSemesters);
      }
      setUseDetailedPastSemesters(Boolean(res.data.useDetailedPastSemesters));
      setPreviousCgpaInput(res.data.previousCgpa ?? 8.45);
      setPreviousCreditsInput(res.data.previousCredits ?? 84);
      setTargetGpa(res.data.targetGpa || 8.5);
      setIsPortalSynced(res.data.isPortalSynced ?? true);
      setAnalysis(res.data.analysis);
      setTabCache('gpa_v1', res.data);
    } catch (err) {
      console.error('Failed to load GPA profile:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadGpaProfile();
  }, []);

  // Real-time calculation with VTU 2-IA evaluation rules:
  // Scaled IA = (IA1 + IA2) / 4 (out of 30)
  // Assignment marks = out of 20
  // Total CIE = Scaled IA + Assignment (out of 50, strictly locked)
  // Projected Course Total = Total CIE (50) + Estimated SEE (50) = 100
  function recalculateLocally(
    currentCourses,
    currentPastSemesters,
    cgpaConfig = {
      useDetailed: useDetailedPastSemesters,
      prevCgpa: previousCgpaInput,
      prevCredits: previousCreditsInput
    }
  ) {
    let totalCurrentCredits = 0;
    let weightedPointsSum = 0;

    const subjects = currentCourses.map((c) => {
      const credits = Number(c.credits) || 3;
      totalCurrentCredits += credits;

      const maxIa = Number(c.maxIa) || 60;

      // Handle null unreleased marks gracefully
      const rawIa1 = c.ia1;
      const isIa1Null = rawIa1 === null || rawIa1 === undefined;
      const effectiveIa1 = isIa1Null
        ? Number(c.projectedIa1 !== undefined && c.projectedIa1 !== null ? c.projectedIa1 : 42)
        : Number(rawIa1);

      const rawIa2 = c.ia2;
      const isIa2Null = rawIa2 === null || rawIa2 === undefined;
      const effectiveIa2 = isIa2Null ? (maxIa === 40 ? 30 : 44) : Number(rawIa2);

      // (IA1 + IA2) / 4 scales max 120 marks to 30 marks (proportional for other maxIa)
      const scaledTestMarks = maxIa === 60
        ? Number(((effectiveIa1 + effectiveIa2) / 4).toFixed(2))
        : Number((((effectiveIa1 + effectiveIa2) / (2 * maxIa)) * 30).toFixed(2));

      // Assignment marks out of 20
      const rawAssign = c.assignment;
      const isAssignNull = rawAssign === null || rawAssign === undefined;
      const assignmentMarks = isAssignNull ? 18 : Math.min(Math.max(Number(rawAssign), 0), 20);

      // Total Internal (CIE) out of 50 marks (LOCKED & AUTO-COMPUTED)
      const totalCie = Number(Math.min(scaledTestMarks + assignmentMarks, 50).toFixed(1));

      // Estimated SEE marks out of 50
      const userProjectedSee = Math.min(Math.max(Number(c.projectedSee !== undefined && c.projectedSee !== null ? c.projectedSee : 40), 0), 50);

      // Total Course Score out of 100 = CIE (50) + SEE (50)
      const finalProjectedTotal = Number(Math.min(totalCie + userProjectedSee, 100).toFixed(1));

      // Passing criteria: SEE >= 18/50 and finalProjectedTotal >= 40
      let projectedGradePoint = 10;
      let gradeLabel = 'O';
      if (userProjectedSee < 18 || finalProjectedTotal < 40) {
        projectedGradePoint = 0;
        gradeLabel = 'F';
      } else if (finalProjectedTotal < 50) {
        projectedGradePoint = 4;
        gradeLabel = 'P';
      } else if (finalProjectedTotal < 55) {
        projectedGradePoint = 5;
        gradeLabel = 'C';
      } else if (finalProjectedTotal < 60) {
        projectedGradePoint = 6;
        gradeLabel = 'B';
      } else if (finalProjectedTotal < 70) {
        projectedGradePoint = 7;
        gradeLabel = 'B+';
      } else if (finalProjectedTotal < 80) {
        projectedGradePoint = 8;
        gradeLabel = 'A';
      } else if (finalProjectedTotal < 90) {
        projectedGradePoint = 9;
        gradeLabel = 'A+';
      }

      weightedPointsSum += projectedGradePoint * credits;

      const calculateNeededSee = (targetScore) => {
        const needed = targetScore - totalCie;
        if (needed > 50) return { marks: null, possible: false, message: 'Unachievable' };
        if (needed <= 18) return { marks: 18, possible: true, message: '18/50 (Pass)' };
        return { marks: Math.ceil(needed), possible: true, message: `${Math.ceil(needed)}/50 in SEE` };
      };

      return {
        code: c.code,
        name: c.name,
        credits,
        maxIa,
        ia1: rawIa1,
        projectedIa1: c.projectedIa1 ?? null,
        ia1IsPending: isIa1Null,
        ia1IsSynced: c.ia1IsSynced ?? true,
        ia2: rawIa2,
        ia2IsSynced: c.ia2IsSynced ?? false,
        attendancePct: c.attendancePct || 80,
        scaledTestMarks,
        assignmentMarks,
        assignmentIsSynced: c.assignmentIsSynced ?? false,
        totalCie,
        userProjectedSee,
        finalProjectedTotal,
        projectedGradePoint,
        gradeLabel,
        seeRequirement: {
          gradeO: calculateNeededSee(90),
          gradeAplus: calculateNeededSee(80),
          gradeA: calculateNeededSee(70)
        }
      };
    });

    const predictedSgpa = totalCurrentCredits > 0
      ? Number((weightedPointsSum / totalCurrentCredits).toFixed(2))
      : 0;

    let totalPastCredits = 0;
    let totalPastWeighted = 0;
    let previousCgpa = 0;

    if (cgpaConfig.useDetailed && currentPastSemesters.length > 0) {
      currentPastSemesters.forEach((sem) => {
        const cr = Math.max(0, Number(sem.credits) || 0);
        const sg = Math.min(10, Math.max(0, Number(sem.sgpa) || 0));
        totalPastCredits += cr;
        totalPastWeighted += cr * sg;
      });
      previousCgpa = totalPastCredits > 0
        ? Number((totalPastWeighted / totalPastCredits).toFixed(2))
        : predictedSgpa;
    } else {
      totalPastCredits = Math.max(0, Number(cgpaConfig.prevCredits) || 0);
      previousCgpa = Number(Math.min(10, Math.max(0, Number(cgpaConfig.prevCgpa) || 0)).toFixed(2));
      totalPastWeighted = totalPastCredits * previousCgpa;
    }

    const totalOverallCredits = totalPastCredits + totalCurrentCredits;
    const predictedCgpa = totalOverallCredits > 0
      ? Number(((totalPastWeighted + weightedPointsSum) / totalOverallCredits).toFixed(2))
      : predictedSgpa;

    const semestersTrend = cgpaConfig.useDetailed
      ? [
          ...currentPastSemesters.map((s) => ({
            name: s.semester,
            gpa: Number(s.sgpa) || 0,
            credits: s.credits,
            isPredicted: false
          })),
          { name: 'Current (Pred)', gpa: predictedSgpa, credits: totalCurrentCredits, isPredicted: true }
        ]
      : [
          { name: 'Prev CGPA', gpa: previousCgpa, credits: totalPastCredits, isPredicted: false },
          { name: 'Sem SGPA', gpa: predictedSgpa, credits: totalCurrentCredits, isPredicted: true },
          { name: 'New CGPA', gpa: predictedCgpa, credits: totalOverallCredits, isPredicted: true }
        ];

    setAnalysis({
      totalCredits: totalCurrentCredits,
      predictedSgpa,
      previousCgpa,
      predictedCgpa,
      cgpaChange: Number((predictedCgpa - previousCgpa).toFixed(2)),
      subjects,
      semestersTrend
    });
  }

  const handleCourseChange = (idx, field, value) => {
    const updated = [...courses];
    const parsedVal = value === '' || value === null ? null : Number(value);
    updated[idx] = { ...updated[idx], [field]: parsedVal };
    setCourses(updated);
    recalculateLocally(updated, pastSemesters);
  };

  const handlePastSemChange = (idx, field, value) => {
    const updated = [...pastSemesters];
    updated[idx] = { ...updated[idx], [field]: Number(value) || 0 };
    setPastSemesters(updated);
    recalculateLocally(courses, updated, {
      useDetailed: useDetailedPastSemesters,
      prevCgpa: previousCgpaInput,
      prevCredits: previousCreditsInput
    });
  };

  const handlePreviousCgpaChange = (value) => {
    const parsed = value === '' ? 0 : Math.min(10, Math.max(0, Number(value)));
    setPreviousCgpaInput(parsed);
    recalculateLocally(courses, pastSemesters, {
      useDetailed: useDetailedPastSemesters,
      prevCgpa: parsed,
      prevCredits: previousCreditsInput
    });
  };

  const handlePreviousCreditsChange = (value) => {
    const parsed = value === '' ? 0 : Math.max(0, Number(value));
    setPreviousCreditsInput(parsed);
    recalculateLocally(courses, pastSemesters, {
      useDetailed: useDetailedPastSemesters,
      prevCgpa: previousCgpaInput,
      prevCredits: parsed
    });
  };

  const handleToggleDetailedPast = () => {
    const next = !useDetailedPastSemesters;
    setUseDetailedPastSemesters(next);
    recalculateLocally(courses, pastSemesters, {
      useDetailed: next,
      prevCgpa: previousCgpaInput,
      prevCredits: previousCreditsInput
    });
  };

  const handleSyncPortal = async () => {
    setSyncing(true);
    setSuccessMsg('');
    try {
      const res = await api.post('/gpa/sync-portal', {});
      setCourses(res.data.courses || []);
      setAnalysis(res.data.analysis);
      setIsPortalSynced(true);
      setSuccessMsg('✓ Live marks downloaded & synced from Atria Digital Campus!');
      setTimeout(() => setSuccessMsg(''), 4000);
    } catch (err) {
      alert('Failed to sync portal marks.');
    } finally {
      setSyncing(false);
    }
  };

  const handleSaveAndCalculate = async (e) => {
    if (e) e.preventDefault();
    setSaving(true);
    setSuccessMsg('');
    try {
      const res = await api.post('/gpa', {
        courses,
        pastSemesters,
        useDetailedPastSemesters,
        previousCgpa: previousCgpaInput,
        previousCredits: previousCreditsInput,
        targetGpa,
        isPortalSynced
      });
      setAnalysis(res.data.analysis);
      setSuccessMsg('Academic marks & calculations saved successfully!');
      setTimeout(() => setSuccessMsg(''), 3500);
    } catch (err) {
      alert('Failed to save profile.');
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return <div className="text-center py-20 text-xs text-slate-400">Loading GPA analysis engine...</div>;
  }

  return (
    <div className="space-y-5">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-black text-slate-900 dark:text-white tracking-tight flex items-center gap-2">
            <TrendingUp size={22} className="text-indigo-600" />
            GPA Predictor
          </h1>
          <p className="text-[11px] sm:text-xs text-slate-400 font-medium mt-0.5">
            Enter pending IA1, remaining IA2, assignment & estimated SEE to calculate semester GPA
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <button
            onClick={() => setSyncModalOpen(true)}
            className="px-3 py-1.5 rounded-xl bg-blue-50 dark:bg-blue-950/60 border border-blue-200 dark:border-blue-800 text-blue-700 dark:text-blue-300 font-bold text-xs hover:bg-blue-100 transition-colors flex items-center gap-1.5 shadow-xs"
          >
            <RefreshCw size={12} />
            <span>⚡ Sync Portal</span>
          </button>

          <button
            onClick={handleSaveAndCalculate}
            disabled={saving}
            className="px-3.5 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-semibold text-xs transition-colors flex items-center gap-1.5 shadow-xs"
          >
            <Save size={13} />
            <span>{saving ? 'Saving...' : 'Save Profile'}</span>
          </button>
        </div>
      </div>

      {successMsg && (
        <div className="p-3 rounded-2xl bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-200 text-xs font-semibold flex items-center gap-2 animate-in fade-in">
          <CheckCircle2 size={15} className="text-emerald-500 shrink-0" />
          <span>{successMsg}</span>
        </div>
      )}

      {/* Compact Top Prediction Summary Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        {/* Card 1: Projected SGPA */}
        <div className="p-3.5 rounded-2xl bg-gradient-to-br from-indigo-50 to-indigo-100/70 dark:from-indigo-950/40 dark:to-indigo-900/30 border border-indigo-200/80 dark:border-indigo-800/60">
          <span className="text-[10px] font-black uppercase tracking-wider text-indigo-700 dark:text-indigo-300 block">
            Projected SGPA
          </span>
          <div className="flex items-baseline gap-1 mt-1">
            <span className="text-2xl font-black text-indigo-950 dark:text-indigo-100">
              {analysis?.predictedSgpa || 8.86}
            </span>
            <span className="text-[10px] font-bold text-slate-500">/ 10</span>
          </div>
          <span className="text-[10px] text-indigo-600 dark:text-indigo-400 mt-0.5 block">
            Sem V Projected
          </span>
        </div>

        {/* Card 2: Cumulative CGPA */}
        <div className="p-3.5 rounded-2xl bg-gradient-to-br from-amber-50 to-amber-100/70 dark:from-amber-950/40 dark:to-amber-900/30 border border-amber-200/80 dark:border-amber-800/60">
          <span className="text-[10px] font-black uppercase tracking-wider text-amber-700 dark:text-amber-300 block">
            Cumulative CGPA
          </span>
          <div className="flex items-baseline gap-1.5 mt-1">
            <span className="text-2xl font-black text-amber-950 dark:text-amber-100">
              {analysis?.predictedCgpa || 8.53}
            </span>
            <span className="text-[10px] font-bold text-emerald-600">
              {analysis?.cgpaChange >= 0 ? `+${analysis?.cgpaChange}` : `${analysis?.cgpaChange}`}
            </span>
          </div>
          <span className="text-[10px] text-amber-700 dark:text-amber-400 mt-0.5 block">
            Sem 1 to 5 Combined
          </span>
        </div>

        {/* Card 3: Previous CGPA */}
        <div className="p-3.5 rounded-2xl bg-gradient-to-br from-rose-50 to-rose-100/70 dark:from-rose-950/40 dark:to-rose-900/30 border border-rose-200/80 dark:border-rose-800/60">
          <span className="text-[10px] font-black uppercase tracking-wider text-rose-700 dark:text-rose-300 block">
            Previous CGPA
          </span>
          <div className="flex items-baseline gap-1 mt-1">
            <span className="text-2xl font-black text-rose-950 dark:text-rose-100">
              {analysis?.previousCgpa || 8.45}
            </span>
            <span className="text-[10px] font-bold text-slate-500">84 cr</span>
          </div>
          <span className="text-[10px] text-rose-600 dark:text-rose-400 mt-0.5 block">
            Sem 1 to 4 Record
          </span>
        </div>

        {/* Card 4: Total Credits */}
        <div className="p-3.5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 flex flex-col justify-between">
          <span className="text-[10px] font-black uppercase tracking-wider text-slate-400 block">
            Sem V Credits
          </span>
          <div className="flex items-baseline gap-1 mt-1">
            <span className="text-2xl font-black text-slate-900 dark:text-white">
              {analysis?.totalCredits || 20}
            </span>
            <span className="text-[10px] font-bold text-slate-400">Credits</span>
          </div>
          <span className="text-[10px] text-indigo-600 dark:text-indigo-400 mt-0.5 block">
            {courses.length} courses loaded
          </span>
        </div>
      </div>

      {/* COMPACT COURSE-WISE MARKS BREAKDOWN TABLE */}
      <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 shadow-sm overflow-x-auto">
        <div className="flex items-center justify-between mb-3">
          <h2 className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
            <Calculator size={15} className="text-indigo-600" />
            Semester V Marks Breakdown
          </h2>
          <span className="text-[10px] font-mono text-slate-400">
            {courses.length} Courses
          </span>
        </div>

        <table className="w-full text-left border-collapse text-xs">
          <thead>
            <tr className="border-b border-slate-200 dark:border-slate-800 text-[11px] font-semibold text-slate-500 dark:text-slate-400">
              <th className="py-2.5 px-3">Subject</th>
              <th className="py-2.5 px-2 text-center">Cr</th>
              <th className="py-2.5 px-2 text-center">IA-1</th>
              <th className="py-2.5 px-2 text-center">IA-2</th>
              <th className="py-2.5 px-2 text-center">IA / 30</th>
              <th className="py-2.5 px-2 text-center">Assign / 20</th>
              <th className="py-2.5 px-2 text-center">CIE / 50</th>
              <th className="py-2.5 px-2 text-center">SEE / 50</th>
              <th className="py-2.5 px-2 text-center">Total / 100</th>
              <th className="py-2.5 px-2 text-center">Grade</th>
              <th className="py-2.5 px-3 text-left">Target SEE</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
            {courses.map((course, idx) => {
              const pred = analysis?.subjects?.[idx];
              const maxIa = Number(course.maxIa) || 60;
              const rawIa1 = course.ia1;
              const isIa1Null = rawIa1 === null || rawIa1 === undefined;
              const ia1Display = !isIa1Null ? rawIa1 : null;
              const projIa1Val =
                course.projectedIa1 !== undefined && course.projectedIa1 !== null
                  ? course.projectedIa1
                  : '';

              const rawIa2 = course.ia2;
              const isIa2Null = rawIa2 === null || rawIa2 === undefined;
              const ia2Val = !isIa2Null ? rawIa2 : '';

              const rawAssign = course.assignment;
              const isAssignNull = rawAssign === null || rawAssign === undefined;
              const assignVal = !isAssignNull ? rawAssign : '';

              const projSeeVal = course.projectedSee !== undefined && course.projectedSee !== null ? course.projectedSee : 40;

              const effectiveIa1 = !isIa1Null
                ? Number(rawIa1)
                : Number(course.projectedIa1 !== undefined && course.projectedIa1 !== null ? course.projectedIa1 : 42);
              const effectiveIa2 = !isIa2Null ? Number(rawIa2) : (maxIa === 40 ? 30 : 44);
              const scaledIa = (
                pred?.scaledTestMarks !== undefined
                  ? pred.scaledTestMarks
                  : (maxIa === 60 ? (effectiveIa1 + effectiveIa2) / 4 : ((effectiveIa1 + effectiveIa2) / (2 * maxIa)) * 30)
              ).toFixed(1);

              return (
                <tr key={course.code} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40 transition-colors">
                  {/* Short Subject Name & Subtle Code */}
                  <td className="py-2.5 px-3 whitespace-nowrap">
                    <div className="flex flex-col">
                      <span className="font-bold text-slate-900 dark:text-slate-100 text-xs">
                        {SHORT_COURSE_NAMES[course.code] || course.name?.split(' ').slice(0, 3).join(' ') || course.code}
                      </span>
                      <span className="font-mono text-[10px] text-slate-400">
                        {course.code}
                      </span>
                    </div>
                  </td>

                  {/* Credits */}
                  <td className="py-2.5 px-2 text-center font-semibold text-slate-600 dark:text-slate-400">
                    {course.credits}
                  </td>

                  {/* IA-1: Portal Locked if uploaded, Editable with Pending watermark if not uploaded yet */}
                  <td className="py-2.5 px-2 text-center">
                    {ia1Display !== null ? (
                      <span
                        title="Synced from portal"
                        className="font-mono font-bold text-slate-800 dark:text-slate-200 text-xs px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 border border-slate-200/80 dark:border-slate-700 inline-block"
                      >
                        {ia1Display}
                      </span>
                    ) : (
                      <div className="inline-flex flex-col items-center">
                        <div className="relative inline-flex items-center justify-center">
                          <input
                            type="number"
                            min="0"
                            max={maxIa}
                            value={projIa1Val}
                            onChange={(e) =>
                              handleCourseChange(idx, 'projectedIa1', e.target.value === '' ? null : e.target.value)
                            }
                            title="Pending on portal — click to enter estimated IA-1 marks (defaults to 42)"
                            aria-label={`Pending IA-1 marks for ${course.code}`}
                            className="peer w-16 px-1.5 py-0.5 text-center rounded-lg bg-amber-50/40 dark:bg-amber-950/20 border border-dashed border-amber-300 dark:border-amber-700/70 font-semibold text-slate-800 dark:text-slate-100 text-xs focus:outline-none focus:border-indigo-500 focus:border-solid focus:bg-white dark:focus:bg-slate-900 transition-colors [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
                          />
                          {projIa1Val === '' && (
                            <span className="pointer-events-none absolute inset-0 flex items-center justify-center text-[10px] font-semibold tracking-wide text-amber-600/70 dark:text-amber-400/60 peer-focus:opacity-25 transition-opacity select-none">
                              Pending
                            </span>
                          )}
                        </div>
                        {projIa1Val !== '' && (
                          <span className="text-[8px] font-bold uppercase tracking-wider text-amber-600/75 dark:text-amber-400/70 leading-none mt-0.5 select-none">
                            Pending
                          </span>
                        )}
                      </div>
                    )}
                  </td>

                  {/* IA-2: Editable */}
                  <td className="py-2.5 px-2 text-center">
                    <input
                      type="number"
                      min="0"
                      max={maxIa}
                      placeholder="44"
                      value={ia2Val}
                      onChange={(e) => handleCourseChange(idx, 'ia2', e.target.value === '' ? null : e.target.value)}
                      className="w-12 px-1.5 py-0.5 text-center rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-semibold text-slate-800 dark:text-slate-100 text-xs focus:outline-none focus:border-indigo-500 focus:bg-white dark:focus:bg-slate-900 transition-colors"
                    />
                  </td>

                  {/* Scaled IA / 30 */}
                  <td className="py-2.5 px-2 text-center font-mono font-semibold text-slate-600 dark:text-slate-400 text-xs">
                    {scaledIa}
                  </td>

                  {/* Assignment / 20 */}
                  <td className="py-2.5 px-2 text-center">
                    <input
                      type="number"
                      min="0"
                      max="20"
                      placeholder="18"
                      value={assignVal}
                      onChange={(e) => handleCourseChange(idx, 'assignment', e.target.value === '' ? null : e.target.value)}
                      className="w-12 px-1.5 py-0.5 text-center rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-semibold text-slate-800 dark:text-slate-100 text-xs focus:outline-none focus:border-indigo-500 focus:bg-white dark:focus:bg-slate-900 transition-colors"
                    />
                  </td>

                  {/* Total CIE / 50 (Locked) */}
                  <td className="py-2.5 px-2 text-center">
                    <span className="px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 font-bold text-xs inline-flex items-center gap-1">
                      <Lock size={9} className="text-slate-400" />
                      {pred ? pred.totalCie : 42}
                    </span>
                  </td>

                  {/* Estimated SEE / 50 */}
                  <td className="py-2.5 px-2 text-center">
                    <input
                      type="number"
                      min="0"
                      max="50"
                      placeholder="40"
                      value={projSeeVal}
                      onChange={(e) => handleCourseChange(idx, 'projectedSee', e.target.value === '' ? null : e.target.value)}
                      className="w-12 px-1.5 py-0.5 text-center rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-semibold text-slate-800 dark:text-slate-100 text-xs focus:outline-none focus:border-indigo-500 focus:bg-white dark:focus:bg-slate-900 transition-colors"
                    />
                  </td>

                  {/* Total / 100 */}
                  <td className="py-2.5 px-2 text-center font-mono font-bold text-slate-900 dark:text-white text-xs">
                    {pred ? pred.finalProjectedTotal : 82}
                  </td>

                  {/* Grade */}
                  <td className="py-2.5 px-2 text-center">
                    <span
                      className={`inline-block px-2 py-0.5 rounded-md text-[10px] font-bold ${
                        pred?.gradeLabel === 'O'
                          ? 'bg-purple-100 text-purple-700 dark:bg-purple-950 dark:text-purple-300'
                          : pred?.gradeLabel === 'A+'
                          ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300'
                          : pred?.gradeLabel === 'A'
                          ? 'bg-blue-100 text-blue-800 dark:bg-blue-950 dark:text-blue-300'
                          : pred?.gradeLabel === 'B+'
                          ? 'bg-teal-100 text-teal-800 dark:bg-teal-950 dark:text-teal-300'
                          : pred?.gradeLabel === 'B'
                          ? 'bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300'
                          : 'bg-rose-100 text-rose-800 dark:bg-rose-950 dark:text-rose-300'
                      }`}
                    >
                      {pred ? pred.gradeLabel : 'A+'}
                    </span>
                  </td>

                  {/* Target SEE */}
                  <td className="py-2.5 px-3 text-[10px] text-slate-500 dark:text-slate-400 whitespace-nowrap">
                    <span className="font-semibold text-emerald-600 dark:text-emerald-400">A+:</span> {pred?.seeRequirement?.gradeAplus?.message || '38/50'}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* PREVIOUS CGPA INPUT (with optional SGPA toggle) + COMPACT TREND CHART */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div className="lg:col-span-7 p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 shadow-sm flex flex-col justify-between gap-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                <History size={15} className="text-indigo-600" />
                {useDetailedPastSemesters ? 'Past Semesters Breakdown (SGPA)' : 'Previous Semester Cumulative CGPA'}
              </h2>
              <p className="text-[11px] text-slate-400 mt-0.5">
                {useDetailedPastSemesters
                  ? 'Enter individual semester SGPAs and credits to auto-compute your prior CGPA.'
                  : 'Quickly enter your cumulative CGPA up to the last semester (or switch to per-semester SGPA).'}
              </p>
            </div>

            <button
              type="button"
              onClick={handleToggleDetailedPast}
              className={`px-3 py-1.5 rounded-xl text-[11px] font-semibold border transition-colors ${
                useDetailedPastSemesters
                  ? 'bg-indigo-50 dark:bg-indigo-950/40 border-indigo-200 dark:border-indigo-800 text-indigo-700 dark:text-indigo-300'
                  : 'bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700'
              }`}
            >
              {useDetailedPastSemesters ? 'Use Single Previous CGPA' : 'Enter All Past SGPAs Instead'}
            </button>
          </div>

          {!useDetailedPastSemesters ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="p-3 rounded-xl bg-slate-50/80 dark:bg-slate-800/40 border border-slate-200/70 dark:border-slate-700/60">
                <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1">
                  Previous Cumulative CGPA
                </label>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  max="10"
                  value={previousCgpaInput}
                  onChange={(e) => handlePreviousCgpaChange(e.target.value)}
                  className="w-full px-3 py-2 text-base font-black rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
                <span className="block text-[10px] text-slate-400 mt-1">
                  Your overall CGPA till your previous semester (0.00 – 10.00)
                </span>
              </div>

              <div className="p-3 rounded-xl bg-slate-50/80 dark:bg-slate-800/40 border border-slate-200/70 dark:border-slate-700/60">
                <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1">
                  Total Previous Credits
                </label>
                <input
                  type="number"
                  min="0"
                  max="250"
                  value={previousCreditsInput}
                  onChange={(e) => handlePreviousCreditsChange(e.target.value)}
                  className="w-full px-3 py-2 text-base font-black rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
                <span className="block text-[10px] text-slate-400 mt-1">
                  Completed credits before this semester (e.g., 84 after 4 semesters)
                </span>
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
              {pastSemesters.map((sem, idx) => (
                <div
                  key={sem.semester}
                  className="p-2.5 rounded-xl bg-slate-50/70 dark:bg-slate-800/40 border border-slate-200/70 dark:border-slate-700/60"
                >
                  <div className="flex items-center justify-between mb-1.5">
                    <span className="text-[11px] font-bold text-slate-800 dark:text-slate-200">
                      {sem.semester}
                    </span>
                    <span className="text-[9px] text-slate-400 font-medium">Completed</span>
                  </div>

                  <div className="grid grid-cols-2 gap-1.5">
                    <div>
                      <label className="block text-[9px] text-slate-400 mb-0.5">SGPA</label>
                      <input
                        type="number"
                        step="0.01"
                        min="0"
                        max="10"
                        value={sem.sgpa}
                        onChange={(e) => handlePastSemChange(idx, 'sgpa', e.target.value)}
                        className="w-full px-1.5 py-1 text-xs text-center font-bold rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100"
                      />
                    </div>
                    <div>
                      <label className="block text-[9px] text-slate-400 mb-0.5">Credits</label>
                      <input
                        type="number"
                        min="1"
                        max="30"
                        value={sem.credits}
                        onChange={(e) => handlePastSemChange(idx, 'credits', e.target.value)}
                        className="w-full px-1.5 py-1 text-xs text-center font-bold rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100"
                      />
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}

          <div className="flex items-center justify-between pt-2 border-t border-slate-100 dark:border-slate-800 text-[11px]">
            <span className="text-slate-500 dark:text-slate-400">
              Baseline CGPA: <strong className="text-slate-800 dark:text-slate-200">{analysis?.previousCgpa ?? previousCgpaInput}</strong>
            </span>
            <span className="text-indigo-600 dark:text-indigo-400 font-semibold">
              Projected New CGPA: {analysis?.predictedCgpa ?? '--'} ({(analysis?.cgpaChange ?? 0) >= 0 ? `+${analysis?.cgpaChange ?? 0}` : analysis?.cgpaChange})
            </span>
          </div>
        </div>

        {/* SMALL GPA PROGRESSION CHART */}
        <div className="lg:col-span-5 p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 shadow-sm flex flex-col justify-between">
          <div className="flex items-center justify-between mb-2">
            <h2 className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
              <BarChart3 size={15} className="text-indigo-600" />
              GPA Trend Chart
            </h2>
            <div className="flex items-center gap-2 text-[10px] text-slate-400">
              <span className="inline-flex items-center gap-1">
                <span className="w-2 h-2 rounded-xs bg-slate-300 dark:bg-slate-600 inline-block" />
                Past
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="w-2 h-2 rounded-xs bg-indigo-500 inline-block" />
                Projected
              </span>
            </div>
          </div>

          {(() => {
            const points = analysis?.semestersTrend?.length
              ? analysis.semestersTrend
              : [
                  { name: 'Prev CGPA', gpa: Number(previousCgpaInput) || 0, isPredicted: false },
                  { name: 'Sem SGPA', gpa: analysis?.predictedSgpa || 0, isPredicted: true },
                  { name: 'New CGPA', gpa: analysis?.predictedCgpa || 0, isPredicted: true }
                ];
            const minScale = 5;
            const maxScale = 10;
            const pct = (val) => {
              const clamped = Math.min(maxScale, Math.max(0, Number(val) || 0));
              if (clamped <= minScale) return Math.max(8, (clamped / maxScale) * 100 * 0.4);
              return Math.min(100, Math.round(18 + ((clamped - minScale) / (maxScale - minScale)) * 82));
            };

            return (
              <div className="relative pt-5 pb-1">
                {/* Target Goal Reference Line */}
                <div
                  className="absolute left-0 right-0 border-t border-dashed border-emerald-400/70 pointer-events-none z-10 flex justify-end"
                  style={{ bottom: `${Math.min(95, Math.max(12, pct(targetGpa) * 0.72 + 24))}px` }}
                >
                  <span className="text-[9px] font-bold text-emerald-600 dark:text-emerald-400 bg-white/90 dark:bg-slate-900/90 px-1 -mt-2.5 rounded">
                    Goal {targetGpa}
                  </span>
                </div>

                <div className="flex items-end justify-around gap-2 h-32 px-2 border-b border-slate-200 dark:border-slate-700/80">
                  {points.map((pt) => {
                    const heightPct = pct(pt.gpa);
                    return (
                      <div key={pt.name} className="flex-1 flex flex-col items-center justify-end h-full max-w-[64px]">
                        <span className={`text-[10px] font-bold mb-1 ${pt.isPredicted ? 'text-indigo-600 dark:text-indigo-400' : 'text-slate-600 dark:text-slate-300'}`}>
                          {Number(pt.gpa || 0).toFixed(2)}
                        </span>
                        <div className="w-full flex items-end justify-center h-24">
                          <div
                            className={`w-7 sm:w-8 rounded-t-lg transition-all duration-300 ${
                              pt.isPredicted
                                ? 'bg-indigo-500 dark:bg-indigo-500 shadow-xs'
                                : 'bg-slate-300 dark:bg-slate-700'
                            }`}
                            style={{ height: `${heightPct}%` }}
                            title={`${pt.name}: ${pt.gpa}`}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>

                <div className="flex items-center justify-around gap-2 px-2 mt-1.5">
                  {points.map((pt) => (
                    <span
                      key={pt.name}
                      className="flex-1 text-center text-[10px] font-semibold text-slate-500 dark:text-slate-400 truncate max-w-[70px]"
                    >
                      {pt.name}
                    </span>
                  ))}
                </div>
              </div>
            );
          })()}
        </div>
      </div>

      {/* Direct Atria EDU Portal Crawler Sync Modal */}
      <AtriaPortalSyncModal
        isOpen={syncModalOpen}
        onClose={() => setSyncModalOpen(false)}
        onSuccess={(data) => {
          loadGpaProfile();
          setSuccessMsg(data.message || 'Live marks downloaded & synced from Atria Digital Campus!');
          setTimeout(() => setSuccessMsg(''), 4000);
        }}
      />
    </div>
  );
}
