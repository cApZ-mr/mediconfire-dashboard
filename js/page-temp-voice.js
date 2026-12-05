/* Logik für temp-voice.html – der Bot liest die Einstellungen bei jedem Beitritt (cogs/tempvoice.py) */
const preview = () => { $('#tv_preview').textContent = ($('#tv_name').value || '').replaceAll('{user}', 'Nicki'); };
$('#tv_name').addEventListener('input', preview);

// fillForm=false: nur die Liste der aktiven Kanäle auffrischen, nichts Getipptes überschreiben
async function load(fillForm) {
  try {
    const d = await apiFetch('/api/temp-voice');
    if (fillForm) {
      $('#tv_enabled').checked = d.enabled;
      $('#tv_hub').innerHTML = '<option value="">Sprachkanal wählen</option>'
        + d.voice_channels.map(c => `<option value="${c.id}">🔊 ${esc(c.name)}</option>`).join('');
      $('#tv_hub').value = d.hub_id;
      $('#tv_name').value = d.name;
      $('#tv_limit').value = d.limit;
      preview();
    }
    $('#tv_active').innerHTML = d.active.length
      ? d.active.map(c => `<div class="list-row"><i class="ti ti-volume" aria-hidden="true"></i><span class="flex-grow-1 fw-semibold">${esc(c.name)}</span></div>`).join('')
      : '<p class="text-secondary small mb-0">Gerade ist kein Temp-Kanal offen.</p>';
  } catch (err) { if (fillForm) toastError(err.message); }
}

$('#tvForm').addEventListener('submit', async e => {
  e.preventDefault();
  try {
    await apiFetch('/api/temp-voice', 'PUT', {
      enabled: $('#tv_enabled').checked, hub_id: $('#tv_hub').value,
      name: $('#tv_name').value.trim(), limit: +$('#tv_limit').value || 0,
    });
    toast('Temp Voice gespeichert – gilt ab dem nächsten Beitritt');
  } catch (err) { toastError(err.message); }
});

load(true);
setInterval(() => load(false), 30000);
