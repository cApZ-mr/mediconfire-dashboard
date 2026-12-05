/* Logik für discord-gewinnspiel.html – der Bot erledigt Aufträge innerhalb von ~20 s (cogs/giveaways.py) */
const when = iso => new Date(iso).toLocaleString('de-DE', { weekday: 'short', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
const STATUS = {
  pending: ['wird erstellt …', 'text-bg-secondary'], running: ['läuft', 'text-bg-success'],
  ended: ['beendet', 'text-bg-dark border'], cancelled: ['abgebrochen', 'text-bg-danger'],
};

// datetime-local braucht lokale Zeit ohne Zeitzone: "2026-12-05T18:00"
const localValue = d => new Date(d - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
function setIn(minutes) { $('#g_end').value = localValue(new Date(Date.now() + minutes * 60000)); }
$$('[data-in]').forEach(b => { b.onclick = () => setIn(+b.dataset.in); });

async function load() {
  let list;
  try { list = await apiFetch('/api/giveaways'); } catch (err) { return toastError(err.message); }
  $('#gwList').innerHTML = list.length ? list.map(g => {
    const [label, cls] = STATUS[g.status];
    const winners = g.winners.length ? g.winners.map(w => esc(w.name)).join(', ') : (g.status === 'ended' ? 'niemand' : '');
    const btns = g.busy ? '<span class="small text-secondary">wird bearbeitet …</span>'
      : g.status === 'running' ? `<button class="btn btn-outline-light btn-sm" data-act="end" data-id="${g.id}">Jetzt auslosen</button>
                                  <button class="btn btn-outline-light btn-sm" data-act="cancel" data-id="${g.id}">Abbrechen</button>`
      : g.status === 'ended' ? `<button class="btn btn-outline-light btn-sm" data-act="reroll" data-id="${g.id}">Neu auslosen</button>` : '';
    return `
    <div class="list-row align-items-start">
      <i class="ti ti-gift fs-4 mt-1" aria-hidden="true"></i>
      <div class="flex-grow-1 min-w-0">
        <div class="fw-semibold text-white">${esc(g.prize)} <span class="badge ${cls} ms-1">${label}</span></div>
        <div class="small text-secondary">${g.status === 'running' || g.status === 'pending' ? 'endet' : 'endete'} ${when(g.ends_at)} · ${g.winner_count} Gewinner · ${g.entrants} Teilnehmer${g.exclude_staff ? ' · ohne Team' : ''} · von ${esc(g.created_by)}
          ${g.link ? ` · <a href="${esc(g.link)}" target="_blank" rel="noopener">in Discord</a>` : ''}</div>
        ${winners ? `<div class="small mt-1">🏆 ${winners}</div>` : ''}
      </div>
      <div class="d-flex flex-wrap gap-1 justify-content-end" data-write>${btns}</div>
    </div>`;
  }).join('') : '<p class="text-secondary small mb-0">Noch kein Gewinnspiel – leg links das erste an.</p>';
}

const CONFIRM = { end: 'Jetzt sofort auslosen?', cancel: 'Gewinnspiel abbrechen? Es wird niemand ausgelost.', reroll: 'Neue Gewinner auslosen? Die bisherigen gewinnen dann nicht mehr.' };
$('#gwList').addEventListener('click', async e => {
  const b = e.target.closest('[data-act]');
  if (!b || !confirm(CONFIRM[b.dataset.act])) return;
  try {
    await apiFetch(`/api/giveaways/${b.dataset.id}/${b.dataset.act}`, 'POST');
    toast('Auftrag an den Bot geschickt – dauert bis zu 20 Sekunden');
    load();
  } catch (err) { toastError(err.message); }
});

$('#gwForm').addEventListener('submit', async e => {
  e.preventDefault();
  $('#g_send').disabled = true;
  try {
    await apiFetch('/api/giveaways', 'POST', {
      channel_id: $('#g_channel').value, prize: $('#g_prize').value.trim(), description: $('#g_desc').value,
      winner_count: +$('#g_winners').value, ends_at: new Date($('#g_end').value).toISOString(),
      exclude_staff: $('#g_staff').checked,
    });
    toast('Gewinnspiel wird in Discord gepostet (bis zu 20 Sekunden)');
    $('#g_prize').value = $('#g_desc').value = '';
    load();
  } catch (err) { toastError(err.message); }
  finally { $('#g_send').disabled = false; }
});

setIn(1440);
fillChannels($('#g_channel')).catch(err => toastError(err.message));
load();
setInterval(load, 10000);
