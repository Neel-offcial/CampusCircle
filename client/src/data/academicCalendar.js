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
  { date: '2026-12-04', title: 'Internal Assessment II Commences', category: 'exam', description: 'CIE-II theory evaluations begin across sections.' },
  { date: '2026-12-12', title: '2nd Saturday Campus Holiday', category: 'holiday', description: 'Monthly second Saturday non-working holiday.' },
  { date: '2026-12-19', title: 'Last Working Day (Odd Semester)', category: 'milestone', description: 'Final day for attendance closure & CIE marks submission.' },
  { date: '2026-12-25', title: 'Christmas Day (Holiday)', category: 'holiday', description: 'Public holiday — campus closed.' },
  { date: '2027-01-01', title: 'New Year Holiday', category: 'holiday', description: 'New Year public holiday.' },
  { date: '2027-01-12', title: 'VTU Semester End Exams (SEE) Begin', category: 'exam', description: 'University theory end-semester examinations commence.' },
  { date: '2027-01-14', title: 'Makara Sankranti (Holiday)', category: 'holiday', description: 'Harvest festival holiday.' },
  { date: '2027-01-26', title: 'Republic Day (Holiday)', category: 'holiday', description: 'National holiday.' }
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

/**
 * Returns holiday metadata for a Date object if it falls on a Sunday,
 * 2nd/4th Saturday, or a declared holiday in ACADEMIC_CALENDAR_EVENTS.
 */
export function getHolidayInfo(dateObj) {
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
