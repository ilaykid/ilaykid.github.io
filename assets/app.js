/* Kosher-IL Dual-Mode Frontend Controller (Flask live API + GitHub Pages static bundle) */

const IS_STATIC = Boolean(window.KOSHER_STATIC_MODE);
const KOSHER_API_BASE = String(window.KOSHER_API_BASE || '').replace(/\/+$/, '');
let currentPage = 1;
let totalPages = 1;
let filterTimer = null;
let councilTimer = null;
let boundsTimer = null;
let leafletMap = null;
let activeTileLayer = null;
let activeBasemapKey = 'clean';
let markerCluster = null;
let markerById = new Map();
let pinIconCache = new Map();
let sealSvgCache = new Map();
let staticCache = null;
let revocationsCache = null;
let communityOverlays = null;
let compressedPhotoData = { base64: '', mime: '' };
let activeModalRestaurant = null;
let selectedMasterId = null;
let userLocation = null;
let userLocMarker = null;
let filterByMapBounds = false;
let suppressAutoFit = false;
let initialHashHandled = false;

/* Recognizable Brand Logo & Icon SVGs */
const WAZE_LOGO_SVG =
  '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">' +
  '<path d="M12.5 3.5c-4.7 0-8.2 3.3-8.2 7.5 0 1.4.4 2.7 1.1 3.8-.5.8-1.4 1.2-2.2 1.2 1 1.6 2.8 2.4 4.8 2.4h1.1c.6 1 1.6 1.6 2.8 1.6s2.2-.6 2.8-1.6h1.2c2.9 0 5.4-2.5 5.4-6.7 0-4.7-3.8-8.2-8.8-8.2Z" fill="#33CCFF" stroke="#0B1F33" stroke-width="1.5" stroke-linejoin="round"/>' +
  '<circle cx="10.2" cy="10" r="1.15" fill="#0B1F33"/>' +
  '<circle cx="14.8" cy="10" r="1.15" fill="#0B1F33"/>' +
  '<path d="M9.6 13.2c1.2 1.2 3.6 1.2 4.8 0" stroke="#0B1F33" stroke-width="1.4" stroke-linecap="round"/>' +
  '<circle cx="8.8" cy="19" r="1.4" fill="#0B1F33"/>' +
  '<circle cx="15.8" cy="19" r="1.4" fill="#0B1F33"/>' +
  '</svg>';

const GMAPS_NAV_LOGO_SVG =
  '<svg width="19" height="19" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">' +
  '<path d="M12 2.5c-4.14 0-7.5 3.36-7.5 7.5 0 2.02.8 3.85 2.1 5.2L12 10l4.9-5.82A7.46 7.46 0 0 0 12 2.5Z" fill="#EA4335"/>' +
  '<path d="M16.9 4.18 12 10l5.4 4.6A7.47 7.47 0 0 0 19.5 10c0-2.34-1.07-4.43-2.6-5.82Z" fill="#4285F4"/>' +
  '<path d="M6.6 15.2c1.48 1.6 3.55 3.92 4.66 5.83.33.56 1.15.56 1.48 0 1.11-1.91 3.18-4.23 4.66-5.83L12 10l-5.4 5.2Z" fill="#34A853"/>' +
  '<path d="M12 2.5c-1.85 0-3.54.67-4.85 1.78L12 10l4.85-5.72A7.45 7.45 0 0 0 12 2.5Z" fill="#FBBC04" opacity="0.35"/>' +
  '<circle cx="12" cy="9.8" r="2.9" fill="#FFFFFF"/>' +
  '<circle cx="12" cy="9.8" r="1.45" fill="#1A73E8"/>' +
  '</svg>';

const GOOGLE_REVIEWS_LOGO_SVG =
  '<svg width="19" height="19" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">' +
  '<path d="M20.2 12.2c0-.64-.06-1.26-.17-1.85H11.5v3.5h4.88c-.21 1.13-.85 2.09-1.82 2.73v2.27h2.94c1.72-1.58 2.7-3.91 2.7-6.65Z" fill="#4285F4"/>' +
  '<path d="M11.5 21c2.45 0 4.5-.81 6-2.2l-2.94-2.27c-.81.55-1.85.87-3.06.87-2.35 0-4.35-1.59-5.06-3.73H3.4v2.34A9 9 0 0 0 11.5 21Z" fill="#34A853"/>' +
  '<path d="M6.44 13.67a5.4 5.4 0 0 1 0-3.34V7.99H3.4a9 9 0 0 0 0 8.02l3.04-2.34Z" fill="#FBBC05"/>' +
  '<path d="M11.5 6.6c1.33 0 2.53.46 3.47 1.35l2.6-2.6A9 9 0 0 0 3.4 7.99l3.04 2.34C7.15 8.19 9.15 6.6 11.5 6.6Z" fill="#EA4335"/>' +
  '<path d="M19.3 1.8l.95 1.92 2.12.31-1.53 1.49.36 2.11-1.9-1-1.9 1 .36-2.11-1.53-1.49 2.12-.31.95-1.92Z" fill="#F59E0B" stroke="#FFFFFF" stroke-width="0.9"/>' +
  '</svg>';

const PHONE_ICON_SVG =
  '<svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
  '<path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.8 19.8 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.12 4.18 2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72c.12.96.36 1.9.7 2.81a2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45c.91.34 1.85.58 2.81.7A2 2 0 0 1 22 16.92Z"/>' +
  '</svg>';

const SHARE_ICON_SVG =
  '<svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
  '<circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/>' +
  '<line x1="8.59" y1="13.51" x2="15.42" y2="17.49"/><line x1="15.41" y1="6.51" x2="8.59" y2="10.49"/>' +
  '</svg>';

const CHECK_ICON_SVG =
  '<svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="#0F766E" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
  '<polyline points="20 6 9 17 4 12"/>' +
  '</svg>';

const CAMERA_PLUS_ICON_SVG =
  '<svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
  '<path d="M4 7h3l2-2.5h6L17 7h3a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V9a2 2 0 0 1 2-2Z"/>' +
  '<circle cx="12" cy="13.5" r="3.2"/>' +
  '</svg>';

const EXPAND_ICON_SVG =
  '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
  '<polyline points="15 18 9 12 15 6"/>' +
  '</svg>';

const BASEMAPS = {
  clean: {
    layers: [
      {
        url: 'https://tile.openstreetmap.org/{z}/{x}/{y}.png',
        options: {
          maxZoom: 19,
          attribution: '&copy; OpenStreetMap contributors',
        },
      },
    ],
  },
  light: {
    layers: [
      {
        url: 'https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Light_Gray_Base/MapServer/tile/{z}/{y}/{x}',
        options: {
          maxZoom: 16,
          attribution: 'Tiles &copy; Esri',
        },
      },
      {
        url: 'https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Light_Gray_Reference/MapServer/tile/{z}/{y}/{x}',
        options: {
          maxZoom: 16,
        },
      },
    ],
  },
  osm: {
    layers: [
      {
        url: 'https://{s}.tile.openstreetmap.fr/hot/{z}/{x}/{y}.png',
        options: {
          subdomains: 'abc',
          maxZoom: 19,
          attribution: '&copy; OpenStreetMap contributors, HOT',
        },
      },
    ],
  },
  satellite: {
    layers: [
      {
        url: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
        options: {
          maxZoom: 19,
          attribution: 'Tiles &copy; Esri',
        },
      },
    ],
  },
};

