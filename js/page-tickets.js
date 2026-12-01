/* Logik für tickets.html – offene Tickets lesen, beantworten, schließen */
let tickets = [];
let current = null;   // ausgewähltes Ticket
let lastIds = '';     // um unnötiges Neuzeichnen (und Springen) zu vermeiden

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
  const list = tickets.filter(t => !f || t.type === f);
  $('#ticketCount').textContent = tickets.length;
  $('#ticketList').innerHTML = list.length ? list.map(t => `
    <button type="button" class="member-item ${current?.channel_id === t.channel_id ? 'is-chosen' : ''}" data-id="${t.channel_id}">
      <div class="min-w-0 flex-grow-1">
        <div class="fw-semibold text-truncate">${esc(t.user_name)}</div>
        <div class="small text-secondary">${esc(t.type_name)} · ${ago(t.opened_at)}${pending(t)}</div>
      </div>
    </button>`).join('') : '<p class="text-secondary small mb-0 px-1">Keine offenen Tickets. 🎉</p>';
}

async function loadTickets() {
  try {
    tickets = await apiFetch('/api/tickets');
    if (current && !tickets.some(t => t.channel_id === current.channel_id)) select(null); // inzwischen geschlossen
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
      <img src="${esc(m.avatar)}" alt="" width="34" height="34" class="rounded-circle flex-none">
      <div class="min-w-0">
        <div><strong class="text-white">${esc(m.author)}</strong> ${m.bot ? '<span class="dc-bot">BOT</span>' : ''}
          <small class="text-secondary">${new Date(m.time).toLocaleString('de-DE', { dateStyle: 'short', timeStyle: 'short' })}</small></div>
        ${m.content ? `<div style="white-space:pre-wrap;word-break:break-word">${fmt(m.content)}</div>` : ''}
        ${m.embed_title || m.embed_text ? `<div class="embed mt-1">${m.embed_title ? `<h6>${esc(m.embed_title)}</h6>` : ''}<div style="white-space:pre-wrap;word-break:break-word">${fmt(m.embed_text)}</div></div>` : ''}
        ${m.attachments.map(a => `<div><a href="${esc(a.url)}" target="_blank" rel="noopener"><i class="ti ti-paperclip" aria-hidden="true"></i> ${esc(a.name)}</a></div>`).join('')}
      </div>
    </div>`).join('') || '<p class="text-secondary small">Noch keine Nachrichten.</p>';
  if (atBottom || !box.dataset.loaded) box.scrollTop = box.scrollHeight; // nicht wegspringen, wenn man hochgescrollt hat
  box.dataset.loaded = '1';
}

async function loadMessages() {
  if (!current) return;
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
  $('#closeTicket').classList.toggle('d-none', !t);
  $('#replyForm').classList.toggle('d-none', !t);
  drawList();
  if (t) { loadMessages(); $('#replyText').focus(); }
}

$('#ticketList').addEventListener('click', e => {
  const b = e.target.closest('[data-id]');
  if (b) select(tickets.find(t => t.channel_id === b.dataset.id));
});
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
    toast('Ticket geschlossen – der Kanal wird in Discord gelöscht');
    $('#closeReason').value = '';
    tickets = tickets.filter(t => t.channel_id !== current.channel_id);
    select(null);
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

loadTickets();
setInterval(() => { loadTickets(); loadMessages(); }, 10000); // neue Tickets und Antworten aus Discord
