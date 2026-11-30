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

function statusMeta(st) {
  if (st === 'active') return { label: 'תעודה בתוקף', cls: 'st-active', pill: 'sp-ok' };
  if (st === 'expired') return { label: 'פג תוקף', cls: 'st-expired', pill: 'sp-warn' };
  if (st === 'revoked') return { label: 'בוטלה', cls: 'st-revoked', pill: 'sp-danger' };
  return { label: 'לא צוין תוקף', cls: 'st-unknown', pill: 'sp-neutral' };
}

function certKindLabel(kind) {
  if (kind === 'physical_photo') return 'צילום תעודה פיזית';
  if (kind === 'official_pdf') return 'קובץ PDF רשמי';
  if (kind === 'digital_cert') return 'תעודה דיגיטלית רשמית';
  if (kind === 'listing_page') return 'קישור לרשות המנפיקה';
  return '';
}

function geoLabel(prec) {
  if (prec === 'official_gps') return 'GPS רשמי מהרשות';
  if (prec === 'osm_house') return 'מיקום מדויק (מספר בית)';
  if (prec === 'osm_poi') return 'מיקום מאומת (קניון או מתחם)';
  if (prec === 'osm_street') return 'מיקום על הרחוב';
  return 'ללא מיקום מפה';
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

function googleMapsBusinessUrl(item) {
  const name = String(item.name || '').replace(/\s*[–—-]\s*/g, ' ').trim();
  const address = String(item.address || '').trim();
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
  if (viewName === 'workspace') {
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

  document.getElementById('clearQBtn').hidden = !f.q;
  document.getElementById('clearFiltersBtn').hidden =
    !f.q && activeCount === 0 && !filterByMapBounds;

  document.querySelectorAll('.quick-chip').forEach((chip) => {
    const key = chip.dataset.quick;
    let isActive = false;
    if (key === 'all') {
      isActive = !f.tag && f.photo_only !== '1';
    } else if (key === 'photo') {
      isActive = f.photo_only === '1';
    } else {
      isActive = f.tag === key;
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
  document.getElementById('pageInfo').textContent = `עמוד ${page} מתוך ${pages}`;
  document.getElementById('prevPageBtn').disabled = page <= 1;
  document.getElementById('nextPageBtn').disabled = page >= pages;
  document.getElementById('listCountLabel').textContent = `${Number(total).toLocaleString()} תוצאות`;

  const listEl = document.getElementById('resultsList');
  if (!items.length) {
    listEl.innerHTML =
      '<div class="empty-state-box"><p class="biz-sub">לא נמצאו עסקים מתאימים לסינון הנוכחי.</p><div style="margin-top:12px;"><button type="button" class="btn-subtle" onclick="resetAllFilters()">איפוס כל המסננים</button></div></div>';
    return;
  }

  listEl.innerHTML = items
    .map((r) => {
      const st = statusMeta(r.status);
      const bodies = (r.kashrut_bodies || []).slice(0, 2).join(' · ');
      const cuisineTxt = (r.cuisines || []).slice(0, 2).join(' · ');
      const kindLabel = certKindLabel(r.certificate_kind);
      const kindClass = r.has_physical_photo ? 'cert-kind-text is-photo' : 'cert-kind-text';
      const validTxt = r.certificate_valid_until ? ` · תוקף ${esc(r.certificate_valid_until)}` : '';
      let distHtml = '';
      if (userLocation && r.lat != null && r.lon != null) {
        const dKm = r.distance_km != null ? r.distance_km : haversineKm(userLocation.lat, userLocation.lon, r.lat, r.lon);
        distHtml = `<span class="biz-dist">${esc(formatDistance(dKm))}</span>`;
      }
      const selClass = r.master_id === selectedMasterId ? ' is-selected' : '';
      return `
        <article class="biz-row${selClass}" data-id="${esc(r.master_id)}" onclick="focusAndInspect('${esc(r.master_id)}', ${r.lat ?? 'null'}, ${r.lon ?? 'null'})" onmouseenter="setMarkerHover('${esc(r.master_id)}', true)" onmouseleave="setMarkerHover('${esc(r.master_id)}', false)">
          <div class="biz-row-head">
            <h3 class="biz-name">${esc(r.name)}</h3>
            <span class="biz-status ${st.cls}">${st.label}</span>
          </div>
          <p class="biz-sub">${esc(r.city)}${r.address ? ' · ' + esc(r.address) : ''}${cuisineTxt ? ' · ' + esc(cuisineTxt) : ''}${bodies ? ' · ' + esc(bodies) : ''}${validTxt}</p>
          <div class="biz-foot">
            <span class="${kindClass}">${esc(kindLabel)}</span>
            ${distHtml}
            <button type="button" class="text-link-action" onclick="event.stopPropagation(); openDetail('${esc(r.master_id)}')">פרטים ותעודה</button>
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
    const st = statusMeta(item.status);
    const thumb = item.physical_certificate_url
      ? `<img class="popup-thumb" src="${esc(item.physical_certificate_url)}" alt="צילום תעודת כשרות" />`
      : '';
    const certLink = item.certificate_url
      ? `<a href="${esc(item.certificate_url)}" target="_blank" rel="noopener">פתיחת תעודה רשמית</a>`
      : '';
    const wazeLink = `https://waze.com/ul?ll=${item.lat},${item.lon}&navigate=yes`;
    const gmapsLink = googleMapsBusinessUrl(item);
    const distLine = userLocation
      ? ` · <strong>${esc(formatDistance(haversineKm(userLocation.lat, userLocation.lon, item.lat, item.lon)))}</strong>`
      : '';

    marker.bindPopup(`
      <div>
        <strong>${esc(item.name)}</strong><br />
        <span>${esc(item.city)}${item.address ? ' · ' + esc(item.address) : ''}</span><br />
        <span>${esc((item.kashrut_bodies || []).join(' · '))}</span><br />
        <strong class="${st.cls}">${st.label}</strong> · <span>${geoLabel(item.geo_precision)}</span>${distLine}
        ${item.certificate_valid_until ? `<br /><span>תוקף: ${esc(item.certificate_valid_until)}</span>` : ''}
        ${thumb}
        <div class="popup-links">
          <button type="button" class="text-link-action" onclick="openDetail('${esc(item.master_id)}')">פרטים ותעודה</button>
          ${certLink}
          <a href="${wazeLink}" target="_blank" rel="noopener">Waze</a>
          <a href="${esc(gmapsLink)}" target="_blank" rel="noopener">כרטיס ב-Google Maps</a>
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

  document.getElementById('liveSummary').textContent =
    `${mapData.total_matched.toLocaleString()} תואמים בסינון · ${mapData.total_mapped.toLocaleString()} על המפה (${mapData.official_gps_count} GPS רשמי · ${mapData.osm_house_count} מספרי בית · ${mapData.osm_poi_count || 0} קניונים · ${mapData.osm_street_count} רחוב)`;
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
  if (!navigator.geolocation) {
    document.getElementById('liveSummary').textContent = 'הדפדפן אינו תומך באיתור מיקום GPS.';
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
      document.getElementById('liveSummary').textContent = 'לא ניתנה הרשאת מיקום מהדפדפן.';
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

  const revs = await ensureRevocationsList().catch(() => []);
  const revMatch = findPotentialRevocation(r, revs);
  const revHtml = revMatch
    ? `<div class="revocation-alert"><strong>לתשומת לבך:</strong> נמצא רישום תואם ברשימת הסרות הכשרות של הרבנות הראשית (${esc(revMatch.name)}${revMatch.city ? ', ' + esc(revMatch.city) : ''}). מומלץ לאמת את התעודה במקום.</div>`
    : '';

  document.getElementById('modalTitle').textContent = r.name || 'פרטי עסק';
  const st = statusMeta(r.status);
  const phoneClean = (r.phone || '').trim();
  const phoneHtml = phoneClean
    ? ` · טלפון <a href="tel:${esc(phoneClean.replace(/[^+\d]/g, ''))}">${esc(phoneClean)}</a>`
    : '';
  const distTxt =
    userLocation && r.lat != null && r.lon != null
      ? ` · מרחק ממך: <strong>${esc(formatDistance(haversineKm(userLocation.lat, userLocation.lon, r.lat, r.lon)))}</strong>`
      : '';

  const photoHtml = r.physical_certificate_url
    ? `<div><strong>צילום תעודת כשרות רשמית</strong><br /><a href="${esc(r.physical_certificate_url)}" target="_blank" rel="noopener"><img class="modal-photo" src="${esc(r.physical_certificate_url)}" alt="צילום תעודת כשרות" /></a></div>`
    : '';
  const sourcesList = (r.sources || [])
    .map((s) => {
      const label = typeof s === 'string' ? s : s.kashrut_body || s.source || '';
      const valid = typeof s === 'object' && s.certificate_valid_until ? ` · תוקף ${esc(s.certificate_valid_until)}` : '';
      const url = typeof s === 'object' && s.certificate_url
        ? ` · <a href="${esc(s.certificate_url)}" target="_blank" rel="noopener">תעודה באתר הרשמי</a>`
        : '';
      return `<li>${esc(label)}${valid}${url}</li>`;
    })
    .join('');

  const gmapsBizUrl = googleMapsBusinessUrl(r);
  const linkItems = [
    `<a href="${esc(gmapsBizUrl)}" target="_blank" rel="noopener">כרטיס ותמונות ב-Google Maps</a>`,
  ];
  if (r.lat != null && r.lon != null) {
    linkItems.unshift(`<a href="https://waze.com/ul?ll=${r.lat},${r.lon}&navigate=yes" target="_blank" rel="noopener">ניווט ב-Waze</a>`);
    linkItems.push(`<a href="https://www.openstreetmap.org/?mlat=${r.lat}&mlon=${r.lon}#map=18/${r.lat}/${r.lon}" target="_blank" rel="noopener">OpenStreetMap</a>`);
  }
  const mapLinks = `<div class="popup-links">${linkItems.join('')}</div>`;

  if (r.opening_hours) {
    // keep owner-provided hours
  } else if (!IS_STATIC) {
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

  document.getElementById('modalBody').innerHTML = `
    ${revHtml}
    <p><strong class="${st.cls}">${st.label}</strong> · ${geoLabel(r.geo_precision)}${distTxt}</p>
    <p>${esc(r.city)}${r.address ? ' · ' + esc(r.address) : ''}${phoneHtml}</p>
    ${(r.cuisines || []).length ? `<p>סגנון אוכל: <strong>${esc(r.cuisines.join(' · '))}</strong></p>` : ''}
    ${r.opening_hours ? `<p>שעות פתיחה (עדכון קהילה): <strong>${esc(r.opening_hours)}</strong></p>` : ''}
    ${r.certificate_valid_until ? `<p>תוקף תעודה: <strong>${esc(r.certificate_valid_until)}</strong></p>` : ''}
    ${mapLinks}
    ${photoHtml}
    ${sourcesList ? `<p><strong>מקורות מאמתים</strong></p><ul>${sourcesList}</ul>` : ''}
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
  };

  const copyBtn = document.getElementById('copyLinkBtn');
  copyBtn.textContent = 'העתק קישור לעסק';
  copyBtn.onclick = async () => {
    const url = window.location.origin + window.location.pathname + '#biz=' + encodeURIComponent(masterId);
    try {
      await navigator.clipboard.writeText(url);
      copyBtn.textContent = 'הקישור הועתק!';
      setTimeout(() => {
        copyBtn.textContent = 'העתק קישור לעסק';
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

  document.getElementById('revSummary').textContent = `מוצגות ${items.length} מתוך ${total} התרעות רשמיות`;
  const tbody = document.getElementById('revTableBody');
  tbody.dataset.loaded = '1';
  tbody.innerHTML = items
    .map(
      (r) => `
      <tr>
        <td><strong>${esc(r.name)}</strong></td>
        <td>${esc(r.city)}${r.address ? ' · ' + esc(r.address) : ''}</td>
        <td>${esc(r.kashrut_body)}</td>
        <td><span class="status-pill sp-danger">${esc(r.status)}</span></td>
        <td>${r.certificate_url ? `<a href="${esc(r.certificate_url)}" target="_blank" rel="noopener">הודעה רשמית</a>` : 'לא זמין'}</td>
      </tr>
    `
    )
    .join('');
}

const COUNCIL_STATUS = {
  complete_active: '<span class="status-pill sp-ok">פעיל מלא</span>',
  partial: '<span class="status-pill sp-warn">פג תוקף בלבד / חלקי</span>',
  unavailable: '<span class="status-pill sp-danger">ללא נתונים במאגר</span>',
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
    feedback.textContent = 'שרת הדיווחים אינו מוגדר בסביבה זו.';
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
    feedback.textContent = data.message || 'הדיווח נשמר וממתין לאישור.';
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
    box.textContent = data.message || 'הבקשה נשמרה.';
    box.classList.add('visible');
    if (res.ok) event.target.reset();
  } catch {
    const subject = encodeURIComponent(`בקשת מפתח API לכשרות ישראל מאת ${payload.name}`);
    const body = encodeURIComponent(
      `שלום עילי,\n\nשם: ${payload.name}\nדוא"ל: ${payload.email}\nפרויקט/ארגון: ${payload.organization}\nקישור: ${payload.project_url}\nהיקף שימוש: ${payload.volume}\nתיאור: ${payload.use_case}\n`
    );
    box.innerHTML = `שליחה ישירה למייל: <a href="mailto:ilaykid@gmail.com?subject=${subject}&body=${body}">לחץ כאן לפתיחת מייל אל ilaykid@gmail.com</a>.`;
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
  filterTimer = setTimeout(() => refreshWorkspace(1), 220);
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
  const advFilters = document.getElementById('advancedFilters');
  toggleBtn.addEventListener('click', () => {
    const isOpen = advFilters.classList.toggle('is-open');
    toggleBtn.setAttribute('aria-expanded', isOpen ? 'true' : 'false');
  });

  document.querySelectorAll('.quick-chip').forEach((chip) => {
    chip.addEventListener('click', () => {
      const key = chip.dataset.quick;
      if (key === 'all') {
        document.getElementById('tagSelect').value = '';
        document.getElementById('photoOnly').checked = false;
      } else if (key === 'photo') {
        document.getElementById('tagSelect').value = '';
        document.getElementById('photoOnly').checked = !document.getElementById('photoOnly').checked;
      } else {
        document.getElementById('photoOnly').checked = false;
        const tagEl = document.getElementById('tagSelect');
        tagEl.value = tagEl.value === key ? '' : key;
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
    btn.addEventListener('click', () => setBasemap(btn.dataset.basemap));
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
