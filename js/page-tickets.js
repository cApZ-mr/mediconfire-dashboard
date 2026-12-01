/* Logik für tickets.html – offene Tickets lesen, beantworten, schließen */
let tickets = [];
let current = null;   // ausgewähltes Ticket
let lastIds = '';     // um unnötiges Neuzeichnen (und Springen) zu vermeiden
let view = 'open';    // 'open' | 'closed' | 'panel'
let archive = [];
const HOW = { auto: 'nach 24 Std. gelöscht', dashboard: 'im Dashboard gelöscht', manual: 'in Discord von Hand gelöscht' };

// Ersteller hat geschlossen -> Bot schließt nach 24 h selbst
const pending = t => t.close_at ? ` · ⏳ schließt ${new Date(t.close_at).toLocaleString('de-DE', { weekday: 'short', hour: '2-digit', minute: '2-digit' })}` : '';

const ago = iso => {
  const m = Math.max(0, Math.floor((Date.now() - new Date(iso)) / 60000));
  if (m < 60) return m < 1 ? 'gerade eben' : `vor ${m} Min.`;
  const h = Math.floor(m / 60);
  return h < 24 ? `vor ${h} Std.` : `vor ${Math.floor(h / 24)} T.`;
};

// Discord-Formatierung light: **fett**, *kursiv*, `code`, Zeilenumbrüche; alles andere als Text
const fmt = t => esc(t || '').replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>').replace(/\*(.+?)\*/g, '<em>$1</em>')
  .replace(/`(.+?)`/g, '<code>$1</code>').replace(/&lt;@&amp;?\d+&gt;|&lt;#\d+&gt;/g, '<span class="ping">@</span>');

function drawList() {
  const f = $('#typeFilter').value;
  const closed = t => t.close_at || t.requested;  // geschlossen, Kanal noch 24 Std. offen
  const list = tickets.filter(t => (!f || t.type === f) && (view === 'closed' ? closed(t) : !closed(t)));
  $('#ticketCount').textContent = view === 'closed' ? list.length + archive.length : list.length;
  $('#ticketList').innerHTML = list.length ? list.map(t => `
    <button type="button" class="member-item ${current?.channel_id === t.channel_id ? 'is-chosen' : ''}" data-id="${t.channel_id}">
      <div class="min-w-0 flex-grow-1">
        <div class="fw-semibold text-truncate">${esc(t.user_name)}</div>
        <div class="small text-secondary">${esc(t.type_name)} · ${ago(t.opened_at)}${t.requested ? ' · ⏳ wird erledigt …' : pending(t)}</div>
      </div>
    </button>`).join('') : (view === 'open' ? '<p class="text-secondary small mb-0 px-1">Keine offenen Tickets. 🎉</p>' : '');
  if (view === 'closed') $('#ticketList').insertAdjacentHTML('beforeend', drawArchive(f));
}

function drawArchive(f) {
  const list = archive.filter(a => !f || a.type === f);
  return '<div class="small text-secondary px-1 mt-2">Archiv · gelöscht, letzte 30 Tage</div>' + (list.length ? list.map(a => `
    <button type="button" class="member-item ${current?.index === a.index ? 'is-chosen' : ''}" data-index="${a.index}">
      <div class="min-w-0 flex-grow-1">
        <div class="fw-semibold text-truncate">${esc(a.user_name || '?')}</div>
        <div class="small text-secondary">${esc(a.type_name)} · ${new Date(a.time).toLocaleDateString('de-DE')} · ${a.count} Nachr.</div>
      </div>
    </button>`).join('') : '<p class="text-secondary small mb-0 px-1">Noch nichts im Archiv.</p>');
}

async function setView(v) {
  view = v;
  $('#ticketsView').classList.toggle('d-none', v === 'panel');
  $('#panelView').classList.toggle('d-none', v !== 'panel');
  if (v === 'panel') return;
  $('#listTitle').textContent = v === 'closed' ? 'Geschlossen' : 'Offen';
  select(null);
  if (v === 'closed') {
    $('#ticketList').innerHTML = '<p class="text-secondary small mb-0 px-1">Lädt …</p>';
    try { archive = await apiFetch('/api/tickets/archive'); } catch (err) { toastError(err.message); }
  }
  drawList();
}

async function openArchived(index) {
  const a = archive.find(x => x.index === index);
  select(null);
  current = a;
  $('#chatTitle').textContent = `${a.type_name} · ${a.user_name || '?'} (Archiv)`;
  $('#chatSub').textContent = (a.opened_at ? `geöffnet ${new Date(a.opened_at).toLocaleString('de-DE', { dateStyle: 'short', timeStyle: 'short' })} · ` : '')
    + `${HOW[a.how] || 'gelöscht'} ${new Date(a.time).toLocaleString('de-DE', { dateStyle: 'short', timeStyle: 'short' })}`
    + (a.closed_by ? ` · geschlossen von ${a.closed_by}` : '') + (a.close_reason ? ` (Grund: ${a.close_reason})` : '');
  drawList();
  try { drawMessages((await apiFetch(`/api/tickets/archive/${index}`)).messages.map((m, i) => ({ id: i, ...m }))); }
  catch (err) { toastError(err.message); }
}

async function loadTickets() {
  try {
    tickets = await apiFetch('/api/tickets');
    if (view === 'panel') return;
    if (current && !tickets.some(t => t.channel_id === current.channel_id)) select(null); // inzwischen gelöscht
    drawList();
  } catch (err) { toastError(err.message); }
}

function drawMessages(msgs) {
  const ids = msgs.map(m => m.id).join();
  if (ids === lastIds) return;
  lastIds = ids;
  const box = $('#messages');
  const atBottom = box.scrollHeight - box.scrollTop - box.clientHeight < 60;
  box.innerHTML = msgs.map(m => `
    <div class="d-flex gap-2 mb-3">
      <img src="${esc(m.avatar || 'img/MedicOnFire_Logo.png')}" alt="" width="34" height="34" class="rounded-circle flex-none">
      <div class="min-w-0">
        <div><strong class="text-white">${esc(m.author)}</strong> ${m.bot ? '<span class="dc-bot">BOT</span>' : ''}
          <small class="text-secondary">${new Date(m.time).toLocaleString('de-DE', { dateStyle: 'short', timeStyle: 'short' })}</small></div>
        ${m.content ? `<div style="white-space:pre-wrap;word-break:break-word">${fmt(m.content)}</div>` : ''}
        ${m.embed_title || m.embed_text ? `<div class="embed mt-1">${m.embed_title ? `<h6>${esc(m.embed_title)}</h6>` : ''}<div style="white-space:pre-wrap;word-break:break-word">${fmt(m.embed_text)}</div></div>` : ''}
        ${(m.attachments || []).map(a => `<div><a href="${esc(a.url)}" target="_blank" rel="noopener"><i class="ti ti-paperclip" aria-hidden="true"></i> ${esc(a.name)}</a></div>`).join('')}
      </div>
    </div>`).join('') || '<p class="text-secondary small">Noch keine Nachrichten.</p>';
  if (atBottom || !box.dataset.loaded) box.scrollTop = box.scrollHeight; // nicht wegspringen, wenn man hochgescrollt hat
  box.dataset.loaded = '1';
}

async function loadMessages() {
  if (!current || current.index !== undefined) return;  // Archiv: kein Live-Verlauf
  try {
    drawMessages(await apiFetch(`/api/tickets/${current.channel_id}/messages`));
  } catch (err) {
    if (/nicht gefunden/.test(err.message)) { toast('Das Ticket wurde geschlossen'); loadTickets(); }
    else toastError(err.message);
  }
}

function select(t) {
  current = t;
  lastIds = '';
  $('#messages').innerHTML = t ? '<p class="text-secondary small">Lädt …</p>' : '';
  delete $('#messages').dataset.loaded;
  $('#chatTitle').textContent = t ? `${t.type_name} · ${t.user_name}` : 'Kein Ticket ausgewählt';
  $('#chatSub').textContent = t ? `geöffnet ${ago(t.opened_at)}${pending(t)}${t.close_reason ? ` (Grund: ${t.close_reason})` : ''}` : 'Links ein Ticket anklicken.';
  $('#closeForm').classList.add('d-none');
  $('#closeTicket').classList.toggle('d-none', !t || !!t.close_at);
  $('#deleteTicket').classList.toggle('d-none', !t);
  $('#replyForm').classList.toggle('d-none', !t);
  drawList();
  if (t) { loadMessages(); $('#replyText').focus(); }
}

$('#ticketList').addEventListener('click', e => {
  const b = e.target.closest('[data-id]');
  if (b) select(tickets.find(t => t.channel_id === b.dataset.id));
  const a = e.target.closest('[data-index]');
  if (a) openArchived(Number(a.dataset.index));
});
// Ansicht kommt aus der Navbar (tickets.html#offen | #geschlossen | #panel)
const VIEWS = { offen: ['open', 'Offene Tickets'], geschlossen: ['closed', 'Geschlossene Tickets'], panel: ['panel', 'Ticket-Panel'] };
function viewFromHash() {
  const key = VIEWS[location.hash.slice(1)] ? location.hash.slice(1) : 'offen';
  $('#viewTitle').textContent = VIEWS[key][1];
  $$('.dropdown-item[href^="tickets.html#"]').forEach(a => a.classList.toggle('active', a.getAttribute('href') === `tickets.html#${key}`));
  setView(VIEWS[key][0]);
}
window.addEventListener('hashchange', viewFromHash);
$('#typeFilter').addEventListener('change', drawList);

$('#replyForm').addEventListener('submit', async e => {
  e.preventDefault();
  const text = $('#replyText').value.trim();
  if (!text || !current) return;
  $('#replyBtn').disabled = true;
  try {
    await apiFetch(`/api/tickets/${current.channel_id}/reply`, 'POST', { text });
    $('#replyText').value = '';
    delete $('#messages').dataset.loaded; // nach dem Senden nach unten springen
    await loadMessages();
  } catch (err) { toastError(err.message); }
  finally { $('#replyBtn').disabled = false; }
});

$('#replyText').addEventListener('keydown', e => {
  if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) $('#replyForm').requestSubmit();
});

