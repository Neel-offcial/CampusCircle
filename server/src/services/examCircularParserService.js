import { resolveSubjectName } from '../utils/examCatalog.js';

/**
 * Extracts structured IA (CIE-I/II/III), Lab IA, or SEE exam timetable JSON
 * (including multi-scheme / multi-semester tables) from circular PDFs or images
 * using the Gemini multimodal API.
 */
const GEMINI_API_BASE = 'https://generativelanguage.googleapis.com/v1beta/models';
const CANDIDATE_MODELS = [
  'gemini-2.5-flash',
  'gemini-2.5-flash-lite',
  'gemini-flash-latest'
];

const ROMAN_MAP = {
  '1': 'I',
  '1ST': 'I',
  FIRST: 'I',
  I: 'I',
  '2': 'II',
  '2ND': 'II',
  SECOND: 'II',
  II: 'II',
  '3': 'III',
  '3RD': 'III',
  THIRD: 'III',
  III: 'III',
  '4': 'IV',
  '4TH': 'IV',
  FOURTH: 'IV',
  IV: 'IV',
  '5': 'V',
  '5TH': 'V',
  FIFTH: 'V',
  V: 'V',
  '6': 'VI',
  '6TH': 'VI',
  SIXTH: 'VI',
  VI: 'VI',
  '7': 'VII',
  '7TH': 'VII',
  SEVENTH: 'VII',
  VII: 'VII',
  '8': 'VIII',
  '8TH': 'VIII',
  EIGHTH: 'VIII',
  VIII: 'VIII'
};

export function normalizeSemesterRoman(input, fallback = 'V') {
  const key = String(input || '')
    .trim()
    .toUpperCase()
    .replace(/SEMESTER|SEM/g, '')
    .trim();
  if (!key) return fallback;
  if (ROMAN_MAP[key]) return ROMAN_MAP[key];
  // Handle combined headings like "I / II" -> normalize to primary "I" if needed
  if (key.includes('/')) {
    const firstPart = key.split('/')[0].trim();
    if (ROMAN_MAP[firstPart]) return ROMAN_MAP[firstPart];
  }
  return fallback;
}

function normalizeExamDate(rawDate) {
  const s = String(rawDate || '').trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;

  const m = s.match(/(\d{1,2})[./-](\d{1,2})[./-](\d{4})/);
  if (m) {
    const [, dd, mm, yyyy] = m;
    return `${yyyy}-${mm.padStart(2, '0')}-${dd.padStart(2, '0')}`;
  }
  return s;
}

function normalizeExamType(rawType, fallback = 'theory_ia') {
  const t = String(rawType || '').toLowerCase();
  if (t.includes('see') || t.includes('semester end') || t.includes('final')) return 'see';
  if (t.includes('lab') || t.includes('practical')) return 'lab_ia';
  if (t.includes('cie') || t.includes('ia') || t.includes('internal')) return 'theory_ia';
  return fallback;
}

function extractJsonBlock(text) {
  const trimmed = String(text || '').trim();
  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = fenced ? fenced[1].trim() : trimmed;
  try {
    return JSON.parse(candidate);
  } catch {
    const firstBrace = candidate.indexOf('{');
    const lastBrace = candidate.lastIndexOf('}');
    if (firstBrace !== -1 && lastBrace > firstBrace) {
      return JSON.parse(candidate.slice(firstBrace, lastBrace + 1));
    }
    throw new Error('Could not parse structured JSON from Gemini exam circular output.');
  }
}

function normalizeEntries(rawEntries = []) {
  return (Array.isArray(rawEntries) ? rawEntries : [])
    .map((item) => {
      const code = String(item?.code || '').trim().toUpperCase();
      const name = resolveSubjectName(code, item?.name);
      const examDate = normalizeExamDate(item?.examDate || item?.date);
      if ((!code && !name) || !examDate) return null;
      return {
        code,
        name: name || code,
        examDate,
        startTime: String(item?.startTime || '').trim(),
        endTime: String(item?.endTime || '').trim(),
        scheme: String(item?.scheme || '').trim(),
        batch: String(item?.batch || '').trim().toUpperCase()
      };
    })
    .filter(Boolean)
    .sort((a, b) => a.examDate.localeCompare(b.examDate));
}

