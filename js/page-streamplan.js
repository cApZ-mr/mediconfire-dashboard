/* Logik für streamplan.html – frei hinzufügbare Streams, Tag für Tag gesendet */
const DAYS = ['Montag', 'Dienstag', 'Mittwoch', 'Donnerstag', 'Freitag', 'Samstag', 'Sonntag'];
const SPONTAN = 'Spontan';
let entries = []; // [{ day: 0-6, time: '19:30' | '', spontan: bool, title: '' }] – spontan = ohne feste Uhrzeit
const form = $('#planForm');

// Die nächsten 7 Tage ab heute (wie in der Discord-Nachricht): { day: 0=Mo…6=So, label: "Heute, 01.12." }
const SHORT = ['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So'];
function upcomingDays() {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  return [...Array(7)].map((_, i) => {
    const d = new Date(today);
    d.setDate(d.getDate() + i);
    const date = d.toLocaleDateString('de-DE', { day: '2-digit', month: '2-digit' });
    return { day: (d.getDay() + 6) % 7, label: `${i === 0 ? 'Heute' : i === 1 ? 'Morgen' : SHORT[(d.getDay() + 6) % 7]}, ${date}` };
  });
}

/* ---------- Einträge bearbeiten: eine Karte pro Tag (die nächsten 7 Tage) ---------- */
function entryRow(e, i) {
  return `
    <div class="row g-2 align-items-center entry-row" data-i="${i}">
      <div class="col-6 col-md-5">
        <div class="input-group flex-nowrap">
          <input type="time" class="form-control" data-k="time" value="${esc(e.time)}" aria-label="Uhrzeit" ${e.spontan ? 'disabled' : 'required'}>
          <input type="checkbox" class="btn-check" id="sp${i}" data-k="spontan" ${e.spontan ? 'checked' : ''} autocomplete="off">
          <label class="btn btn-outline-light spontan-toggle" for="sp${i}" title="Ohne feste Uhrzeit">Spontan</label>
        </div>
      </div>
      <div class="col-5 col-md-6">
        <input class="form-control" data-k="title" value="${esc(e.title)}" maxlength="60" placeholder="Titel oder Spiel${e.spontan ? ' (optional)' : ` (leer = ${SPONTAN})`}" aria-label="Titel">
      </div>
      <div class="col-1 text-end">
        <button class="btn btn-outline-light btn-sm" type="button" data-del aria-label="Stream entfernen"><i class="ti ti-x" aria-hidden="true"></i></button>
      </div>
    </div>`;
}

function drawEntries() {
  $('#entryCount').textContent = entries.length;
  $('#entries').innerHTML = upcomingDays().map(u => {
    const rows = entries.map((e, i) => [e, i]).filter(([e]) => e.day === u.day)
      .sort(([a], [b]) => (a.time || '99').localeCompare(b.time || '99'));
    return `
      <div class="plan-day ${rows.length ? 'has-streams' : ''}">
        <div class="d-flex align-items-center gap-2">
          <span class="fw-bold">${u.label}</span>
          <span class="small text-secondary">${DAYS[u.day]}</span>
          ${rows.length ? '' : '<span class="small text-secondary fst-italic">· Pause</span>'}
          <button class="btn btn-outline-light btn-sm ms-auto" type="button" data-add="${u.day}"><i class="ti ti-plus" aria-hidden="true"></i> Stream</button>
        </div>
        ${rows.map(([e, i]) => entryRow(e, i)).join('')}
      </div>`;
  }).join('');
}

$('#entries').addEventListener('input', e => {
  const row = e.target.closest('[data-i]'), k = e.target.dataset.k;
  if (!row || !k) return;
  const entry = entries[+row.dataset.i];
  if (k === 'spontan') {
    entry.spontan = e.target.checked;
    if (entry.spontan) entry.time = ''; // spontan = keine Uhrzeit (so liest es auch der Bot)
    drawEntries();
    if (!entry.spontan) $(`[data-i="${row.dataset.i}"] [data-k="time"]`).focus();
    return;
  }
  entry[k] = e.target.value;
});

