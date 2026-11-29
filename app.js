/* ── Wedding Dashboard ── app.js ── */

const WEDDING_DATE = new Date('2027-04-24T16:30:00+09:00');

// ─────────────────────────────────────
//  ROUTER
// ─────────────────────────────────────
function navigate(page) {
  document.querySelectorAll('.section').forEach(s => s.classList.remove('active'));
  document.querySelectorAll('.nav-item').forEach(n => n.classList.remove('active'));
  const sec = document.getElementById(page);
  const nav = document.querySelector(`.nav-item[data-page="${page}"]`);
  if (sec) sec.classList.add('active');
  if (nav) nav.classList.add('active');
  location.hash = page;
}

document.querySelectorAll('.nav-item').forEach(el => {
  el.addEventListener('click', () => navigate(el.dataset.page));
});

window.addEventListener('hashchange', () => {
  navigate(location.hash.replace('#', '') || 'home');
});

// ─────────────────────────────────────
//  COUNTDOWN
// ─────────────────────────────────────
function tick() {
  const diff = WEDDING_DATE - new Date();
  if (diff <= 0) return;
  const d = Math.floor(diff / 86400000);
  const h = Math.floor((diff % 86400000) / 3600000);
  const m = Math.floor((diff % 3600000) / 60000);
  const s = Math.floor((diff % 60000) / 1000);
  setText('cd-days',  pad(d));
  setText('cd-hours', pad(h));
  setText('cd-mins',  pad(m));
  setText('cd-secs',  pad(s));
}
setInterval(tick, 1000);
tick();

// ─────────────────────────────────────
//  FIREBASE / LOCALSTORAGE
// ─────────────────────────────────────
let _db = null, _storage = null;

function initFirebase(config) {
  firebase.initializeApp(config);
  _db      = firebase.database();
  _storage = firebase.storage();
  loadAll();
  hideLoading();
}

function initLocalFallback() {
  loadAll();
  hideLoading();
}

function hideLoading() {
  const el = document.getElementById('loading-overlay');
  if (!el) return;
  el.classList.add('hidden');
  setTimeout(() => el.remove(), 700);
}

function dbGet(key, cb) {
  if (_db) {
    _db.ref(key).on('value', snap => cb(snap.val() || {}));
  } else {
    cb(JSON.parse(localStorage.getItem(key) || '{}'));
  }
}

function dbSet(key, id, val) {
  if (_db) {
    _db.ref(`${key}/${id}`).set(val);
  } else {
    const d = JSON.parse(localStorage.getItem(key) || '{}');
    d[id] = val;
    localStorage.setItem(key, JSON.stringify(d));
    loadAll();
  }
}

function dbDel(key, id) {
  if (_db) {
    _db.ref(`${key}/${id}`).remove();
  } else {
    const d = JSON.parse(localStorage.getItem(key) || '{}');
    delete d[id];
    localStorage.setItem(key, JSON.stringify(d));
    loadAll();
  }
}

function genId() {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
}

// ─────────────────────────────────────
//  TODO
// ─────────────────────────────────────
let todos = {};
const TODO_CATS      = ['会場', '衣装', '料理', '招待状', '演出', 'その他'];
const TODO_ASSIGNEES = ['弘', '凜', '二人'];

function loadTodos() {
  dbGet('todos', data => {
    todos = data;
    renderTodos();
    renderHomeStats();
  });
}

function renderTodos() {
  const list = document.getElementById('todo-list');
  if (!list) return;
  const fc = val('filter-todo-cat');
  const fa = val('filter-todo-assign');
  const fs = val('filter-todo-status');

  let items = Object.entries(todos);
  if (fc) items = items.filter(([, t]) => t.category  === fc);
  if (fa) items = items.filter(([, t]) => t.assignee  === fa);
  if (fs === 'done')    items = items.filter(([, t]) =>  t.done);
  if (fs === 'pending') items = items.filter(([, t]) => !t.done);

  items.sort(([, a], [, b]) => {
    if (a.done !== b.done) return a.done ? 1 : -1;
    if (a.dueDate && b.dueDate) return new Date(a.dueDate) - new Date(b.dueDate);
    return a.dueDate ? -1 : b.dueDate ? 1 : 0;
  });

  if (!items.length) {
    list.innerHTML = emptyState('✓', 'タスクはありません');
    return;
  }

  list.innerHTML = items.map(([id, t]) => {
    const soon = t.dueDate && !t.done && (new Date(t.dueDate) - new Date()) < 7 * 86400000;
    return `
    <div class="todo-item ${t.done ? 'done' : ''}">
      <div class="todo-check ${t.done ? 'checked' : ''}" onclick="toggleTodo('${id}')"></div>
      <div class="todo-body">
        <div class="todo-title">${esc(t.title)}</div>
        <div class="todo-meta">
          ${t.category  ? `<span class="tag tag-cat">${esc(t.category)}</span>` : ''}
          ${t.assignee  ? `<span class="tag tag-assign">${esc(t.assignee)}</span>` : ''}
          ${t.dueDate   ? `<span class="tag tag-due ${soon ? 'soon' : ''}">📅 ${fmtDate(t.dueDate)}</span>` : ''}
        </div>
      </div>
      <div class="todo-actions">
        <button class="btn btn-ghost btn-sm" onclick="openTodoModal('${id}')">編集</button>
        <button class="btn btn-danger btn-sm" onclick="delTodo('${id}')">削除</button>
      </div>
    </div>`;
  }).join('');
}

