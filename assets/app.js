/* Kosher-IL Dual-Mode Frontend Controller (Flask live API + GitHub Pages static bundle) */

const IS_STATIC = Boolean(window.KOSHER_STATIC_MODE);
let currentPage = 1;
let totalPages = 1;
let filterTimer = null;
let councilTimer = null;
let leafletMap = null;
let markerCluster = null;
let markerById = new Map();
let staticCache = null;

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
    ]
      .join(' ')
      .toLowerCase();
    byId.set(r.master_id, r);
  });
  staticCache = { rests, byId, revs, councils };
  return staticCache;
}

function currentFilters() {
  return {
    q: document.getElementById('qInput').value.trim(),
    city: document.getElementById('citySelect').value,
    body: document.getElementById('bodySelect').value,
    tag: document.getElementById('tagSelect').value,
    cert_kind: document.getElementById('certKindSelect').value,
    photo_only: document.getElementById('photoOnly').checked ? '1' : '0',
    exact_only: document.getElementById('exactOnly').checked ? '1' : '0',
  };
}

function filterStaticList(rests, f) {
  const q = f.q.toLowerCase();
  const city = f.city.toLowerCase();
  const body = f.body.toLowerCase();
  const tag = f.tag.toLowerCase();
  const photoOnly = f.photo_only === '1';
  const exactOnly = f.exact_only === '1';
  const ck = f.cert_kind;

  return rests.filter((r) => {
    if (q && !r._blob.includes(q)) return false;
    if (city && !(r.city || '').toLowerCase().includes(city)) return false;
    if (body && !(r.kashrut_bodies || []).some((b) => b.toLowerCase().includes(body))) return false;
    if (tag && !(r.kashrut_tags || []).concat(r.kashrut_levels || []).join(' ').toLowerCase().includes(tag)) {
      return false;
    }
    if (photoOnly && !r.has_physical_photo) return false;
    if (exactOnly && !['official_gps', 'osm_house', 'osm_poi'].includes(r.geo_precision)) return false;
    if (ck === 'physical_photo' && !r.has_physical_photo) return false;
    if (ck === 'physical_or_pdf' && !['physical_photo', 'official_pdf'].includes(r.certificate_kind)) return false;
    if (ck === 'digital_cert' && r.certificate_kind !== 'digital_cert') return false;
    return true;
  });
}

function initMap() {
  if (leafletMap || typeof L === 'undefined') return;
  leafletMap = L.map('mapContainer').setView([31.85, 34.95], 8);
  L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
    maxZoom: 19,
    attribution: '&copy; OpenStreetMap contributors',
  }).addTo(leafletMap);
  markerCluster = L.markerClusterGroup({ chunkedLoading: true });
  leafletMap.addLayer(markerCluster);
}