$('#entries').addEventListener('click', e => {
  const add = e.target.closest('[data-add]');
  if (add) {
    if (entries.length >= 30) return toastError('Maximal 30 Streams');
    entries.push({ day: +add.dataset.add, time: '', spontan: false, title: '' });
    drawEntries();
    updateStreamplan();
    $(`[data-i="${entries.length - 1}"] [data-k="time"]`).focus();
    return;
  }
  if (!e.target.closest('[data-del]')) return;
  entries.splice(+e.target.closest('[data-i]').dataset.i, 1);
  drawEntries();
  updateStreamplan();
});

$('#clearEntries').onclick = () => {
  if (entries.length && !confirm('Alle Streams aus dem Plan entfernen?')) return;
  entries = [];
  drawEntries();
  updateStreamplan();
};

/* ---------- Vorschau: das Backend baut genau das Embed, das der Bot postet (plan_embed.py) ---------- */
const currentForm = () => ({ entries, show_pause: $('#showPause').checked, pfoot: $('#pfoot').value });

// Discord-Formatierung für die Vorschau: `code` und *kursiv*
const fmt = t => esc(t).replace(/`(.+?)`/g, '<code class="dc-code">$1</code>').replace(/\*(.+?)\*/g, '<em>$1</em>');

let previewTimer, previewSeq = 0;
function updateStreamplan() {
  clearTimeout(previewTimer);
  previewTimer = setTimeout(async () => {
    const seq = ++previewSeq;
    try {
      const embed = await apiFetch('/api/streamplan/preview', 'POST', { form: currentForm(), footer: $('#pfoot').value });
      if (seq !== previewSeq) return; // ältere Antwort ignorieren
      $('#pv_title').textContent = embed.title;
      $('#pv_lines').innerHTML = (embed.fields || []).map(f => `
        <div class="mb-2"><div class="text-white fw-bold small">${esc(f.name)}</div>
        <div class="small" style="white-space:pre-line">${fmt(f.value)}</div></div>`).join('')
        || `<span class="text-secondary small">${esc(embed.description || '')}</span>`;
      $('#pv_foot').textContent = embed.footer?.text || '';
    } catch { /* Vorschau ist nicht kritisch */ }
  }, 250);
}

form.addEventListener('input', () => {
  updateStreamplan();
  const e = $('#pv_embed'); // kurz aufleuchten, damit man sieht, was sich ändert
  e.classList.remove('flash'); void e.offsetWidth; e.classList.add('flash');
});

/* ---------- Gespeicherten Stand laden (auch aus älteren Formaten) ---------- */
function entriesFrom(f) {
  if (Array.isArray(f.entries)) return f.entries.map(e => ({ day: +e.day, time: e.time || '', spontan: e.spontan ?? !e.time, title: e.title || '' }));
  const out = []; // älteres Format: ein Eintrag pro Tag (mode0 / on0, time0, title0)
  DAYS.forEach((_, d) => {
    const mode = f[`mode${d}`] || (f[`on${d}`] ? 'plan' : 'off');
    if (mode !== 'off') out.push({ day: d, time: mode === 'plan' ? f[`time${d}`] || '' : '', spontan: mode === 'spontan', title: f[`title${d}`] || '' });
  });
  return out;
}

function restore(saved) {
  const f = saved.form;
  if (f) {
    entries = entriesFrom(f);
    $('#pfoot').value = saved.footer ?? f.pfoot ?? '';
    $('#showPause').checked = f.show_pause !== false;
  }
  if (saved.updated_at) {
    $('#lastSent').textContent = 'Zuletzt gespeichert: ' + new Date(saved.updated_at).toLocaleString('de-DE')
      + (saved.updated_by ? ' von ' + saved.updated_by.username : '');
  }
  drawEntries();
  updateStreamplan();
}

drawEntries();
updateStreamplan();

form.addEventListener('submit', async e => {
  e.preventDefault();
  const btn = $('#sendBtn');
  btn.disabled = true;
  try {
    restore(await apiFetch('/api/streamplan', 'PUT', { form: currentForm(), footer: $('#pfoot').value }));
    toast('Gespeichert – die Nachricht in Discord aktualisiert sich gleich');
  } catch (err) { toastError(err.message); }
  finally { btn.disabled = false; }
});