function toggleTodo(id) {
  const t = todos[id];
  if (t) dbSet('todos', id, { ...t, done: !t.done });
}

function delTodo(id) {
  if (confirm('このタスクを削除しますか？')) dbDel('todos', id);
}

function openTodoModal(id = null) {
  const t = id ? todos[id] : null;
  showModal('タスクを' + (id ? '編集' : '追加'), [
    { id: 'f-title',    label: 'タスク名', type: 'text',   value: t?.title    || '' },
    { id: 'f-cat',      label: 'カテゴリ', type: 'select', value: t?.category || '', opts: TODO_CATS },
    { id: 'f-assign',   label: '担当者',   type: 'select', value: t?.assignee || '', opts: TODO_ASSIGNEES },
    { id: 'f-due',      label: '期限',     type: 'date',   value: t?.dueDate  || '' },
  ], () => {
    const title = document.getElementById('f-title').value.trim();
    if (!title) return;
    dbSet('todos', id || genId(), {
      title,
      category:  document.getElementById('f-cat').value,
      assignee:  document.getElementById('f-assign').value,
      dueDate:   document.getElementById('f-due').value,
      done:      t?.done || false,
      createdAt: t?.createdAt || Date.now(),
    });
    closeModal();
  });
}

on('add-todo-btn', 'click', () => openTodoModal());
on('filter-todo-cat',    'change', renderTodos);
on('filter-todo-assign', 'change', renderTodos);
on('filter-todo-status', 'change', renderTodos);

// ─────────────────────────────────────
//  GUESTS
// ─────────────────────────────────────
let guests = {};
const GUEST_GROUPS  = [
  '後藤家', '小澤家',
  'シスC', '茂木研', '学科同期（共通）', 'bestiee（弘）', '開成', '東大王', 'インフルエンサー', 'ミスコン',
  'GS（凜）', '中学・高校同期', 'AIESEC', 'TED x UTokyo', 'ECM', 'パリ', 'GS同期',
  'その他'
];
const ATTEND_OPTS = ['未確認', '出席', '欠席'];

const GROUP_ORDER = [
  '後藤家', '小澤家',
  'シスC', '茂木研', '学科同期（共通）',
  'bestiee（弘）', '開成', '東大王', 'インフルエンサー', 'ミスコン',
  'GS（凜）', '中学・高校同期', 'AIESEC', 'TED x UTokyo', 'ECM', 'パリ', 'GS同期',
  'その他'
];