function esc(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function escapeRegExp(str) {
  return String(str || '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function displayBusinessName(name, city) {
  let out = String(name || '').replace(/\s+/g, ' ').trim();
  const c = String(city || '').trim();
  if (out && c) {
    const cityVariants = [c, c.replace(/-/g, ' ')];
    for (const cv of cityVariants) {
      if (!cv || out.length <= cv.length + 3) continue;
      const re = new RegExp(`\\s*[–—\\-,]\\s*${escapeRegExp(cv)}\\s*$`);
      if (re.test(out)) {
        out = out.replace(re, '').trim();
        break;
      }
    }
  }
  return out || String(name || '').trim();
}

function cleanAddress(addr) {
  let out = String(addr || '').replace(/\s+/g, ' ').trim();
  out = out.replace(/[\s/,\-.]+$/g, '').replace(/^[\s/,\-.]+/g, '').trim();
  return out;
}

function statusMeta(st) {
  if (st === 'active') return { label: 'כשר בתוקף', cls: 'st-active', pill: 'sp-ok', dot: '#0F766E' };
  if (st === 'expired') return { label: 'פג תוקף', cls: 'st-expired', pill: 'sp-warn', dot: '#B45309' };
  if (st === 'revoked') return { label: 'כשרות הוסרה', cls: 'st-revoked', pill: 'sp-danger', dot: '#991B1B' };
  return { label: 'מאומת ללא תאריך', cls: 'st-unknown', pill: 'sp-neutral', dot: '#64748B' };
}

function statusIconHtml(st) {
  const m = statusMeta(st);
  let inner = '<path d="M8.5 12l2.3 2.3 4.7-4.8" stroke="#FFFFFF" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"/>';
  if (st === 'expired') {
    inner = '<path d="M12 7.5v5l3 1.8" stroke="#FFFFFF" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>';
  } else if (st === 'revoked') {
    inner = '<line x1="12" y1="8" x2="12" y2="12.5" stroke="#FFFFFF" stroke-width="2.1" stroke-linecap="round"/><circle cx="12" cy="15.8" r="1" fill="#FFFFFF"/>';
  }
  return (
    `<span class="status-icon-badge" title="${esc(m.label)}" aria-label="${esc(m.label)}">` +
    `<svg width="17" height="17" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="10" fill="${m.dot}"/>${inner}</svg>` +
    `</span>`
  );
}

function certKindLabel(kind) {
  if (kind === 'physical_photo') return 'תעודה מצולמת';
  if (kind === 'official_pdf') return 'תעודת PDF רשמית';
  if (kind === 'digital_cert') return 'תעודה דיגיטלית';
  if (kind === 'listing_page') return 'מאומת מול הרשות';
  return '';
}

function geoLabel(prec) {
  if (prec === 'official_gps') return 'מיקום רשמי מאומת';
  if (prec === 'osm_house') return 'מיקום מדויק';
  if (prec === 'osm_poi') return 'קניון או מתחם';
  if (prec === 'osm_street') return 'ברמת רחוב';
  return 'כתובת בלבד';
}

function cuisineMicroIcon(cuisines) {
  const c = ((cuisines || [])[0] || '').trim();
  if (!c) return '';
  let path = '';
  if (c === 'פיצה ואיטלקי') {
    path = '<path d="M12 3L3.5 18.5a15 15 0 0 0 17 0L12 3Z"/>';
  } else if (c === 'המבורגר ובשרים') {
    path = '<path d="M5 10c0-3 3-5 7-5s7 2 7 5H5ZM4 13.5h16M5 17h14"/>';
  } else if (c === 'בית קפה') {
    path = '<path d="M4 10h12v4a5 5 0 0 1-5 5H9a5 5 0 0 1-5-5v-4ZM16 11h2a2.5 2.5 0 0 1 0 5h-2"/>';
  } else if (c === 'מאפייה וקונדיטוריה') {
    path = '<path d="M6 16c-1.5-1.5-2-4-.5-6 1.5-2 4.5-3 6.5-3s5 1 6.5 3c1.5 2 1 4.5-.5 6H6Z"/>';
  } else if (c === 'סושי ואסייתי') {
    path = '<ellipse cx="12" cy="10" rx="7" ry="4"/><path d="M5 10v4c0 2.2 3.1 4 7 4s7-1.8 7-4v-4"/>';
  } else if (c === 'גלידרייה וקינוחים') {
    path = '<path d="M8 12a4 4 0 1 1 8 0M8.5 12L12 20.5 15.5 12"/>';
  } else if (c === 'חומוס') {
    path = '<path d="M4 12h16a8 8 0 0 1-16 0Z"/><circle cx="12" cy="12" r="2"/>';
  } else if (c === 'שווארמה ופלאפל') {
    path = '<path d="M12 3v18M8 7h8l-1.2 10H9.2L8 7Z"/>';
  } else if (c === 'כריכים ושניצל') {
    path = '<path d="M4 11c0-3 3.5-5 8-5s8 2 8 5H4ZM4 15h16"/>';
  } else if (c === 'דגים') {
    path = '<path d="M4 12s3.5-5 9-5c3.5 0 6 2 7.5 5-1.5 3-4 5-7.5 5-5.5 0-9-5-9-5Z"/>';
  } else {
    return '';
  }
  return `<span class="cuisine-micro-icon" title="${esc(c)}" aria-hidden="true"><svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${path}</svg></span>`;
}

function businessVisualTileHtml(item, variant = 'card') {
  const cls = variant === 'lg' ? 'seal-wrap seal-lg' : variant === 'popup' ? 'popup-seal-sm' : 'seal-wrap';
  const titleTxt = (item.cuisines || [])[0] || (item.kashrut_bodies || [])[0] || 'בית אוכל כשר';
  if (item.physical_certificate_url) {
    const pip =
      variant === 'popup'
        ? ''
        : '<span class="seal-cam-pip" aria-hidden="true"><svg width="9" height="9" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4"><path d="M4 7h3l2-2.5h6L17 7h3a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V9a2 2 0 0 1 2-2Z"/><circle cx="12" cy="13.5" r="3"/></svg></span>';
    return `<div class="${cls} seal-photo" title="צילום תעודת כשרות"><img src="${esc(item.physical_certificate_url)}" alt="" loading="lazy" />${pip}</div>`;
  }
  const c = ((item.cuisines || [])[0] || '').trim();
  let tone = 'tile-teal';
  let path = '<path d="M4 11h16v1a8 8 0 0 1-16 0v-1Z"/><path d="M8 6v3M12 5v4M16 6v3"/>';
  if (c === 'פיצה ואיטלקי') {
    tone = 'tile-warm';
    path = '<path d="M12 3L3.5 18.5a15 15 0 0 0 17 0L12 3Z"/><circle cx="10.5" cy="12.5" r="1"/><circle cx="14" cy="14" r="1"/>';
  } else if (c === 'המבורגר ובשרים') {
    tone = 'tile-warm';
    path = '<path d="M5 10c0-3 3-5 7-5s7 2 7 5H5Z"/><path d="M4 13.5h16"/><path d="M5 17h14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2Z"/>';
  } else if (c === 'בית קפה') {
    tone = 'tile-warm';
    path = '<path d="M4 10h12v4a5 5 0 0 1-5 5H9a5 5 0 0 1-5-5v-4Z"/><path d="M16 11h2a2.5 2.5 0 0 1 0 5h-2"/><path d="M8 4.5v2.5M12 4.5v2.5"/>';
  } else if (c === 'מאפייה וקונדיטוריה') {
    tone = 'tile-warm';
    path = '<path d="M6 16c-1.5-1.5-2-4-.5-6 1.5-2 4.5-3 6.5-3s5 1 6.5 3c1.5 2 1 4.5-.5 6H6Z"/><path d="M9.5 7.5v5.5M14.5 7.5v5.5"/>';
  } else if (c === 'סושי ואסייתי') {
    tone = 'tile-slate';
    path = '<ellipse cx="12" cy="10" rx="7" ry="4"/><path d="M5 10v4c0 2.2 3.1 4 7 4s7-1.8 7-4v-4"/><circle cx="12" cy="10" r="1.5"/>';
  } else if (c === 'גלידרייה וקינוחים') {
    tone = 'tile-warm';
    path = '<path d="M8 12a4 4 0 1 1 8 0"/><path d="M8.5 12L12 20.5 15.5 12H8.5Z"/>';
  } else if (c === 'חומוס') {
    tone = 'tile-warm';
    path = '<path d="M4 12h16a8 8 0 0 1-16 0Z"/><circle cx="12" cy="12" r="2.2"/>';
  } else if (c === 'שווארמה ופלאפל') {
    tone = 'tile-warm';
    path = '<path d="M12 3v18"/><path d="M8 7h8l-1.2 10H9.2L8 7Z"/>';
  } else if (c === 'כריכים ושניצל') {
    tone = 'tile-slate';
    path = '<path d="M4 11c0-3 3.5-5 8-5s8 2 8 5H4Z"/><path d="M4 15h16a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2Z"/>';
  } else if (c === 'דגים') {
    tone = 'tile-teal';
    path = '<path d="M4 12s3.5-5 9-5c3.5 0 6 2 7.5 5-1.5 3-4 5-7.5 5-5.5 0-9-5-9-5Z"/><circle cx="15" cy="11" r="1"/>';
  }
  const iconSz = variant === 'popup' ? 18 : variant === 'lg' ? 24 : 21;
  return `<div class="${cls} ${tone}" title="${esc(titleTxt)}" aria-hidden="true"><svg width="${iconSz}" height="${iconSz}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round">${path}</svg></div>`;
}

function haversineKm(lat1, lon1, lat2, lon2) {
  const r = 6371.0;
  const toRad = (d) => (d * Math.PI) / 180;
  const p1 = toRad(lat1);
  const p2 = toRad(lat2);
  const dp = toRad(lat2 - lat1);
  const dl = toRad(lon2 - lon1);
  const a = Math.sin(dp / 2) ** 2 + Math.cos(p1) * Math.cos(p2) * Math.sin(dl / 2) ** 2;
  return 2 * r * Math.asin(Math.sqrt(a));
}

function formatDistance(km) {
  if (km == null || Number.isNaN(km)) return '';
  if (km < 1) return `${Math.max(10, Math.round((km * 1000) / 10) * 10)} מ'`;
  return `${km.toFixed(1)} ק"מ`;
}

function googleMapsDirectionsUrl(item) {
  if (item.lat != null && item.lon != null) {
    const base = `https://www.google.com/maps/dir/?api=1&destination=${item.lat},${item.lon}`;
    return item.google_place_id ? `${base}&destination_place_id=${encodeURIComponent(item.google_place_id)}` : base;
  }
  const name = String(item.name || '').replace(/\s*[–—-]\s*/g, ' ').trim();
  const address = cleanAddress(item.address);
  const city = String(item.city || '').trim();
  const query = [name, address, city].filter(Boolean).join(' ').trim();
  return `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(query)}`;
}

function googleMapsBusinessUrl(item) {
  const name = String(item.name || '').replace(/\s*[–—-]\s*/g, ' ').trim();
  const address = cleanAddress(item.address);
  const city = String(item.city || '').trim();
  const parts = [];
  if (name) parts.push(name);
  if (address && !name.includes(address)) parts.push(address);
  if (city && !parts.join(' ').includes(city)) parts.push(city);
  const query = parts.join(' ').trim() || (item.lat != null && item.lon != null ? `${item.lat},${item.lon}` : '');
  const base = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(query)}`;
  return item.google_place_id ? `${base}&query_place_id=${encodeURIComponent(item.google_place_id)}` : base;
}

function getPinIcon(item, isSelected = false) {
  let color = '#475569';
  if (item.has_physical_photo) color = '#5B21B6';
  else if (item.status === 'active') color = '#0F766E';
  else if (item.status === 'expired') color = '#B45309';

  const photo = Boolean(item.has_physical_photo);
  const cacheKey = `${color}|${photo ? 1 : 0}|${isSelected ? 1 : 0}`;
  if (pinIconCache.has(cacheKey)) return pinIconCache.get(cacheKey);

  const innerDot = photo
    ? '<circle cx="14" cy="13" r="5" fill="#FFFFFF" /><circle cx="14" cy="13" r="2.3" fill="' + color + '" />'
    : '<circle cx="14" cy="13" r="4.2" fill="#FFFFFF" />';
  const ring = isSelected
    ? '<circle cx="14" cy="13" r="12.5" fill="none" stroke="#0F766E" stroke-width="2" opacity="0.55" />'
    : '';
  const svg =
    `<svg class="kpin-svg" width="28" height="36" viewBox="0 0 28 36" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">` +
    ring +
    `<path d="M14 2C7.92 2 3 6.92 3 13c0 7.75 9.75 19.3 10.17 19.79a1.1 1.1 0 0 0 1.66 0C15.25 32.3 25 20.75 25 13 25 6.92 20.08 2 14 2Z" fill="${color}" stroke="#FFFFFF" stroke-width="1.8"/>` +
    innerDot +
    `</svg>`;

  const icon = L.divIcon({
    className: isSelected ? 'kpin-wrap is-selected' : 'kpin-wrap',
    html: svg,
    iconSize: [28, 36],
    iconAnchor: [14, 36],
    popupAnchor: [0, -34],
  });
  pinIconCache.set(cacheKey, icon);
  return icon;
}

function switchView(viewName) {
  document.querySelectorAll('.nav-btn').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.view === viewName);
  });
  document.querySelectorAll('.view-panel').forEach((panel) => {
    panel.classList.toggle('active', panel.id === 'view-' + viewName);
  });
  if (viewName !== 'workspace') {
    const adv = document.getElementById('advancedFilters');
    const tog = document.getElementById('toggleFiltersBtn');
    if (adv) adv.classList.remove('is-open');
    if (tog) {
      tog.classList.remove('is-open');
      tog.setAttribute('aria-expanded', 'false');
    }
  } else {
    setTimeout(() => leafletMap && leafletMap.invalidateSize(), 60);
  }
  if (viewName === 'revocations' && !document.getElementById('revTableBody').dataset.loaded) {
    loadRevocations();
  }
  if (viewName === 'councils' && !document.getElementById('councilsTableBody').dataset.loaded) {
    loadCouncils();
  }
}

