/**
 * Hybrid Confession & Media Moderation Engine
 *
 * Pipeline order:
 * 1. Dedicated CSAM / extreme child-safety pre-check (quarantined locally without forwarding to general AI).
 * 2. Deterministic rule-based + PII pattern checks (phone numbers, emails, USNs, threats, doxxing, slurs).
 * 3. Configurable AI contextual analysis (Gemini Vision + OCR by default; zero identity metadata sent).
 * 4. Independent server-side policy interpretation (AI never modifies DB or self-approves flagged content).
 */
const GEMINI_API_BASE = 'https://generativelanguage.googleapis.com/v1beta/models';
const MODERATION_MODELS = ['gemini-3.5-flash-lite', 'gemini-3.5-flash', 'gemini-flash-latest'];

const PII_PATTERNS = [
  { name: 'PHONE_NUMBER', regex: /(?:\+?91[\s-]?)?[6-9]\d{9}\b/ },
  { name: 'EMAIL_ADDRESS', regex: /\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/i },
  { name: 'STUDENT_USN', regex: /\b1[A-Z]{2}\d{2}[A-Z]{2}\d{2,3}\b/i },
  { name: 'DOXXING_CUE', regex: /\b(room\s*no\.?|hostel\s*room|home\s*address|phone\s*number|whatsapp\s*num(?:ber)?|aadhar|pan\s*card)\b/i }
];

const SEVERE_PATTERNS = [
  { name: 'THREAT_VIOLENCE', regex: /\b(kill\s+you|murder|bomb\s+threat|shoot\s+up|stab\s+you|acid\s+attack)\b/i },
  { name: 'EXTORTION_NCII', regex: /\b(leak\s+(?:her|his|their)?\s*nudes?|revenge\s*porn|blackmail\s+with\s+photos?)\b/i },
  { name: 'SELF_HARM_ENCOURAGE', regex: /\b(go\s+kill\s+yourself|commit\s+suicide|end\s+your\s+life)\b/i }
];

const CSAM_SAFETY_PATTERNS = [
  /\b(child\s*porn|csam|underage\s*nudes?|minor\s*porn|loli|pedo)\b/i
];

const SUSPICIOUS_PATTERNS = [
  { name: 'HARASSMENT_SLUR', regex: /\b(slut|whore|bitch|bastard|asshole|retard|faggot|rape\s+joke)\b/i },
  { name: 'HATE_DISCRIMINATION', regex: /\b(chamar|bhangi|terrorist\s+community|go\s+back\s+to\s+your\s+state)\b/i },
  { name: 'INSTAGRAM_HANDLE_CALLOUT', regex: /@[a-z0-9._]{3,30}/i }
];

function checkRuleBasedText(text = '') {
  const clean = String(text || '').trim();
  const categories = new Set();
  const hits = [];

  for (const pat of CSAM_SAFETY_PATTERNS) {
    if (pat.test(clean)) {
      return {
        csamFlag: true,
        decision: 'HOLD_SEVERE',
        categories: ['CHILD_SAFETY_VIOLATION'],
        severity: 'CRITICAL',
        reason: 'Dedicated safety escalation triggered — quarantined immediately without external AI forwarding.',
        hits: ['CSAM_POLICY_TRIGGER']
      };
    }
  }

  for (const p of SEVERE_PATTERNS) {
    if (p.regex.test(clean)) {
      categories.add(p.name);
      hits.push(p.name);
    }
  }
  if (categories.size > 0) {
    return {
      csamFlag: false,
      decision: 'HOLD_SEVERE',
      categories: [...categories],
      severity: 'HIGH',
      reason: `Matched serious safety policy rule (${[...categories].join(', ')}). Held for admin review.`,
      hits
    };
  }

  for (const p of PII_PATTERNS) {
    if (p.regex.test(clean)) {
      categories.add('PII_EXPOSURE');
      hits.push(p.name);
    }
  }

  for (const p of SUSPICIOUS_PATTERNS) {
    if (p.regex.test(clean)) {
      categories.add(p.name);
      hits.push(p.name);
    }
  }

  if (categories.size > 0) {
    return {
      csamFlag: false,
      decision: 'REVIEW',
      categories: [...categories],
      severity: 'MEDIUM',
      reason: `Flagged by automated rule/PII filter (${hits.join(', ')}).`,
      hits
    };
  }

  return {
    csamFlag: false,
    decision: 'SAFE',
    categories: [],
    severity: 'LOW',
    reason: '',
    hits: []
  };
}

/**
 * Calls configured AI moderation provider (currently Gemini) with ONLY anonymized
 * content and EXIF-stripped image bytes — never any student identity metadata.
 */
