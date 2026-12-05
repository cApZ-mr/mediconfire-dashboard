const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];

/* =========================================================
   NAVIGATION
   ========================================================= */

// Einträge: [Link, Name, Icon, nötiges Recht (optional)] – ein Menü erscheint, sobald ein Eintrag sichtbar ist
const NAV = [
    { href: 'index.html', label: 'Übersicht', icon: 'layout-dashboard' },
    { label: 'Stream', icon: 'broadcast', items: [
        ['streamplan.html', 'Streamplan', 'calendar-week'],
        ['ankuendigung.html', 'Ankündigung', 'speakerphone'],
        ['twitch-gewinnspiel.html', 'Twitch-Gewinnspiel', 'brand-twitch'],
    ]},
    { label: 'Community', icon: 'users', items: [
        ['rollenvergabe.html', 'Rollenvergabe', 'user-check'],
        ['join-roles.html', 'Join Roles', 'user-plus'],
        ['select-roles.html', 'Select Roles', 'hand-click'],
        ['temp-voice.html', 'Temp Voice', 'microphone'],
        ['discord-gewinnspiel.html', 'Discord-Gewinnspiel', 'gift'],
    ]},
    { label: 'Nachrichten', icon: 'message', items: [
        ['embeded-sonstige.html', 'Eigenes Embed', 'layout-cards'],
        ['embeded-wardogs.html', 'Wardogs Code', 'key'],
    ]},
    { label: 'Support', icon: 'lifebuoy', items: [
        ['tickets.html#offen', 'Offene Tickets', 'mail-opened', 'tickets'],
        ['tickets.html#geschlossen', 'Geschlossene Tickets', 'lock', 'tickets'],
        ['tickets.html#panel', 'Ticket-Panel', 'palette', 'tickets'],
        ['todos.html', 'Todos', 'checklist'],
    ]},
    { label: 'Admin', icon: 'shield', danger: true, items: [
        ['admin-timeout.html', 'Timeout', 'clock-pause', 'moderation'],
        ['admin-kick.html', 'Kick', 'door-exit', 'moderation'],
        ['admin-ban.html', 'Ban', 'ban', 'moderation'],
        ['admin-delete.html', 'Delete', 'trash', 'moderation'],
        ['verlauf.html', 'Verlauf', 'history'],
        ['bilder-archiv.html', 'Logo/Bilder-Archiv', 'photo'],
    ]},
];

// Lesbare Namen der Rechte (wie im Backend, web/server.py PERMS)
const PERM_NAMES = {
    stream: 'Streamplan & Ankündigung', messages: 'Nachrichten (Wardogs, Embeds)', roles: 'Rollen (Join, Select, Vergabe)', voice: 'Temp Voice', giveaways: 'Gewinnspiele', images: 'Logo/Bilder-Archiv',
    todos: 'Todos', tickets: 'Tickets', moderation: 'Moderation', users: 'Benutzer verwalten',
};

// Fehlt das Recht der Seite (body data-need): alles in [data-write] sperren, Aktions-Buttons ausblenden
function applyReadOnly(perms) {
    const need = document.body.dataset.need;
    if (!need || perms.includes(need)) return;
    document.body.classList.add('read-only');
    $('main').insertAdjacentHTML('afterbegin', `
      <div class="readonly-banner"><i class="ti ti-eye" aria-hidden="true"></i>
        <span>Nur ansehen – zum Ändern fehlt dir die Berechtigung „${esc(PERM_NAMES[need] || need)}“.</span></div>`);
    const lock = () => $$('[data-write]').forEach(w => {
        [w, ...$$('input, select, textarea, button', w)].forEach(el => {
            if ('disabled' in el && !el.disabled) el.disabled = true;
        });
    });
    lock();
    new MutationObserver(lock).observe($('main'), { childList: true, subtree: true }); // auch später nachgeladene Zeilen
}

/* ---------- Mitglied suchen (Admin-Seiten, Rollenvergabe) ---------- */
const memberHtml = (m, sub = '') => `
  <img src="${esc(m.avatar)}" alt="" width="36" height="36" class="rounded-circle flex-none">
  <div class="min-w-0">
    <div class="fw-semibold text-truncate">${esc(m.display)} ${m.bot ? '<span class="dc-bot">BOT</span>' : ''}</div>
    <div class="small text-secondary text-truncate">@${esc(m.username)}${sub}</div>
  </div>`;