function setMobilePane(mode) {
  const split = document.getElementById('splitWorkspace');
  split.dataset.mobileView = mode;
  document.querySelectorAll('.mobile-pane-btn').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.pane === mode);
  });
  if (mode === 'map') {
    setTimeout(() => leafletMap && leafletMap.invalidateSize(), 60);
  }
}

async function ensureStaticData() {
  if (staticCache) return staticCache;
  const [rests, revs, councils] = await Promise.all([
    fetch('./data/restaurants.min.json').then((r) => r.json()),
    fetch('./data/revocations.min.json').then((r) => r.json()),
    fetch('./data/councils.min.json').then((r) => r.json()),
  ]);
  const byId = new Map();
  rests.forEach((r) => {
    r._blob = [
      r.name || '',
      r.city || '',
      r.address || '',
      (r.kashrut_bodies || []).join(' '),
      (r.kashrut_tags || []).join(' '),
      (r.cuisines || []).join(' '),
    ]
      .join(' ')
      .toLowerCase();
    byId.set(r.master_id, r);
  });
  staticCache = { rests, byId, revs, councils };
  revocationsCache = revs;
  await applyCommunityOverlaysToStatic(staticCache);
  return staticCache;
}

async function fetchApprovedCommunityOverlays() {
  if (communityOverlays !== null) return communityOverlays;
  if (!KOSHER_API_BASE) {
    communityOverlays = new Map();
    return communityOverlays;
  }
  try {
    const res = await fetch(`${KOSHER_API_BASE}/api/community/approved`);
    if (!res.ok) {
      communityOverlays = new Map();
      return communityOverlays;
    }
    const data = await res.json();
    const map = new Map();
    (data.items || []).forEach((item) => {
      if (!item || !item.master_id) return;
      const existing = map.get(item.master_id) || {};
      map.set(item.master_id, {
        photo_url: item.photo_url || existing.photo_url || '',
        valid_until: item.valid_until || existing.valid_until || '',
        opening_hours: item.opening_hours || existing.opening_hours || '',
        phone: item.phone || existing.phone || '',
      });
    });
    communityOverlays = map;
  } catch {
    communityOverlays = new Map();
  }
  return communityOverlays;
}

async function applyCommunityOverlaysToStatic(cacheObj) {
  const overlays = await fetchApprovedCommunityOverlays();
  if (!overlays.size) return;
  overlays.forEach((ov, mid) => {
    const rec = cacheObj.byId.get(mid);
    if (!rec) return;
    if (ov.photo_url) {
      rec.physical_certificate_url = ov.photo_url;
      rec.has_physical_photo = true;
      if (!rec.certificate_url) rec.certificate_url = ov.photo_url;
    }
    if (ov.valid_until && !rec.certificate_valid_until) rec.certificate_valid_until = ov.valid_until;
    if (ov.opening_hours) rec.opening_hours = ov.opening_hours;
    if (ov.phone && !rec.phone) rec.phone = ov.phone;
  });
}

async function ensureRevocationsList() {
  if (revocationsCache) return revocationsCache;
  if (IS_STATIC) {
    const { revs } = await ensureStaticData();
    revocationsCache = revs;
    return revs;
  }
  const data = await fetch('/api/revocations?limit=400').then((r) => r.json());
  revocationsCache = data.items || [];
  return revocationsCache;
}

