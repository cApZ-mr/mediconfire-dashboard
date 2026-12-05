/* Logik für twitch-gewinnspiel.html – der Bot liest den Twitch-Chat und erledigt Aufträge alle ~3 s */
const time = iso => new Date(iso).toLocaleString('de-DE', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
const rules = g => [g.exclude_mods && 'ohne Mods', g.sub_only && 'nur Abos'].filter(Boolean).join(' · ');
const names = list => list.map(e => `<span class="badge text-bg-dark border me-1 mb-1">${esc(e.name)}</span>`).join('');
let channelsFilled = false;

function drawLive(g, busy) {
  if (!g) return '<p class="text-secondary small mb-0">Gerade läuft kein Twitch-Gewinnspiel. Starte links eins.</p>';
  const head = `<div class="fs-5 fw-bold text-white">${esc(g.prize)}</div>
    <div class="small text-secondary mb-3">twitch.tv/${esc(g.channel)} · ${g.winner_count} Gewinner${rules(g) ? ' · ' + rules(g) : ''} · gestartet ${time(g.started_at)} von ${esc(g.by)}</div>`;
  const wait = busy ? '<span class="small text-secondary">wird bearbeitet …</span>' : '';
  if (g.status === 'running') {
    return head + `
      <div class="alert alert-dark py-2 mb-3"><i class="ti ti-message" aria-hidden="true"></i> Zuschauer schreiben <code class="fs-6">${esc(g.keyword)}</code> in den Chat</div>
      <div class="d-flex align-items-baseline gap-2 mb-2"><span class="next-countdown">${g.entrants.length}</span><span class="text-secondary">Teilnehmer</span></div>
      <div class="mb-3" style="max-height:220px;overflow:auto">${names(g.entrants) || '<span class="small text-secondary">Noch niemand – warte auf den Chat …</span>'}</div>
      <div class="d-flex gap-2" data-write>${wait || `
        <button class="btn btn-primary" data-act="draw"><i class="ti ti-trophy" aria-hidden="true"></i> Jetzt auslosen</button>
        <button class="btn btn-outline-light" data-act="cancel">Abbrechen</button>`}</div>`;
  }
  if (g.status === 'ended') {
    return head + `
      <div class="mb-2 text-secondary small">${g.entrants.length} Teilnehmer · ausgelost ${time(g.ended_at)}</div>
      <div class="winner-box mb-3">${g.winners.length ? g.winners.map(w => `<div>🏆 <span class="fs-3 fw-bold text-white">${esc(w.name)}</span></div>`).join('')
        : '<span class="text-secondary">Keine (weiteren) Teilnehmer zum Auslosen.</span>'}</div>
      <div class="d-flex gap-2" data-write>${wait || '<button class="btn btn-outline-light" data-act="reroll"><i class="ti ti-refresh" aria-hidden="true"></i> Neu auslosen</button>'}</div>`;
  }
  return head + '<span class="badge text-bg-danger">abgebrochen</span>';
}

async function load() {
  let d;
  try { d = await apiFetch('/api/twitch-giveaway'); } catch (err) { return toastError(err.message); }
  if (!channelsFilled) {
    $('#t_channel').innerHTML = d.channels.map(c => `<option value="${esc(c)}">${esc(c)}</option>`).join('');
    channelsFilled = true;
  }
  const g = d.current;
  $('#live').innerHTML = drawLive(g, d.busy);
  const running = g && g.status === 'running';
  $('#t_start').disabled = running || d.busy;
  $('#t_blocked').textContent = running ? 'Es läuft schon eins – erst auslosen oder abbrechen.' : '';
  $('#history').innerHTML = d.history.length ? d.history.map(h => `
    <div class="list-row py-2">
      <i class="ti ti-brand-twitch text-secondary" aria-hidden="true"></i>
      <div class="flex-grow-1 min-w-0">
        <div class="fw-semibold">${esc(h.prize)} <small class="text-secondary">· ${time(h.started_at)} · ${h.entrants.length} Teilnehmer</small></div>
        <div class="small">${h.status === 'cancelled' ? '<span class="text-secondary">abgebrochen</span>' : '🏆 ' + (h.winners.map(w => esc(w.name)).join(', ') || 'niemand')}</div>
      </div>
    </div>`).join('') : '<p class="text-secondary small mb-0">Noch keine.</p>';
}

const CONFIRM = { draw: 'Jetzt auslosen? Danach kann niemand mehr mitmachen.', cancel: 'Gewinnspiel abbrechen?', reroll: 'Neu auslosen? Die bisherigen Gewinner können nicht nochmal gewinnen.' };
$('#live').addEventListener('click', async e => {
  const b = e.target.closest('[data-act]');
  if (!b || !confirm(CONFIRM[b.dataset.act])) return;
  try { await apiFetch(`/api/twitch-giveaway/${b.dataset.act}`, 'POST'); load(); } catch (err) { toastError(err.message); }
});

$('#tgForm').addEventListener('submit', async e => {
  e.preventDefault();
  try {
    await apiFetch('/api/twitch-giveaway/start', 'POST', {
      channel: $('#t_channel').value, keyword: $('#t_keyword').value.trim(), prize: $('#t_prize').value.trim(),
      winner_count: +$('#t_winners').value, exclude_mods: $('#t_mods').checked, sub_only: $('#t_subs').checked,
    });
    toast('Gestartet – der Bot liest ab jetzt den Chat mit');
    $('#t_prize').value = '';
    load();
  } catch (err) { toastError(err.message); }
});

load();
setInterval(load, 3000);