$('#closeTicket').onclick = () => { $('#closeForm').classList.remove('d-none'); $('#closeReason').focus(); };
$('#closeCancel').onclick = () => $('#closeForm').classList.add('d-none');
$('#closeForm').addEventListener('submit', async e => {
  e.preventDefault();
  const reason = $('#closeReason').value.trim();
  if (!reason || !current) return;
  $('#closeBtn').disabled = true;
  try {
    await apiFetch(`/api/tickets/${current.channel_id}/close`, 'POST', { reason });
    toast('Geschlossen – der Kanal bleibt noch 24 Stunden offen');
    $('#closeReason').value = '';
    current.requested = 'close';
    $('#closeForm').classList.add('d-none');
    $('#closeTicket').classList.add('d-none');
    drawList();
  } catch (err) { toastError(err.message); }
  finally { $('#closeBtn').disabled = false; }
});

// ---------------------------------------------------------------- Ticket-Panel gestalten
let panelDefaults = {};
const LOGO = 'img/MedicOnFire_Logo.png';
const md = t => esc(t).replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>').replace(/\*(.+?)\*/g, '<em>$1</em>');

function panelData() {
  return { title: $('#p_title').value.trim(), description: $('#p_desc').value.trim(), color: $('#p_color').value,
           banner: $('#p_banner').checked, logo: $('#p_logo').checked };
}

