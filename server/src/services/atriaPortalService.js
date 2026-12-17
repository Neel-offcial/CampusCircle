import * as cheerio from 'cheerio';

const BASE_URL = 'https://atriadigitalcampus.com/EDUApp';
const PORTAL_ORIGIN = 'https://atriadigitalcampus.com';
const USER_AGENT =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36';

// Helper to extract cookie key-value pairs from Set-Cookie headers cleanly
function parseCookies(responseHeaders, existingCookies = {}) {
  const cookies = { ...existingCookies };
  const rawSetCookie =
    typeof responseHeaders.getSetCookie === 'function'
      ? responseHeaders.getSetCookie()
      : [responseHeaders.get('set-cookie')].filter(Boolean);

  rawSetCookie.forEach((header) => {
    const firstPair = String(header || '').split(';')[0].trim();
    const eqIdx = firstPair.indexOf('=');
    if (eqIdx > 0) {
      const name = firstPair.substring(0, eqIdx).trim();
      const value = firstPair.substring(eqIdx + 1).trim();
      if (name && !['path', 'expires', 'max-age', 'domain', 'samesite'].includes(name.toLowerCase())) {
        cookies[name] = value;
      }
    }
  });

  return cookies;
}

function serializeCookies(cookieMap = {}) {
  return Object.entries(cookieMap)
    .map(([k, v]) => `${k}=${v}`)
    .join('; ');
}

function resolvePortalUrl(targetUrl, fallbackBase = `${BASE_URL}/student/`) {
  try {
    return new URL(targetUrl || '', fallbackBase).toString();
  } catch {
    return fallbackBase;
  }
}

