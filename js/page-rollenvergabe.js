/* Logik für rollenvergabe.html – Schalter = Rolle sofort geben/nehmen */
let member = null;   // ausgewähltes Mitglied (mit .roles = IDs)
let roles = [];      // alle vergebbaren Server-Rollen

function drawRoles() {
  const q = $('#roleFilter').value.trim().toLowerCase();
  const list = roles.filter(r => r.name.toLowerCase().includes(q));
  $('#roleList').innerHTML = list.length ? list.map(r => {
    const has = member.roles.includes(r.id);
    return `
    <label class="list-row" ${r.locked ? 'title="Hat Mod-/Admin-Rechte – nur in Discord vergeben"' : ''}>
      <span class="dot" style="background:${r.color}"></span>
      <span class="flex-grow-1 fw-semibold">@${esc(r.name)}</span>
      ${r.locked ? '<i class="ti ti-lock text-secondary" aria-label="gesperrt"></i>' : ''}
      <span class="form-check form-switch mb-0"><input class="form-check-input" type="checkbox" data-role="${r.id}" ${has ? 'checked' : ''} ${r.locked ? 'disabled' : ''} aria-label="@${esc(r.name)}"></span>
    </label>`;
  }).join('') : '<p class="text-secondary small mb-0">Keine Rolle gefunden.</p>';
}

function choose(m) {
  member = m;
  $('#m_chosen').innerHTML = m
    ? `<div class="member-item is-chosen">${memberHtml(m)}<button type="button" class="btn btn-outline-light btn-sm ms-auto" data-clear aria-label="Auswahl entfernen"><i class="ti ti-x" aria-hidden="true"></i></button></div>`
    : '';
  $('#m_search').closest('.picker').classList.toggle('d-none', !!m);
  $('#roleBox').classList.toggle('d-none', !m);
  if (m) { $('#roleFilter').value = ''; drawRoles(); }
}

$('#roleFilter').addEventListener('input', drawRoles);

$('#roleList').addEventListener('change', async e => {
  const box = e.target.closest('[data-role]');
  if (!box) return;
  const id = box.dataset.role, add = box.checked;
  box.disabled = true;
  try {
    const res = await apiFetch(`/api/members/${member.id}/roles`, 'POST', { role_id: id, add, name: member.display });
    member.roles = add ? [...member.roles, id] : member.roles.filter(x => x !== id);
    toast(`@${res.role} ${add ? 'gegeben' : 'genommen'}`);
  } catch (err) {
    box.checked = !add; // Discord hat abgelehnt → Schalter zurück
    toastError(err.message);
  } finally { box.disabled = false; }
});

setupPicker(choose);
apiFetch('/api/roles').then(r => { roles = r; }).catch(err => toastError(err.message));