function fillPanel(d) {
  $('#p_title').value = d.title; $('#p_desc').value = d.description; $('#p_color').value = d.color;
  $('#p_banner').checked = d.banner; $('#p_logo').checked = d.logo;
  drawPanel();
}

function drawPanel() {
  const d = panelData();
  $('#pv_panel').style.borderLeftColor = d.color;
  $('#pv_panel').innerHTML = `
    <div class="live-embed-head">
      <div class="min-w-0">
        <div class="pv-author"><img src="${LOGO}" alt="">MedicOnFire | Community Discord</div>
        ${d.title ? `<h6 class="mt-2">${esc(d.title)}</h6>` : ''}
        <div style="white-space:pre-wrap;word-break:break-word">${md(d.description)}</div>
      </div>
      ${d.logo ? `<img class="live-thumb" src="${LOGO}" alt="">` : ''}
    </div>
    ${d.banner ? '<img class="pv-banner" src="img/ticket-banner.png" alt="Banner: Erstelle ein Ticket und wir helfen dir">' : ''}`;
}

$('#panelForm').addEventListener('input', drawPanel);
$('#panelReset').onclick = () => fillPanel(panelDefaults);
$('#panelForm').addEventListener('submit', async e => {
  e.preventDefault();
  $('#panelSave').disabled = true;
  try {
    await apiFetch('/api/tickets/panel', 'PUT', panelData());
    toast('Gespeichert – der Bot passt das Panel gleich an');
  } catch (err) { toastError(err.message); }
  finally { $('#panelSave').disabled = false; }
});

apiFetch('/api/tickets/panel').then(d => { panelDefaults = d.defaults; fillPanel(d); }).catch(err => toastError(err.message));

$('#deleteTicket').onclick = async () => {
  if (!current || !confirm(`Ticket von ${current.user_name} sofort löschen? Der Kanal verschwindet in Discord, der Verlauf landet im Archiv.`)) return;
  try {
    await apiFetch(`/api/tickets/${current.channel_id}/delete`, 'POST');
    toast('Wird gelöscht – der Bot sichert vorher den Verlauf');
    current.requested = 'delete';
    select(null);
    drawList();
  } catch (err) { toastError(err.message); }
};

loadTickets().then(viewFromHash);
setInterval(() => { loadTickets(); loadMessages(); }, 10000); // neue Tickets und Antworten aus Discord