/* ---------- Mitglied suchen ---------- */
// Suchfeld #<p>_search → Treffer in #<p>_results, Klick ruft onChoose(m); sub(m) = Zusatz unter dem Namen
function setupPicker(onChoose, sub = () => '', p = 'm') {
  const input = $(`#${p}_search`), box = $(`#${p}_results`), chosen = $(`#${p}_chosen`);
  if (!input) return;
  let timer, last = '';

  input.addEventListener('input', () => {
    clearTimeout(timer);
    const q = input.value.trim();
    if (!q) { box.innerHTML = ''; return; }
    timer = setTimeout(async () => {
      last = q;
      try {
        const res = await apiFetch('/api/members?q=' + encodeURIComponent(q));
        if (q !== last) return; // langsame alte Antwort ignorieren
        box.innerHTML = res.length
          ? res.map((m, i) => `<button type="button" class="member-item" data-i="${i}">${memberHtml(m, sub(m))}</button>`).join('')
          : '<div class="small text-secondary p-2">Niemand gefunden.</div>';
        box._results = res;
      } catch (err) { toastError(err.message); }
    }, 250);
  });

  box.addEventListener('click', e => {
    const b = e.target.closest('[data-i]');
    if (!b) return;
    onChoose(box._results[+b.dataset.i]);
    box.innerHTML = '';
    input.value = '';
  });

  chosen.addEventListener('click', e => { if (e.target.closest('[data-clear]')) onChoose(null); });
}

const icon = name => `<i class="ti ti-${name}" aria-hidden="true"></i>`;

// NAV ohne Einträge, für die das Recht fehlt (Menüs ohne sichtbaren Eintrag fallen weg)
function navFor(user) {
    const can = perm => !perm || (user.perms || []).includes(perm);
    return NAV.map(e => e.items ? { ...e, items: e.items.filter(it => can(it[3])) } : e)
        .filter(e => e.items ? e.items.length : can(e.perm));
}

// Alle sichtbaren Seiten flach: [{ href, label, icon, group, danger }]
const navItems = user => navFor(user).flatMap(e => e.items
    ? e.items.map(([href, label, icon]) => ({ href, label, icon, group: e.label, groupIcon: e.icon, danger: !!e.danger }))
    : [{ href: e.href, label: e.label, icon: e.icon, group: '' }]);

/* Besuchte Seiten merken (nur in diesem Browser) – für "Zuletzt besucht" / "Am meisten genutzt" */
const VISITS_KEY = 'mof-visits';
const visits = () => JSON.parse(localStorage.getItem(VISITS_KEY) || '{}'); // { href: { n, t } }
function trackVisit() {
    const cur = location.pathname.split('/').pop() || 'index.html';
    if (cur === 'index.html') return;
    const all = NAV.flatMap(e => e.items ? e.items.map(it => it[0]) : [e.href]);
    const href = all.find(h => h === cur + location.hash) || all.find(h => h.split('#')[0] === cur);
    if (!href) return;
    const v = visits();
    v[href] = { n: (v[href]?.n || 0) + 1, t: Date.now() };
    localStorage.setItem(VISITS_KEY, JSON.stringify(v));
}

function navRender(cur, user) {
    return navFor(user).map(entry => {
        if (!entry.items) {
            return `<li class="nav-item"><a class="nav-link ${entry.href === cur ? 'active' : ''}" href="${entry.href}">${icon(entry.icon)}${entry.label}</a></li>`;
        }
        const page = h => h.split('#')[0];  // Einträge mit #Ansicht gehören zur selben Seite
        const hasActive = entry.items.some(([h]) => page(h) === cur);
        return `
        <li class="nav-item dropdown">
          <a class="nav-link dropdown-toggle ${hasActive ? 'active' : ''} ${entry.danger ? 'nav-danger' : ''}" href="#" role="button" data-bs-toggle="dropdown" aria-expanded="false">${icon(entry.icon)}${entry.label}</a>
          <ul class="dropdown-menu ${entry.danger ? 'dropdown-menu-danger' : ''}">
            ${entry.items.map(([h, n, i]) => `<li><a class="dropdown-item d-flex align-items-center gap-2 ${page(h) === cur && (!h.includes('#') || h === cur + (location.hash || entry.items[0][0].slice(cur.length))) ? 'active' : ''}" href="${h}">${icon(i)}${n}</a></li>`).join('')}
          </ul>
        </li>`;
    }).join('');
}

