/* Übersicht: Zahlen, nächster Stream mit Countdown, letzte Aktivität */
const WEEKDAYS = ['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So'];

// Nächster Stream aus dem gespeicherten Streamplan: { label, title, at: Date | null (spontan) }
function nextStream(form) {
  if (!form) return null;
  const now = new Date();
  const today = (now.getDay() + 6) % 7; // 0 = Montag
  const hhmm = now.toTimeString().slice(0, 5);
  // ältere Formate (ein Eintrag pro Tag) umrechnen
  const entries = Array.isArray(form.entries)
    ? form.entries
    : [0, 1, 2, 3, 4, 5, 6].flatMap(d => {
        const mode = form[`mode${d}`] || (form[`on${d}`] ? 'plan' : 'off');
        return mode === 'off' ? [] : [{ day: d, time: mode === 'plan' ? form[`time${d}`] || '' : '', title: form[`title${d}`] || '' }];
      });
  for (let k = 0; k < 8; k++) {
    const d = (today + k) % 7;
    const todays = entries
      .filter(e => +e.day === d && (k > 0 || !e.time || e.time >= hhmm))
      .sort((a, b) => (a.time || '99').localeCompare(b.time || '99'));
    if (!todays.length) continue;
    const e = todays[0], day = k === 0 ? 'Heute' : k === 1 ? 'Morgen' : WEEKDAYS[d];
    let at = null;
    if (e.time) {
      at = new Date(now);
      at.setDate(at.getDate() + k);
      at.setHours(+e.time.slice(0, 2), +e.time.slice(3, 5), 0, 0);
    }
    return { label: e.time ? `${day}, ${e.time}` : `${day}, spontan`, title: (e.title || '').trim(), at };
  }
  return null;
}

function countdown(at) {
  const min = Math.max(0, Math.round((at - Date.now()) / 60000));
  if (min < 1) return 'jetzt';
  if (min < 60) return `in ${min} Min.`;
  const h = Math.floor(min / 60);
  if (h < 24) return `in ${h} Std. ${min % 60} Min.`;
  const d = Math.round(h / 24);
  return `in ${d} ${d === 1 ? 'Tag' : 'Tagen'}`;
}

const ago = iso => {
  const m = Math.max(0, Math.floor((Date.now() - new Date(iso)) / 60000));
  if (m < 1) return 'gerade eben';
  if (m < 60) return `vor ${m} Min.`;
  const h = Math.floor(m / 60);
  return h < 24 ? `vor ${h} Std.` : `vor ${Math.floor(h / 24)} T.`;
};

const setText = (id, text) => { const el = document.getElementById(id); if (el) el.textContent = text; };

let next = null;
function drawNext() {
  if (!next) {
    setText('nextTitle', 'Kein Stream geplant');
    setText('nextWhen', '');
    setText('nextCountdown', '');
    return;
  }
  setText('nextTitle', next.title || 'Stream');
  setText('nextWhen', next.label);
  setText('nextCountdown', next.at ? countdown(next.at) : 'Zeit noch offen');
}

async function loadOverview() {
  const o = await apiFetch('/api/overview');
  const ann = o.announcement || {};
  next = nextStream(o.streamplan && o.streamplan.form);

  setText('botState', o.bot_online ? 'Bot online' : 'Bot offline');
  $('#botDot')?.classList.toggle('online', o.bot_online);
  $('#botDot')?.classList.toggle('offline', !o.bot_online);
  $('#botPill')?.classList.toggle('is-online', o.bot_online);
  $('#botPill')?.classList.toggle('is-offline', !o.bot_online);

  setText('statStream', next ? next.label : 'Kein Plan');
  const count = (id, n) => { const el = document.getElementById(id); if (el) countTo(el, n); };
  count('statGuilds', o.guilds);
  count('statTodos', o.open_todos);
  count('statJoin', o.join_roles);

  setText('tagStream', next ? next.label : '');
  setText('tagAnn', !ann.channel_id ? '' : ann.auto ? 'Automatisch' : 'Aus');
  setText('tagWardogs', o.wardogs && o.wardogs.code ? (o.wardogs.expired ? 'abgelaufen' : o.wardogs.code) : '');
  setText('tagJoin', `${o.join_roles} aktiv`);
  setText('tagTodos', `${o.open_todos} offen`);
  setText('nextAnn', ann.channel_id && !ann.auto ? 'Live-Ping ist aus' : 'Live-Ping kommt automatisch');
  drawNext();
}

async function loadActivity() {
  const list = (await apiFetch('/api/history')).slice(0, 6);
  $('#activity').innerHTML = list.length ? list.map(h => `
    <div class="list-row py-2">
      <span class="tag flex-none">${esc(h.user)}</span>
      <span class="flex-grow-1 min-w-0 text-truncate" title="${esc(h.text)}">${esc(h.text)}</span>
      <small class="text-secondary flex-none">${ago(h.time)}</small>
    </div>`).join('') : '<p class="text-secondary small mb-0">Noch nichts passiert.</p>';
}

loadOverview().catch(e => toastError(e.message));
loadActivity().catch(() => { $('#activity').innerHTML = '<p class="text-secondary small mb-0">Verlauf nicht verfügbar.</p>'; });
setInterval(drawNext, 30000); // Countdown aktuell halten