const GROUP_COLORS = {
  '後藤家':        { text: '#c9a96e', bg: 'rgba(201,169,110,0.12)', border: 'rgba(201,169,110,0.35)' },
  '小澤家':        { text: '#d48fa0', bg: 'rgba(212,143,160,0.12)', border: 'rgba(212,143,160,0.35)' },
  'シスC':         { text: '#64b4c8', bg: 'rgba(100,180,200,0.10)', border: 'rgba(100,180,200,0.30)' },
  '茂木研':        { text: '#9678c8', bg: 'rgba(150,120,200,0.10)', border: 'rgba(150,120,200,0.30)' },
  '学科同期（共通）': { text: '#6aa0dc', bg: 'rgba(106,160,220,0.10)', border: 'rgba(106,160,220,0.30)' },
  'bestiee（弘）': { text: '#dcaa50', bg: 'rgba(220,170,80,0.10)',  border: 'rgba(220,170,80,0.30)'  },
  '開成':          { text: '#78b4a0', bg: 'rgba(120,180,160,0.10)', border: 'rgba(120,180,160,0.30)' },
  '東大王':        { text: '#e8c040', bg: 'rgba(232,192,64,0.10)',  border: 'rgba(232,192,64,0.30)'  },
  'インフルエンサー': { text: '#f080a0', bg: 'rgba(240,128,160,0.10)', border: 'rgba(240,128,160,0.30)' },
  'ミスコン':        { text: '#f0a060', bg: 'rgba(240,160,96,0.10)',  border: 'rgba(240,160,96,0.30)'  },
  'GS（凜）':      { text: '#c878b4', bg: 'rgba(200,120,180,0.10)', border: 'rgba(200,120,180,0.30)' },
  '中学・高校同期': { text: '#e09060', bg: 'rgba(224,144,96,0.10)',  border: 'rgba(224,144,96,0.30)'  },
  'AIESEC':        { text: '#6890dc', bg: 'rgba(104,144,220,0.10)', border: 'rgba(104,144,220,0.30)' },
  'TED x UTokyo':  { text: '#dc7878', bg: 'rgba(220,120,120,0.10)', border: 'rgba(220,120,120,0.30)' },
  'ECM':           { text: '#78c890', bg: 'rgba(120,200,144,0.10)', border: 'rgba(120,200,144,0.30)' },
  'パリ':           { text: '#b4a0dc', bg: 'rgba(180,160,220,0.10)', border: 'rgba(180,160,220,0.30)' },
  'GS同期':           { text: '#60c8a0', bg: 'rgba(96,200,160,0.10)',  border: 'rgba(96,200,160,0.30)'  },
  'その他':        { text: '#7a7090', bg: 'rgba(90,80,112,0.10)',   border: 'rgba(90,80,112,0.30)'   },
};

function loadGuests() {
  dbGet('guests', data => {
    guests = data;
    renderGuests();
    renderGuestStats();
    renderHomeStats();
  });
}

function renderGuests() {
  const container = document.getElementById('guest-sections');
  if (!container) return;

  const q  = (document.getElementById('guest-search')?.value || '').toLowerCase();
  const fg = val('filter-guest-group');
  const fa = val('filter-guest-attend');

  let items = Object.entries(guests);
  if (q)  items = items.filter(([, g]) => (g.name || '').toLowerCase().includes(q));
  if (fg) items = items.filter(([, g]) => g.group === fg);
  if (fa) items = items.filter(([, g]) => g.attendance === fa);

  if (!items.length) {
    container.innerHTML = emptyState('❋', '見つかりません');
    return;
  }

  // グループ別に振り分け
  const grouped = {};
  items.forEach(([id, g]) => {
    const grp = g.group || 'その他';
    if (!grouped[grp]) grouped[grp] = [];
    grouped[grp].push([id, g]);
  });

  // 定義済み順 → 未定義グループを末尾に
  const order = [...GROUP_ORDER, ...Object.keys(grouped).filter(g => !GROUP_ORDER.includes(g))];
  const sideOpts = ['弘', '凜', '共通'];

  container.innerHTML = order
    .filter(grp => grouped[grp]?.length)
    .map(grp => {
      const members = grouped[grp];
      const c = GROUP_COLORS[grp] || GROUP_COLORS['その他'];
      const rows = members.map(([id, g]) => {
        const acClass = g.attendance === '出席' ? 'sel-yes' : g.attendance === '欠席' ? 'sel-no' : '';
        return `<tr>
          <td class="gtd-name" style="color:var(--cream)">${esc(g.name || '')}</td>
          <td class="gtd-side">
            <select class="inline-select" onchange="updateGuestField('${id}','side',this.value)">
              <option value="">—</option>
              ${sideOpts.map(o => `<option ${g.side===o?'selected':''}>${o}</option>`).join('')}
            </select>
          </td>
          <td class="gtd-break" aria-hidden="true"></td>
          <td class="gtd-contact">
            <input type="checkbox" class="inline-check" ${g.contacted?'checked':''} onchange="updateGuestField('${id}','contacted',this.checked)">
          </td>
          <td class="gtd-attend">
            <select class="inline-select ${acClass}" onchange="updateGuestField('${id}','attendance',this.value)">
              <option value="未確認" ${(!g.attendance||g.attendance==='未確認')?'selected':''}>未確認</option>
              <option value="出席" ${g.attendance==='出席'?'selected':''}>出席</option>
              <option value="欠席" ${g.attendance==='欠席'?'selected':''}>欠席</option>
            </select>
          </td>
          <td class="gtd-invite" style="text-align:center">
            <span class="invite-dot ${g.invitationSent?'dot-sent':'dot-unsent'}"></span>
          </td>
          <td class="gtd-note" style="font-size:12px">${esc(g.mealRestriction || '—')}</td>
          <td class="gtd-actions">
            <button class="btn btn-ghost btn-sm" onclick="openGuestModal('${id}')">編集</button>
            <button class="btn btn-danger btn-sm" onclick="delGuest('${id}')">削除</button>
          </td>
        </tr>`;
      }).join('');

      return `
        <div class="guest-section" style="--gc:${c.text};--gb:${c.bg};--gbr:${c.border}">
          <div class="guest-section-hd">
            <span class="guest-section-name">${esc(grp)}</span>
            <span class="guest-section-count">${members.length}人</span>
          </div>
          <div class="guest-table-wrap">
            <table class="guest-table">
              <thead><tr>
                <th>お名前</th><th>属性</th><th>連絡</th>
                <th>出欠</th><th>招待状</th><th>備考</th><th></th>
              </tr></thead>
              <tbody>${rows}</tbody>
            </table>
          </div>
        </div>`;
    }).join('');
}