// Hintergrund-Pille gleitet zum Eintrag unter der Maus, sonst zum aktiven
function bindNavIndicator() {
    const bar = $('.nav-pills-bar'), ind = $('.nav-ind');
    const links = $$('.nav-pills-bar > .nav-item > .nav-link');
    const moveTo = a => {
        ind.style.opacity = a ? 1 : 0;
        if (a) { ind.style.left = a.parentElement.offsetLeft + a.offsetLeft + 'px'; ind.style.width = a.offsetWidth + 'px'; }
    };
    const home = () => moveTo(links.find(a => a.classList.contains('active')));
    links.forEach(a => a.addEventListener('mouseenter', () => moveTo(a)));
    bar.addEventListener('mouseleave', home);
    window.addEventListener('resize', home);
    document.fonts?.ready.then(home); // Breiten stimmen erst mit geladener Schrift
    home();
}

function renderHeader(user) {
    const cur = location.pathname.split('/').pop() || 'index.html';

    $('#app-header').outerHTML = `
      <nav class="navbar navbar-expand-lg sticky-top app-nav">
        <div class="container">
          <a class="navbar-brand" href="index.html">
            <img src="img/MedicOnFire_Logo.png" alt="MedicOnFire Logo" width="30" height="30">
            MedicOnFire
          </a>

          <button class="navbar-toggler border-0" data-bs-toggle="collapse" data-bs-target="#nav" aria-label="Menü">
              <span class="navbar-toggler-icon"></span>
          </button>

          <div class="collapse navbar-collapse" id="nav">
            <ul class="navbar-nav nav-pills-bar mx-lg-auto gap-1 my-3 my-lg-0">
              <li class="nav-ind" aria-hidden="true"></li>
              ${navRender(cur, user)}
            </ul>

            <div class="d-flex align-items-center gap-2" id="userBox">
                <div class="avatar" title="${esc(user.username)}">
                    ${user.avatar
                        ? `<img src="https://cdn.discordapp.com/avatars/${user.id}/${user.avatar}.png?size=64" alt="Profilbild">`
                        : esc(user.username[0].toUpperCase())}
                </div>
                <span class="nav-user fw-semibold text-truncate d-none d-xl-inline" title="${esc(user.username)}">${esc(user.username)}</span>
                ${(user.perms || []).includes('users') ? `<a class="btn btn-outline-light btn-sm ms-1 ${cur === 'benutzer.html' ? 'active' : ''}" href="benutzer.html" title="Benutzer & Rechte" aria-label="Benutzer und Rechte">${icon('users-group')}</a>` : ''}
                <button class="btn btn-outline-light btn-sm" id="logoutBtn" title="Abmelden" aria-label="Abmelden">${icon('logout')}</button>
            </div>
          </div>
        </div>
      </nav>`;

    bindNavIndicator();

    $('#logoutBtn').onclick = () => {
        fetch('/auth/logout', { method: 'POST', credentials: 'include' })
            .then(() => { location.href = 'login.html'; });
    };
}

function toast(msg, isError = false) {
    let c = $('#toasts');
    if (!c) {
        c = document.createElement('div');
        c.id = 'toasts';
        c.className = 'toast-container position-fixed bottom-0 end-0 p-3';
        document.body.append(c);
    }
    const t = document.createElement('div');
    t.className = 'toast' + (isError ? ' is-error' : '');
    t.setAttribute('role', isError ? 'alert' : 'status');
    t.innerHTML = `<div class="toast-body fw-semibold">${icon(isError ? 'alert-circle' : 'circle-check')}<span></span></div>`;
    $('span', t).textContent = msg; // immer als Text – Namen kommen aus Discord und könnten HTML enthalten
    c.append(t);
    t.addEventListener('hidden.bs.toast', () => t.remove());
    new bootstrap.Toast(t, { delay: isError ? 4500 : 2500 }).show();
}

