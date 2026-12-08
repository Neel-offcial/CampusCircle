/**
 * Extracts structured weekday timetable JSON from a PDF or image using Gemini multimodal API.
 */
const GEMINI_API_BASE = 'https://generativelanguage.googleapis.com/v1beta/models';
const CANDIDATE_MODELS = [
  'gemini-3.5-flash-lite',
  'gemini-3.5-flash',
  'gemini-flash-latest'
];
const VALID_DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

function normalizeParsedSchedule(raw, defaults = {}) {
  const daysInput = Array.isArray(raw?.days) ? raw.days : [];
  const dayMap = new Map();

  for (const d of daysInput) {
    const rawDay = String(d?.day || '').trim().toLowerCase();
    const matchedDay = VALID_DAYS.find((wd) => wd.toLowerCase().startsWith(rawDay.slice(0, 3)));
    if (!matchedDay) continue;

    const classes = Array.isArray(d.classes) ? d.classes : [];
    const normalizedClasses = classes
      .map((c) => {
        const subject = String(c?.subject || '').trim();
        if (!subject) return null;
        const isBreak = Boolean(c?.isBreak) || /tea\s*break|lunch\s*break|short\s*break|\bbreak\b/i.test(subject);
        const batchRaw = String(c?.batch || 'ALL').trim().toUpperCase();
        const isLab = Boolean(c?.isLab) || /\blab\b|laboratory/i.test(subject);

        if (isBreak) {
          return {
            start: String(c?.start || '').trim(),
            end: String(c?.end || '').trim(),
            isBreak: true,
            subject
          };
        }

        return {
          start: String(c?.start || '').trim(),
          end: String(c?.end || '').trim(),
          code: String(c?.code || '').trim().toUpperCase(),
          subject,
          faculty: String(c?.faculty || 'Faculty').trim(),
          batch: batchRaw || 'ALL',
          room: String(c?.room || raw?.roomNo || defaults.roomNo || '').trim(),
          ...(isLab ? { isLab: true } : {})
        };
      })
      .filter(Boolean);

    dayMap.set(matchedDay, normalizedClasses);
  }

  const orderedDays = VALID_DAYS
    .filter((day) => dayMap.has(day))
    .map((day) => ({ day, classes: dayMap.get(day) }));

  return {
    academicYear: String(raw?.academicYear || defaults.academicYear || '2026-27').trim(),
    department: defaults.department || String(raw?.department || '').trim(),
    semester: defaults.semester || String(raw?.semester || '').trim(),
    section: defaults.section || String(raw?.section || '').trim(),
    roomNo: String(raw?.roomNo || defaults.roomNo || '').trim(),
    classCoordinator: String(raw?.classCoordinator || '').trim(),
    effectiveFrom: String(raw?.effectiveFrom || '').trim(),
    days: orderedDays
  };
}

