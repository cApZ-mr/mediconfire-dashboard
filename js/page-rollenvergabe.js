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

/* ---------- Eine Rolle an mehrere ---------- */
let batch = []; // ausgewählte Mitglieder

function drawBatch() {
  $('#b_chosen').innerHTML = batch.map((m, i) => `
    <div class="member-item is-chosen mb-1">${memberHtml(m)}<button type="button" class="btn btn-outline-light btn-sm ms-auto" data-remove="${i}" aria-label="${esc(m.display)} entfernen"><i class="ti ti-x" aria-hidden="true"></i></button></div>`).join('')
    + (batch.length ? `<div class="small text-secondary">${batch.length} Mitglied${batch.length > 1 ? 'er' : ''} ausgewählt</div>` : '');
  const off = !batch.length || !$('#b_role').value;
  $('#b_add').disabled = $('#b_remove').disabled = off;
}

$('#b_chosen').addEventListener('click', e => {
  const b = e.target.closest('[data-remove]');
  if (b) { batch.splice(+b.dataset.remove, 1); drawBatch(); }
});
$('#b_role').addEventListener('change', drawBatch);

async function runBatch(add) {
  const role = roles.find(r => r.id === $('#b_role').value);
  if (!role || !confirm(`@${role.name} ${batch.length} Mitglied(ern) ${add ? 'geben' : 'nehmen'}?`)) return;
  $('#b_add').disabled = $('#b_remove').disabled = true;
  const failed = [];
  for (const m of batch) { // nacheinander, damit Discord nicht bremst
    try {
      await apiFetch(`/api/members/${m.id}/roles`, 'POST', { role_id: role.id, add, name: m.display });
      m.roles = add ? [...new Set([...m.roles, role.id])] : m.roles.filter(x => x !== role.id);
      if (member && member.id === m.id) { member.roles = m.roles; drawRoles(); }
    } catch (err) { failed.push(m); toastError(`${m.display}: ${err.message}`); }
  }
  const ok = batch.length - failed.length;
  if (ok) toast(`@${role.name} bei ${ok} Mitglied${ok > 1 ? 'ern' : ''} ${add ? 'gegeben' : 'genommen'}`);
  batch = failed; // Fehlgeschlagene bleiben stehen, zum erneuten Versuch
  drawBatch();
}
$('#b_add').onclick = () => runBatch(true);
$('#b_remove').onclick = () => runBatch(false);

setupPicker(choose);
setupPicker(m => { if (m && !batch.some(x => x.id === m.id)) { batch.push(m); drawBatch(); } }, () => '', 'b');
apiFetch('/api/roles').then(r => {
  roles = r;
  $('#b_role').innerHTML = '<option value="">Rolle wählen</option>'
    + r.filter(x => !x.locked).map(x => `<option value="${x.id}">@${esc(x.name)}</option>`).join('');
}).catch(err => toastError(err.message));