function findPotentialRevocation(rec, revs) {
  if (!rec || !Array.isArray(revs) || !revs.length) return null;
  const clean = (s) =>
    String(s || '')
      .replace(/["״”“׳’‘'`\-–—.,()]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim()
      .toLowerCase();
  const bName = clean(rec.name);
  const bCity = clean(rec.city);
  if (bName.length < 4) return null;
  for (const rev of revs) {
    const rName = clean(rev.name);
    const rCity = clean(rev.city);
    if (!rName || rName.length < 4) continue;
    const cityOk = !bCity || !rCity || bCity.includes(rCity) || rCity.includes(bCity);
    if (!cityOk) continue;
    if (rName === bName || (bName.length >= 6 && rName.includes(bName)) || (rName.length >= 6 && bName.includes(rName))) {
      return rev;
    }
  }
  return null;
}

function currentFilters() {
  const f = {
    q: document.getElementById('qInput').value.trim(),
    city: document.getElementById('citySelect').value,
    body: document.getElementById('bodySelect').value,
    tag: document.getElementById('tagSelect').value,
    cuisine: document.getElementById('cuisineSelect').value,
    cert_kind: document.getElementById('certKindSelect').value,
    photo_only: document.getElementById('photoOnly').checked ? '1' : '0',
    exact_only: document.getElementById('exactOnly').checked ? '1' : '0',
    sort: document.getElementById('sortSelect').value || 'default',
  };
  if (filterByMapBounds && leafletMap) {
    const b = leafletMap.getBounds();
    f.bbox = [
      b.getSouth().toFixed(5),
      b.getWest().toFixed(5),
      b.getNorth().toFixed(5),
      b.getEast().toFixed(5),
    ].join(',');
  }
  if (userLocation) {
    f.user_lat = userLocation.lat.toFixed(6);
    f.user_lon = userLocation.lon.toFixed(6);
  }
  return f;
}

function updateFilterUiState(f) {
  let activeCount = 0;
  if (f.city) activeCount += 1;
  if (f.body) activeCount += 1;
  if (f.tag) activeCount += 1;
  if (f.cuisine) activeCount += 1;
  if (f.cert_kind) activeCount += 1;
  if (f.photo_only === '1') activeCount += 1;
  if (f.exact_only === '1') activeCount += 1;

  const badge = document.getElementById('activeFilterCount');
  badge.textContent = String(activeCount);
  badge.hidden = activeCount === 0;

  const toggleBtn = document.getElementById('toggleFiltersBtn');
  if (toggleBtn) toggleBtn.classList.toggle('has-active', activeCount > 0);

  document.getElementById('clearQBtn').hidden = !f.q;
  document.getElementById('clearFiltersBtn').hidden =
    !f.q && activeCount === 0 && !filterByMapBounds;

  document.querySelectorAll('.quick-chip').forEach((chip) => {
    const type = chip.dataset.quickType;
    const val = chip.dataset.quickVal || '';
    let isActive = false;
    if (type === 'all') {
      isActive = !f.tag && !f.cuisine && f.photo_only !== '1';
    } else if (type === 'photo') {
      isActive = f.photo_only === '1';
    } else if (type === 'cuisine') {
      isActive = f.cuisine === val;
    } else if (type === 'tag') {
      isActive = f.tag === val;
    }
    chip.classList.toggle('active', isActive);
  });
}

function resetAllFilters() {
  document.getElementById('qInput').value = '';
  document.getElementById('citySelect').value = '';
  document.getElementById('bodySelect').value = '';
  document.getElementById('tagSelect').value = '';
  document.getElementById('cuisineSelect').value = '';
  document.getElementById('certKindSelect').value = '';
  document.getElementById('photoOnly').checked = false;
  document.getElementById('exactOnly').checked = false;
  if (filterByMapBounds) {
    filterByMapBounds = false;
    const btn = document.getElementById('mapBoundsBtn');
    btn.classList.remove('active');
    btn.setAttribute('aria-pressed', 'false');
  }
  refreshWorkspace(1);
}

function filterStaticList(rests, f) {
  const q = f.q.toLowerCase();
  const city = f.city.toLowerCase();
  const body = f.body.toLowerCase();
  const tag = f.tag.toLowerCase();
  const cuisine = (f.cuisine || '').toLowerCase();
  const photoOnly = f.photo_only === '1';
  const exactOnly = f.exact_only === '1';
  const ck = f.cert_kind;
  let bbox = null;
  if (f.bbox) {
    const parts = f.bbox.split(',').map(Number);
    if (parts.length === 4 && parts.every((n) => !Number.isNaN(n))) {
      bbox = parts;
    }
  }

  return rests.filter((r) => {
    if (q && !r._blob.includes(q)) return false;
    if (city && !(r.city || '').toLowerCase().includes(city)) return false;
    if (body && !(r.kashrut_bodies || []).some((b) => b.toLowerCase().includes(body))) return false;
    if (tag && !(r.kashrut_tags || []).concat(r.kashrut_levels || []).join(' ').toLowerCase().includes(tag)) {
      return false;
    }
    if (cuisine && !(r.cuisines || []).some((c) => c.toLowerCase() === cuisine)) return false;
    if (photoOnly && !r.has_physical_photo) return false;
    if (exactOnly && !['official_gps', 'osm_house', 'osm_poi'].includes(r.geo_precision)) return false;
    if (ck === 'physical_photo' && !r.has_physical_photo) return false;
    if (ck === 'physical_or_pdf' && !['physical_photo', 'official_pdf'].includes(r.certificate_kind)) return false;
    if (ck === 'digital_cert' && r.certificate_kind !== 'digital_cert') return false;
    if (bbox) {
      if (r.lat == null || r.lon == null) return false;
      if (r.lat < bbox[0] || r.lat > bbox[2] || r.lon < bbox[1] || r.lon > bbox[3]) return false;
    }
    return true;
  });
}

function sortStaticList(items, sortMode) {
  if (sortMode === 'photo_first') {
    return items.slice().sort((a, b) => {
      const pa = a.has_physical_photo ? 1 : 0;
      const pb = b.has_physical_photo ? 1 : 0;
      if (pb !== pa) return pb - pa;
      return (a.name || '').localeCompare(b.name || '', 'he');
    });
  }
  if (sortMode === 'name_asc') {
    return items.slice().sort((a, b) => (a.name || '').localeCompare(b.name || '', 'he'));
  }
  if (sortMode === 'distance' && userLocation) {
    return items.slice().sort((a, b) => {
      const da = a.lat != null && a.lon != null ? haversineKm(userLocation.lat, userLocation.lon, a.lat, a.lon) : 99999;
      const db = b.lat != null && b.lon != null ? haversineKm(userLocation.lat, userLocation.lon, b.lat, b.lon) : 99999;
      return da - db;
    });
  }
  return items;
}

function setBasemap(key) {
  if (!leafletMap || !BASEMAPS[key] || (activeBasemapKey === key && activeTileLayer)) return;
  if (activeTileLayer) {
    leafletMap.removeLayer(activeTileLayer);
  }
  activeBasemapKey = key;
  const spec = BASEMAPS[key];
  const group = spec.layers.map((l) => L.tileLayer(l.url, l.options));
  activeTileLayer = (group.length === 1 ? group[0] : L.layerGroup(group)).addTo(leafletMap);
  const mapEl = document.getElementById('mapContainer');
  if (mapEl) mapEl.classList.toggle('map-mode-clean', key === 'clean');
  document.querySelectorAll('.map-style-btn').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.basemap === key);
  });
}

function initMap() {
  if (leafletMap || typeof L === 'undefined') return;
  leafletMap = L.map('mapContainer', { zoomControl: false }).setView([31.85, 34.95], 8);
  L.control.zoom({ position: 'bottomleft' }).addTo(leafletMap);
  setBasemap('clean');

  markerCluster = L.markerClusterGroup({
    showCoverageOnHover: false,
    maxClusterRadius: 46,
    spiderfyOnMaxZoom: true,
    chunkedLoading: true,
    iconCreateFunction(cluster) {
      const count = cluster.getChildCount();
      let tier = 'kcluster-sm';
      let size = 36;
      if (count >= 100) {
        tier = 'kcluster-lg';
        size = 52;
      } else if (count >= 20) {
        tier = 'kcluster-md';
        size = 44;
      }
      return L.divIcon({
        html: `<div class="kcluster ${tier}"><span>${count.toLocaleString()}</span></div>`,
        className: 'kcluster-icon',
        iconSize: L.point(size, size),
      });
    },
  });
  leafletMap.addLayer(markerCluster);

  leafletMap.on('moveend', () => {
    if (!filterByMapBounds) return;
    clearTimeout(boundsTimer);
    boundsTimer = setTimeout(() => {
      suppressAutoFit = true;
      refreshWorkspace(1);
    }, 240);
  });
}

function setMarkerHover(masterId, active) {
  const marker = markerById.get(masterId);
  if (!marker) return;
  const el = marker.getElement();
  if (el) el.classList.toggle('is-hovered', active);
}

function highlightSelectedRow(masterId) {
  selectedMasterId = masterId;
  document.querySelectorAll('.biz-row.is-selected').forEach((row) => row.classList.remove('is-selected'));
  const target = document.querySelector(`.biz-row[data-id="${CSS.escape(masterId)}"]`);
  if (target) target.classList.add('is-selected');

  markerById.forEach((m, id) => {
    if (m._kosherItem) {
      const isSel = id === masterId;
      m.setIcon(getPinIcon(m._kosherItem, isSel));
      m.setZIndexOffset(isSel ? 1000 : 0);
    }
  });
}