function updateGuestField(id, field, value) {
  const g = guests[id];
  if (g) dbSet('guests', id, { ...g, [field]: value });
}

function renderGuestStats() {
  const all = Object.values(guests);
  setText('gs-total',     all.length);
  setText('gs-confirmed', all.filter(g => g.attendance === '出席').length);
  setText('gs-declined',  all.filter(g => g.attendance === '欠席').length);
  setText('gs-pending',   all.filter(g => !g.attendance || g.attendance === '未確認').length);
}

function delGuest(id) {
  if (confirm('このゲストを削除しますか？')) dbDel('guests', id);
}

function openGuestModal(id = null) {
  const g = id ? guests[id] : null;
  showModal('ゲストを' + (id ? '編集' : '追加'), [
    { id: 'g-name',    label: 'お名前',              type: 'text',   value: g?.name            || '' },
    { id: 'g-side',    label: '属性',                type: 'select', value: g?.side            || '', opts: ['弘', '凜', '共通'] },
    { id: 'g-group',   label: 'グループ',            type: 'select', value: g?.group           || '', opts: GUEST_GROUPS },
    { id: 'g-contact', label: '連絡',                type: 'select', value: g?.contacted ? '済み' : '未', opts: ['未', '済み'] },
    { id: 'g-attend',  label: '出欠',                type: 'select', value: g?.attendance      || '未確認', opts: ATTEND_OPTS },
    { id: 'g-invite',  label: '招待状',              type: 'select', value: g?.invitationSent ? '送付済み' : '未送付', opts: ['未送付', '送付済み'] },
    { id: 'g-meal',    label: '備考',                 type: 'text',   value: g?.mealRestriction || '' },
  ], () => {
    const name = document.getElementById('g-name').value.trim();
    if (!name) return;
    dbSet('guests', id || genId(), {
      name,
      side:             document.getElementById('g-side').value,
      group:            document.getElementById('g-group').value,
      contacted:        document.getElementById('g-contact').value === '済み',
      attendance:       document.getElementById('g-attend').value,
      invitationSent:   document.getElementById('g-invite').value === '送付済み',
      mealRestriction:  document.getElementById('g-meal').value.trim(),
      createdAt: g?.createdAt || Date.now(),
    });
    closeModal();
  });
}

on('add-guest-btn',        'click',  () => openGuestModal());
on('guest-search',         'input',  renderGuests);
on('filter-guest-group',   'change', renderGuests);
on('filter-guest-attend',  'change', renderGuests);

// ─────────────────────────────────────
//  DECISIONS
// ─────────────────────────────────────
let decisions = {};
const DEC_CATS = ['会場', '衣装', '料理', '演出', '写真・映像', 'その他'];

function loadDecisions() {
  dbGet('decisions', data => {
    decisions = data;
    renderDecisions();
  });
}

function renderDecisions() {
  const container = document.getElementById('decisions-grid');
  if (!container) return;

  const items = Object.entries(decisions)
    .sort(([, a], [, b]) => (b.createdAt || 0) - (a.createdAt || 0));

  if (!items.length) {
    container.innerHTML = emptyState('📋', 'まだノートはありません');
    return;
  }

  container.innerHTML = items.map(([id, d]) => {
    const noteContent  = d.content || d.body || '';
    const noteCategory = d.category || d.tag || '';
    return `
    <div class="decision-item">
      <div style="display:flex;justify-content:space-between;gap:8px;align-items:flex-start">
        <div>
          <div class="decision-title">${esc(d.title)}</div>
          ${noteCategory ? `<span class="tag tag-cat" style="margin-top:4px;display:inline-block">${esc(noteCategory)}</span>` : ''}
        </div>
        <div style="display:flex;gap:4px;flex-shrink:0">
          <button class="btn btn-ghost btn-sm" onclick="openDecModal('${id}')">編集</button>
          <button class="btn btn-danger btn-sm" onclick="delDec('${id}')">削除</button>
        </div>
      </div>
      ${noteContent ? `<div class="decision-content" style="white-space:pre-wrap">${esc(noteContent)}</div>` : ''}
    </div>`;
  }).join('');
}