export async function parseTimetableWithGemini({
  buffer,
  mimeType = 'application/pdf',
  department = '',
  semester = '',
  section = '',
  academicYear = '2026-27'
}) {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY is not configured on the server.');
  }
  if (!buffer || !buffer.length) {
    throw new Error('Empty file buffer received for timetable parsing.');
  }

  const prompt = `Extract the weekly class timetable from this college timetable document into strict JSON.

CRITICAL — Target Class Selection:
If this document contains multiple branches, semesters, or sections, extract ONLY the timetable page/section matching:
- Department: ${department || 'From document'}
- Semester: ${semester || 'From document'}
- Section: ${section || 'From document'}

Output ONLY valid JSON matching this exact structure:
{
  "roomNo": "Default classroom e.g. LE52",
  "classCoordinator": "Coordinator name if shown, else empty string",
  "effectiveFrom": "Date if shown, else empty string",
  "days": [
    {
      "day": "Monday",
      "classes": [
        {
          "start": "08:30",
          "end": "09:30",
          "code": "Course code e.g. BAICB501 or empty string if none",
          "subject": "Full subject or break name",
          "faculty": "Faculty name/initials if shown",
          "batch": "ALL or B1 or B2 or B3",
          "room": "Room or Lab number",
          "isLab": false,
          "isBreak": false
        }
      ]
    }
  ]
}

Rules:
1. Convert all times to 24-hour HH:MM format (e.g., 1:30 PM -> "13:30", 2:30 PM -> "14:30").
2. Use full weekday names: "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday". Skip days with zero entries.
3. Include tea breaks and lunch breaks as class entries with "isBreak": true.
4. When a single lab slot splits across batches (e.g., B1 has Lab X, B2 has Lab Y, B3 has Lab Z in the same time block), emit ONE object per batch with the same "start" and "end", "isLab": true, and "batch" set to "B1", "B2", "B3", etc.
5. For regular theory classes attended by the whole section, set "batch": "ALL" and "isLab": false.
6. Ensure chronological order by "start" within each day.`;

  const base64Data = buffer.toString('base64');
  let lastError = null;

  for (const model of CANDIDATE_MODELS) {
    for (let attempt = 1; attempt <= 2; attempt++) {
      try {
        const response = await fetch(`${GEMINI_API_BASE}/${model}:generateContent?key=${apiKey}`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          signal: AbortSignal.timeout(90000),
          body: JSON.stringify({
            contents: [
              {
                parts: [
                  { text: prompt },
                  { inlineData: { mimeType, data: base64Data } }
                ]
              }
            ],
            generationConfig: {
              responseMimeType: 'application/json',
              temperature: 0.1
            }
          })
        });

        const payload = await response.json();
        if (!response.ok) {
          const msg = payload?.error?.message || `Gemini HTTP ${response.status}`;
          lastError = new Error(msg);
          if (response.status === 404 || response.status === 503 || response.status === 429) {
            break; // try next model
          }
          throw lastError;
        }

        const rawText = payload?.candidates?.[0]?.content?.parts?.[0]?.text || '';
        const cleaned = rawText
          .replace(/^```json\s*/i, '')
          .replace(/^```\s*/i, '')
          .replace(/```$/i, '')
          .trim();

        const parsed = JSON.parse(cleaned);
        const normalized = normalizeParsedSchedule(parsed, {
          department,
          semester,
          section,
          academicYear
        });

      if (!normalized.days.length) {
        throw new Error('Could not detect weekday schedule rows inside this file.');
      }
      return normalized;
    } catch (err) {
      lastError = err;
      const isTransient = err?.cause?.code === 'ECONNRESET' || err?.name === 'TimeoutError';
      if (isTransient && attempt < 2) {
        continue;
      }
      break;
    }
  }
}

  throw lastError || new Error('Failed to parse timetable with Gemini.');
}

/**
 * Extracts EVERY class/section timetable found across all pages of a multi-page PDF or image.
 */
export async function parseAllTimetablesWithGemini({
  buffer,
  mimeType = 'application/pdf',
  academicYear = '2026-27'
}) {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY is not configured on the server.');
  }
  if (!buffer || !buffer.length) {
    throw new Error('Empty file buffer received for batch timetable parsing.');
  }

  const prompt = `This college timetable document contains ONE or MULTIPLE class timetables (often one class/section per page).
Extract EVERY class timetable found in the entire document into strict JSON.

Output ONLY valid JSON matching this exact structure:
{
  "timetables": [
    {
      "department": "Use the PROGRAM name if shown (e.g. 'Computer Science and Design', 'Artificial Intelligence and Machine Learning'), otherwise use the DEPARTMENT name (e.g. 'Computer Science and Engineering')",
      "semester": "Roman numeral e.g. 'V', 'III', 'VII'",
      "section": "Single letter e.g. 'A', 'B', 'C', 'D'",
      "roomNo": "Default room number e.g. 'LE52' or '521'",
      "classCoordinator": "Coordinator name if shown, else empty string",
      "effectiveFrom": "Date if shown, else empty string",
      "days": [
        {
          "day": "Monday",
          "classes": [
            {
              "start": "08:30",
              "end": "09:30",
              "code": "Course code e.g. BAICB501 or empty string if none",
              "subject": "Full subject or break name",
              "faculty": "Faculty name/initials if shown",
              "batch": "ALL or B1 or B2 or B3",
              "room": "Room or Lab number",
              "isLab": false,
              "isBreak": false
            }
          ]
        }
      ]
    }
  ]
}

Rules:
1. Extract ALL pages / ALL classes — do NOT skip any page or section.
2. Pay close attention to PROGRAM vs DEPARTMENT headers: if a page says "DEPARTMENT :- COMPUTER SCIENCE AND ENGINEERING" AND "PROGRAM :- COMPUTER SCIENCE AND DESIGN", set "department" to "Computer Science and Design". If it says "PROGRAM :- ARTIFICIAL INTELLIGENCE AND MACHINE LEARNING", set "department" to "Artificial Intelligence and Machine Learning". Otherwise use "Computer Science and Engineering" (or the listed department).
3. Convert all times to 24-hour HH:MM format (e.g., 1:30 PM -> "13:30", 2:30 PM -> "14:30").
4. Use full weekday names: "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday". Skip days with zero entries.
5. Include tea breaks and lunch breaks as class entries with "isBreak": true.
6. When a lab block lists multiple batches in one cell (e.g., B1 / B2 / B3), emit ONE object per batch with the same "start" and "end", "isLab": true, and "batch" set to "B1", "B2", "B3".
7. For regular theory classes attended by the whole section, set "batch": "ALL" and "isLab": false.`;

  const base64Data = buffer.toString('base64');
  let lastError = null;

  for (const model of CANDIDATE_MODELS) {
    for (let attempt = 1; attempt <= 2; attempt++) {
      try {
        const response = await fetch(`${GEMINI_API_BASE}/${model}:generateContent?key=${apiKey}`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          signal: AbortSignal.timeout(120000),
          body: JSON.stringify({
            contents: [
              {
                parts: [
                  { text: prompt },
                  { inlineData: { mimeType, data: base64Data } }
                ]
              }
            ],
            generationConfig: {
              responseMimeType: 'application/json',
              temperature: 0.1,
              maxOutputTokens: 32768
            }
          })
        });

        const payload = await response.json();
        if (!response.ok) {
          const msg = payload?.error?.message || `Gemini HTTP ${response.status}`;
          lastError = new Error(msg);
          if (response.status === 404 || response.status === 503 || response.status === 429) {
            break;
          }
          throw lastError;
        }

        const rawText = payload?.candidates?.[0]?.content?.parts?.[0]?.text || '';
        const cleaned = rawText
          .replace(/^```json\s*/i, '')
          .replace(/^```\s*/i, '')
          .replace(/```$/i, '')
          .trim();

        const parsed = JSON.parse(cleaned);
        const list = Array.isArray(parsed?.timetables)
          ? parsed.timetables
          : Array.isArray(parsed)
          ? parsed
          : [];

        const normalizedList = list
          .map((item) =>
            normalizeParsedSchedule(item, {
              academicYear,
              department: item?.department || '',
              semester: item?.semester || '',
              section: item?.section || ''
            })
          )
          .filter((t) => t.days.length > 0 && t.semester && t.section);

        if (!normalizedList.length) {
          throw new Error('Could not detect any class timetable pages inside this file.');
        }
        return normalizedList;
      } catch (err) {
        lastError = err;
        const isTransient = err?.cause?.code === 'ECONNRESET' || err?.name === 'TimeoutError';
        if (isTransient && attempt < 2) {
          continue;
        }
        break;
      }
    }
  }

  throw lastError || new Error('Failed to batch-parse timetables with Gemini.');
}
