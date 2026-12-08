import { db } from '../db/db.js';

// Exact courses from Atria Digital Campus portal (EDUApp/student/iaAttendence)
export const DEFAULT_COURSES = [
  {
    code: 'BCNSB502',
    name: 'Computer Networks and Security',
    credits: 4,
    maxIa: 60,
    ia1: 40,
    ia1IsSynced: true,
    attendancePct: 82,
    conducted: 32,
    present: 26,
    finalIa: 10,
    ia2: 44,
    ia2IsSynced: false,
    assignment: 18,
    assignmentIsSynced: false,
    projectedSee: 42
  },
  {
    code: 'BIDAB503',
    name: 'Intelligent Data Analytics',
    credits: 4,
    maxIa: 60,
    ia1: 17,
    ia1IsSynced: true,
    attendancePct: 84,
    conducted: 18,
    present: 15,
    finalIa: 5,
    ia2: 45,
    ia2IsSynced: false,
    assignment: 19,
    assignmentIsSynced: false,
    projectedSee: 44
  },
  {
    code: 'BSTQAB515A',
    name: 'Software Testing and Quality Assurance',
    credits: 3,
    maxIa: 60,
    ia1: 43,
    ia1IsSynced: true,
    attendancePct: 82,
    conducted: 22,
    present: 18,
    finalIa: 11,
    ia2: 45,
    ia2IsSynced: false,
    assignment: 19,
    assignmentIsSynced: false,
    projectedSee: 45
  },
  {
    code: 'BAICB501',
    name: 'Artificial Intelligence Concepts and Practice',
    credits: 4,
    maxIa: 60,
    ia1: null,
    ia1IsSynced: false,
    attendancePct: 72,
    conducted: 25,
    present: 18,
    finalIa: null,
    ia2: 42,
    ia2IsSynced: false,
    assignment: 18,
    assignmentIsSynced: false,
    projectedSee: 38
  },
  {
    code: 'BEFMK506',
    name: 'Economics and Financial Management',
    credits: 3,
    maxIa: 60,
    ia1: null,
    ia1IsSynced: false,
    attendancePct: 75,
    conducted: 8,
    present: 6,
    finalIa: null,
    ia2: 45,
    ia2IsSynced: false,
    assignment: 18,
    assignmentIsSynced: false,
    projectedSee: 40
  },
  {
    code: 'BRMIK504',
    name: 'Research Methodology and IPR',
    credits: 2,
    maxIa: 60,
    ia1: null,
    ia1IsSynced: false,
    attendancePct: 100,
    conducted: 0,
    present: 0,
    finalIa: null,
    ia2: 44,
    ia2IsSynced: false,
    assignment: 18,
    assignmentIsSynced: false,
    projectedSee: 42
  },
  {
    code: 'BRALB507',
    name: 'React and Node JS Lab',
    credits: 2,
    maxIa: 50,
    ia1: null,
    ia1IsSynced: false,
    attendancePct: 64,
    conducted: 11,
    present: 7,
    finalIa: null,
    ia2: 25,
    ia2IsSynced: false,
    assignment: 20,
    assignmentIsSynced: false,
    projectedSee: 46
  },
  {
    code: 'BSIPK588',
    name: 'Societal Impact Project III',
    credits: 2,
    maxIa: 50,
    ia1: null,
    ia1IsSynced: false,
    attendancePct: 100,
    conducted: 0,
    present: 0,
    finalIa: null,
    ia2: 25,
    ia2IsSynced: false,
    assignment: 20,
    assignmentIsSynced: false,
    projectedSee: 46
  }
];

export const DEFAULT_PAST_SEMESTERS = [
  { semester: 'Sem 1', sgpa: 8.20, credits: 20 },
  { semester: 'Sem 2', sgpa: 8.45, credits: 20 },
  { semester: 'Sem 3', sgpa: 8.60, credits: 22 },
  { semester: 'Sem 4', sgpa: 8.52, credits: 22 }
];