function renderList(items, total, page, pages) {
  currentPage = page;
  totalPages = pages;
  document.getElementById('pageInfo').textContent = `עמוד ${page} מתוך ${pages}`;
  document.getElementById('prevPageBtn').disabled = page <= 1;
  document.getElementById('nextPageBtn').disabled = page >= pages;

  const listEl = document.getElementById('resultsList');
  if (!items.length) {
    listEl.innerHTML = '<div class="biz-row"><p class="biz-sub">לא נמצאו עסקים מתאימים לסינון הנוכחי.</p></div>';
    return;
  }

  listEl.innerHTML = items
    .map((r) => {
      const st = statusMeta(r.status);
      const bodies = (r.kashrut_bodies || []).slice(0, 2).join(' · ');
      const kindLabel = certKindLabel(r.certificate_kind);
      const kindClass = r.has_physical_photo ? 'cert-kind-text is-photo' : 'cert-kind-text';
      const validTxt = r.certificate_valid_until ? ` · תוקף ${esc(r.certificate_valid_until)}` : '';
      return `
        <article class="biz-row" onclick="focusAndInspect('${esc(r.master_id)}', ${r.lat ?? 'null'}, ${r.lon ?? 'null'})">
          <div class="biz-row-head">
            <h3 class="biz-name">${esc(r.name)}</h3>
            <span class="biz-status ${st.cls}">${st.label}</span>
          </div>
          <p class="biz-sub">${esc(r.city)}${r.address ? ' · ' + esc(r.address) : ''}${bodies ? ' · ' + esc(bodies) : ''}${validTxt}</p>
          <div class="biz-foot">
            <span class="${kindClass}">${esc(kindLabel)}</span>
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
    const marker = L.marker([item.lat, item.lon]);
    const st = statusMeta(item.status);
    const thumb = item.physical_certificate_url
      ? `<img class="popup-thumb" src="${esc(item.physical_certificate_url)}" alt="צילום תעודת כשרות" />`
      : '';
    const certLink = item.certificate_url
      ? `<a href="${esc(item.certificate_url)}" target="_blank" rel="noopener">פתיחת תעודה רשמית</a>`
      : '';
    const osmLink = `https://www.openstreetmap.org/?mlat=${item.lat}&mlon=${item.lon}#map=18/${item.lat}/${item.lon}`;
    const wazeLink = `https://waze.com/ul?ll=${item.lat},${item.lon}&navigate=yes`;

    marker.bindPopup(`
      <div>
        <strong>${esc(item.name)}</strong><br />
        <span>${esc(item.city)}${item.address ? ' · ' + esc(item.address) : ''}</span><br />
        <span>${esc((item.kashrut_bodies || []).join(' · '))}</span><br />
        <strong class="${st.cls}">${st.label}</strong> · <span>${geoLabel(item.geo_precision)}</span>
        ${item.certificate_valid_until ? `<br /><span>תוקף: ${esc(item.certificate_valid_until)}</span>` : ''}
        ${thumb}
        <div class="popup-links">
          ${certLink}
          <a href="${osmLink}" target="_blank" rel="noopener">OpenStreetMap</a>
          <a href="${wazeLink}" target="_blank" rel="noopener">Waze</a>
        </div>
      </div>
    `);
    markerById.set(item.master_id, marker);
    return marker;
  });

  markerCluster.addLayers(layers);
  if (layers.length > 0 && layers.length <= 220) {
    leafletMap.fitBounds(markerCluster.getBounds().pad(0.15));
  } else if (layers.length > 220) {
    leafletMap.setView([31.85, 34.95], 8);
  }

  document.getElementById('liveSummary').textContent =
    `${mapData.total_matched.toLocaleString()} תואמים בסינון · ${mapData.total_mapped.toLocaleString()} על המפה (${mapData.official_gps_count} GPS רשמי · ${mapData.osm_house_count} מספרי בית · ${mapData.osm_poi_count || 0} קניונים · ${mapData.osm_street_count} רחוב)`;
}

async function refreshWorkspace(page = 1) {
  const f = currentFilters();
  if (IS_STATIC) {
    const { rests } = await ensureStaticData();
    const matched = filterStaticList(rests, f);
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
    return;
  }

  const listParams = new URLSearchParams({ ...f, page: String(page), limit: '30' });
  const mapParams = new URLSearchParams({ ...f, limit: '8000' });
  const [listData, mapData] = await Promise.all([
    fetch('/api/restaurants?' + listParams.toString()).then((r) => r.json()),
    fetch('/api/map?' + mapParams.toString()).then((r) => r.json()),
  ]);
  renderList(listData.items, listData.total, listData.page, listData.pages);
  renderMapMarkers(mapData);
}

function changePage(delta) {
  const next = currentPage + delta;
  if (next >= 1 && next <= totalPages) refreshWorkspace(next);
}

function focusAndInspect(masterId, lat, lon) {
  if (leafletMap && lat != null && lon != null) {
    if (window.innerWidth <= 960) setMobilePane('map');
    leafletMap.setView([lat, lon], 16, { animate: true });
    const marker = markerById.get(masterId);
    if (marker && markerCluster) {
      markerCluster.zoomToShowLayer(marker, () => marker.openPopup());
    }
  } else {
    openDetail(masterId);
  }
}