function delDec(id) {
  if (confirm('削除しますか？')) dbDel('decisions', id);
}

function openDecModal(id = null) {
  const d = id ? decisions[id] : null;
  showModal((id ? '編集' : '追加'), [
    { id: 'd-title',   label: 'タイトル', type: 'text',     value: d?.title               || '' },
    { id: 'd-content', label: '詳細',     type: 'textarea', value: d?.content || d?.body  || '' },
    { id: 'd-cat',     label: 'タグ',     type: 'select',   value: d?.category || d?.tag  || '', opts: DEC_CATS },
  ], () => {
    const title = document.getElementById('d-title').value.trim();
    if (!title) return;
    dbSet('decisions', id || genId(), {
      title,
      content:   document.getElementById('d-content').value.trim(),
      category:  document.getElementById('d-cat').value,
      createdAt: d?.createdAt || Date.now(),
    });
    closeModal();
  });
}

on('add-dec-btn', 'click', () => openDecModal());

// ─────────────────────────────────────
//  TIMELINE
// ─────────────────────────────────────
let timeline = {};

function loadTimeline() {
  dbGet('timeline', data => {
    timeline = data;
    renderTimeline();
  });
}

function renderTimeline() {
  const wrap = document.getElementById('timeline-wrap');
  if (!wrap) return;
  const items = Object.entries(timeline).sort(([, a], [, b]) =>
    (a.time || '').localeCompare(b.time || '')
  );
  if (!items.length) {
    wrap.innerHTML = emptyState('🕐', 'タイムラインを追加しましょう');
    return;
  }
  wrap.innerHTML = items.map(([id, t]) => `
    <div class="timeline-item">
      <div class="timeline-time">${esc(t.time || '')}</div>
      <div class="timeline-dot"></div>
      <div class="timeline-card">
        <div style="display:flex;justify-content:space-between;gap:8px;align-items:flex-start">
          <div class="timeline-event">${esc(t.event || '')}</div>
          <div style="display:flex;gap:4px;flex-shrink:0">
            <button class="btn btn-ghost btn-sm" onclick="openTlModal('${id}')">編集</button>
            <button class="btn btn-danger btn-sm" onclick="delTl('${id}')">削除</button>
          </div>
        </div>
        ${t.note ? `<div class="timeline-note">${esc(t.note)}</div>` : ''}
      </div>
    </div>`).join('');
}

function delTl(id) {
  if (confirm('削除しますか？')) dbDel('timeline', id);
}

function openTlModal(id = null) {
  const t = id ? timeline[id] : null;
  showModal((id ? '編集' : 'タイムライン追加'), [
    { id: 'tl-time',  label: '時刻',     type: 'time',     value: t?.time  || '' },
    { id: 'tl-event', label: 'イベント', type: 'text',     value: t?.event || '' },
    { id: 'tl-note',  label: 'メモ',     type: 'textarea', value: t?.note  || '' },
  ], () => {
    const event = document.getElementById('tl-event').value.trim();
    if (!event) return;
    dbSet('timeline', id || genId(), {
      time:  document.getElementById('tl-time').value,
      event,
      note:  document.getElementById('tl-note').value.trim(),
      createdAt: t?.createdAt || Date.now(),
    });
    closeModal();
  });
}

on('add-tl-btn', 'click', () => openTlModal());

// ─────────────────────────────────────
//  PHOTOS
// ─────────────────────────────────────
let photos = {};

function loadPhotos() {
  dbGet('photos', data => {
    photos = data;
    renderPhotos();
  });
}