function renderList(items, total, page, pages) {
  currentPage = page;
  totalPages = pages;
  document.getElementById('pageInfo').textContent = `${page} / ${pages}`;
  document.getElementById('prevPageBtn').disabled = page <= 1;
  document.getElementById('nextPageBtn').disabled = page >= pages;
  document.getElementById('listCountLabel').textContent = `${Number(total).toLocaleString()} מקומות`;

  const listEl = document.getElementById('resultsList');
  if (!items.length) {
    listEl.innerHTML =
      '<div class="empty-state-box"><p class="biz-sub">לא נמצאו עסקים מתאימים לסינון.</p><div style="margin-top:12px;"><button type="button" class="btn-subtle" onclick="resetAllFilters()">נקה מסננים</button></div></div>';
    return;
  }

  listEl.innerHTML = items
    .map((r) => {
      const dispName = displayBusinessName(r.name, r.city);
      const addrClean = cleanAddress(r.address);
      const primaryBody = (r.kashrut_bodies || [])[0] || '';
      const subParts = [r.city, addrClean].filter(Boolean).map(esc).join(' · ');
      const greviewsUrl = googleMapsBusinessUrl(r);
      const gnavUrl = googleMapsDirectionsUrl(r);
      const wazeBtn =
        r.lat != null && r.lon != null
          ? `<a class="logo-icon-btn" href="https://waze.com/ul?ll=${r.lat},${r.lon}&navigate=yes" target="_blank" rel="noopener" title="ניווט ב-Waze" aria-label="ניווט ב-Waze" onclick="event.stopPropagation()">${WAZE_LOGO_SVG}</a>`
          : '';
      const gnavBtn = `<a class="logo-icon-btn" href="${esc(gnavUrl)}" target="_blank" rel="noopener" title="ניווט ב-Google Maps" aria-label="ניווט ב-Google Maps" onclick="event.stopPropagation()">${GMAPS_NAV_LOGO_SVG}</a>`;
      const grevBtn = `<a class="logo-icon-btn" href="${esc(greviewsUrl)}" target="_blank" rel="noopener" title="ביקורות ותמונות בגוגל" aria-label="ביקורות ותמונות בגוגל" onclick="event.stopPropagation()">${GOOGLE_REVIEWS_LOGO_SVG}</a>`;
      const detailBtn = `<button type="button" class="logo-icon-btn" title="פרטי עסק ותעודה" aria-label="פרטי עסק ותעודה" onclick="event.stopPropagation(); openDetail('${esc(r.master_id)}')">${EXPAND_ICON_SVG}</button>`;

      let distHtml = '';
      if (userLocation && r.lat != null && r.lon != null) {
        const dKm = r.distance_km != null ? r.distance_km : haversineKm(userLocation.lat, userLocation.lon, r.lat, r.lon);
        distHtml = `<span class="biz-dist">${esc(formatDistance(dKm))}</span>`;
      }
      const selClass = r.master_id === selectedMasterId ? ' is-selected' : '';
      const tileHtml = businessVisualTileHtml(r, 'card');
      const microIcon = cuisineMicroIcon(r.cuisines);

      return `
        <article class="biz-row${selClass}" data-id="${esc(r.master_id)}" onclick="focusAndInspect('${esc(r.master_id)}', ${r.lat ?? 'null'}, ${r.lon ?? 'null'})" onmouseenter="setMarkerHover('${esc(r.master_id)}', true)" onmouseleave="setMarkerHover('${esc(r.master_id)}', false)">
          ${tileHtml}
          <div class="biz-content">
            <div class="biz-row-head">
              <h3 class="biz-name">${esc(dispName)}</h3>
              ${statusIconHtml(r.status)}
              ${distHtml}
            </div>
            <p class="biz-sub">${subParts}</p>
            ${primaryBody || microIcon ? `<p class="biz-body-line">${microIcon}<span>${esc(primaryBody || (r.cuisines || [])[0] || '')}</span></p>` : ''}
          </div>
          <div class="card-logo-actions">
            ${wazeBtn}
            ${gnavBtn}
            ${grevBtn}
            ${detailBtn}
          </div>
        </article>
      `;
    })
    .join('');
}

function renderMapMarkers(mapData) {
  if (!leafletMap || !markerCluster) return;
  markerCluster.clearLayers();
  markerById = new Map();

  const layers = mapData.items.map((item) => {
    const marker = L.marker([item.lat, item.lon], {
      icon: getPinIcon(item, item.master_id === selectedMasterId),
    });
    marker._kosherItem = item;
    const dispName = displayBusinessName(item.name, item.city);
    const addrClean = cleanAddress(item.address);
    const tileHtml = businessVisualTileHtml(item, 'popup');
    const thumb = item.physical_certificate_url
      ? `<img class="popup-thumb" src="${esc(item.physical_certificate_url)}" alt="צילום תעודת כשרות" />`
      : '';
    const wazeLink = `https://waze.com/ul?ll=${item.lat},${item.lon}&navigate=yes`;
    const gnavLink = googleMapsDirectionsUrl(item);
    const grevLink = googleMapsBusinessUrl(item);
    const distLine = userLocation
      ? ` · <strong>${esc(formatDistance(haversineKm(userLocation.lat, userLocation.lon, item.lat, item.lon)))}</strong>`
      : '';
    const bodiesTxt = (item.kashrut_bodies || []).slice(0, 1).join('');

    marker.bindPopup(`
      <div>
        <div class="popup-head">
          ${tileHtml}
          <div style="min-width:0; flex:1;">
            <p class="map-popup-title">${esc(dispName)} ${statusIconHtml(item.status)}</p>
            <p class="map-popup-addr">${esc(item.city)}${addrClean ? ' · ' + esc(addrClean) : ''}${distLine}</p>
          </div>
        </div>
        ${bodiesTxt ? `<div class="biz-body-line" style="margin-bottom:4px;">${cuisineMicroIcon(item.cuisines)}<span>${esc(bodiesTxt)}</span></div>` : ''}
        ${thumb}
        <div class="popup-links">
          <a class="logo-icon-btn" href="${wazeLink}" target="_blank" rel="noopener" title="ניווט ב-Waze" aria-label="Waze">${WAZE_LOGO_SVG}</a>
          <a class="logo-icon-btn" href="${esc(gnavLink)}" target="_blank" rel="noopener" title="ניווט ב-Google Maps" aria-label="ניווט Google Maps">${GMAPS_NAV_LOGO_SVG}</a>
          <a class="logo-icon-btn" href="${esc(grevLink)}" target="_blank" rel="noopener" title="ביקורות ותמונות בגוגל" aria-label="ביקורות Google">${GOOGLE_REVIEWS_LOGO_SVG}</a>
          <button type="button" class="popup-primary-btn" onclick="openDetail('${esc(item.master_id)}')">תעודה</button>
        </div>
      </div>
    `);
    marker.on('click', () => {
      highlightSelectedRow(item.master_id);
    });
    markerById.set(item.master_id, marker);
    return marker;
  });

  markerCluster.addLayers(layers);
  if (!suppressAutoFit && !filterByMapBounds) {
    if (layers.length > 0 && layers.length <= 220) {
      leafletMap.fitBounds(markerCluster.getBounds().pad(0.15));
    } else if (layers.length > 220) {
      leafletMap.setView([31.85, 34.95], 8);
    }
  }
  suppressAutoFit = false;

  const summaryEl = document.getElementById('liveSummary');
  if (summaryEl) {
    summaryEl.textContent =
      mapData.total_mapped < mapData.total_matched
        ? `${mapData.total_mapped.toLocaleString()} על המפה מתוך ${mapData.total_matched.toLocaleString()}`
        : `${mapData.total_mapped.toLocaleString()} על המפה`;
    summaryEl.title = `GPS רשמי: ${mapData.official_gps_count} · מספרי בית: ${mapData.osm_house_count} · קניונים: ${mapData.osm_poi_count || 0} · רחוב: ${mapData.osm_street_count}`;
  }
}