function isLoginPageRedirect(locationUrl = '') {
  const lower = String(locationUrl || '').toLowerCase();
  return (
    lower.endsWith('/student/') ||
    lower.endsWith('/student') ||
    /\/login(?:[/?#]|$)/.test(lower)
  );
}

function extractFlashError(html = '') {
  try {
    const $ = cheerio.load(html);
    const selectors = ['.alert-danger', '.alert', '.text-danger', '.invalid-feedback', '.error'];
    for (const sel of selectors) {
      const txt = $(sel)
        .map((_, el) => $(el).text().replace(/\s+/g, ' ').trim())
        .get()
        .find((t) => t && !/otp verification/i.test(t));
      if (txt) return txt;
    }
  } catch {
    // ignore
  }
  return '';
}

function detectAndExtractOtpChallenge(html = '', pageUrl = `${BASE_URL}/student/`, cookies = {}, username = '') {
  const lowerHtml = String(html || '').toLowerCase();
  const lowerUrl = String(pageUrl || '').toLowerCase();
  const $ = cheerio.load(html || '');

  // Look for a non-login form with an OTP / verification input
  const forms = $('form').toArray();
  let otpForm = null;
  let otpFieldName = '';

  for (const formEl of forms) {
    const $form = $(formEl);
    const formId = ($form.attr('id') || '').toLowerCase();
    const formAction = ($form.attr('action') || '').toLowerCase();
    if (formId === 'login_form' || $form.find('input[name="admission_no"]').length > 0) {
      continue;
    }

    const candidateInput = $form
      .find('input')
      .toArray()
      .find((inp) => {
        const type = ($(inp).attr('type') || 'text').toLowerCase();
        if (type === 'hidden' || type === 'submit' || type === 'button' || type === 'password') return false;
        const name = ($(inp).attr('name') || '').toLowerCase();
        const id = ($(inp).attr('id') || '').toLowerCase();
        const ph = ($(inp).attr('placeholder') || '').toLowerCase();
        return /otp|code|pin|verify|token/.test(`${name} ${id} ${ph}`);
      });

    if (candidateInput || /otp|verify/.test(formAction) || /otp|verify/.test(formId)) {
      otpForm = $form;
      otpFieldName =
        (candidateInput && $(candidateInput).attr('name')) ||
        $form
          .find('input:not([type="hidden"]):not([type="submit"]):not([type="button"])')
          .first()
          .attr('name') ||
        'otp';
      break;
    }
  }

  const looksLikeOtpPage =
    Boolean(otpForm) ||
    /otp verification|6-digit otp|verify\s*&\s*continue|resend otp/i.test(lowerHtml) ||
    /otp|verify/.test(lowerUrl);

  if (!looksLikeOtpPage) return null;

  const formEl = otpForm || $('form').first();
  const actionRaw = formEl.attr('action') || pageUrl;
  const otpActionUrl = resolvePortalUrl(actionRaw, pageUrl);
  const otpMethod = (formEl.attr('method') || 'POST').toUpperCase();

  const hiddenFields = {};
  formEl.find('input[type="hidden"]').each((_, inp) => {
    const name = $(inp).attr('name');
    if (name) hiddenFields[name] = $(inp).attr('value') ?? '';
  });
  if (!hiddenFields._token) {
    const metaCsrf = $('meta[name="csrf-token"]').attr('content') || $('input[name="_token"]').val();
    if (metaCsrf) hiddenFields._token = metaCsrf;
  }

  // Extract masked email / instructional text shown by Atria
  let promptText = '';
  const bodyLines = $('body')
    .text()
    .split(/\n+/)
    .map((s) => s.replace(/\s+/g, ' ').trim())
    .filter(Boolean);
  promptText =
    bodyLines.find((line) => /enter the .*otp|sent to your .*email|verification code/i.test(line)) ||
    'Enter the 6-digit OTP sent to your official email registered on Atria Digital Campus.';

  // Extract Resend OTP link or form if present
  let resendUrl = '';
  let resendMethod = 'GET';
  const resendAnchor = $('a')
    .toArray()
    .find((a) => /resend/i.test($(a).text() || '') || /resend/i.test($(a).attr('href') || ''));
  if (resendAnchor) {
    const href = $(resendAnchor).attr('href');
    if (href && href !== '#') {
      resendUrl = resolvePortalUrl(href, pageUrl);
    }
  }
  if (!resendUrl) {
    const resendForm = $('form')
      .toArray()
      .find((f) => /resend/i.test($(f).attr('action') || '') || /resend/i.test($(f).text() || ''));
    if (resendForm) {
      resendUrl = resolvePortalUrl($(resendForm).attr('action') || '', pageUrl);
      resendMethod = ($(resendForm).attr('method') || 'POST').toUpperCase();
    }
  }
  if (!resendUrl) {
    // Check inline onclick URLs like window.location='...'
    const onclickResend = $('[onclick*="resend" i], button:contains("Resend")')
      .map((_, el) => $(el).attr('onclick') || $(el).attr('data-url') || '')
      .get()
      .find(Boolean);
    const urlMatch = onclickResend?.match(/['"]((?:https?:\/\/|\/)[^'"]*resend[^'"]*)['"]/i);
    if (urlMatch) resendUrl = resolvePortalUrl(urlMatch[1], pageUrl);
  }

  return {
    username,
    otpPageUrl: pageUrl,
    otpActionUrl,
    otpMethod,
    otpFieldName: otpFieldName || 'otp',
    hiddenFields,
    resendUrl,
    resendMethod,
    promptText,
    cookies: { ...cookies }
  };
}

async function fetchFollowManual(url, cookies, options = {}) {
  let currentUrl = url;
  let currentCookies = { ...cookies };
  let lastRes = null;

  for (let hop = 0; hop < 6; hop++) {
    const res = await fetch(currentUrl, {
      ...options,
      method: hop === 0 ? options.method || 'GET' : 'GET',
      body: hop === 0 ? options.body : undefined,
      headers: {
        'User-Agent': USER_AGENT,
        'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
        ...(hop === 0 && options.headers ? options.headers : {}),
        Cookie: serializeCookies(currentCookies)
      },
      redirect: 'manual'
    });
    currentCookies = parseCookies(res.headers, currentCookies);
    lastRes = res;

    const loc = res.headers.get('location');
    if (res.status >= 300 && res.status < 400 && loc) {
      currentUrl = resolvePortalUrl(loc, currentUrl);
      if (isLoginPageRedirect(currentUrl)) {
        break;
      }
      continue;
    }
    break;
  }

  const html = lastRes ? await lastRes.text() : '';
  return { res: lastRes, finalUrl: currentUrl, cookies: currentCookies, html };
}

function parseAttendanceTables(attendanceHtml, cleanUsername) {
  const $ = cheerio.load(attendanceHtml);
  const tables = $('table');

  if (tables.length === 0) {
    throw new Error('No attendance or IA marks tables found in your Atria portal account.');
  }

  const result = {
    requiresOtp: false,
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

    const headers = [];
    table
      .find('thead tr, tr')
      .first()
      .find('th, td')
      .each((_, cell) => {
        headers.push($(cell).text().trim().toLowerCase());
      });

    const findCol = (...names) => headers.findIndex((h) => names.some((n) => h.includes(n)));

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

    const parseMarkOrNull = (raw) => {
      if (raw === undefined || raw === null) return null;
      const str = String(raw).trim();
      if (str === '' || str === '-' || str === '--' || str.toLowerCase() === 'na' || str.toLowerCase() === 'null') {
        return null;
      }
      const val = Number(str);
      return Number.isNaN(val) ? null : val;
    };

    table.find('tr').each((rowIdx, rowEl) => {
      if (rowIdx === 0 && table.find('thead').length === 0) return;

      const cells = $(rowEl).find('td');
      if (cells.length === 0) return;

      const getVal = (idx) => (idx !== -1 && cells.eq(idx).length ? cells.eq(idx).text().trim() : '');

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

async function fetchLedgerOrOtp(cookies, cleanUsername, referer = `${BASE_URL}/student/dashboard`) {
  const { res, finalUrl, cookies: nextCookies, html } = await fetchFollowManual(
    `${BASE_URL}/student/iaAttendence`,
    cookies,
    { headers: { Referer: referer } }
  );

  const otpChallenge = detectAndExtractOtpChallenge(html, finalUrl, nextCookies, cleanUsername);
  if (otpChallenge) {
    return { requiresOtp: true, otpSession: otpChallenge };
  }

  if (
    html.includes('login_form') ||
    isLoginPageRedirect(finalUrl) ||
    res?.status === 401 ||
    res?.status === 403
  ) {
    throw new Error('Session expired or unauthorized to view Atria attendance ledger.');
  }

  return parseAttendanceTables(html, cleanUsername);
}

export async function fetchAtriaPortalRecords(username, password) {
  const cleanUsername = username.trim().toUpperCase();
  const cleanPassword = password.trim();

  let cookies = {};

  // Step 1: GET Student Login Page to retrieve CSRF token and initial session cookie
  const loginPageRes = await fetch(`${BASE_URL}/student/`, {
    headers: {
      'User-Agent': USER_AGENT,
      Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8'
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
      Cookie: serializeCookies(cookies),
      Referer: `${BASE_URL}/student/`,
      Origin: PORTAL_ORIGIN
    },
    body: formData.toString(),
    redirect: 'manual'
  });

  cookies = parseCookies(authRes.headers, cookies);

  const redirectLocation = authRes.headers.get('location') || '';
  const authStatus = authRes.status;

  if (redirectLocation && isLoginPageRedirect(resolvePortalUrl(redirectLocation, `${BASE_URL}/student/`))) {
    const flashUrl = resolvePortalUrl(redirectLocation, `${BASE_URL}/student/`);
    const flashFetch = await fetchFollowManual(flashUrl, cookies);
    const flashMsg = extractFlashError(flashFetch.html);
    if (flashMsg) throw new Error(flashMsg);
    throw new Error('Incorrect Admission No. / Password. Please check your Atria Portal login details.');
  }

  // Inspect redirect target (Atria 2FA redirects here to OTP Verification page) OR 200 body
  if (authStatus >= 300 && authStatus < 400 && redirectLocation) {
    const nextUrl = resolvePortalUrl(redirectLocation, `${BASE_URL}/student/`);
    const nextPage = await fetchFollowManual(nextUrl, cookies, {
      headers: { Referer: `${BASE_URL}/student/` }
    });
    cookies = nextPage.cookies;

    if (isLoginPageRedirect(nextPage.finalUrl)) {
      const flashMsg = extractFlashError(nextPage.html);
      throw new Error(flashMsg || 'Incorrect Admission No. / Password. Please check your Atria Portal login details.');
    }

    const otpChallenge = detectAndExtractOtpChallenge(nextPage.html, nextPage.finalUrl, cookies, cleanUsername);
    if (otpChallenge) {
      return { requiresOtp: true, otpSession: otpChallenge };
    }
  } else if (authStatus === 200) {
    const authHtml = await authRes.text();
    const otpChallenge = detectAndExtractOtpChallenge(authHtml, `${BASE_URL}/student`, cookies, cleanUsername);
    if (otpChallenge) {
      return { requiresOtp: true, otpSession: otpChallenge };
    }
    if (authHtml.includes('login_form') || authHtml.toLowerCase().includes('incorrect')) {
      const flashMsg = extractFlashError(authHtml);
      throw new Error(flashMsg || 'Incorrect Admission No. / Password. Please check your Atria Portal login details.');
    }
  }

  // Step 3: Fetch Attendance and IA Marks page (also checks for OTP gate on iaAttendence)
  return fetchLedgerOrOtp(cookies, cleanUsername);
}

export async function verifyAtriaPortalOtp(otpSession, otpCode) {
  const cleanOtp = String(otpCode || '').trim();
  if (!cleanOtp) {
    throw new Error('Please enter the 6-digit OTP sent to your Atria email.');
  }

  const formData = new URLSearchParams();
  Object.entries(otpSession.hiddenFields || {}).forEach(([k, v]) => {
    formData.append(k, String(v ?? ''));
  });
  formData.set(otpSession.otpFieldName || 'otp', cleanOtp);

  const method = (otpSession.otpMethod || 'POST').toUpperCase();
  const targetUrl =
    method === 'GET'
      ? `${otpSession.otpActionUrl}${otpSession.otpActionUrl.includes('?') ? '&' : '?'}${formData.toString()}`
      : otpSession.otpActionUrl;

  const verifyStep = await fetchFollowManual(targetUrl, otpSession.cookies, {
    method,
    headers: {
      ...(method !== 'GET' ? { 'Content-Type': 'application/x-www-form-urlencoded' } : {}),
      Referer: otpSession.otpPageUrl || `${BASE_URL}/student/`,
      Origin: PORTAL_ORIGIN
    },
    ...(method !== 'GET' ? { body: formData.toString() } : {})
  });

  otpSession.cookies = verifyStep.cookies;

  if (isLoginPageRedirect(verifyStep.finalUrl)) {
    const flashMsg = extractFlashError(verifyStep.html);
    throw new Error(flashMsg || 'Atria Portal OTP session expired. Please sign in again.');
  }

  // Refresh hidden fields if portal stayed on OTP page (meaning invalid/expired OTP)
  const stillOtp = detectAndExtractOtpChallenge(
    verifyStep.html,
    verifyStep.finalUrl,
    verifyStep.cookies,
    otpSession.username
  );
  if (stillOtp) {
    Object.assign(otpSession, {
      cookies: stillOtp.cookies,
      hiddenFields: stillOtp.hiddenFields,
      otpActionUrl: stillOtp.otpActionUrl,
      otpPageUrl: stillOtp.otpPageUrl,
      resendUrl: stillOtp.resendUrl || otpSession.resendUrl
    });
    const flashMsg = extractFlashError(verifyStep.html);
    throw new Error(flashMsg || 'Invalid or expired OTP. Please check the 6-digit code and try again.');
  }

  return fetchLedgerOrOtp(otpSession.cookies, otpSession.username, verifyStep.finalUrl);
}

export async function resendAtriaPortalOtp(otpSession) {
  if (!otpSession.resendUrl) {
    throw new Error('Resend OTP is unavailable on this session. Please click Back and re-enter your password.');
  }

  const method = (otpSession.resendMethod || 'GET').toUpperCase();
  const bodyParams = new URLSearchParams();
  if (method !== 'GET' && otpSession.hiddenFields?._token) {
    bodyParams.append('_token', otpSession.hiddenFields._token);
  }

  const step = await fetchFollowManual(otpSession.resendUrl, otpSession.cookies, {
    method,
    headers: {
      ...(method !== 'GET' ? { 'Content-Type': 'application/x-www-form-urlencoded' } : {}),
      Referer: otpSession.otpPageUrl || `${BASE_URL}/student/`,
      Origin: PORTAL_ORIGIN
    },
    ...(method !== 'GET' ? { body: bodyParams.toString() } : {})
  });

  otpSession.cookies = step.cookies;
  const refreshed = detectAndExtractOtpChallenge(step.html, step.finalUrl, step.cookies, otpSession.username);
  if (refreshed) {
    Object.assign(otpSession, {
      cookies: refreshed.cookies,
      hiddenFields: refreshed.hiddenFields,
      otpActionUrl: refreshed.otpActionUrl,
      otpPageUrl: refreshed.otpPageUrl,
      resendUrl: refreshed.resendUrl || otpSession.resendUrl,
      promptText: refreshed.promptText || otpSession.promptText
    });
  }

  return {
    message: 'A new 6-digit OTP has been requested from Atria Digital Campus.',
    promptText: otpSession.promptText
  };
}