async function runGeminiModeration({ text, imageBuffer, mimeType }) {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    return {
      available: false,
      decision: imageBuffer ? 'REVIEW' : 'APPROVE',
      categories: imageBuffer ? ['IMAGE_MANUAL_CHECK'] : [],
      severity: imageBuffer ? 'MEDIUM' : 'LOW',
      reason: imageBuffer
        ? 'Image moderation API unavailable — held for human admin review.'
        : 'AI moderation skipped (API key missing); passed rule & PII checks.',
      confidence: 0.5,
      ocrHasPII: false,
      detectsIdentifiablePerson: Boolean(imageBuffer)
    };
  }

  const prompt = `You are a strict university campus safety moderator. Classify this anonymous submission (never guess or ask for user identity).

Return ONLY valid JSON matching:
{
  "decision": "APPROVE" | "REVIEW" | "HOLD_SEVERE",
  "categories": ["NONE" | "HARASSMENT" | "VULGAR" | "HATE_SPEECH" | "PII_DOXXING" | "THREAT_VIOLENCE" | "EXPLICIT_IMAGE" | "HUMILIATING_PHOTO" | "IDENTIFIABLE_PERSON"],
  "severity": "LOW" | "MEDIUM" | "HIGH" | "CRITICAL",
  "reason": "Brief neutral explanation",
  "confidence": 0.95,
  "ocrText": "Short excerpt of any text/numbers visible inside the image, else empty string",
  "ocrHasPII": false,
  "detectsIdentifiablePerson": false
}

Classification Policy:
1. "APPROVE" (SAFE): normal campus discussions, academic help, harmless jokes, opinions, suggestions, ordinary polls, harmless memes/campus scenery with NO identifiable student faces and NO PII/phone numbers/emails in text or image OCR.
2. "REVIEW" (SUSPICIOUS): vulgar or sexually explicit language, potential racism/discrimination, targeted bullying/harassment/mocking, personal information exposure (names + phones/rooms/socials), humiliating photos, ambiguous screenshots, or ANY photo showing an identifiable person/face whose consent cannot be verified.
3. "HOLD_SEVERE" (SEVERE): explicit threats/violence, doxxing, non-consensual intimate imagery, graphic/severely harmful imagery, severe harassment.

Text / Poll to moderate:
${text ? JSON.stringify(text) : '(No text provided)'}`;

  const parts = [{ text: prompt }];
  if (imageBuffer && imageBuffer.length > 0) {
    parts.push({
      inlineData: {
        mimeType: mimeType || 'image/jpeg',
        data: imageBuffer.toString('base64')
      }
    });
  }

  for (const model of MODERATION_MODELS) {
    try {
      const response = await fetch(`${GEMINI_API_BASE}/${model}:generateContent?key=${apiKey}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: AbortSignal.timeout(25000),
        body: JSON.stringify({
          contents: [{ parts }],
          generationConfig: {
            responseMimeType: 'application/json',
            temperature: 0.05
          }
        })
      });

      const payload = await response.json();
      if (!response.ok) {
        if (response.status === 404 || response.status === 503 || response.status === 429) {
          continue;
        }
        throw new Error(payload?.error?.message || `Moderation HTTP ${response.status}`);
      }

      const rawText = payload?.candidates?.[0]?.content?.parts?.[0]?.text || '{}';
      const cleaned = rawText
        .replace(/^```json\s*/i, '')
        .replace(/^```\s*/i, '')
        .replace(/```$/i, '')
        .trim();
      const parsed = JSON.parse(cleaned);

      const validDecisions = new Set(['APPROVE', 'REVIEW', 'HOLD_SEVERE']);
      const validSeverities = new Set(['LOW', 'MEDIUM', 'HIGH', 'CRITICAL']);

      return {
        available: true,
        provider: `gemini:${model}`,
        decision: validDecisions.has(parsed.decision) ? parsed.decision : 'REVIEW',
        categories: Array.isArray(parsed.categories) ? parsed.categories.filter((c) => c && c !== 'NONE') : [],
        severity: validSeverities.has(parsed.severity) ? parsed.severity : 'MEDIUM',
        reason: String(parsed.reason || '').slice(0, 260),
        confidence: typeof parsed.confidence === 'number' ? Math.min(1, Math.max(0, parsed.confidence)) : 0.75,
        ocrText: String(parsed.ocrText || '').slice(0, 500),
        ocrHasPII: Boolean(parsed.ocrHasPII),
        detectsIdentifiablePerson: Boolean(parsed.detectsIdentifiablePerson)
      };
    } catch {
      continue;
    }
  }

  return {
    available: false,
    decision: 'REVIEW',
    categories: ['MODERATION_UNAVAILABLE'],
    severity: 'MEDIUM',
    reason: 'AI moderation timed out or unavailable — held for human admin review.',
    confidence: 0.5,
    ocrHasPII: false,
    detectsIdentifiablePerson: Boolean(imageBuffer)
  };
}

/**
 * Provider-agnostic moderation coordinator.
 * Swappable via CONFESSION_MODERATION_PROVIDER while always applying independent
 * rule checks, OCR PII checks, and human-consent photo checks.
 */
