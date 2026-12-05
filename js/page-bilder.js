/* Logik für bilder-archiv.html – Dateien liegen auf dem Server (data/images), Links sind öffentlich */
const CATS = { logo: 'Logo', banner: 'Banner', emoji: 'Emoji/Icon', sonstiges: 'Sonstiges' };
let images = [], cat = '';
const fileUrl = img => `${location.origin}/api/images/file/${img.file}`;
const kb = n => n > 1048576 ? (n / 1048576).toFixed(1) + ' MB' : Math.round(n / 1024) + ' KB';

function draw() {
  const q = $('#imgSearch').value.trim().toLowerCase();
  const list = images.filter(i => (!cat || i.category === cat) && i.name.toLowerCase().includes(q));
  $('#grid').innerHTML = list.length ? list.map(i => `
    <div class="col-6 col-md-4">
      <div class="img-card" data-id="${i.id}">
        <a class="img-thumb" href="${esc(fileUrl(i))}" target="_blank" rel="noopener"><img src="/api/images/file/${esc(i.file)}" alt="${esc(i.name)}" loading="lazy"></a>
        <div class="p-2">
          <div class="fw-semibold text-truncate" title="${esc(i.name)}">${esc(i.name)}</div>
          <div class="small text-secondary text-truncate">${CATS[i.category]} · ${kb(i.size)} · ${esc(i.uploaded_by)}</div>
          <div class="img-actions mt-2">
            <button class="btn btn-outline-light btn-sm" data-copy title="Link kopieren" aria-label="Link kopieren"><i class="ti ti-link" aria-hidden="true"></i></button>
            <a class="btn btn-outline-light btn-sm" href="/api/images/file/${esc(i.file)}" download="${esc(i.name)}.${i.file.split('.').pop()}" title="Herunterladen" aria-label="Herunterladen"><i class="ti ti-download" aria-hidden="true"></i></a>
            <span class="img-actions" data-write>
              <button class="btn btn-outline-light btn-sm" data-edit title="Umbenennen / Kategorie" aria-label="Bearbeiten"><i class="ti ti-pencil" aria-hidden="true"></i></button>
              <button class="btn btn-outline-light btn-sm" data-del title="Löschen" aria-label="Löschen"><i class="ti ti-trash" aria-hidden="true"></i></button>
            </span>
          </div>
        </div>
      </div>
    </div>`).join('') : `<p class="text-secondary small mb-0">${images.length ? 'Nichts gefunden.' : 'Noch keine Bilder – lade links das erste hoch.'}</p>`;
}

async function load() {
  try { images = await apiFetch('/api/images'); draw(); } catch (err) { toastError(err.message); }
}

$('#catFilter').addEventListener('click', e => {
  const b = e.target.closest('[data-cat]');
  if (!b) return;
  cat = b.dataset.cat;
  $$('#catFilter .btn').forEach(x => x.classList.toggle('active', x === b));
  draw();
});
$('#imgSearch').addEventListener('input', draw);

$('#grid').addEventListener('click', async e => {
  const card = e.target.closest('[data-id]');
  if (!card) return;
  const img = images.find(i => i.id === card.dataset.id);
  try {
    if (e.target.closest('[data-copy]')) {
      await navigator.clipboard.writeText(fileUrl(img));
      toast('Link kopiert');
    } else if (e.target.closest('[data-edit]')) {
      const name = prompt('Name:', img.name);
      if (name === null || !name.trim()) return;
      const pick = prompt('Kategorie (logo, banner, emoji, sonstiges):', img.category);
      if (pick === null) return;
      if (!CATS[pick.trim().toLowerCase()]) return toastError('Unbekannte Kategorie');
      await apiFetch(`/api/images/${img.id}`, 'PUT', { name: name.trim(), category: pick.trim().toLowerCase() });
      toast('Gespeichert');
      load();
    } else if (e.target.closest('[data-del]')) {
      if (!confirm(`„${img.name}“ endgültig löschen? Links darauf (z. B. in Discord) funktionieren dann nicht mehr.`)) return;
      await apiFetch(`/api/images/${img.id}`, 'DELETE');
      toast('Gelöscht');
      load();
    }
  } catch (err) { toastError(err.message); }
});

async function upload(files) {
  const status = $('#upStatus');
  let ok = 0;
  for (const [n, f] of [...files].entries()) {
    status.textContent = `Lade hoch … ${n + 1}/${files.length}`;
    if (f.size > 4 * 1024 * 1024) { toastError(`${f.name}: größer als 4 MB`); continue; }
    try {
      const name = f.name.replace(/\.[^.]+$/, '').slice(0, 80) || 'Bild';
      await apiFetch(`/api/images?name=${encodeURIComponent(name)}&category=${$('#up_cat').value}`, 'POST', f);
      ok++;
    } catch (err) { toastError(`${f.name}: ${err.message}`); }
  }
  status.textContent = '';
  if (ok) toast(`${ok} Bild${ok > 1 ? 'er' : ''} hochgeladen`);
  $('#up_file').value = '';
  load();
}

$('#up_file').addEventListener('change', e => upload(e.target.files));
const drop = $('#drop');
['dragenter', 'dragover'].forEach(t => drop.addEventListener(t, e => { e.preventDefault(); drop.classList.add('over'); }));
['dragleave', 'drop'].forEach(t => drop.addEventListener(t, e => { e.preventDefault(); drop.classList.remove('over'); }));
drop.addEventListener('drop', e => upload(e.dataTransfer.files));

load();