export async function getGpaProfile(req, res) {
  try {
    const existing = await db.findOne('gpaProfiles', { userId: req.user._id });

    const courses = existing?.courses || DEFAULT_COURSES;
    const pastSemesters = existing?.pastSemesters || DEFAULT_PAST_SEMESTERS;
    const useDetailedPastSemesters = existing?.useDetailedPastSemesters ?? false;
    const previousCgpa = existing?.previousCgpa ?? 8.45;
    const previousCredits = existing?.previousCredits ?? 84;
    const targetGpa = existing?.targetGpa || 8.75;
    const isPortalSynced = existing?.isPortalSynced ?? true;

    const analysis = calculatePredictions(courses, pastSemesters, targetGpa, {
      useDetailedPastSemesters,
      previousCgpa,
      previousCredits
    });

    res.json({
      courses,
      pastSemesters,
      useDetailedPastSemesters,
      previousCgpa,
      previousCredits,
      targetGpa,
      isPortalSynced,
      syncedAt: existing?.syncedAt || new Date().toISOString(),
      analysis
    });
  } catch (err) {
    console.error('[GPA] Get profile error:', err);
    res.status(500).json({ message: 'Failed to load academic marks and GPA profile.' });
  }
}

export async function saveGpaProfile(req, res) {
  try {
    const {
      courses,
      pastSemesters,
      useDetailedPastSemesters,
      previousCgpa,
      previousCredits,
      targetGpa,
      isPortalSynced
    } = req.body;
    if (!Array.isArray(courses)) {
      return res.status(400).json({ message: 'Courses array is required.' });
    }

    const payload = {
      userId: req.user._id,
      courses,
      pastSemesters: pastSemesters || DEFAULT_PAST_SEMESTERS,
      useDetailedPastSemesters: Boolean(useDetailedPastSemesters),
      previousCgpa: previousCgpa !== undefined ? Number(previousCgpa) : 8.45,
      previousCredits: previousCredits !== undefined ? Number(previousCredits) : 84,
      targetGpa: Number(targetGpa) || 8.5,
      isPortalSynced: isPortalSynced ?? true,
      lastUpdatedAt: new Date().toISOString()
    };

    const existing = await db.findOne('gpaProfiles', { userId: req.user._id });
    if (existing) {
      await db.updateById('gpaProfiles', existing._id, payload);
    } else {
      await db.insertOne('gpaProfiles', payload);
    }

    const analysis = calculatePredictions(payload.courses, payload.pastSemesters, payload.targetGpa, {
      useDetailedPastSemesters: payload.useDetailedPastSemesters,
      previousCgpa: payload.previousCgpa,
      previousCredits: payload.previousCredits
    });

    res.json({
      message: 'Academic marks & GPA predictions updated!',
      analysis
    });
  } catch (err) {
    console.error('[GPA] Save error:', err);
    res.status(500).json({ message: 'Failed to save GPA profile.' });
  }
}

function normalizeStr(str) {
  return String(str || '').toLowerCase().replace(/[^a-z0-9]/g, '');
}

/**
 * Robust order-independent matcher: matches course against portal scraped subjects
 * using exact code, known aliases, numeric code tokens, and course title keywords.
 */