async function refreshWorkspace(page = 1) {
  const f = currentFilters();
  updateFilterUiState(f);

  if (IS_STATIC) {
    const { rests } = await ensureStaticData();
    const matched = sortStaticList(filterStaticList(rests, f), f.sort);
    const limit = 30;
    const pages = Math.max(1, Math.ceil(matched.length / limit));
    const safePage = Math.min(Math.max(1, page), pages);
    const slice = matched.slice((safePage - 1) * limit, safePage * limit);
    renderList(slice, matched.length, safePage, pages);

    const mapped = matched.filter((r) => r.lat != null && r.lon != null);
    renderMapMarkers({
      total_matched: matched.length,
      total_mapped: mapped.length,
      official_gps_count: mapped.filter((r) => r.geo_precision === 'official_gps').length,
      osm_house_count: mapped.filter((r) => r.geo_precision === 'osm_house').length,
      osm_poi_count: mapped.filter((r) => r.geo_precision === 'osm_poi').length,
      osm_street_count: mapped.filter((r) => r.geo_precision === 'osm_street').length,
      items: mapped,
    });
  } else {
    const listParams = new URLSearchParams({ ...f, page: String(page), limit: '30' });
    const mapParams = new URLSearchParams({ ...f, limit: '8000' });
    const [listData, mapData] = await Promise.all([
      fetch('/api/restaurants?' + listParams.toString()).then((r) => r.json()),
      fetch('/api/map?' + mapParams.toString()).then((r) => r.json()),
    ]);
    renderList(listData.items, listData.total, listData.page, listData.pages);
    renderMapMarkers(mapData);
  }

  if (!initialHashHandled) {
    initialHashHandled = true;
    const hash = window.location.hash || '';
    if (hash.startsWith('#biz=')) {
      const targetId = decodeURIComponent(hash.slice(5));
      if (targetId) openDetail(targetId, true);
    }
  }
}

function changePage(delta) {
  const next = currentPage + delta;
  if (next >= 1 && next <= totalPages) refreshWorkspace(next);
}

function focusAndInspect(masterId, lat, lon) {
  highlightSelectedRow(masterId);
  if (leafletMap && lat != null && lon != null) {
    if (window.innerWidth <= 960) setMobilePane('map');
    leafletMap.flyTo([lat, lon], 16, { animate: true, duration: 0.65 });
    const marker = markerById.get(masterId);
    if (marker && markerCluster) {
      markerCluster.zoomToShowLayer(marker, () => marker.openPopup());
    }
  } else {
    openDetail(masterId);
  }
}

function locateUser() {
  const btn = document.getElementById('locateMeBtn');
  const summaryEl = document.getElementById('liveSummary');
  if (!navigator.geolocation) {
    if (summaryEl) summaryEl.textContent = 'הדפדפן אינו תומך במיקום.';
    return;
  }
  btn.disabled = true;
  navigator.geolocation.getCurrentPosition(
    (pos) => {
      btn.disabled = false;
      userLocation = { lat: pos.coords.latitude, lon: pos.coords.longitude };
      btn.classList.add('active');
      btn.setAttribute('aria-pressed', 'true');

      if (leafletMap) {
        if (userLocMarker) leafletMap.removeLayer(userLocMarker);
        userLocMarker = L.marker([userLocation.lat, userLocation.lon], {
          icon: L.divIcon({
            className: 'user-loc-wrap',
            html: '<div class="user-loc-dot"></div>',
            iconSize: [16, 16],
            iconAnchor: [8, 8],
          }),
          interactive: false,
        }).addTo(leafletMap);
        suppressAutoFit = true;
        leafletMap.flyTo([userLocation.lat, userLocation.lon], 14, { duration: 0.7 });
      }

      document.getElementById('sortSelect').value = 'distance';
      refreshWorkspace(1);
    },
    () => {
      btn.disabled = false;
      if (summaryEl) summaryEl.textContent = 'לא ניתנה הרשאת מיקום.';
    },
    { enableHighAccuracy: true, timeout: 9000 }
  );
}

function toggleMapBoundsFilter() {
  filterByMapBounds = !filterByMapBounds;
  const btn = document.getElementById('mapBoundsBtn');
  btn.classList.toggle('active', filterByMapBounds);
  btn.setAttribute('aria-pressed', filterByMapBounds ? 'true' : 'false');
  suppressAutoFit = true;
  refreshWorkspace(1);
}

async function openDetail(masterId, focusOnMap = false) {
  let r;
  if (IS_STATIC) {
    const { byId } = await ensureStaticData();
    r = byId.get(masterId);
  } else {
    const res = await fetch('/api/restaurants/' + encodeURIComponent(masterId));
    if (!res.ok) return;
    r = await res.json();
  }
  if (!r) return;

  highlightSelectedRow(masterId);
  if (window.history && window.history.replaceState) {
    window.history.replaceState(null, '', '#biz=' + encodeURIComponent(masterId));
  }
  if (focusOnMap && leafletMap && r.lat != null && r.lon != null) {
    suppressAutoFit = true;
    leafletMap.setView([r.lat, r.lon], 16);
  }

  if (!r.opening_hours && !IS_STATIC) {
    const overlays = await fetchApprovedCommunityOverlays();
    const ov = overlays.get(masterId);
    if (ov) {
      if (ov.photo_url && !r.physical_certificate_url) {
        r.physical_certificate_url = ov.photo_url;
        r.has_physical_photo = true;
      }
      if (ov.opening_hours) r.opening_hours = ov.opening_hours;
      if (ov.valid_until && !r.certificate_valid_until) r.certificate_valid_until = ov.valid_until;
      if (ov.phone && !r.phone) r.phone = ov.phone;
    }
  }
  activeModalRestaurant = r;

  const revs = await ensureRevocationsList().catch(() => []);
  const revMatch = findPotentialRevocation(r, revs);
  const revHtml = revMatch
    ? `<div class="revocation-alert"><strong>לתשומת לבך:</strong> נמצא רישום תואם ברשימת האזהרות של הרבנות הראשית (${esc(revMatch.name)}${revMatch.city ? ', ' + esc(revMatch.city) : ''}). מומלץ לוודא את תוקף התעודה במקום.</div>`
    : '';

  const dispName = displayBusinessName(r.name, r.city);
  const addrClean = cleanAddress(r.address);
  const distTxt =
    userLocation && r.lat != null && r.lon != null
      ? ` · ${esc(formatDistance(haversineKm(userLocation.lat, userLocation.lon, r.lat, r.lon)))} ממך`
      : '';

  document.getElementById('modalEmblem').innerHTML = businessVisualTileHtml(r, 'lg');
  document.getElementById('modalTitle').textContent = dispName || 'פרטי עסק';
  document.getElementById('modalSubtitle').textContent =
    `${r.city || ''}${addrClean ? ' · ' + addrClean : ''}${distTxt}`;

  const st = statusMeta(r.status);
  const phoneClean = (r.phone || '').trim();
  const gmapsNavUrl = googleMapsDirectionsUrl(r);
  const gmapsBizUrl = googleMapsBusinessUrl(r);

  const dockTiles = [];
  if (r.lat != null && r.lon != null) {
    dockTiles.push(
      `<a class="dock-tile" href="https://waze.com/ul?ll=${r.lat},${r.lon}&navigate=yes" target="_blank" rel="noopener"><span class="dock-icon-box dock-icon-waze">${WAZE_LOGO_SVG}</span><span>ניווט Waze</span></a>`
    );
  }
  dockTiles.push(
    `<a class="dock-tile" href="${esc(gmapsNavUrl)}" target="_blank" rel="noopener"><span class="dock-icon-box dock-icon-gmaps">${GMAPS_NAV_LOGO_SVG}</span><span>ניווט מפות</span></a>`
  );
  dockTiles.push(
    `<a class="dock-tile" href="${esc(gmapsBizUrl)}" target="_blank" rel="noopener"><span class="dock-icon-box dock-icon-greviews">${GOOGLE_REVIEWS_LOGO_SVG}</span><span>ביקורות</span></a>`
  );
  if (phoneClean) {
    dockTiles.push(
      `<a class="dock-tile" href="tel:${esc(phoneClean.replace(/[^+\d]/g, ''))}" title="${esc(phoneClean)}"><span class="dock-icon-box dock-icon-phone">${PHONE_ICON_SVG}</span><span>חיוג</span></a>`
    );
  }
  dockTiles.push(
    `<button type="button" id="copyLinkBtn" class="dock-tile"><span id="copyLinkIcon" class="dock-icon-box">${SHARE_ICON_SVG}</span><span id="copyLinkLabel">שיתוף</span></button>`
  );
  dockTiles.push(
    `<button type="button" id="openSubmitBtn" class="dock-tile"><span class="dock-icon-box dock-icon-photo">${CAMERA_PLUS_ICON_SVG}</span><span>צילום</span></button>`
  );

  const photoHtml = r.physical_certificate_url
    ? `<a href="${esc(r.physical_certificate_url)}" target="_blank" rel="noopener" title="לפתיחת התעודה בגודל מלא"><img class="modal-photo" src="${esc(r.physical_certificate_url)}" alt="צילום תעודת כשרות" /></a>`
    : '';

  const infoItems = [
    { label: 'גוף כשרות', val: (r.kashrut_bodies || []).join(' · ') || 'הרבנות המקומית' },
    { label: 'תוקף תעודה', val: r.certificate_valid_until || 'לא צוין במאגר' },
    { label: 'אימות כתובת', val: geoLabel(r.geo_precision) },
    { label: 'שעות פתיחה', val: r.opening_hours || 'טרם דווחו שעות' },
  ];

  const sourcesList = (r.sources || [])
    .map((s) => {
      const label = typeof s === 'string' ? s : s.kashrut_body || s.source || 'רשות מוסמכת';
      const valid = typeof s === 'object' && s.certificate_valid_until ? ` (תוקף: ${esc(s.certificate_valid_until)})` : '';
      const url =
        typeof s === 'object' && s.certificate_url
          ? `<a href="${esc(s.certificate_url)}" target="_blank" rel="noopener">למקור הרשמי ←</a>`
          : '';
      return `<li><span>${esc(label)}${valid}</span>${url}</li>`;
    })
    .join('');

  const hebrewTags = (r.kashrut_tags || []).filter((t) => /[\u0590-\u05FF]/.test(String(t || '')));
  const cuisineAndTags = Array.from(new Set([].concat(r.cuisines || [], hebrewTags).filter(Boolean))).join(' · ');

  document.getElementById('modalContent').innerHTML = `
    ${revHtml}
    <div class="modal-status-row">
      <span class="status-pill ${st.pill}">${st.label}</span>
      ${cuisineAndTags ? `<span class="modal-cuisine-text">${esc(cuisineAndTags)}</span>` : ''}
    </div>
    <div class="modal-logo-dock">${dockTiles.join('')}</div>
    <div class="modal-cert-card">
      <h4 class="modal-cert-heading">תעודת כשרות ופרטי אימות</h4>
      <div class="modal-info-grid">
        ${infoItems
          .map(
            (it) =>
              `<div class="modal-info-item"><span class="modal-info-label">${esc(it.label)}</span><span class="modal-info-val">${esc(it.val)}</span></div>`
          )
          .join('')}
      </div>
      ${photoHtml}
      ${sourcesList ? `<ul class="modal-sources-list">${sourcesList}</ul>` : ''}
    </div>
  `;

  const subBox = document.getElementById('communitySubmitBox');
  const subBtn = document.getElementById('openSubmitBtn');
  const subFeedback = document.getElementById('communitySubmitFeedback');
  const subForm = document.getElementById('communitySubmitForm');
  const subPreview = document.getElementById('subPhotoPreview');
  subBox.hidden = true;
  subForm.reset();
  subPreview.hidden = true;
  subPreview.src = '';
  compressedPhotoData = { base64: '', mime: '' };
  subFeedback.textContent = '';
  subFeedback.classList.remove('visible');
  subBtn.onclick = () => {
    subBox.hidden = !subBox.hidden;
    if (!subBox.hidden) subBox.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  };

  const copyBtn = document.getElementById('copyLinkBtn');
  const copyIcon = document.getElementById('copyLinkIcon');
  const copyLabel = document.getElementById('copyLinkLabel');
  copyBtn.onclick = async () => {
    const url = window.location.origin + window.location.pathname + '#biz=' + encodeURIComponent(masterId);
    try {
      await navigator.clipboard.writeText(url);
      copyIcon.innerHTML = CHECK_ICON_SVG;
      copyLabel.textContent = 'הועתק!';
      setTimeout(() => {
        copyIcon.innerHTML = SHARE_ICON_SVG;
        copyLabel.textContent = 'שיתוף';
      }, 2000);
    } catch {
      window.prompt('העתק קישור:', url);
    }
  };

  const errSubj = encodeURIComponent(`דיווח על טעות בכשרות ישראל: ${r.name || masterId}`);
  const errBody = encodeURIComponent(
    `שלום עילי,\n\nרציתי לדווח על טעות בעסק:\nמזהה: ${masterId}\nשם: ${r.name || ''}\nעיר: ${r.city || ''}\nכתובת: ${r.address || ''}\nמיקום מפה: ${r.lat ?? 'אין'}, ${r.lon ?? 'אין'}\n\nפירוט הטעות:\n`
  );
  document.getElementById('reportErrorLink').href = `mailto:ilaykid@gmail.com?subject=${errSubj}&body=${errBody}`;

  document.getElementById('detailModal').showModal();
}

