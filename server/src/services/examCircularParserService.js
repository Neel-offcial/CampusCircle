/**
 * Extracts structured IA (CIE-I/II/III), Lab IA, or SEE exam timetable JSON
 * from scanned circular PDFs or images using the Gemini multimodal API.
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
  return ROMAN_MAP[key] || fallback;
}

function normalizeExamDate(rawDate) {
  const s = String(rawDate || '').trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;

  // Match DD.MM.YYYY, DD/MM/YYYY, DD-MM-YYYY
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

  const prompt = `Extract the official college exam timetable circular (CIE / IA / Lab IA / SEE) into strict JSON.

Context hints (override if the printed circular explicitly states otherwise):
- Requested examType: ${examType || 'auto'} ("theory_ia" for CIE/IA theory circulars, "lab_ia" for Lab IA, "see" for Semester End Examinations)
- Requested semester: ${semester || 'auto-detect'}
- Requested department: ${department || 'All Departments'}
- Academic year: ${academicYear || '2026-27'}

Return ONLY valid JSON matching this schema:
{
  "examType": "theory_ia" | "lab_ia" | "see",
  "title": "Exact heading from circular",
  "semester": "I" | "II" | "III" | "IV" | "V" | "VI" | "VII" | "VIII",
  "academicYear": "2026-27",
  "entries": [
    {
      "examDate": "YYYY-MM-DD",
      "startTime": "10:00 AM",
      "endTime": "12:00 PM",
      "code": "BEFMK506",
      "name": "Economics and Financial Management",
      "batch": ""
    }
  ]
}

Rules:
1. Convert dates like "21.12.2026 (Monday)" to strict "YYYY-MM-DD" (e.g. "2026-12-21").
2. When a Date or Time cell spans multiple rows in the circular table, repeat that date and time for EVERY subject row inside that merged cell!
3. Extract EVERY row with Subject code and Subject Name accurately without skipping rows.
4. Do not invent room numbers or syllabus portions. Keep "startTime" and "endTime" clean like "10:00 AM" / "12:00 PM" or "2:00 PM" / "4:00 PM".`;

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
      const resolvedSemester = normalizeSemesterRoman(parsed.semester || semester, 'V');
      const entries = (Array.isArray(parsed.entries) ? parsed.entries : [])
        .map((item) => {
          const code = String(item?.code || '').trim().toUpperCase();
          const name = String(item?.name || '').trim();
          const examDate = normalizeExamDate(item?.examDate || item?.date);
          if (!name || !examDate) return null;
          return {
            code,
            name,
            examDate,
            startTime: String(item?.startTime || '').trim(),
            endTime: String(item?.endTime || '').trim(),
            batch: String(item?.batch || '').trim().toUpperCase()
          };
        })
        .filter(Boolean)
        .sort((a, b) => a.examDate.localeCompare(b.examDate));

      if (entries.length === 0) {
        throw new Error('No exam entries were extracted from the uploaded circular.');
      }

      return {
        examType: resolvedType,
        title: String(parsed.title || `${resolvedSemester} Sem ${resolvedType.toUpperCase()} Timetable`).trim(),
        semester: resolvedSemester,
        academicYear: String(parsed.academicYear || academicYear || '2026-27').trim(),
        entries
      };
    } catch (err) {
      lastError = err;
    }
  }

  throw lastError || new Error('Failed to parse exam circular with Gemini.');
}
