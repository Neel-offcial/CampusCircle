import * as cheerio from 'cheerio';

const BASE_URL = 'https://atriadigitalcampus.com/EDUApp';
const USER_AGENT = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36';

// Helper to extract cookie key-value pairs from Set-Cookie headers
function parseCookies(responseHeaders, existingCookies = {}) {
  const cookies = { ...existingCookies };
  const rawSetCookie = responseHeaders.getSetCookie
    ? responseHeaders.getSetCookie()
    : [responseHeaders.get('set-cookie')].filter(Boolean);

  rawSetCookie.forEach((header) => {
    header.split(',').forEach((part) => {
      const cookiePart = part.split(';')[0].trim();
      const eqIdx = cookiePart.indexOf('=');
      if (eqIdx !== -1) {
        const name = cookiePart.substring(0, eqIdx).trim();
        const value = cookiePart.substring(eqIdx + 1).trim();
        if (name && !['path', 'expires', 'domain', 'samesite'].includes(name.toLowerCase())) {
          cookies[name] = value;
        }
      }
    });
  });

  return cookies;
}

function serializeCookies(cookieMap) {
  return Object.entries(cookieMap)
    .map(([k, v]) => `${k}=${v}`)
    .join('; ');
}

export async function fetchAtriaPortalRecords(username, password) {
  const cleanUsername = username.trim().toUpperCase();
  const cleanPassword = password.trim();

  let cookies = {};

  // Step 1: GET Student Login Page to retrieve CSRF token and initial session cookie
  const loginPageRes = await fetch(`${BASE_URL}/student/`, {
    headers: {
      'User-Agent': USER_AGENT,
      'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8'
    }
  });

  cookies = parseCookies(loginPageRes.headers, cookies);
  const loginHtml = await loginPageRes.text();

  const $login = cheerio.load(loginHtml);
  const csrfToken = $login('input[name="_token"]').val();

  if (!csrfToken) {
    throw new Error('Unable to contact Atria Student Portal (CSRF token missing).');
  }

  // Step 2: POST credentials to /EDUApp/student with admission_no
  const formData = new URLSearchParams();
  formData.append('_token', csrfToken);
  formData.append('admission_no', cleanUsername);
  formData.append('password', cleanPassword);

  const authRes = await fetch(`${BASE_URL}/student`, {
    method: 'POST',
    headers: {
      'User-Agent': USER_AGENT,
      'Content-Type': 'application/x-www-form-urlencoded',
      'Cookie': serializeCookies(cookies),
      'Referer': `${BASE_URL}/student/`,
      'Origin': 'https://atriadigitalcampus.com'
    },
    body: formData.toString(),
    redirect: 'manual' // Capture redirect and cookies
  });

  cookies = parseCookies(authRes.headers, cookies);

  // Check login response
  const redirectLocation = authRes.headers.get('location') || '';
  const authStatus = authRes.status;

  // A failed login in Laravel redirects back to /student/ with a flash session error
  if (
    redirectLocation.endsWith('/student/') ||
    redirectLocation.endsWith('/student') ||
    redirectLocation.includes('login')
  ) {
    try {
      const flashRes = await fetch(redirectLocation || `${BASE_URL}/student/`, {
        headers: {
          'User-Agent': USER_AGENT,
          'Cookie': serializeCookies(cookies)
        }
      });
      const flashHtml = await flashRes.text();
      const $flash = cheerio.load(flashHtml);
      const flashMsg = $flash('.alert, .text-danger, .invalid-feedback').text().trim();
      if (flashMsg) {
        throw new Error(flashMsg);
      }
    } catch (e) {
      if (e.message && e.message !== 'Failed to fetch') throw e;
    }
    throw new Error('Incorrect Admission No. / Password. Please check your Atria Portal login details.');
  }

  if (authStatus === 200) {
    const authHtml = await authRes.text();
    if (authHtml.includes('login_form') || authHtml.toLowerCase().includes('incorrect')) {
      throw new Error('Incorrect Admission No. / Password. Please check your Atria Portal login details.');
    }
  }

  // Step 3: Fetch Attendance and IA Marks page
  const attendanceRes = await fetch(`${BASE_URL}/student/iaAttendence`, {
    headers: {
      'User-Agent': USER_AGENT,
      'Cookie': serializeCookies(cookies),
      'Referer': `${BASE_URL}/student/dashboard`,
      'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8'
    }
  });

  cookies = parseCookies(attendanceRes.headers, cookies);
  const attendanceHtml = await attendanceRes.text();

  if (attendanceHtml.includes('login_form') || attendanceRes.status === 401 || attendanceRes.status === 403) {
    throw new Error('Session expired or unauthorized to view Atria attendance ledger.');
  }

  // Step 4: Parse Tables with Cheerio
  const $ = cheerio.load(attendanceHtml);
  const tables = $('table');

  if (tables.length === 0) {
    throw new Error('No attendance or IA marks tables found in your Atria portal account.');
  }

  const result = {
    theory: [],
    laboratory: [],
    electives: [],
    extractedAt: new Date().toISOString(),
    studentUsn: cleanUsername
  };

  tables.each((i, tableEl) => {
    const table = $(tableEl);
    const parentText = (table.parent().text() || '').toLowerCase();
    const tableText = (table.text() || '').toLowerCase();
    const combined = `${parentText} ${tableText}`;

    let section = 'theory';
    if (combined.includes('laboratory ia/attendance') || combined.includes('laboratory') || i === 1) {
      section = 'laboratory';
    } else if (combined.includes('electives')) {
      section = 'electives';
    }

    // Parse Column Headers
    const headers = [];
    table.find('thead tr, tr').first().find('th, td').each((_, cell) => {
      headers.push($(cell).text().trim().toLowerCase());
    });

    const findCol = (...names) => headers.findIndex(h => names.some(n => h.includes(n)));

    const colIdx = {
      name: findCol('course title', 'subject title', 'subject name', 'course name', 'course', 'subject'),
      code: findCol('course code', 'subject code', 'sub code', 'subcode', 'code'),
      conducted: findCol('conducted', 'total classes', 'held', 'total'),
      present: findCol('attended', 'present'),
      absent: findCol('absent'),
      percentage: findCol('attendance %', 'percentage', 'att %', '%'),
      maxIa: findCol('max ia', 'max marks', 'max cie', 'max'),
      ia1: findCol('ia1', 'ia-1', 'ia 1', 'cie1', 'cie-1', 'cie 1', 'test 1', 'test-1', 't1', 'internal 1'),
      ia2: findCol('ia2', 'ia-2', 'ia 2', 'cie2', 'cie-2', 'cie 2', 'test 2', 'test-2', 't2', 'internal 2'),
      finalIa: findCol('final ia', 'scaled ia', 'average ia', 'avg ia', 'final cie', 'cie marks', 'final'),
      assignment: findCol('assignment', 'activity', 'quiz', 'performance', 'assign')
    };

    if (colIdx.code === -1 && colIdx.name === -1) return;

    // Helper to strictly parse numbers or preserve null for unreleased / empty values
    const parseMarkOrNull = (raw) => {
      if (raw === undefined || raw === null) return null;
      const str = String(raw).trim();
      if (str === '' || str === '-' || str === '--' || str.toLowerCase() === 'na' || str.toLowerCase() === 'null') {
        return null;
      }
      const val = Number(str);
      return Number.isNaN(val) ? null : val;
    };

    // Parse Body Rows
    table.find('tr').each((rowIdx, rowEl) => {
      if (rowIdx === 0 && table.find('thead').length === 0) return; // skip header if no thead

      const cells = $(rowEl).find('td');
      if (cells.length === 0) return;

      const getVal = (idx) => idx !== -1 && cells.eq(idx).length ? cells.eq(idx).text().trim() : '';

      const rawCode = getVal(colIdx.code);
      const rawName = getVal(colIdx.name) || rawCode;

      if (!rawCode && !rawName) return;

      const code = rawCode.toUpperCase().replace(/\s+/g, '');
      const name = rawName.trim();

      const conducted = Number(getVal(colIdx.conducted)) || 0;
      const present = Number(getVal(colIdx.present)) || 0;
      const absent = Number(getVal(colIdx.absent)) || 0;

      let pct = null;
      const pctStr = getVal(colIdx.percentage).replace('%', '').trim();
      if (pctStr && !Number.isNaN(Number(pctStr))) {
        pct = Number(pctStr);
      } else if (conducted > 0) {
        pct = Number(((present / conducted) * 100).toFixed(1));
      }

      const maxIa = Number(getVal(colIdx.maxIa)) || 60;
      const ia1Val = parseMarkOrNull(getVal(colIdx.ia1));
      const ia2Val = parseMarkOrNull(getVal(colIdx.ia2));
      const finalIaVal = parseMarkOrNull(getVal(colIdx.finalIa));
      const assignVal = parseMarkOrNull(getVal(colIdx.assignment));

      const parsedSubject = {
        code: code || 'SUB001',
        name: name || code,
        conducted,
        present,
        absent,
        percentage: pct,
        section,
        maxIa,
        ia1: ia1Val,
        ia1IsSynced: ia1Val !== null,
        ia2: ia2Val,
        ia2IsSynced: ia2Val !== null,
        finalIa: finalIaVal,
        assignment: assignVal,
        assignmentIsSynced: assignVal !== null,
        isSyncedFromPortal: true
      };

      if (section === 'laboratory') {
        result.laboratory.push(parsedSubject);
      } else if (section === 'electives') {
        result.electives.push(parsedSubject);
      } else {
        result.theory.push(parsedSubject);
      }
    });
  });

  return result;
}
