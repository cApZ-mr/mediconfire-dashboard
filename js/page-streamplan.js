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
const dayOrder = day => upcomingDays().findIndex(u => u.day === day); // 0 = heute

/* ---------- Einträge bearbeiten ---------- */
function drawEntries() {
  $('#entryCount').textContent = entries.length;
  $('#entries').innerHTML = entries.length ? entries.map((e, i) => `
    <div class="row g-2 align-items-center entry-row" data-i="${i}">
      <div class="col-5">
        <select class="form-select" data-k="day" aria-label="Tag">
          ${upcomingDays().map(u => `<option value="${u.day}" ${u.day === e.day ? 'selected' : ''} title="${DAYS[u.day]}">${u.label}</option>`).join('')}
        </select>
      </div>
      <div class="col-6">
        <div class="input-group flex-nowrap">
          <input type="time" class="form-control" data-k="time" value="${esc(e.time)}" aria-label="Uhrzeit" ${e.spontan ? 'disabled' : 'required'}>
          <input type="checkbox" class="btn-check" id="sp${i}" data-k="spontan" ${e.spontan ? 'checked' : ''} autocomplete="off">
          <label class="btn btn-outline-light spontan-toggle" for="sp${i}" title="Ohne feste Uhrzeit">Spontan</label>
        </div>
      </div>
      <div class="col-1 text-end">
        <button class="btn btn-outline-light btn-sm" type="button" data-del aria-label="Eintrag entfernen"><i class="ti ti-x" aria-hidden="true"></i></button>
      </div>
      <div class="col-12">
        <input class="form-control" data-k="title" value="${esc(e.title)}" maxlength="60" placeholder="Titel oder Spiel${e.spontan ? ' (optional)' : ` (leer = ${SPONTAN})`}" aria-label="Titel">
      </div>
    </div>`).join('')
    : '<p class="text-secondary small my-2">Noch kein Stream eingetragen – leg los mit „Stream hinzufügen“.</p>';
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
  entry[k] = k === 'day' ? +e.target.value : e.target.value;
});

$('#entries').addEventListener('click', e => {
  if (!e.target.closest('[data-del]')) return;
  entries.splice(+e.target.closest('[data-i]').dataset.i, 1);
  drawEntries();
  updateStreamplan();
});

$('#addEntry').onclick = () => {
  if (entries.length >= 30) return toastError('Maximal 30 Streams');
  const last = entries[entries.length - 1];
  entries.push({ day: last ? Math.min(last.day + 1, 6) : 0, time: '', spontan: false, title: '' }); // nächster Tag als Vorschlag
  drawEntries();
  updateStreamplan();
  $('#entries [data-i]:last-child [data-k="time"]').focus();
};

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
    // nach Datum sortiert anzeigen (heute zuerst), innerhalb eines Tages nach Uhrzeit
    entries = entriesFrom(f).sort((a, b) => dayOrder(a.day) - dayOrder(b.day) || (a.time || '99').localeCompare(b.time || '99'));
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

function drawPings(roles) {
  $('#pingRoles').innerHTML = roles.map(r => `
    <input type="checkbox" class="btn-check" id="pr${r.id}" value="${r.id}" ${pingIds.includes(r.id) ? 'checked' : ''} autocomplete="off">
    <label class="btn btn-outline-light btn-sm" for="pr${r.id}"><span class="dot me-1 d-inline-block" style="background:${r.color};width:8px;height:8px"></span>@${esc(r.name)}</label>`).join('');
  const names = Object.fromEntries(roles.map(r => [r.id, r.name]));
  const paint = () => {
    pingIds = $$('#pingRoles .btn-check:checked').map(c => c.value);
    $('#pv_ping').innerHTML = pingIds.map(id => `<span class="ping">@${esc(names[id] || 'Rolle')}</span>`).join(' ');
  };
  $('#pingRoles').addEventListener('change', paint);
  paint();
}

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
    drawPings(roles);
  } catch (err) { toastError(err.message); }
})();