export function matchPortalSubject(course, portalSubjects) {
  if (!portalSubjects || !Array.isArray(portalSubjects) || portalSubjects.length === 0) return null;

  const targetCode = normalizeStr(course.code);

  // 1. Exact normalized code match
  let found = portalSubjects.find(p => normalizeStr(p.code) === targetCode);
  if (found) return found;

  // 2. Known code aliases
  const ALIAS_MAP = {
    'bainb501': 'baicb501',
    'baicb501': 'baicb501',
    'baic501': 'baicb501',
    'bstqb515a': 'bstqab515a',
    'bstqab515a': 'bstqab515a',
    'bstq515a': 'bstqab515a',
    'bcnsb502': 'bcnsb502',
    'bcns502': 'bcnsb502',
    'bidab503': 'bidab503',
    'bida503': 'bidab503',
    'befmk506': 'befmk506',
    'befm506': 'befmk506',
    'brmik504': 'brmik504',
    'brmi504': 'brmik504',
    'bralb507': 'bralb507',
    'bral507': 'bralb507',
    'bsipk588': 'bsipk588'
  };

  const canonicalTarget = ALIAS_MAP[targetCode] || targetCode;
  found = portalSubjects.find(p => {
    const pCodeNorm = normalizeStr(p.code);
    const canonicalPortal = ALIAS_MAP[pCodeNorm] || pCodeNorm;
    return canonicalPortal === canonicalTarget;
  });
  if (found) return found;

  // 3. Numeric code matching (e.g. 501, 502, 503, 504, 506, 507, 515, 588)
  const numMatch = targetCode.match(/\d{3}/);
  if (numMatch) {
    const num = numMatch[0];
    const isLab = targetCode.includes('lab') || targetCode.endsWith('l') || (course.name || '').toLowerCase().includes('lab');
    found = portalSubjects.find(p => {
      const pNorm = normalizeStr(p.code);
      const pIsLab = pNorm.includes('lab') || pNorm.endsWith('l') || (p.name || '').toLowerCase().includes('lab');
      return pNorm.includes(num) && isLab === pIsLab;
    });
    if (found) return found;
  }

  // 4. Keyword fuzzy match in course title
  const cleanTokens = (course.name || '')
    .toLowerCase()
    .split(/\s+/)
    .filter(w => w.length > 3 && !['concepts', 'practice', 'science', 'engineering', 'with', 'intro'].includes(w));

  if (cleanTokens.length > 0) {
    found = portalSubjects.find(p => {
      const pName = (p.name || '').toLowerCase();
      return cleanTokens.some(tok => pName.includes(tok));
    });
    if (found) return found;
  }

  return null;
}

/**
 * Helper to apply scraped portal data to GPA profile (Order-Independent & Strict Null Handling)
 */
export async function applyPortalDataToGpa(userId, portalData) {
  const existing = await db.findOne('gpaProfiles', { userId });
  const existingByCode = new Map(
    (existing?.courses || []).map((ec) => [normalizeStr(ec.code), ec])
  );

  let coursesToSave = [...DEFAULT_COURSES];

  const allPortalSubjects = [
    ...(Array.isArray(portalData?.theory) ? portalData.theory : []),
    ...(Array.isArray(portalData?.laboratory) ? portalData.laboratory : []),
    ...(Array.isArray(portalData?.electives) ? portalData.electives : [])
  ];

  if (allPortalSubjects.length > 0) {
    coursesToSave = coursesToSave.map(c => {
      const existingCourse = existingByCode.get(normalizeStr(c.code));
      const match = matchPortalSubject(c, allPortalSubjects);
      if (match) {
        // If not available in portal, strictly treat as null
        const portalIa1 = match.ia1 !== undefined && match.ia1 !== null ? match.ia1 : null;
        const portalIa2 = match.ia2 !== undefined && match.ia2 !== null ? match.ia2 : null;
        const portalAssign = match.assignment !== undefined && match.assignment !== null ? match.assignment : null;
        const portalFinalIa = match.finalIa !== undefined && match.finalIa !== null ? match.finalIa : null;
        const portalPct = match.percentage !== undefined && match.percentage !== null ? match.percentage : null;

        return {
          ...c,
          maxIa: match.maxIa || c.maxIa || 60,
          ia1: portalIa1,
          ia1IsSynced: portalIa1 !== null,
          // Keep user's pending estimate while IA-1 is still unreleased; clear once official mark lands
          projectedIa1: portalIa1 !== null ? null : (existingCourse?.projectedIa1 ?? null),
          ia2: portalIa2 !== null ? portalIa2 : (existingCourse?.ia2 ?? c.ia2),
          ia2IsSynced: portalIa2 !== null,
          assignment: portalAssign !== null ? portalAssign : (existingCourse?.assignment ?? c.assignment),
          assignmentIsSynced: portalAssign !== null,
          projectedSee: existingCourse?.projectedSee ?? c.projectedSee,
          attendancePct: portalPct !== null ? portalPct : c.attendancePct,
          conducted: match.conducted || 0,
          present: match.present || 0,
          finalIa: portalFinalIa,
          isSyncedFromPortal: true
        };
      }
      return {
        ...c,
        ia1: null,
        ia1IsSynced: false,
        projectedIa1: existingCourse?.projectedIa1 ?? null,
        ia2: existingCourse?.ia2 ?? c.ia2,
        assignment: existingCourse?.assignment ?? c.assignment,
        projectedSee: existingCourse?.projectedSee ?? c.projectedSee
      };
    });
  } else if (existing?.courses?.length > 0) {
    coursesToSave = existing.courses;
  }

  const payload = {
    userId,
    courses: coursesToSave,
    pastSemesters: existing?.pastSemesters || DEFAULT_PAST_SEMESTERS,
    useDetailedPastSemesters: existing?.useDetailedPastSemesters ?? false,
    previousCgpa: existing?.previousCgpa ?? 8.45,
    previousCredits: existing?.previousCredits ?? 84,
    targetGpa: existing?.targetGpa || 8.75,
    isPortalSynced: true,
    syncedAt: new Date().toISOString()
  };

  if (existing) {
    await db.updateById('gpaProfiles', existing._id, payload);
  } else {
    await db.insertOne('gpaProfiles', payload);
  }

  const analysis = calculatePredictions(payload.courses, payload.pastSemesters, payload.targetGpa, {
    useDetailedPastSemesters: payload.useDetailedPastSemesters,
    previousCgpa: payload.previousCgpa,
    previousCredits: payload.previousCredits
  });
  return {
    courses: payload.courses,
    analysis
  };
}