/* ---------- Archiv: Streams der letzten 7 Tage mit VOD-Link ---------- */
(async () => {
  try {
    const vods = await apiFetch('/api/streamplan/archive');
    $('#archive').innerHTML = vods.length ? vods.map(v => `
      <div class="col-sm-6 col-lg-4">
        <a class="card card-lift h-100 text-decoration-none overflow-hidden" href="${esc(v.url)}" target="_blank" rel="noopener">
          ${v.thumbnail ? `<img src="${esc(v.thumbnail)}" alt="" class="w-100" style="aspect-ratio:16/9;object-fit:cover" loading="lazy">` : ''}
          <div class="p-3">
            <div class="fw-semibold text-white text-truncate" title="${esc(v.title)}">${esc(v.title)}</div>
            <div class="small text-secondary">${new Date(v.created_at).toLocaleString('de-DE', { weekday: 'short', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })} Uhr · ${esc(v.duration)}</div>
          </div>
        </a>
      </div>`).join('') : '<p class="text-secondary small mb-0">In den letzten 7 Tagen wurde nichts gestreamt (oder die VODs sind auf Twitch nicht öffentlich).</p>';
  } catch (err) {
    $('#archive').innerHTML = `<p class="text-secondary small mb-0">Archiv nicht verfügbar: ${esc(err.message)}</p>`;
  }
})();

/* ---------- Pings & Erinnerung (eigene Speicherung, unabhängig vom Senden) ---------- */
let pingIds = [];
let allRoles = [];

function drawPings() {
  const byId = Object.fromEntries(allRoles.map(r => [r.id, r]));
  $('#pingChips').innerHTML = pingIds.length ? pingIds.map(id => `
    <span class="tag d-inline-flex align-items-center gap-1 py-1 px-2" style="font-size:.85rem">
      <span class="dot d-inline-block" style="background:${byId[id]?.color || '#99aab5'};width:8px;height:8px"></span>@${esc(byId[id]?.name || 'Rolle')}
      <button type="button" class="btn btn-link p-0 text-secondary" data-unping="${id}" aria-label="@${esc(byId[id]?.name || 'Rolle')} entfernen"><i class="ti ti-x" aria-hidden="true"></i></button>
    </span>`).join('') : '<span class="small text-secondary">Niemand wird gepingt.</span>';
  $('#pv_ping').innerHTML = pingIds.map(id => `<span class="ping">@${esc(byId[id]?.name || 'Rolle')}</span>`).join(' ');
}

function drawRoleResults() {
  const q = $('#pingSearch').value.trim().toLowerCase();
  const hits = q ? allRoles.filter(r => !pingIds.includes(r.id) && r.name.toLowerCase().includes(q)).slice(0, 8) : [];
  $('#pingResults').innerHTML = hits.map(r => `
    <button type="button" class="member-item py-1" data-ping="${r.id}">
      <span class="dot flex-none" style="background:${r.color};width:10px;height:10px"></span>@${esc(r.name)}
    </button>`).join('') || (q ? '<div class="small text-secondary p-2">Keine Rolle gefunden.</div>' : '');
}

$('#pingSearch').addEventListener('input', drawRoleResults);
$('#pingResults').addEventListener('click', e => {
  const b = e.target.closest('[data-ping]');
  if (!b) return;
  pingIds.push(b.dataset.ping);
  $('#pingSearch').value = '';
  drawRoleResults();
  drawPings();
  $('#pingSearch').focus();
});
$('#pingChips').addEventListener('click', e => {
  const b = e.target.closest('[data-unping]');
  if (!b) return;
  pingIds = pingIds.filter(id => id !== b.dataset.unping);
  drawPings();
});

$('#saveSettings').onclick = async () => {
  try {
    await apiFetch('/api/streamplan/settings', 'PUT', {
      ping_roles: pingIds,
      reminder: { enabled: $('#remOn').checked, minutes: +$('#remMin').value },
    });
    toast('Pings & Erinnerung gespeichert');
  } catch (err) { toastError(err.message); }
};

(async () => {
  try {
    const [saved, roles] = await Promise.all([apiFetch('/api/streamplan'), apiFetch('/api/roles')]);
    restore(saved);
    pingIds = saved.ping_roles || [];
    $('#remOn').checked = !!saved.reminder?.enabled;
    if (saved.reminder?.minutes) $('#remMin').value = saved.reminder.minutes;
    allRoles = roles;
    drawPings();
  } catch (err) { toastError(err.message); }
})();
