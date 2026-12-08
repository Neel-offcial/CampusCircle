import { Resvg } from '@resvg/resvg-js';
import { db } from '../db/db.js';

const FRONTEND_BASE = (process.env.CLIENT_URL || 'https://campuscircle.atriaedu.workers.dev').replace(/\/+$/, '');

function escapeXml(str = '') {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function wrapLines(text, maxCharsPerLine = 42, maxLines = 4) {
  const clean = String(text || '').replace(/\s+/g, ' ').trim();
  if (!clean) return [];
  const words = clean.split(' ');
  const lines = [];
  let current = '';

  for (const word of words) {
    if ((current + (current ? ' ' : '') + word).length <= maxCharsPerLine) {
      current = current ? `${current} ${word}` : word;
    } else {
      if (current) lines.push(current);
      current = word.length > maxCharsPerLine ? `${word.slice(0, maxCharsPerLine - 1)}…` : word;
      if (lines.length === maxLines) break;
    }
  }
  if (lines.length < maxLines && current) {
    lines.push(current);
  }
  if (lines.length === maxLines && words.length > 0) {
    const joined = lines.join(' ');
    if (clean.length > joined.length + 2) {
      lines[maxLines - 1] = `${lines[maxLines - 1].slice(0, Math.max(0, maxCharsPerLine - 1))}…`;
    }
  }
  return lines;
}

function isLinkPreviewBot(userAgent = '') {
  return /whatsapp|facebookexternalhit|facebot|twitterbot|telegrambot|slackbot|discordbot|linkedinbot|pinterest|embedly|quora|vkshare|google-structured-data|applebot/i.test(
    userAgent
  );
}

async function resolveShareItem(kind, id) {
  if (kind === 'post') {
    const post = await db.findById('feedPosts', id);
    if (!post) return null;
    const author = post.creatorUsername || post.creatorAlias || 'student';
    const category = post.category || 'Campus Buzz';
    const rawBody = post.title || post.content || 'Join the conversation on CampusCircle!';
    const excerpt = rawBody.length > 150 ? `${rawBody.slice(0, 147)}...` : rawBody;
    return {
      kind: 'post',
      badge: category,
      badgeColor: '#4f46e5',
      accentBg: '#eef2ff',
      title: `@${author} on CampusCircle · ${category}`,
      description: `"${excerpt}" — Join the campus conversation on CampusCircle.`,
      cardHeading: post.title ? post.title.slice(0, 90) : rawBody.slice(0, 130),
      cardBody: post.title && post.content ? post.content : rawBody,
      authorLabel: `@${author}`,
      metaLabel: post.location ? `📍 ${post.location}` : `${post.commentCount || 0} comments • ${post.upvotes || 0} likes`,
      ctaLabel: 'Join the discussion on CampusCircle →',
      redirectPath: `/?post=${encodeURIComponent(id)}`
    };
  }

  if (kind === 'event') {
    const evt = await db.findById('events', id);
    if (!evt) return null;
    const category = evt.category || 'Campus Event';
    const excerpt = (evt.description || 'Check schedule, venue & peer RSVPs on CampusCircle.').slice(0, 145);
    return {
      kind: 'event',
      badge: category,
      badgeColor: '#e11d48',
      accentBg: '#fff1f2',
      title: `Join ${evt.title} · CampusCircle Event`,
      description: `${evt.date || 'Upcoming'}${evt.venue ? ` at ${evt.venue}` : ''} — ${excerpt}`,
      cardHeading: evt.title,
      cardBody: evt.description || `Happening on ${evt.date || 'campus'} at ${evt.venue || 'Atria Campus'}.`,
      authorLabel: `By ${evt.creatorName || evt.groupName || 'Campus Organizer'}`,
      metaLabel: `📅 ${evt.date || 'Upcoming'} • 📍 ${evt.venue || evt.location || 'Campus'}`,
      ctaLabel: `RSVP Going (${evt.goingCount || 0} peers) →`,
      redirectPath: `/my-tab?event=${encodeURIComponent(id)}`
    };
  }

  if (kind === 'listing') {
    const item = await db.findById('marketplaceListings', id);
    if (!item) return null;
    const category = item.category || 'Marketplace';
    const priceLabel = item.price > 0 ? `₹${item.price}` : 'Free / Quote';
    const excerpt = (item.description || 'Verified Atria student peer marketplace listing.').slice(0, 140);
    return {
      kind: 'listing',
      badge: `${category} • ${priceLabel}`,
      badgeColor: '#2563eb',
      accentBg: '#eff6ff',
      title: `${item.title} (${priceLabel}) · CampusCircle Marketplace`,
      description: `Listed by ${item.sellerAlias || 'Atria Student'} — ${excerpt}`,
      cardHeading: item.title,
      cardBody: item.description || 'Verified campus listing — 0% brokerage, anonymous inquiry chat.',
      authorLabel: `${item.sellerAlias || 'Verified Student'}`,
      metaLabel: `${priceLabel} • ${item.deliveryTime || 'On Campus'}`,
      ctaLabel: 'View listing & inquire anonymously →',
      redirectPath: `/marketplace?listing=${encodeURIComponent(id)}`
    };
  }

  return null;
}

function getBaseUrl(req) {
  const proto = (req.headers['x-forwarded-proto'] || req.protocol || 'https').split(',')[0].trim();
  const host = req.headers['x-forwarded-host'] || req.get('host');
  return `${proto}://${host}`;
}

export async function renderSharePage(req, res) {
  try {
    const { kind, id } = req.params;
    const data = await resolveShareItem(kind, id);
    const targetUrl = data ? `${FRONTEND_BASE}${data.redirectPath}` : FRONTEND_BASE;
    const ua = req.headers['user-agent'] || '';

    // Redirect real browsers cleanly into the interactive frontend
    if (!isLinkPreviewBot(ua) && req.query.preview !== '1') {
      return res.redirect(302, targetUrl);
    }

    const baseUrl = getBaseUrl(req);
    const shareUrl = `${baseUrl}/share/${encodeURIComponent(kind)}/${encodeURIComponent(id)}`;
    const ogImageUrl = `${baseUrl}/api/share/og-image/${encodeURIComponent(kind)}/${encodeURIComponent(id)}.png`;

    const title = data ? data.title : 'CampusCircle — Join Your Campus Conversation';
    const description = data
      ? data.description
      : 'Connect with verified Atria students for campus discussions, events, notes, and peer marketplace.';

    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    res.setHeader('Cache-Control', 'public, max-age=120');
    res.send(`<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>${escapeXml(title)}</title>
    <meta name="description" content="${escapeXml(description)}" />
    <meta property="og:site_name" content="CampusCircle · Atria Campus" />
    <meta property="og:type" content="article" />
    <meta property="og:title" content="${escapeXml(title)}" />
    <meta property="og:description" content="${escapeXml(description)}" />
    <meta property="og:url" content="${escapeXml(shareUrl)}" />
    <meta property="og:image" content="${escapeXml(ogImageUrl)}" />
    <meta property="og:image:type" content="image/png" />
    <meta property="og:image:width" content="1200" />
    <meta property="og:image:height" content="630" />
    <meta name="twitter:card" content="summary_large_image" />
    <meta name="twitter:title" content="${escapeXml(title)}" />
    <meta name="twitter:description" content="${escapeXml(description)}" />
    <meta name="twitter:image" content="${escapeXml(ogImageUrl)}" />
  </head>
  <body style="font-family:system-ui,-apple-system,sans-serif;background:#0f172a;color:#f8fafc;display:flex;align-items:center;justify-content:center;min-height:100vh;margin:0;padding:24px;">
    <div style="max-width:520px;background:#1e293b;border:1px solid #334155;border-radius:20px;padding:28px;">
      <div style="font-size:12px;font-weight:700;color:#818cf8;text-transform:uppercase;letter-spacing:.08em;margin-bottom:8px;">CampusCircle</div>
      <h1 style="font-size:20px;margin:0 0 10px 0;">${escapeXml(title)}</h1>
      <p style="font-size:14px;color:#cbd5e1;line-height:1.5;margin:0 0 18px 0;">${escapeXml(description)}</p>
      <a href="${escapeXml(targetUrl)}" style="display:inline-block;background:#4f46e5;color:#fff;text-decoration:none;font-weight:700;font-size:14px;padding:10px 18px;border-radius:12px;">Open in CampusCircle →</a>
    </div>
  </body>
</html>`);
  } catch (err) {
    console.error('[Share] renderSharePage error:', err);
    res.redirect(302, FRONTEND_BASE);
  }
}

export async function renderShareOgImage(req, res) {
  try {
    const { kind } = req.params;
    const rawId = String(req.params.id || '').replace(/\.png$/i, '');
    const data = (await resolveShareItem(kind, rawId)) || {
      kind: 'post',
      badge: 'Campus Community',
      badgeColor: '#4f46e5',
      cardHeading: 'Join your campus conversation on CampusCircle',
      cardBody: 'Verified campus buzz, upcoming fests & events, notes, and peer marketplace.',
      authorLabel: '@campuscircle',
      metaLabel: 'Atria Institute of Technology',
      ctaLabel: 'Open CampusCircle →'
    };

    const headingLines = wrapLines(data.cardHeading, 36, 2);
    const bodyLines = wrapLines(data.cardBody, 56, 3);
    const badgeWidth = Math.min(480, Math.max(170, data.badge.length * 13 + 44));

    const headingSvg = headingLines
      .map(
        (line, i) =>
          `<text x="88" y="${255 + i * 52}" fill="#0f172a" font-size="40" font-weight="800" font-family="DejaVu Sans, Liberation Sans, Arial, sans-serif">${escapeXml(line)}</text>`
      )
      .join('');

    const bodyStartY = 265 + headingLines.length * 52 + 12;
    const bodySvg = bodyLines
      .map(
        (line, i) =>
          `<text x="88" y="${bodyStartY + i * 34}" fill="#475569" font-size="24" font-weight="500" font-family="DejaVu Sans, Liberation Sans, Arial, sans-serif">${escapeXml(line)}</text>`
      )
      .join('');

    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630" viewBox="0 0 1200 630">
  <defs>
    <linearGradient id="bgGrad" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#312e81"/>
      <stop offset="55%" stop-color="#4338ca"/>
      <stop offset="100%" stop-color="#0f172a"/>
    </linearGradient>
  </defs>
  <rect width="1200" height="630" fill="url(#bgGrad)"/>
  <circle cx="1110" cy="85" r="190" fill="#6366f1" fill-opacity="0.18"/>
  <circle cx="95" cy="575" r="150" fill="#818cf8" fill-opacity="0.14"/>

  <!-- Main Card -->
  <rect x="44" y="42" width="1112" height="546" rx="30" fill="#ffffff"/>

  <!-- Brand Header -->
  <rect x="88" y="82" width="48" height="48" rx="14" fill="#4f46e5"/>
  <text x="112" y="116" text-anchor="middle" fill="#ffffff" font-size="28" font-weight="800" font-family="DejaVu Sans, Liberation Sans, Arial, sans-serif">C</text>
  <text x="150" y="104" fill="#0f172a" font-size="22" font-weight="800" font-family="DejaVu Sans, Liberation Sans, Arial, sans-serif">CampusCircle</text>
  <text x="150" y="128" fill="#64748b" font-size="14" font-weight="600" font-family="DejaVu Sans, Liberation Sans, Arial, sans-serif">Atria Campus Network</text>

  <!-- Category Pill -->
  <rect x="88" y="156" width="${badgeWidth}" height="38" rx="19" fill="${escapeXml(data.badgeColor)}"/>
  <text x="${88 + badgeWidth / 2}" y="181" text-anchor="middle" fill="#ffffff" font-size="16" font-weight="800" font-family="DejaVu Sans, Liberation Sans, Arial, sans-serif">${escapeXml(data.badge.toUpperCase())}</text>

  <!-- Title & Content Excerpt -->
  ${headingSvg}
  ${bodySvg}

  <!-- Divider -->
  <line x1="88" y1="494" x2="1112" y2="494" stroke="#e2e8f0" stroke-width="2"/>

  <!-- Footer Author + CTA -->
  <text x="88" y="538" fill="#0f172a" font-size="22" font-weight="800" font-family="DejaVu Sans, Liberation Sans, Arial, sans-serif">${escapeXml(data.authorLabel)}</text>
  <text x="88" y="566" fill="#64748b" font-size="16" font-weight="600" font-family="DejaVu Sans, Liberation Sans, Arial, sans-serif">${escapeXml(data.metaLabel)}</text>

  <rect x="750" y="514" width="362" height="46" rx="23" fill="#4f46e5"/>
  <text x="931" y="543" text-anchor="middle" fill="#ffffff" font-size="17" font-weight="700" font-family="DejaVu Sans, Liberation Sans, Arial, sans-serif">${escapeXml(data.ctaLabel.slice(0, 34))}</text>
</svg>`;

    const resvg = new Resvg(svg, { fitTo: { mode: 'width', value: 1200 } });
    const pngBuffer = resvg.render().asPng();

    res.setHeader('Content-Type', 'image/png');
    res.setHeader('Cache-Control', 'public, max-age=300');
    res.send(pngBuffer);
  } catch (err) {
    console.error('[Share] renderShareOgImage error:', err);
    res.status(500).send('Failed to generate preview image.');
  }
}