/**
 * Sync portal data from Atria ERP
 */
export async function syncPortalMarks(req, res) {
  try {
    const portalData = req.body.portalData;
    const result = await applyPortalDataToGpa(req.user._id, portalData);

    res.json({
      message: '✓ Successfully downloaded and synced official Atria portal marks!',
      courses: result.courses,
      isPortalSynced: true,
      syncedAt: new Date().toISOString(),
      analysis: result.analysis
    });
  } catch (err) {
    console.error('[GPA] syncPortalMarks error:', err);
    res.status(500).json({ message: 'Failed to sync portal marks.' });
  }
}

function calculatePredictions(courses, pastSemesters, targetGpa = 8.5, cgpaOptions = {}) {
  const {
    useDetailedPastSemesters = false,
    previousCgpa: inputPrevCgpa = 8.45,
    previousCredits: inputPrevCredits = 84
  } = cgpaOptions;

  let totalCurrentCredits = 0;
  let weightedPointsSum = 0;

  const subjectPredictions = courses.map(course => {
    const credits = Number(course.credits) || 3;
    totalCurrentCredits += credits;

    const maxIa = Number(course.maxIa) || 60;

    // Check for null portal values
    const rawIa1 = course.ia1;
    const isIa1Null = rawIa1 === null || rawIa1 === undefined;

    // For calculation: if IA1 is unreleased (null), use user's what-if or fallback to 42
    // so pending status doesn't artificially crash their GPA projection to 0.0 (Fail)
    const effectiveIa1 = isIa1Null
      ? Number(course.projectedIa1 !== undefined && course.projectedIa1 !== null ? course.projectedIa1 : 42)
      : Number(rawIa1);

    const rawIa2 = course.ia2;
    const isIa2Null = rawIa2 === null || rawIa2 === undefined;
    const effectiveIa2 = isIa2Null ? (maxIa === 40 ? 30 : 44) : Number(rawIa2);

    // EXACT FORMULA:
    // IA 1 and IA 2 are conducted for 60 marks each.
    // Sum of both is divided by 4: (IA1 + IA2) / 4 (scales max 120 marks to 30)
    // If conducted for 40 marks: ((IA1 + IA2) / 80) * 30
    // General: ((IA1 + IA2) / (2 * maxIa)) * 30
    let scaledTestMarks;
    if (maxIa === 60) {
      scaledTestMarks = (effectiveIa1 + effectiveIa2) / 4;
    } else {
      scaledTestMarks = ((effectiveIa1 + effectiveIa2) / (2 * maxIa)) * 30;
    }
    scaledTestMarks = Number(scaledTestMarks.toFixed(2));

    const rawAssign = course.assignment;
    const isAssignNull = rawAssign === null || rawAssign === undefined;
    const effectiveAssignment = isAssignNull ? 18 : Math.min(Math.max(Number(rawAssign), 0), 20);

    // Total Internal (CIE) out of 50 marks (COMPUTED, NEVER USER-EDITABLE)
    const totalCie = Number(Math.min(scaledTestMarks + effectiveAssignment, 50).toFixed(1));

    // Target Grades calculation (Total course score out of 100 = CIE 50 + SEE 50):
    // Passing min SEE is 18/50 (36%)
    const calculateNeededSee = (targetScore) => {
      const needed = targetScore - totalCie;
      if (needed > 50) return { marks: null, possible: false, message: 'Unachievable with current CIE' };
      if (needed <= 18) return { marks: 18, possible: true, message: 'Pass cutoff (18/50)' };
      return { marks: Math.ceil(needed), possible: true, message: `${Math.ceil(needed)}/50 needed in finals` };
    };

    // User's Estimated SEE (out of 50): default to course.projectedSee if provided
    const userProjectedSee = course.projectedSee !== undefined && course.projectedSee !== null ? Math.min(Math.max(Number(course.projectedSee), 0), 50) : 40;
    const finalProjectedTotal = Number(Math.min(totalCie + userProjectedSee, 100).toFixed(1));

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

    return {
      code: course.code,
      name: course.name,
      credits,
      maxIa,
      ia1: rawIa1, // preserves exact portal value: null or number
      projectedIa1: course.projectedIa1 ?? null,
      ia1IsPending: isIa1Null,
      ia1IsSynced: course.ia1IsSynced ?? false,
      ia2: rawIa2,
      ia2IsPending: isIa2Null,
      ia2IsSynced: course.ia2IsSynced ?? false,
      attendancePct: course.attendancePct !== null && course.attendancePct !== undefined ? course.attendancePct : null,
      scaledTestMarks,
      assignmentMarks: effectiveAssignment,
      assignmentIsPending: isAssignNull,
      assignmentIsSynced: course.assignmentIsSynced ?? false,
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

  // Calculate Cumulative CGPA from either single previous CGPA (default) or past semester breakdown
  let totalPastCredits = 0;
  let totalPastWeighted = 0;
  let previousCgpa = 0;

  if (useDetailedPastSemesters && Array.isArray(pastSemesters) && pastSemesters.length > 0) {
    pastSemesters.forEach(sem => {
      const cr = Math.max(0, Number(sem.credits) || 0);
      const sg = Math.min(10, Math.max(0, Number(sem.sgpa) || 0));
      totalPastCredits += cr;
      totalPastWeighted += cr * sg;
    });
    previousCgpa = totalPastCredits > 0
      ? Number((totalPastWeighted / totalPastCredits).toFixed(2))
      : predictedSgpa;
  } else {
    totalPastCredits = Math.max(0, Number(inputPrevCredits) || 0);
    previousCgpa = Number(Math.min(10, Math.max(0, Number(inputPrevCgpa) || 0)).toFixed(2));
    totalPastWeighted = totalPastCredits * previousCgpa;
  }

  const totalOverallCredits = totalPastCredits + totalCurrentCredits;
  const predictedCgpa = totalOverallCredits > 0
    ? Number(((totalPastWeighted + weightedPointsSum) / totalOverallCredits).toFixed(2))
    : predictedSgpa;

  const semestersTrend = useDetailedPastSemesters
    ? [
        ...pastSemesters.map(s => ({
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

  return {
    totalCredits: totalCurrentCredits,
    predictedSgpa,
    previousCgpa,
    predictedCgpa,
    cgpaChange: Number((predictedCgpa - previousCgpa).toFixed(2)),
    subjects: subjectPredictions,
    semestersTrend
  };
}