export async function moderateConfessionContent({ text = '', poll = null, imageBuffer = null, mimeType = '' }) {
  const combinedText = [
    text || '',
    poll?.question || '',
    ...(Array.isArray(poll?.options) ? poll.options.map((o) => (typeof o === 'string' ? o : o.text || '')) : [])
  ]
    .filter(Boolean)
    .join('\n');

  // 1. CSAM safety pre-check & deterministic rules/PII
  const ruleResult = checkRuleBasedText(combinedText);
  if (ruleResult.csamFlag) {
    return {
      source: 'safety-precheck',
      moderationStatus: 'PENDING_REVIEW',
      decision: 'HOLD_SEVERE',
      categories: ruleResult.categories,
      severity: 'CRITICAL',
      reason: ruleResult.reason,
      confidence: 1,
      ruleHits: ruleResult.hits,
      ocrHasPII: false,
      hasFaceOrPerson: false,
      csamEscalation: true
    };
  }

  // 2. AI contextual analysis + Image/OCR scan (never sends user identity)
  const provider = (process.env.CONFESSION_MODERATION_PROVIDER || 'gemini').toLowerCase();
  let aiResult;
  if (provider === 'gemini') {
    aiResult = await runGeminiModeration({ text: combinedText, imageBuffer, mimeType });
  } else {
    aiResult = {
      available: false,
      decision: 'REVIEW',
      categories: ['PROVIDER_REVIEW'],
      severity: 'MEDIUM',
      reason: `Unsupported moderation provider "${provider}" — held for admin review.`,
      confidence: 0.5,
      ocrHasPII: false,
      detectsIdentifiablePerson: Boolean(imageBuffer)
    };
  }

  // 3. Re-run PII rule check against OCR text extracted from image
  const ocrRuleResult = aiResult.ocrText ? checkRuleBasedText(aiResult.ocrText) : { hits: [], categories: [] };

  const mergedCategories = Array.from(
    new Set([...(ruleResult.categories || []), ...(aiResult.categories || []), ...(ocrRuleResult.categories || [])])
  );

  // Determine final status independently of raw AI confidence
  const isSevere =
    ruleResult.decision === 'HOLD_SEVERE' ||
    ocrRuleResult.decision === 'HOLD_SEVERE' ||
    aiResult.decision === 'HOLD_SEVERE' ||
    aiResult.severity === 'CRITICAL' ||
    aiResult.severity === 'HIGH';

  const isSuspicious =
    isSevere ||
    ruleResult.decision === 'REVIEW' ||
    ocrRuleResult.decision === 'REVIEW' ||
    aiResult.decision === 'REVIEW' ||
    aiResult.ocrHasPII ||
    aiResult.detectsIdentifiablePerson ||
    mergedCategories.length > 0;

  if (isSevere) {
    return {
      source: aiResult.provider || 'hybrid-rules-ai',
      moderationStatus: 'PENDING_REVIEW',
      decision: 'HOLD_SEVERE',
      categories: mergedCategories.length ? mergedCategories : ['SEVERE_VIOLATION'],
      severity: aiResult.severity === 'CRITICAL' ? 'CRITICAL' : 'HIGH',
      reason:
        ruleResult.reason ||
        aiResult.reason ||
        'Held unpublished for serious safety policy review.',
      confidence: aiResult.confidence,
      ruleHits: [...ruleResult.hits, ...ocrRuleResult.hits],
      ocrHasPII: Boolean(aiResult.ocrHasPII || ocrRuleResult.hits.length),
      hasFaceOrPerson: Boolean(aiResult.detectsIdentifiablePerson),
      csamEscalation: false
    };
  }

  if (isSuspicious) {
    const reasons = [
      ruleResult.reason,
      aiResult.detectsIdentifiablePerson
        ? 'Image contains identifiable person/face without confirmed consent.'
        : '',
      aiResult.ocrHasPII || ocrRuleResult.hits.length
        ? 'OCR detected potential personal information inside uploaded image.'
        : '',
      aiResult.reason
    ].filter(Boolean);

    return {
      source: aiResult.provider || 'hybrid-rules-ai',
      moderationStatus: 'PENDING_REVIEW',
      decision: 'REVIEW',
      categories: mergedCategories.length ? mergedCategories : ['ADMIN_REVIEW'],
      severity: 'MEDIUM',
      reason: reasons[0] || 'Flagged for administrator moderation review.',
      confidence: aiResult.confidence,
      ruleHits: [...ruleResult.hits, ...ocrRuleResult.hits],
      ocrHasPII: Boolean(aiResult.ocrHasPII || ocrRuleResult.hits.length),
      hasFaceOrPerson: Boolean(aiResult.detectsIdentifiablePerson),
      csamEscalation: false
    };
  }

  return {
    source: aiResult.provider || 'hybrid-rules-ai',
    moderationStatus: 'APPROVED',
    decision: 'APPROVE',
    categories: [],
    severity: 'LOW',
    reason: 'Cleared automated safety, PII, and contextual checks.',
    confidence: aiResult.confidence,
    ruleHits: [],
    ocrHasPII: false,
    hasFaceOrPerson: false,
    csamEscalation: false
  };
}