function closeDetailModal() {
  document.getElementById('detailModal').close();
  if (window.location.hash.startsWith('#biz=') && window.history && window.history.replaceState) {
    window.history.replaceState(null, '', window.location.pathname + window.location.search);
  }
}

async function loadRevocations() {
  const q = document.getElementById('revQ').value.trim().toLowerCase();
  let items = [];
  let total = 0;

  if (IS_STATIC) {
    const { revs } = await ensureStaticData();
    const filtered = q
      ? revs.filter((r) => [r.name, r.city, r.address, r.kashrut_body].join(' ').toLowerCase().includes(q))
      : revs;
    total = filtered.length;
    items = filtered.slice(0, 150);
  } else {
    const data = await fetch('/api/revocations?limit=150&q=' + encodeURIComponent(q)).then((r) => r.json());
    total = data.total;
    items = data.items;
  }

  document.getElementById('revSummary').textContent = `מוצגות ${items.length} מתוך ${total} אזהרות רשמיות`;
  const tbody = document.getElementById('revTableBody');
  tbody.dataset.loaded = '1';
  tbody.innerHTML = items
    .map((r) => {
      const st = statusMeta(r.status || 'revoked');
      return `
      <tr>
        <td><strong>${esc(r.name)}</strong></td>
        <td>${esc(r.city)}${r.address ? ' · ' + esc(cleanAddress(r.address)) : ''}</td>
        <td>${esc(r.kashrut_body)}</td>
        <td><span class="status-pill ${st.pill}">${esc(st.label)}</span></td>
        <td>${r.certificate_url ? `<a href="${esc(r.certificate_url)}" target="_blank" rel="noopener">פתיחת הודעה ←</a>` : 'לא זמין'}</td>
      </tr>
    `;
    })
    .join('');
}

const COUNCIL_STATUS = {
  complete_active: '<span class="status-pill sp-ok">פעילה ומעודכנת</span>',
  partial: '<span class="status-pill sp-warn">חלקית / פג תוקף</span>',
  unavailable: '<span class="status-pill sp-danger">ללא נתונים</span>',
  duplicate_of_19: '<span class="status-pill sp-neutral">רשומה כפולה</span>',
};

async function loadCouncils() {
  const q = document.getElementById('councilQ').value.trim().toLowerCase();
  const st = document.getElementById('councilStatus').value.trim().toLowerCase();
  let items = [];

  if (IS_STATIC) {
    const { councils } = await ensureStaticData();
    items = councils.filter(
      (c) =>
        (!q || c.authority_name.toLowerCase().includes(q)) &&
        (!st || c.status.toLowerCase() === st)
    );
  } else {
    const params = new URLSearchParams({ q, status: st });
    const data = await fetch('/api/councils?' + params.toString()).then((r) => r.json());
    items = data.items;
  }

  const tbody = document.getElementById('councilsTableBody');
  tbody.dataset.loaded = '1';
  tbody.innerHTML = items
    .map(
      (c) => `
      <tr>
        <td><strong>${esc(c.authority_name)}</strong></td>
        <td>${COUNCIL_STATUS[c.status] || esc(c.status)}</td>
        <td>${Number(c.total_sites).toLocaleString()}</td>
        <td>${Number(c.active_sites).toLocaleString()}</td>
        <td>${Number(c.expired_sites).toLocaleString()}</td>
      </tr>
    `
    )
    .join('');
}

function compressImageToDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const maxDim = 1200;
        let w = img.width;
        let h = img.height;
        if (w > maxDim || h > maxDim) {
          if (w >= h) {
            h = Math.round((h * maxDim) / w);
            w = maxDim;
          } else {
            w = Math.round((w * maxDim) / h);
            h = maxDim;
          }
        }
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0, w, h);
        const dataUrl = canvas.toDataURL('image/jpeg', 0.78);
        const b64 = dataUrl.split(',')[1] || '';
        resolve({ dataUrl, base64: b64, mime: 'image/jpeg' });
      };
      img.onerror = reject;
      img.src = reader.result;
    };
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