function renderPhotos() {
  const grid = document.getElementById('photo-grid');
  if (!grid) return;
  const fc = val('filter-photo-cat');
  let items = Object.entries(photos);
  if (fc) items = items.filter(([, p]) => p.category === fc);
  items.sort(([, a], [, b]) => (b.createdAt || 0) - (a.createdAt || 0));

  if (!items.length) {
    grid.innerHTML = emptyState('🖼', '写真を追加しましょう');
    return;
  }
  grid.innerHTML = items.map(([id, p]) => `
    <div class="photo-card">
      <img class="photo-img" src="${esc(p.url)}" alt="${esc(p.note || '')}">
      <div class="photo-info">
        <div style="display:flex;justify-content:space-between;align-items:center">
          <div class="photo-cat">${esc(p.category || '')}</div>
          <button class="btn btn-danger btn-sm" onclick="delPhoto('${id}')">削除</button>
        </div>
        ${p.note ? `<div class="photo-note">${esc(p.note)}</div>` : ''}
      </div>
    </div>`).join('');
}

function delPhoto(id) {
  if (confirm('削除しますか？')) dbDel('photos', id);
}

on('filter-photo-cat', 'change', renderPhotos);

on('photo-upload', 'change', async (e) => {
  const files = Array.from(e.target.files);
  if (!files.length) return;
  const cat  = val('photo-cat-select') || 'その他';
  const note = document.getElementById('photo-note-input')?.value || '';

  for (const file of files) {
    if (_storage) {
      const ref = _storage.ref(`photos/${genId()}_${file.name}`);
      await ref.put(file);
      const url = await ref.getDownloadURL();
      dbSet('photos', genId(), { url, category: cat, note, createdAt: Date.now() });
    } else {
      await new Promise(resolve => {
        const reader = new FileReader();
        reader.onload = ev => { dbSet('photos', genId(), { url: ev.target.result, category: cat, note, createdAt: Date.now() }); resolve(); };
        reader.readAsDataURL(file);
      });
    }
  }
  e.target.value = '';
  if (document.getElementById('photo-note-input')) document.getElementById('photo-note-input').value = '';
});

// ─────────────────────────────────────
//  HOME STATS
// ─────────────────────────────────────
function renderHomeStats() {
  const tArr = Object.values(todos);
  const gArr = Object.values(guests);
  setText('home-todo-count',      `${tArr.filter(t => t.done).length}/${tArr.length}`);
  setText('home-guest-count',     gArr.length);
  setText('home-confirmed-count', gArr.filter(g => g.attendance === '出席').length);
}

// ─────────────────────────────────────
//  MODAL ENGINE
// ─────────────────────────────────────
let _onSave = null;

function showModal(title, fields, onSave) {
  _onSave = onSave;
  const content = document.getElementById('modal-content');
  content.innerHTML = `
    <div class="modal-title">${title}</div>
    ${fields.map(f => {
      if (f.type === 'select') {
        return `<div class="form-group">
          <label class="form-label">${f.label}</label>
          <select id="${f.id}" class="form-select">
            ${(f.opts || []).map(o => `<option value="${esc(o)}" ${o === f.value ? 'selected' : ''}>${esc(o)}</option>`).join('')}
          </select></div>`;
      }
      if (f.type === 'textarea') {
        return `<div class="form-group">
          <label class="form-label">${f.label}</label>
          <textarea id="${f.id}" class="form-textarea">${esc(f.value)}</textarea></div>`;
      }
      return `<div class="form-group">
        <label class="form-label">${f.label}</label>
        <input id="${f.id}" type="${f.type}" class="form-input" value="${esc(f.value)}"></div>`;
    }).join('')}
    <div class="modal-actions">
      <button class="btn btn-ghost" onclick="closeModal()">キャンセル</button>
      <button class="btn btn-gold"  onclick="_onSave && _onSave()">保存</button>
    </div>`;
  document.getElementById('modal-overlay').classList.add('open');
}

function closeModal() {
  document.getElementById('modal-overlay').classList.remove('open');
  _onSave = null;
}

document.getElementById('modal-overlay')?.addEventListener('click', e => {
  if (e.target === e.currentTarget) closeModal();
});

// ─────────────────────────────────────
//  HELPERS
// ─────────────────────────────────────
function loadAll() {
  loadTodos();
  loadGuests();
  loadDecisions();
  loadTimeline();
  loadPhotos();
}