export async function parseExamCircularWithGemini({
  buffer,
  mimeType = 'application/pdf',
  examType = 'auto',
  semester = '',
  department = 'All Departments',
  academicYear = '2026-27'
}) {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY is not configured on the server.');
  }
  if (!buffer || !buffer.length) {
    throw new Error('Empty file buffer received for exam circular parsing.');
  }

  const prompt = `Extract the official college exam timetable circular (CIE / IA / Lab IA / SEE) across ALL pages into strict JSON.

Context hints (override if the printed circular explicitly states otherwise):
- Requested examType: ${examType || 'auto'} ("theory_ia" for CIE/IA circulars, "lab_ia" for Lab IA, "see" for Semester End Examinations)
- Requested semester filter: ${semester || 'All Semesters'}
- Requested department: ${department || 'All Departments'}
- Academic year: ${academicYear || '2026-27'}

Note: Official SEE circulars often have MULTIPLE semester/scheme columns side-by-side (for example: "2024 Scheme -> I/II, III, V", "2025 Scheme -> I/II, III", "2026 Scheme -> I") and list ONLY Subject Codes inside each Date/Time cell (no Subject Names).

Return ONLY valid JSON matching this schema:
{
  "examType": "theory_ia" | "lab_ia" | "see",
  "title": "Exact heading from circular",
  "isDraft": false,
  "academicYear": "2026-27",
  "semesters": [
    {
      "semester": "I" | "II" | "III" | "IV" | "V" | "VI" | "VII" | "VIII",
      "entries": [
        {
          "examDate": "YYYY-MM-DD",
          "startTime": "02:00 PM",
          "endTime": "05:00 PM",
          "code": "BAINB501",
          "name": "",
          "scheme": "2024 Scheme",
          "batch": ""
        }
      ]
    }
  ]
}

Rules:
1. Convert dates like "21.01.2027, Thursday" or "21.12.2026 (Monday)" to strict "YYYY-MM-DD".
2. Split multi-code cells into ONE entry object per subject code, repeating the exact examDate, startTime, endTime, and column's scheme.
3. For code-only SEE circulars, leave "name" as "" if not printed—do NOT skip rows!
4. Normalize combined "I / II" semester columns under "I" (and note scheme e.g. "2024/2025 Scheme" in "scheme").
5. If requested semester filter is specific (not "All Semesters" / empty), return only that semester or all present if unsure.
6. Do not invent room numbers or syllabus portions.`;

  const base64Data = buffer.toString('base64');
  let lastError = null;

  for (const model of CANDIDATE_MODELS) {
    try {
      const res = await fetch(`${GEMINI_API_BASE}/${model}:generateContent?key=${encodeURIComponent(apiKey)}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [
            {
              role: 'user',
              parts: [
                { text: prompt },
                { inlineData: { mimeType, data: base64Data } }
              ]
            }
          ],
          generationConfig: {
            temperature: 0.1,
            responseMimeType: 'application/json'
          }
        })
      });

      if (!res.ok) {
        const errText = await res.text();
        lastError = new Error(`Gemini ${model} returned ${res.status}: ${errText.slice(0, 200)}`);
        continue;
      }

      const data = await res.json();
      const rawText = data?.candidates?.[0]?.content?.parts?.[0]?.text || '';
      const parsed = extractJsonBlock(rawText);

      const resolvedType = normalizeExamType(
        examType && examType !== 'auto' ? examType : parsed.examType || parsed.title,
        'theory_ia'
      );
      const isDraft = Boolean(parsed.isDraft) || /draft/i.test(String(parsed.title || ''));
      const title = String(parsed.title || `${resolvedType.toUpperCase()} Timetable`).trim();
      const resolvedYear = String(parsed.academicYear || academicYear || '2026-27').trim();

      // Support both multi-semester "semesters[]" and legacy flat "semester + entries[]"
      const rawGroups = Array.isArray(parsed.semesters) && parsed.semesters.length > 0
        ? parsed.semesters
        : [{ semester: parsed.semester || semester, entries: parsed.entries || [] }];

      const bySemester = new Map();
      for (const group of rawGroups) {
        const sem = normalizeSemesterRoman(group.semester || semester, 'V');
        const normalized = normalizeEntries(group.entries);
        if (normalized.length === 0) continue;
        const existing = bySemester.get(sem) || [];
        bySemester.set(sem, [...existing, ...normalized]);
      }

      const schedulesBySemester = Array.from(bySemester.entries()).map(([sem, entries]) => ({
        semester: sem,
        entries: entries.sort((a, b) => a.examDate.localeCompare(b.examDate))
      }));

      if (schedulesBySemester.length === 0) {
        throw new Error('No exam entries were extracted from the uploaded circular.');
      }

      return {
        examType: resolvedType,
        title,
        isDraft,
        academicYear: resolvedYear,
        semester: schedulesBySemester[0].semester,
        entries: schedulesBySemester[0].entries,
        schedulesBySemester
      };
    } catch (err) {
      lastError = err;
    }
  }

  throw lastError || new Error('Failed to parse exam circular with Gemini.');
}