async function openDetail(masterId) {
  let r;
  if (IS_STATIC) {
    const { byId } = await ensureStaticData();
    r = byId.get(masterId);
  } else {
    r = await fetch('/api/restaurants/' + encodeURIComponent(masterId)).then((res) => res.json());
  }
  if (!r) return;

  document.getElementById('modalTitle').textContent = r.name || 'פרטי עסק';
  const st = statusMeta(r.status);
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

  const mapLinks = r.lat != null && r.lon != null
    ? `<p><a href="https://www.openstreetmap.org/?mlat=${r.lat}&mlon=${r.lon}#map=18/${r.lat}/${r.lon}" target="_blank" rel="noopener">פתיחה ב-OpenStreetMap</a> · <a href="https://waze.com/ul?ll=${r.lat},${r.lon}&navigate=yes" target="_blank" rel="noopener">ניווט ב-Waze</a></p>`
    : '';

  document.getElementById('modalBody').innerHTML = `
    <p><strong class="${st.cls}">${st.label}</strong> · ${geoLabel(r.geo_precision)}</p>
    <p>${esc(r.city)}${r.address ? ' · ' + esc(r.address) : ''}${r.phone ? ' · טלפון ' + esc(r.phone) : ''}</p>
    ${r.certificate_valid_until ? `<p>תוקף תעודה: <strong>${esc(r.certificate_valid_until)}</strong></p>` : ''}
    ${mapLinks}
    ${photoHtml}
    ${sourcesList ? `<p><strong>מקורות מאמתים</strong></p><ul>${sourcesList}</ul>` : ''}
  `;
  document.getElementById('detailModal').showModal();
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

  if (IS_STATIC) {
    const subject = encodeURIComponent(`בקשת מפתח API לכשרות ישראל מאת ${payload.name}`);
    const body = encodeURIComponent(
      `שלום עילי,\n\nשם: ${payload.name}\nדוא"ל: ${payload.email}\nפרויקט/ארגון: ${payload.organization}\nקישור: ${payload.project_url}\nהיקף שימוש: ${payload.volume}\nתיאור: ${payload.use_case}\n`
    );
    box.innerHTML = `הבקשה מוכנה לשליחה ישירות במייל: <a href="mailto:ilaykid@gmail.com?subject=${subject}&body=${body}">לחץ כאן לפתיחת מייל מוכן אל ilaykid@gmail.com</a>.`;
    box.classList.add('visible');
    return;
  }

  const res = await fetch('/api/key-requests', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  const data = await res.json();
  box.textContent = data.message || 'הבקשה נשמרה.';
  box.classList.add('visible');
  if (res.ok) event.target.reset();
}

async function runApiTest() {
  const path = document.getElementById('apiEndpointSelect').value;
  const key = document.getElementById('apiKeyInput').value.trim();
  const out = document.getElementById('apiLiveOutput');

  if (IS_STATIC) {
    out.textContent =
      'בסביבת GitHub Pages הסטטית השרת אינו פעיל; לשליפת נתונים עם מפתח API התחבר לשרת הייעודי עם כותרת X-API-Key.';
    return;
  }

  out.textContent = `שולח בקשה אל ${path}...`;
  const headers = {};
  if (key) headers['X-API-Key'] = key;
  const res = await fetch(path, { headers });
  const text = await res.text();
  try {
    out.textContent = `HTTP ${res.status}\n` + JSON.stringify(JSON.parse(text), null, 2);
  } catch {
    out.textContent = `HTTP ${res.status}\n` + text;
  }
}

function scheduleFilter() {
  clearTimeout(filterTimer);
  filterTimer = setTimeout(() => refreshWorkspace(1), 220);
}

document.addEventListener('DOMContentLoaded', () => {
  initMap();
  document.getElementById('qInput').addEventListener('input', scheduleFilter);
  ['citySelect', 'bodySelect', 'tagSelect', 'certKindSelect', 'photoOnly', 'exactOnly'].forEach((id) => {
    document.getElementById(id).addEventListener('change', () => refreshWorkspace(1));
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

  refreshWorkspace(1);
});