function esc(s) {
  return String(s ?? '')
    .replace(/&/g,'&amp;').replace(/</g,'&lt;')
    .replace(/>/g,'&gt;').replace(/"/g,'&quot;');
}

function setText(id, v) {
  const el = document.getElementById(id);
  if (el) el.textContent = v;
}

function val(id) {
  return document.getElementById(id)?.value || '';
}

function on(id, ev, fn) {
  document.getElementById(id)?.addEventListener(ev, fn);
}

function pad(n) { return String(n).padStart(2, '0'); }

function fmtDate(s) {
  if (!s) return '';
  const d = new Date(s);
  return `${d.getFullYear()}/${pad(d.getMonth()+1)}/${pad(d.getDate())}`;
}

function today() {
  return new Date().toISOString().slice(0, 10);
}

function emptyState(icon, text) {
  return `<div class="empty-state"><div class="empty-icon">${icon}</div><div class="empty-text">${text}</div></div>`;
}

// ─────────────────────────────────────
//  CHAT
// ─────────────────────────────────────
const CHAT_KEY_LS     = 'wedding_claude_key';
const CHAT_MODEL_LS   = 'wedding_claude_model';
const CHAT_PROXY_URL  = 'https://wedding-claude.bestiee.workers.dev';
const CHAT_MODELS     = [
  'claude-3-5-sonnet-20241022',
  'claude-3-5-haiku-20241022',
  'claude-3-haiku-20240307',
  'claude-3-sonnet-20240229',
  'claude-3-opus-20240229',
  'claude-2.1',
  'claude-2.0',
  'claude-instant-1-2',
];
let chatHistory   = [];
let _msgId        = 0;
let _chatSending  = false;

function loadChat() {
  const hasKey = !!localStorage.getItem(CHAT_KEY_LS);
  const setup  = document.getElementById('chat-setup');
  const cont   = document.getElementById('chat-container');
  if (!setup || !cont) return;
  setup.style.display = hasKey ? 'none' : 'block';
  cont.style.display  = hasKey ? 'flex'  : 'none';
  // 保存済みモデルをセレクターに反映
  const savedModel = localStorage.getItem(CHAT_MODEL_LS) || CHAT_MODELS[0];
  ['chat-model-select', 'chat-model-active'].forEach(id => {
    const sel = document.getElementById(id);
    if (sel) sel.value = savedModel;
  });
  if (hasKey && !chatHistory.length) {
    appendSysMsg('こんにちは！ウェディング準備についてなんでも聞いてください 🌸');
  }
}

on('chat-save-key', 'click', () => {
  const key = document.getElementById('chat-api-key')?.value.trim();
  if (!key || !key.startsWith('sk-ant-')) {
    alert('有効なAPIキーを入力してください（sk-ant- から始まります）');
    return;
  }
  try { localStorage.setItem(CHAT_KEY_LS, key); } catch (e) { alert('保存に失敗しました'); return; }
  loadChat();
});

on('chat-reset-key', 'click', () => {
  if (!confirm('APIキーをリセットしますか？')) return;
  localStorage.removeItem(CHAT_KEY_LS);
  chatHistory = [];
  loadChat();
});

function buildChatPrompt() {
  const lines = Object.values(decisions).map(d => {
    const body = d.content || d.body || '';
    const tag  = d.category || d.tag || '';
    return `【${d.title}】${tag ? `（${tag}）` : ''}\n${body}`;
  });
  return `あなたは後藤弘と小澤凜のウェディング準備アシスタントです。
挙式：2027年4月24日（土）16:30〜19:00 / 三井綱町倶楽部

以下は2人がまとめた準備ノートです（全${lines.length}件）：

${lines.join('\n\n---\n\n') || '（ノートはまだありません）'}

---
回答ルール：
・ノートの情報を参照して日本語で簡潔に答えてください
・料金を答えるときは税・サービス料の扱いにも触れてください
・情報がノートに見つからない場合は正直に「ノートに記載がありません」と伝えてください
・箇条書きで整理して答えると分かりやすいです`;
}

async function sendChatMessage() {
  if (_chatSending) return;
  const input  = document.getElementById('chat-input');
  const msg    = (input?.value || '').trim();
  if (!msg) return;

  _chatSending = true;
  if (input) { input.value = ''; input.disabled = true; }

  const apiKey = localStorage.getItem(CHAT_KEY_LS);
  if (!apiKey) { _chatSending = false; if (input) input.disabled = false; loadChat(); return; }

  appendUserMsg(msg);
  chatHistory.push({ role: 'user', content: msg });

  const btn = document.getElementById('chat-send');
  if (btn) btn.disabled = true;
  const lid = appendAssistantMsg(null, true);

  try {
    const model = localStorage.getItem(CHAT_MODEL_LS) || CHAT_MODELS[0];
    const payload = JSON.stringify({
      model,
      max_tokens: 1024,
      system: buildChatPrompt(),
      messages: chatHistory.slice(-10),
    });
    const res = await fetch(CHAT_PROXY_URL, {
      method: 'POST',
      headers: {
        'X-Api-Key': apiKey,
        'content-type': 'application/json',
      },
      body: payload,
    });

    const rawText = await res.text();
    let data;
    try { data = JSON.parse(rawText); } catch {
      throw new Error(`JSONパース失敗 (HTTP ${res.status}): ${rawText.slice(0, 200)}`);
    }
    if (!res.ok || data.type === 'error') {
      const errMsg = data.error?.message || rawText.slice(0, 200);
      if (res.status === 404) {
        throw new Error(`このモデルはお使いのAPIキーでは利用できません。\n画面下のドロップダウンで「claude-2.1」または「claude-instant-1-2」に切り替えて再送信してください。\n（詳細: ${errMsg}）`);
      }
      if (res.status === 401) {
        throw new Error(`APIキーが無効です。画面下の「APIキーを変更」から再入力してください。`);
      }
      throw new Error(`HTTP ${res.status} / ${data.error?.type || 'error'}: ${errMsg}`);
    }
    const reply = data.content?.[0]?.text;
    if (!reply) throw new Error(`応答にテキストなし: ${rawText.slice(0, 300)}`);
    updateMsg(lid, reply);
    chatHistory.push({ role: 'assistant', content: reply });

  } catch (err) {
    updateMsg(lid, `エラー: ${err.message}`);
    chatHistory.pop();
  }

  _chatSending = false;
  if (btn) btn.disabled = false;
  if (input) input.disabled = false;
  input?.focus();
}

function appendUserMsg(text) {
  const id   = `cm-${++_msgId}`;
  const wrap = document.getElementById('chat-messages');
  if (!wrap) return id;
  wrap.insertAdjacentHTML('beforeend',
    `<div id="${id}" class="chat-msg chat-msg-user">
       <div class="chat-bubble chat-bubble-user">${esc(text).replace(/\n/g,'<br>')}</div>
     </div>`);
  wrap.scrollTop = wrap.scrollHeight;
  return id;
}

function appendAssistantMsg(text, loading = false) {
  const id   = `cm-${++_msgId}`;
  const wrap = document.getElementById('chat-messages');
  if (!wrap) return id;
  const inner = loading
    ? `<span class="chat-dots"><span>·</span><span>·</span><span>·</span></span>`
    : esc(text || '').replace(/\n/g, '<br>');
  wrap.insertAdjacentHTML('beforeend',
    `<div id="${id}" class="chat-msg chat-msg-assistant">
       <div class="chat-bubble chat-bubble-assistant ${loading ? 'chat-loading' : ''}">${inner}</div>
     </div>`);
  wrap.scrollTop = wrap.scrollHeight;
  return id;
}

function appendSysMsg(text) {
  const wrap = document.getElementById('chat-messages');
  if (!wrap) return;
  wrap.insertAdjacentHTML('beforeend',
    `<div class="chat-msg chat-msg-system">
       <div class="chat-system-text">${esc(text)}</div>
     </div>`);
  wrap.scrollTop = wrap.scrollHeight;
}

function updateMsg(id, text) {
  const el = document.getElementById(id);
  if (!el) return;
  const bubble = el.querySelector('.chat-bubble');
  if (bubble) {
    bubble.classList.remove('chat-loading');
    bubble.innerHTML = esc(text).replace(/\n/g, '<br>');
  }
  const wrap = document.getElementById('chat-messages');
  if (wrap) wrap.scrollTop = wrap.scrollHeight;
}

on('chat-send', 'click', e => { e.preventDefault(); sendChatMessage(); });
on('chat-input', 'keydown', e => {
  if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); sendChatMessage(); }
});
// モデル選択変更時にlocalStorageへ保存
['chat-model-select', 'chat-model-active'].forEach(id => {
  on(id, 'change', () => {
    const sel = document.getElementById(id);
    if (!sel) return;
    try { localStorage.setItem(CHAT_MODEL_LS, sel.value); } catch {}
    // 両方のセレクターを同期
    ['chat-model-select', 'chat-model-active'].forEach(oid => {
      const o = document.getElementById(oid);
      if (o && o !== sel) o.value = sel.value;
    });
  });
});

// ─────────────────────────────────────
//  INIT
// ─────────────────────────────────────
document.addEventListener('DOMContentLoaded', () => {
  navigate(location.hash.replace('#', '') || 'home');
});

// chatタブに切り替えたときに初期化
(function () {
  const orig = navigate;
  window.navigate = function (page) {
    orig(page);
    if (page === 'chat') loadChat();
  };
})();