async function submitCommunityUpdate(event) {
  event.preventDefault();
  if (!activeModalRestaurant) return;
  const feedback = document.getElementById('communitySubmitFeedback');
  const btn = document.getElementById('subSubmitBtn');
  if (!KOSHER_API_BASE) {
    feedback.textContent = 'שרת הדיווחים אינו זמין בסביבה זו.';
    feedback.classList.add('visible');
    return;
  }

  const payload = {
    master_id: activeModalRestaurant.master_id,
    business_name: activeModalRestaurant.name || '',
    city: activeModalRestaurant.city || '',
    submission_type: compressedPhotoData.base64 ? 'certificate_photo' : 'owner_update',
    submitter_role: document.getElementById('subRole').value,
    valid_until: document.getElementById('subValidUntil').value.trim(),
    phone: document.getElementById('subPhone').value.trim(),
    opening_hours: document.getElementById('subHours').value.trim(),
    notes: document.getElementById('subNotes').value.trim(),
    submitter_contact: document.getElementById('subContact').value.trim(),
    photo_base64: compressedPhotoData.base64,
    photo_mime: compressedPhotoData.mime,
  };

  btn.disabled = true;
  feedback.textContent = 'שולח לאימות...';
  feedback.classList.add('visible');
  try {
    const res = await fetch(`${KOSHER_API_BASE}/api/submissions`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const data = await res.json();
    feedback.textContent = data.message || 'תודה! הדיווח נקלט וממתין לאימות.';
    if (res.ok) {
      event.target.reset();
      document.getElementById('subPhotoPreview').hidden = true;
      compressedPhotoData = { base64: '', mime: '' };
    }
  } catch {
    feedback.textContent = 'שגיאת תקשורת בעת השליחה. נסה שוב בעוד רגע.';
  } finally {
    btn.disabled = false;
  }
}

async function submitKeyRequest(event) {
  event.preventDefault();
  const payload = {
    name: document.getElementById('reqName').value.trim(),
    email: document.getElementById('reqEmail').value.trim(),
    organization: document.getElementById('reqOrg').value.trim(),
    project_url: document.getElementById('reqUrl').value.trim(),
    use_case: document.getElementById('reqUse').value.trim(),
    volume: document.getElementById('reqVol').value,
  };
  const box = document.getElementById('keyRequestFeedback');
  const endpoint = IS_STATIC && KOSHER_API_BASE ? `${KOSHER_API_BASE}/api/key-requests` : '/api/key-requests';

  try {
    const res = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const data = await res.json();
    box.textContent = data.message || 'הבקשה נשמרה ותיענה בהקדם.';
    box.classList.add('visible');
    if (res.ok) event.target.reset();
  } catch {
    const subject = encodeURIComponent(`בקשת מפתח API לכשרות ישראל מאת ${payload.name}`);
    const body = encodeURIComponent(
      `שלום עילי,\n\nשם: ${payload.name}\nדוא"ל: ${payload.email}\nפרויקט/ארגון: ${payload.organization}\nקישור: ${payload.project_url}\nהיקף שימוש: ${payload.volume}\nתיאור: ${payload.use_case}\n`
    );
    box.innerHTML = `שליחה ישירה במייל: <a href="mailto:ilaykid@gmail.com?subject=${subject}&body=${body}">לחץ כאן לשליחת מייל אל ilaykid@gmail.com</a>.`;
    box.classList.add('visible');
  }
}

async function runApiTest() {
  const path = document.getElementById('apiEndpointSelect').value;
  const key = document.getElementById('apiKeyInput').value.trim();
  const out = document.getElementById('apiLiveOutput');
  const targetUrl = IS_STATIC && KOSHER_API_BASE ? `${KOSHER_API_BASE}${path}` : path;

  out.textContent = `שולח בקשה אל ${targetUrl}...`;
  const headers = {};
  if (key) headers['X-API-Key'] = key;
  try {
    const res = await fetch(targetUrl, { headers });
    const text = await res.text();
    try {
      out.textContent = `HTTP ${res.status}\n` + JSON.stringify(JSON.parse(text), null, 2);
    } catch {
      out.textContent = `HTTP ${res.status}\n` + text;
    }
  } catch {
    out.textContent = 'שגיאה בפנייה לשרת ה-API.';
  }
}

function scheduleFilter() {
  clearTimeout(filterTimer);
  filterTimer = setTimeout(() => {
    const ws = document.getElementById('view-workspace');
    if (ws && !ws.classList.contains('active')) {
      switchView('workspace');
    }
    refreshWorkspace(1);
  }, 220);
}

document.addEventListener('DOMContentLoaded', () => {
  initMap();
  document.getElementById('qInput').addEventListener('input', scheduleFilter);
  document.getElementById('clearQBtn').addEventListener('click', () => {
    document.getElementById('qInput').value = '';
    refreshWorkspace(1);
  });
  document.getElementById('clearFiltersBtn').addEventListener('click', resetAllFilters);

  const toggleBtn = document.getElementById('toggleFiltersBtn');
  const closeFiltersBtn = document.getElementById('closeFiltersBtn');
  const advFilters = document.getElementById('advancedFilters');

  function setDrawerOpen(open) {
    if (open) {
      const ws = document.getElementById('view-workspace');
      if (ws && !ws.classList.contains('active')) switchView('workspace');
    }
    advFilters.classList.toggle('is-open', open);
    toggleBtn.classList.toggle('is-open', open);
    toggleBtn.setAttribute('aria-expanded', open ? 'true' : 'false');
  }

  toggleBtn.addEventListener('click', () => {
    setDrawerOpen(!advFilters.classList.contains('is-open'));
  });

  if (closeFiltersBtn) {
    closeFiltersBtn.addEventListener('click', () => setDrawerOpen(false));
  }

  const layersBtn = document.getElementById('mapLayersToggle');
  const layersPopover = document.getElementById('mapStylePopover');

  function setLayersOpen(open) {
    if (!layersBtn || !layersPopover) return;
    layersPopover.hidden = !open;
    layersBtn.classList.toggle('active', open);
    layersBtn.setAttribute('aria-expanded', open ? 'true' : 'false');
  }

  if (layersBtn && layersPopover) {
    layersBtn.addEventListener('click', (ev) => {
      ev.stopPropagation();
      setLayersOpen(layersPopover.hidden);
    });
    document.addEventListener('click', (ev) => {
      if (!layersPopover.hidden && !layersPopover.contains(ev.target) && ev.target !== layersBtn) {
        setLayersOpen(false);
      }
    });
  }

  document.addEventListener('keydown', (ev) => {
    if (ev.key === 'Escape') {
      if (advFilters.classList.contains('is-open')) setDrawerOpen(false);
      if (layersPopover && !layersPopover.hidden) setLayersOpen(false);
    }
  });

  document.querySelectorAll('.quick-chip').forEach((chip) => {
    chip.addEventListener('click', () => {
      const type = chip.dataset.quickType;
      const val = chip.dataset.quickVal || '';
      const tagEl = document.getElementById('tagSelect');
      const cuisineEl = document.getElementById('cuisineSelect');
      const photoEl = document.getElementById('photoOnly');

      if (type === 'all') {
        tagEl.value = '';
        cuisineEl.value = '';
        photoEl.checked = false;
      } else if (type === 'photo') {
        photoEl.checked = !photoEl.checked;
      } else if (type === 'cuisine') {
        cuisineEl.value = cuisineEl.value === val ? '' : val;
      } else if (type === 'tag') {
        tagEl.value = tagEl.value === val ? '' : val;
      }
      refreshWorkspace(1);
    });
  });

  ['citySelect', 'bodySelect', 'tagSelect', 'cuisineSelect', 'certKindSelect', 'photoOnly', 'exactOnly', 'sortSelect'].forEach((id) => {
    document.getElementById(id).addEventListener('change', () => refreshWorkspace(1));
  });

  document.getElementById('locateMeBtn').addEventListener('click', locateUser);
  document.getElementById('mapBoundsBtn').addEventListener('click', toggleMapBoundsFilter);
  document.querySelectorAll('.map-style-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      setBasemap(btn.dataset.basemap);
      setLayersOpen(false);
    });
  });

  document.getElementById('revQ').addEventListener('input', () => {
    clearTimeout(councilTimer);
    councilTimer = setTimeout(loadRevocations, 200);
  });
  document.getElementById('councilQ').addEventListener('input', () => {
    clearTimeout(councilTimer);
    councilTimer = setTimeout(loadCouncils, 200);
  });
  document.getElementById('councilStatus').addEventListener('change', loadCouncils);
  document.getElementById('keyRequestForm').addEventListener('submit', submitKeyRequest);
  document.getElementById('communitySubmitForm').addEventListener('submit', submitCommunityUpdate);
  document.getElementById('subPhoto').addEventListener('change', async (ev) => {
    const file = ev.target.files && ev.target.files[0];
    const preview = document.getElementById('subPhotoPreview');
    if (!file) {
      compressedPhotoData = { base64: '', mime: '' };
      preview.hidden = true;
      return;
    }
    try {
      const comp = await compressImageToDataUrl(file);
      compressedPhotoData = { base64: comp.base64, mime: comp.mime };
      preview.src = comp.dataUrl;
      preview.hidden = false;
    } catch {
      compressedPhotoData = { base64: '', mime: '' };
      preview.hidden = true;
    }
  });

  refreshWorkspace(1);
});
