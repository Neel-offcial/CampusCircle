import { API_ORIGIN, resolveAssetUrl } from '../services/api';

function truncate(text = '', max = 140) {
  const clean = String(text || '').replace(/\s+/g, ' ').trim();
  if (!clean) return '';
  return clean.length > max ? `${clean.slice(0, max - 3)}...` : clean;
}

export function getShareOrigin() {
  if (API_ORIGIN) return API_ORIGIN;
  if (typeof window !== 'undefined') return window.location.origin;
  return 'https://campuscircle-api-gxny.onrender.com';
}

/**
 * Generates conversational, invite-oriented share templates + dynamic OG link
 * tailored to discussions ('post'), campus events ('event'), and marketplace ('listing').
 */
export function buildSharePayload({ kind = 'post', item }) {
  if (!item || !item._id) return null;

  const shareOrigin = getShareOrigin();
  const shareUrl = `${shareOrigin}/share/${kind}/${item._id}`;
  const ogImageUrl = resolveAssetUrl(`/api/share/og-image/${kind}/${item._id}.png`);

  if (kind === 'event') {
    const title = item.title || 'Campus Event';
    const category = item.category || 'Campus Event';
    const dateVenue = [item.date, item.venue || item.location].filter(Boolean).join(' • ');
    const excerpt = truncate(item.description || 'Check schedule, venue details & peer RSVPs.', 130);
    const author = item.creatorName || item.groupName || 'Campus Organizer';

    const whatsappText = [
      `🎉 *You're invited: ${title}* (${category})`,
      dateVenue ? `📅 ${dateVenue}` : '',
      excerpt ? `"${excerpt}"` : '',
      '',
      `See who's going & RSVP on CampusCircle 👇`,
      shareUrl
    ]
      .filter(Boolean)
      .join('\n');

    return {
      kind,
      headerTitle: 'Invite Friends to Event',
      authorLabel: author,
      category,
      title,
      excerpt,
      shareUrl,
      ogImageUrl,
      whatsappText,
      telegramText: `🎉 You're invited to ${title} (${dateVenue}) — RSVP on CampusCircle:`,
      twitterText: `🎉 ${title} (${dateVenue}) on CampusCircle:`
    };
  }

  if (kind === 'listing') {
    const title = item.title || 'Campus Listing';
    const category = item.category || 'Marketplace';
    const priceLabel = item.price > 0 ? `₹${item.price}` : 'Free / Barter';
    const seller = item.sellerAlias || 'Verified Student';
    const excerpt = truncate(item.description || 'Verified Atria student listing — 0% brokerage.', 125);

    const whatsappText = [
      `🛍️ *Spotted on CampusCircle Marketplace* (${category})`,
      `*${title}* — ${priceLabel} (by ${seller})`,
      excerpt ? `"${excerpt}"` : '',
      '',
      `Know someone on campus who needs this? Check it out 👇`,
      shareUrl
    ]
      .filter(Boolean)
      .join('\n');

    return {
      kind,
      headerTitle: 'Share Marketplace Listing',
      authorLabel: seller,
      category: `${category} • ${priceLabel}`,
      title,
      excerpt,
      shareUrl,
      ogImageUrl,
      whatsappText,
      telegramText: `🛍️ ${title} (${priceLabel}) on CampusCircle Marketplace:`,
      twitterText: `🛍️ ${title} (${priceLabel}) by ${seller} on CampusCircle:`
    };
  }

  // Default: 'post' (Discussion / Campus Buzz / Notes)
  const author = item.creatorUsername || item.creatorAlias || 'student';
  const category = item.category || 'Campus Buzz';
  const excerpt = truncate(item.title || item.content || 'Check out this campus discussion.', 135);
  const locationLine = item.location ? `📍 ${item.location}\n` : '';

  const whatsappText = [
    `💬 *@${author}* started a conversation in *${category}* on CampusCircle:`,
    `${locationLine}"${excerpt}"`,
    '',
    `What's your take? Join the discussion 👇`,
    shareUrl
  ]
    .filter(Boolean)
    .join('\n');

  return {
    kind: 'post',
    headerTitle: 'Invite Peers to Discussion',
    authorLabel: `@${author}`,
    category,
    title: `@${author} • ${category}`,
    excerpt,
    shareUrl,
    ogImageUrl,
    whatsappText,
    telegramText: `💬 @${author} in ${category}: "${excerpt}" — Join the discussion:`,
    twitterText: `💬 @${author} on CampusCircle (${category}): "${excerpt}"`
  };
}