const toastError = msg => toast(msg, true);

const esc = s => s.replace(/[&<>"]/g, c => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;'
} [c]));

/* =========================================================
   API (FastAPI-Backend, siehe bot/web/server.py)
   ========================================================= */

async function apiFetch(path, method = 'GET', body) {
    const raw = body instanceof Blob; // Datei-Upload: roh senden statt JSON
    const res = await fetch(path, {
        method,
        credentials: 'include',
        headers: raw ? { 'Content-Type': body.type || 'application/octet-stream' } : body !== undefined ? { 'Content-Type': 'application/json' } : {},
        body: raw ? body : body !== undefined ? JSON.stringify(body) : undefined,
    });
    if (res.status === 401) {
        location.href = 'login.html?next=' + encodeURIComponent(location.pathname);
        throw new Error('Nicht eingeloggt');
    }
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
        const d = data.detail;
        throw new Error(typeof d === 'string' ? d : Array.isArray(d) ? 'Ungültige Eingabe: ' + d.map(x => x.loc.at(-1)).join(', ') : 'Anfrage fehlgeschlagen');
    }
    return data;
}

// <select> mit den Textkanälen des Servers füllen.
async function fillChannels(select, selected) {
    const channels = await apiFetch('/api/channels');
    select.innerHTML = channels.map(c => `<option value="${c.id}">#${esc(c.name)}</option>`).join('');
    if (selected) select.value = selected;
}

/* =========================================================
   KLEINE ANIMATIONEN
   ========================================================= */

// Inhalte nacheinander einblenden; Klasse danach entfernen, damit Hover-Effekte wieder greifen
function revealPage() {
    const items = $$('main > *:not(.row):not(form), main .row > [class*="col"], main > form > .row > [class*="col"]');
    items.forEach((el, i) => {
        el.style.setProperty('--d', Math.min(i, 12));
        el.classList.add('reveal');
        el.addEventListener('animationend', () => el.classList.remove('reveal'), { once: true });
    });
}

// Welle beim Klick auf Haupt-Buttons
document.addEventListener('pointerdown', e => {
    const b = e.target.closest('.btn-primary');
    if (!b) return;
    const r = b.getBoundingClientRect(), s = Math.max(r.width, r.height), w = document.createElement('span');
    w.className = 'ripple';
    Object.assign(w.style, { width: s + 'px', height: s + 'px', left: e.clientX - r.left - s / 2 + 'px', top: e.clientY - r.top - s / 2 + 'px' });
    b.append(w);
    setTimeout(() => w.remove(), 600);
});

/* =========================================================
   ZUGANGSSCHUTZ
   ========================================================= */

fetch('/auth/me', { credentials: 'include' })
    .then(r => r.ok ? r.json() : Promise.reject())
    // Nur ein fehlgeschlagener Login führt zur Anmeldeseite – Fehler beim Seitenaufbau nicht (sonst Schleife)
    .then(startPage, () => { location.href = 'login.html?next=' + encodeURIComponent(location.pathname); });

function startPage(data) {
    document.body.classList.toggle('is-admin', !!data.user.admin);
    const perms = data.user.perms || [];
    const needs = /admin-/.test(location.pathname) ? 'moderation' : /benutzer/.test(location.pathname) ? 'users' : /tickets/.test(location.pathname) ? 'tickets' : null;
    if (needs && !perms.includes(needs)) { location.href = 'index.html'; return; } // Server prüft zusätzlich
    renderHeader(data.user);
    applyReadOnly(perms);
    trackVisit();
    if (typeof onUser === 'function') onUser(data.user); // Seiten, die den Nutzer zum Aufbau brauchen (Übersicht)
    const h = new Date().getHours(), g = $('#greeting');
    if (g) g.textContent = `${h < 11 ? 'Guten Morgen' : h < 18 ? 'Hallo' : 'Guten Abend'}, ${data.user.username}`;
    revealPage();
    document.documentElement.style.visibility = 'visible';
}