// Shared Academic Calendar events & holiday helpers for AY 2026-27 (Atria / VTU)

export const ACADEMIC_CALENDAR_EVENTS = [
  { date: '2026-08-31', title: 'Odd Semester Classes Commence', category: 'milestone', description: 'Beginning of Odd Semester (Sem I / III / V / VII) theory & lab sessions.' },
  { date: '2026-09-14', title: 'Ganesh Chaturthi (Holiday)', category: 'holiday', description: 'Declared campus holiday for Ganesh Chaturthi.' },
  { date: '2026-10-02', title: 'Gandhi Jayanti (Holiday)', category: 'holiday', description: 'National holiday — campus closed.' },
  { date: '2026-10-19', title: 'CIE / Internal Assessment I Window', category: 'exam', description: 'First Internal Assessment theory & lab evaluation week.' },
  { date: '2026-10-20', title: 'Mahanavami / Ayudha Puja (Holiday)', category: 'holiday', description: 'Declared festival holiday.' },
  { date: '2026-10-21', title: 'Vijayadashami / Dussehra (Holiday)', category: 'holiday', description: 'Declared festival holiday.' },
  { date: '2026-11-01', title: 'Kannada Rajyotsava (Holiday)', category: 'holiday', description: 'Karnataka state formation day holiday.' },
  { date: '2026-11-08', title: 'Naraka Chaturdashi (Holiday)', category: 'holiday', description: 'Deepavali festival holiday.' },
  { date: '2026-11-10', title: 'Balipadyami / Deepavali (Holiday)', category: 'holiday', description: 'Deepavali festival holiday.' },
  { date: '2026-12-12', title: '2nd Saturday Campus Holiday', category: 'holiday', description: 'Monthly second Saturday non-working holiday.' },
  { date: '2026-12-16', title: 'IPCC Batch List Submission Deadline', category: 'milestone', description: 'Last date for departments to submit IPCC batch list to the Exam Section.' },
  { date: '2026-12-21', title: 'CIE / Internal Assessment II Commences', category: 'exam', description: 'V Sem CIE-II theory evaluations begin (Dec 21 – Dec 24).' },
  { date: '2026-12-24', title: 'CIE / Internal Assessment II Concludes', category: 'exam', description: 'Final day of V Sem CIE-II theory examinations.' },
  { date: '2026-12-25', title: 'Christmas Day (Holiday)', category: 'holiday', description: 'Public holiday — campus closed.' },
  { date: '2026-12-28', title: 'IPCC Lab Exams & Exam Application Open', category: 'exam', description: 'IPCC Courses Lab Examination & SEE Exam Application window (Dec 28 – Jan 02).' },
  { date: '2027-01-01', title: 'New Year Holiday', category: 'holiday', description: 'New Year public holiday.' },
  { date: '2027-01-02', title: 'Last Working Day (Odd Semester)', category: 'milestone', description: 'Last working day & closing date for IPCC Lab Exams and Exam Application submission.' },
  { date: '2027-01-04', title: 'BoE Meeting Window Begins', category: 'milestone', description: 'Board of Examiners (BoE) meeting schedule (Jan 04 – Jan 08).' },
  { date: '2027-01-05', title: 'CIA Marks Entry & Student Eligibility', category: 'milestone', description: 'Final CIA marks entry and academic eligibility verification.' },
  { date: '2027-01-07', title: 'SEE Hall Ticket Generation', category: 'milestone', description: 'Semester End Examination hall tickets generated for eligible students.' },
  { date: '2027-01-09', title: 'ASIP SEE Lab Examination', category: 'exam', description: 'ASIP Semester End Lab Examination.' },
  { date: '2027-01-11', title: 'SEE Lab Examinations Commence', category: 'exam', description: 'External SEE Practical Lab Examinations window (Jan 11 – Jan 20).' },
  { date: '2027-01-14', title: 'Makara Sankranti (Holiday)', category: 'holiday', description: 'Harvest festival holiday.' },
  { date: '2027-01-20', title: 'SEE Lab Examinations Conclude', category: 'exam', description: 'Final day of SEE Practical Lab Examinations.' },
  { date: '2027-01-21', title: 'SEE Theory Examinations Commence', category: 'exam', description: 'Dec 2026 – Jan 2027 Semester End Theory Examinations begin (Jan 21 – Feb 13).' },
  { date: '2027-01-26', title: 'Republic Day (Holiday)', category: 'holiday', description: 'National holiday.' },
  { date: '2027-02-13', title: 'SEE Theory Examinations Conclude', category: 'exam', description: 'Final day of Dec 2026 – Jan 2027 Semester End Theory Examinations.' }
];

export function formatIsoDate(dateObj) {
  const y = dateObj.getFullYear();
  const m = String(dateObj.getMonth() + 1).padStart(2, '0');
  const d = String(dateObj.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getEventsForDate(isoDate, extraEvents = []) {
  const all = [...ACADEMIC_CALENDAR_EVENTS, ...extraEvents];
  return all.filter((e) => e.date === isoDate);
}

// Saturdays coinciding with ASIP / SEE examination windows are working exam days, never 2nd/4th Saturday holidays.
const EXAM_WORKING_SATURDAYS = new Set([
  '2027-01-09',
  '2027-01-23',
  '2027-02-13'
]);

/**
 * Returns holiday metadata for a Date object if it falls on a Sunday,
 * 2nd/4th Saturday (unless an exam/ASIP schedule falls on that date),
 * or a declared holiday in ACADEMIC_CALENDAR_EVENTS.
 */
export function getHolidayInfo(dateObj, extraEvents = []) {
  const iso = formatIsoDate(dateObj);
  const declared = ACADEMIC_CALENDAR_EVENTS.find(
    (e) => e.date === iso && e.category === 'holiday'
  );
  if (declared) {
    return { isHoliday: true, title: declared.title, date: iso };
  }
  const dayOfWeek = dateObj.getDay(); // 0 = Sun, 6 = Sat
  if (dayOfWeek === 0) {
    return { isHoliday: true, title: 'Sunday Weekly Off', date: iso };
  }
  if (dayOfWeek === 6) {
    const hasExam =
      EXAM_WORKING_SATURDAYS.has(iso) ||
      ACADEMIC_CALENDAR_EVENTS.some((e) => e.date === iso && e.category === 'exam') ||
      (Array.isArray(extraEvents) && extraEvents.some((e) => e.date === iso && e.category === 'exam'));
    if (hasExam) {
      return null;
    }
    const nthSaturday = Math.ceil(dateObj.getDate() / 7);
    if (nthSaturday === 2 || nthSaturday === 4) {
      return { isHoliday: true, title: `${nthSaturday === 2 ? '2nd' : '4th'} Saturday Holiday`, date: iso };
    }
  }
  return null;
}

/**
 * Maps current week's Monday..Saturday names to any holiday info for that date.
 */
export function getCurrentWeekHolidays(referenceDate = new Date()) {
  const weekdayNames = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  const currentDay = referenceDate.getDay(); // 0=Sun..6=Sat
  const diffToMonday = currentDay === 0 ? -6 : 1 - currentDay;
  const monday = new Date(referenceDate);
  monday.setHours(0, 0, 0, 0);
  monday.setDate(referenceDate.getDate() + diffToMonday);

  const map = {};
  weekdayNames.forEach((name, idx) => {
    const d = new Date(monday);
    d.setDate(monday.getDate() + idx);
    const holiday = getHolidayInfo(d);
    if (holiday) {
      map[name] = holiday;
    }
  });
  return map;
}
