import { World } from './world.js';
import { LEVELS, REALMS, realmOf, GATE_COUNT } from './levels.js';
import { profile, settings, rooms, friends, starsOf, clearedOf, ago } from './saves.js';
import { RoomNet, Presence, MAX_PLAYERS } from './net.js';
import { loadChars, Character, DEFAULT_LOOK, OPTIONS, lookCopy } from './chars.js';
import { gateClass, gateMeta } from './gates.js';
import { PortalFlight } from './transition.js';
import { Creator } from './creator.js';

const $ = (s) => document.querySelector(s);
const $$ = (s) => [...document.querySelectorAll(s)];
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fmt = (t) => Math.floor(Math.max(0, t) / 60) + ':' + String(Math.floor(Math.max(0, t) % 60)).padStart(2, '0');

let world, creator, presence = null;
const tabId = sessionStorage.getItem('maaya-tab') || Math.random().toString(36).slice(2, 10);
sessionStorage.setItem('maaya-tab', tabId);
const P0 = profile.get();
const me = { id: tabId, uid: P0.uid, name: P0.name || '', look: P0.look };
const net = new RoomNet(me);
const cur = { save: null, temp: false, peers: new Map(), ready: false, realm: 0, sel: null, screen: 'boot', level: null, flight: null, demo: null, gate: 0, inviteOpen: false };

// ---------------------------------------------------------------- helpers
function toast(msg, ms = 2600, action = null) {
  const t = $('#toast'); $('#toastText').textContent = msg;
  t.classList.toggle('act', !!action);
  if (action) { $('#toastBtn').textContent = action.label; $('#toastBtn').onclick = () => { t.classList.remove('show'); action.fn(); }; }
  t.classList.add('show'); clearTimeout(toast.h); toast.h = setTimeout(() => t.classList.remove('show'), action ? 9000 : ms);
}
function ask({ title, text = '', input = false, value = '', yes = 'OK', no = 'Cancel' }) {
  return new Promise((res) => {
    $('#modalTitle').textContent = title; $('#modalText').textContent = text;
    const inp = $('#modalInput'); inp.style.display = input ? '' : 'none'; inp.value = value;
    $('#modalYes').textContent = yes; $('#modalNo').textContent = no; $('#modalNo').style.display = no ? '' : 'none';
    $('#modal').classList.add('show'); if (input) setTimeout(() => inp.focus(), 50);
    const done = (ok) => { $('#modal').classList.remove('show'); $('#modalYes').onclick = $('#modalNo').onclick = inp.onkeydown = null; res(ok ? (input ? inp.value.trim() : true) : null); };
    $('#modalYes').onclick = () => done(true); $('#modalNo').onclick = () => done(false);
    inp.onkeydown = (e) => { if (e.key === 'Enter') done(true); };
  });
}
function setRealmTheme(i) { cur.realm = i; document.body.style.setProperty('--rc', REALMS[i].color); world && world.setRealm(i); }
function wallet() { const d = profile.get().diamonds; $('#walletChip').textContent = '◆ ' + d; $('#walletChip2').textContent = '◆ ' + d; }

// ---------------------------------------------------------------- screens
function show(id) {
  cur.screen = id;
  $$('.screen').forEach((s) => s.classList.toggle('show', s.id === id));
  if (!world) return;
  const inRoom = id === 'lobby';
  if (!['play', 'creator'].includes(id)) world.shot(id === 'how' || id === 'demo' ? 'rooms' : id === 'map' ? 'map' : id);
  if (id === 'creator') world.shot('creator');
  world.showLobby(inRoom);
  if (id !== 'play') world.showMenuHeroes(!inRoom && id !== 'creator');
  if (id === 'rooms') { renderRooms(); renderFriends(); }
  if (id === 'title') { $('#whoName').textContent = me.name || '—'; }
  if (id === 'map') renderMap();
  if (id === 'settings') renderSettings();
  if (id === 'demo') renderDemo();
  wallet();
}
$$('[data-go]').forEach((b) => b.addEventListener('click', async () => {
  const go = b.dataset.go;
  if ((go === 'rooms' || go === 'demo') && !me.name) { await askName(); if (!me.name) return; }
  if (go === 'creator') return openCreator(false);
  show(go);
}));

async function askName() {
  const n = await ask({ title: 'What should we call you?', text: 'Your friends see this name in rooms.', input: true, value: me.name, no: me.name ? 'Cancel' : '' });
  if (n) { me.name = n.slice(0, 16); profile.update((p) => { p.name = me.name; }); $('#whoName').textContent = me.name; startPresence(); }
}
$('#whoChip').onclick = askName;

function startPresence() {
  if (presence || !me.name) return;
  presence = new Presence(me, (m) => {
    toast(`${m.fromName} invites you to "${m.roomName || m.code}"`, 9000, { label: 'Join', fn: () => joinByCode(m.code) });
  });
}

// ---------------------------------------------------------------- creator
function openCreator(shop) {
  const lv = cur.level;
  show(shop ? 'play' : 'creator');
  $('#creator').classList.add('show');
  if (shop && lv) lv.paused = true;
  creator.open(shop, null, shop && lv ? lv.me.ch : null);
}
function closeCreator(look) {
  $('#creator').classList.remove('show');
  if (look) { me.look = look; if (cur.save) net.send('look', { look }); rebuildLobbyChars(); refreshMenuChars(); }
  if (cur.level) { cur.level.paused = false; if (look) cur.level.me.ch.setLook(look); show('play'); }
  else if (cur.save) { show('lobby'); renderLobby(); }
  else show('title');
}

// ---------------------------------------------------------------- rooms + friends
function renderRooms() {
  const list = rooms.list(), box = $('#roomList');
  if (!list.length) { box.innerHTML = `<div class="empty">No rooms yet.<br>Create a room and share the code with your friends (2–6 players),<br>or join a friend's room with their code.</div>`; return; }
  box.innerHTML = list.map((r) => {
    const R = realmOf(r.level), cl = clearedOf(r), who = (r.partners || (r.partner ? [r.partner] : [])).join(', ');
    return `<div class="room">
      <div class="room-sig" style="background:linear-gradient(135deg,${R.color},${R.c2})">${esc((r.name || '?')[0].toUpperCase())}</div>
      <div><h4>${esc(r.name)}</h4>
        <div class="meta">With <b>${esc(who || 'nobody yet')}</b> · code <b>${esc(r.code)}</b></div>
        <div class="meta">Gate <b>${r.level}</b> · ${R.name} · ${cl}/${GATE_COUNT} cleared · ★ ${starsOf(r)} · ${ago(r.lastPlayed)}</div>
        <div class="prog"><i style="width:${(cl / GATE_COUNT) * 100}%;background:linear-gradient(90deg,${R.c2},${R.color})"></i></div></div>
      <div class="acts"><button class="btn gold" data-open="${esc(r.code)}">Continue</button><button class="del" data-del="${esc(r.code)}">Delete</button></div>
    </div>`;
  }).join('');
  box.querySelectorAll('[data-open]').forEach((b) => (b.onclick = () => enterRoom(rooms.get(b.dataset.open), false)));
  box.querySelectorAll('[data-del]').forEach((b) => (b.onclick = async () => {
    const r = rooms.get(b.dataset.del);
    if (await ask({ title: `Delete "${r.name}"?`, text: `This removes the saved progress (Gate ${r.level}) for this room on this device. It cannot be undone.`, yes: 'Delete' })) { rooms.remove(r.code); renderRooms(); toast('Room deleted'); }
  }));
}
function friendRow(f, btn) {
  return `<div class="friend"><span class="av">${f.base === 'nila' ? '☾' : '☀'}</span><b>${esc(f.name)}<small>${f.lastPlayed ? 'played ' + ago(f.lastPlayed) : 'added ' + ago(f.added)}</small></b>${btn}</div>`;
}
function renderFriends() {
  const fl = friends.list(); $('#friendCount').textContent = fl.length ? `${fl.length}` : '';
  $('#friendList').innerHTML = fl.length ? fl.map((f) => friendRow(f, `<button class="chip" data-unf="${esc(f.uid)}">Remove</button>`)).join('')
    : '<p class="hint" style="margin:0">Play with someone, then tap <b>+ Friend</b> on their card in the room. Next time you can invite them in one tap.</p>';
  $$('[data-unf]').forEach((b) => (b.onclick = () => { friends.remove(b.dataset.unf); renderFriends(); }));
}
$('#createBtn').onclick = () => {
  const name = $('#newName').value.trim() || `${me.name}'s journey`;
  const r = rooms.create(name.slice(0, 24), 'host'); $('#newName').value = '';
  enterRoom(r, false);
};
$('#joinCode').oninput = (e) => { e.target.value = e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''); };
$('#joinBtn').onclick = () => joinByCode($('#joinCode').value.trim());
async function joinByCode(code) {
  code = (code || '').toUpperCase();
  if (code.length !== 6) return toast('Room codes have 6 letters');
  if (!me.name) { await askName(); if (!me.name) return; }
  if (cur.level) leaveLevel(true);
  if (cur.save && cur.save.code === code) return show('lobby');
  if (cur.save) leaveRoom(true);
  const saved = rooms.get(code);
  enterRoom(saved || { code, name: 'Room ' + code, role: 'guest', partners: [], level: 1, done: {}, created: Date.now(), lastPlayed: Date.now() }, !saved);
}

// ---------------------------------------------------------------- lobby
const helloData = () => ({ uid: me.uid, look: me.look, role: cur.save.role, roomName: cur.save.name, save: { level: cur.save.level, done: cur.save.done }, ready: cur.ready });
async function enterRoom(save, temp) {
  cur.save = save; cur.temp = temp; cur.peers.clear(); cur.ready = false;
  setRealmTheme(Math.floor((save.level - 1) / 10));
  show('lobby'); renderLobby(); rebuildLobbyChars();
  $('#netTag').textContent = 'connecting…';
  const mode = await net.open(save.code);
  if (!cur.save || cur.save.code !== save.code) return;
  $('#netTag').textContent = mode === 'online' ? '● online' : '● this device only (no internet)';
  net.send('hello', helloData());
}
net.on.rejoined = () => { if (cur.save) { $('#netTag').textContent = net.mode === 'online' ? '● online' : '● this device only'; net.send('hello', helloData()); } };
net.on.hubLost = () => toast('Reconnecting the room…');

function setPeer(m) {
  const fresh = !cur.peers.has(m.from);
  cur.peers.set(m.from, { id: m.from, uid: m.uid, name: m.name, look: m.look || DEFAULT_LOOK.nila, ready: !!m.ready });
  const s = cur.save;
  if (s.role === 'guest' && m.role === 'host' && m.roomName) s.name = m.roomName;
  s.partners = [...new Set([...(s.partners || []), m.name])].slice(-8);
  rooms.merge(s, m.save); cur.temp = false; rooms.put(s);
  if (m.uid && friends.has(m.uid)) friends.touch(m.uid, s.code, m.name);
  setRealmTheme(Math.floor((s.level - 1) / 10));
  if (fresh) rebuildLobbyChars();
  renderLobby(); if (cur.screen === 'map') renderMap();
  return fresh;
}
net.on.hello = (m) => {
  if (!cur.save) return;
  if (!cur.peers.has(m.from) && cur.peers.size >= MAX_PLAYERS - 1 && net.mode === 'local') { net.send('full', { to: m.from }); return; }
  const fresh = setPeer(m);
  net.send('welcome', { to: m.from, ...helloData() });
  if (fresh) toast(`${m.name} joined the room`);
  if (cur.level && fresh) toast(`${m.name} is in the lobby and will join the next gate`);
};
net.on.welcome = (m) => { if (cur.save && setPeer(m)) toast(`${m.name} is here`); };
net.on.full = () => { toast('That room already has 6 players'); leaveRoom(); };
net.on.ready = (m) => { const p = cur.peers.get(m.from); if (p) { p.ready = m.ready; renderLobby(); } };
net.on.look = (m) => {
  const p = cur.peers.get(m.from); if (!p) return; p.look = m.look; rebuildLobbyChars();
  const a = cur.level?.actors.find((x) => x.id === m.from); if (a) a.ch.setLook(m.look);
};
net.on.go = () => { if (!cur.level && !cur.flight) show('map'); };
net.on.start = (m) => startLevel(m.n, m.cp || 0, false);
net.on.next = (m) => { if (cur.gate !== m.n) flyTo(m.n); };
net.on.retry = (m) => startLevel(m.n, m.cp, false);
net.on.tomap = () => { if (cur.level) leaveLevel(true); show('map'); };
for (const t of ['st', 'lv', 'ev']) net.on[t] = (m) => cur.level && cur.level.onNet(m);
net.on.bye = (m) => {
  const p = cur.peers.get(m.from); if (!p) return;
  cur.peers.delete(m.from); toast(`${p.name} left the room`); rebuildLobbyChars();
  if (cur.level) { const a = cur.level.actors.find((x) => x.id === m.from); if (a) { a.ch.root.visible = false; a.left = true; } }
  if (cur.peers.size === 0 && (cur.level || cur.screen === 'map')) { if (cur.level) leaveLevel(true); show('lobby'); toast('Everyone else left. MAAYA needs at least 2 players.'); }
  renderLobby();
};

function roster() { // same order on every device
  return [{ id: me.id, uid: me.uid, name: me.name, look: me.look }, ...cur.peers.values()].sort((a, b) => (a.id < b.id ? -1 : 1));
}
const lobbyCharCache = new Map();
function rebuildLobbyChars() {
  if (!world) return;
  const list = cur.save ? roster() : [];
  const keep = new Map();
  const chars = list.map((p) => {
    const key = p.id + JSON.stringify(p.look);
    let ch = lobbyCharCache.get(key); if (!ch) ch = new Character(p.look);
    keep.set(key, ch); ch.play(p.id === me.id ? 'Idle' : 'Wave', 0.3); setTimeout(() => ch.play('Idle', 0.5), 2500); return ch;
  });
  for (const [k, ch] of lobbyCharCache) if (!keep.has(k)) ch.dispose();
  lobbyCharCache.clear(); keep.forEach((v, k) => lobbyCharCache.set(k, v));
  world.setLobbyChars(chars); world.showLobby(cur.screen === 'lobby');
}
function renderLobby() {
  const s = cur.save; if (!s) return;
  $('#lobbyName').textContent = s.name; $('#lobbyCode').textContent = s.code;
  const list = roster();
  $('#slots').innerHTML = Array.from({ length: MAX_PLAYERS }, (_, i) => {
    const p = list[i];
    if (!p) return `<div class="slot6"><div class="sg">·</div><div class="nm">Open</div><div class="st">waiting</div></div>`;
    const you = p.id === me.id, ready = you ? cur.ready : p.ready;
    const fr = !you && p.uid && !friends.has(p.uid) ? `<button class="chip" data-addf="${esc(p.id)}">+ Friend</button>` : !you && p.uid ? '<div class="st">friend ✓</div>' : '';
    return `<div class="slot6 filled ${ready ? 'ready' : ''}"><div class="sg" style="color:${p.look?.base === 'nila' ? '#8fd3ff' : '#ffb347'}">${p.look?.base === 'nila' ? '☾' : '☀'}</div>
      <div class="nm">${esc(p.name)}${you ? ' (you)' : ''}</div><div class="st">${ready ? 'Ready' : 'Not ready'}</div>${fr}</div>`;
  }).join('');
  $$('[data-addf]').forEach((b) => (b.onclick = () => { const p = cur.peers.get(b.dataset.addf); if (p) { friends.add({ uid: p.uid, name: p.name, base: p.look?.base, lastRoom: s.code }); toast(`${p.name} added to friends`); renderLobby(); } }));
  const R = realmOf(s.level);
  $('#lobbyProgress').innerHTML = `Saved progress: <b style="color:${R.color}">Gate ${s.level}</b> · ${R.name} · ${clearedOf(s)}/${GATE_COUNT} cleared`;
  $('#readyBtn').textContent = cur.ready ? 'Ready ✓' : "I'm ready"; $('#readyBtn').classList.toggle('on', cur.ready);
  const n = list.length, allReady = n >= 2 && cur.ready && [...cur.peers.values()].every((p) => p.ready);
  $('#enterBtn').disabled = !allReady;
  $('#lobbyMsg').textContent = n < 2 ? `Share the code ${s.code} or invite friends. MAAYA needs 2 to 6 players.`
    : allReady ? `${n} wardens ready. Enter the realms!` : `${n} of 6 players here. Everyone presses Ready.`;
  renderInvites();
}
$('#readyBtn').onclick = () => { cur.ready = !cur.ready; net.send('ready', { ready: cur.ready }); renderLobby(); };
$('#enterBtn').onclick = () => { net.send('go'); show('map'); };
$('#lobbyChar').onclick = () => openCreator(false);
$('#copyCode').onclick = () => navigator.clipboard?.writeText(cur.save.code).then(() => toast('Code copied'), () => toast(cur.save.code));
$('#shareCode').onclick = () => {
  const url = location.origin + location.pathname + '?join=' + cur.save.code;
  const text = `Join my MAAYA room "${cur.save.name}" — code ${cur.save.code}`;
  if (navigator.share) navigator.share({ title: 'MAAYA', text, url }).catch(() => {});
  else navigator.clipboard?.writeText(text + ' ' + url).then(() => toast('Invite link copied'));
};
$('#inviteBtn').onclick = () => { cur.inviteOpen = !cur.inviteOpen; $('#invitePanel').classList.toggle('show', cur.inviteOpen); renderInvites(); };
$('#inviteClose').onclick = () => { cur.inviteOpen = false; $('#invitePanel').classList.remove('show'); };
function renderInvites() {
  if (!cur.inviteOpen) return;
  const here = new Set([...cur.peers.values()].map((p) => p.uid));
  const fl = friends.list();
  $('#inviteList').innerHTML = fl.length ? fl.map((f) => friendRow(f, here.has(f.uid) ? '<span class="chip">here</span>' : `<button class="chip" data-inv="${esc(f.uid)}">Invite</button>`)).join('')
    : '<p class="hint" style="margin:0">No friends yet. After playing with someone, tap + Friend on their card.</p>';
  $$('[data-inv]').forEach((b) => (b.onclick = async () => {
    b.disabled = true; b.textContent = '…';
    startPresence();
    const ok = await presence.invite(b.dataset.inv, cur.save.code, cur.save.name);
    toast(ok ? 'Invite sent' : 'They are not online right now. Use Share to send the code.');
    b.disabled = false; b.textContent = 'Invite';
  }));
}
function leaveRoom(silent) {
  net.close(); cur.save = null; cur.peers.clear(); cur.ready = false;
  rebuildLobbyChars(); $('#invitePanel').classList.remove('show'); cur.inviteOpen = false;
  if (!silent) show('rooms');
}
$('#leaveBtn').onclick = () => leaveRoom();
addEventListener('pagehide', () => net.close());

// ---------------------------------------------------------------- map
const PTS = Array.from({ length: 10 }, (_, i) => [70 + i * 95.5, 210 + Math.sin(i * 1.15 + 0.4) * 120]);
function renderMap() {
  const s = cur.save; if (!s) return;
  const ri = cur.realm, R = REALMS[ri];
  setRealmTheme(ri);
  $('#mapPair').textContent = roster().map((p) => p.name).join(' · ');
  $('#realmTabs').innerHTML = REALMS.map((r, i) => `<button class="realm-tab ${i === ri ? 'on' : ''} ${i * 10 + 1 > s.level ? 'locked' : ''}" style="--rc:${r.color}" data-r="${i}">${i * 10 + 1 > s.level ? '🔒 ' : ''}${i + 1}. ${esc(r.name)}</button>`).join('');
  $$('#realmTabs [data-r]').forEach((b) => (b.onclick = () => { cur.realm = +b.dataset.r; hideBrief(); renderMap(); }));
  $('#realmName').textContent = R.name; $('#realmTag').textContent = R.tag;
  setTimeout(() => $('.realm-tab.on')?.scrollIntoView({ inline: 'center', block: 'nearest' }), 50);
  let d = `M${PTS[0][0]},${PTS[0][1]}`;
  for (let i = 1; i < 10; i++) { const [x0, y0] = PTS[i - 1], [x1, y1] = PTS[i], mx = (x0 + x1) / 2; d += ` C${mx},${y0} ${mx},${y1} ${x1},${y1}`; }
  $('#pathSvg').innerHTML = `<path d="${d}" fill="none" stroke="rgba(255,255,255,.12)" stroke-width="10" stroke-linecap="round"/><path d="${d}" fill="none" stroke="${R.color}" stroke-width="3" stroke-dasharray="2 12" stroke-linecap="round" opacity=".85"/>`;
  $('#nodes').innerHTML = LEVELS.slice(ri * 10, ri * 10 + 10).map((L, i) => {
    const st = s.done[L.n] || 0, open = L.n <= s.level, cls = st ? 'done' : open ? 'open' : 'locked';
    return `<button class="node ${cls} ${i === 9 ? 'boss' : ''}" style="left:${PTS[i][0] / 10}%;top:${(PTS[i][1] / 420) * 100}%" data-n="${L.n}">
      ${open ? L.n : '<span class="lk">🔒</span>'}${st ? `<span class="st">${'★'.repeat(st)}</span>` : ''}<small>${esc(L.title)}</small></button>`;
  }).join('');
  $$('#nodes [data-n]').forEach((b) => (b.onclick = () => { const n = +b.dataset.n; if (n > s.level) return toast('Clear the earlier gates first'); openBrief(n); }));
}
function openBrief(n) {
  const L = LEVELS[n - 1], st = cur.save.done[n] || 0, np = roster().length;
  cur.sel = n;
  $('#briefNum').textContent = `Gate ${n} of ${GATE_COUNT}`; $('#briefTitle').textContent = L.title;
  const G = gateClass(n), meta = gateMeta(n, Math.max(2, np));
  $('#briefCoop').textContent = '🧩 ' + meta.puzzles.join(' · ') + (n % 10 === 0 ? '  ·  ⚔ Guardian gate' : ''); $('#briefText').textContent = L.mystery;
  $('#briefMeta').textContent = `${np} players · time limit ${fmt(meta.time)} · ◆ diamonds hidden${n % 3 === 0 ? ' · ◆ shop stall' : ''}`;
  $('#briefStars').textContent = st ? '★'.repeat(st) + '☆'.repeat(3 - st) : 'Not cleared yet';
  $('#beginBtn').disabled = np < 2 || !G; $('#beginBtn').textContent = !G ? 'Coming soon' : np < 2 ? 'Needs 2+ players' : 'Begin together';
  $('#brief').classList.add('show');
}
const hideBrief = () => $('#brief').classList.remove('show');
$('#briefClose').onclick = hideBrief;
$('#beginBtn').onclick = () => { net.send('start', { n: cur.sel, cp: 0 }); startLevel(cur.sel, 0, false); };
$('#mapBack').onclick = () => { hideBrief(); show('lobby'); renderLobby(); };

// ---------------------------------------------------------------- playing
const hud = {
  objective(n, total, title, text) { $('#objStep').textContent = `Step ${n} of ${total}`; $('#objTitle').textContent = title; $('#objText').textContent = text; },
  say(text, name) { if (name) $('#bubbleName').textContent = name; $('#bubbleText').textContent = text; $('#bubble').classList.toggle('show', !!text); },
  bubbleAt(x, y, vis) { const b = $('#bubble'); b.style.left = x + 'px'; b.style.top = Math.max(70, y) + 'px'; b.style.visibility = vis ? '' : 'hidden'; },
  hint(t) { if ($('#playHint').textContent !== t) $('#playHint').textContent = t; },
  timer(t) { const s = fmt(t); const el = $('#timer'); if (el.textContent !== s) { el.textContent = s; el.style.color = t < 20 ? '#ff8a7a' : ''; } },
  diamonds(a, b) { $('#diaHud').textContent = `◆ ${a}/${b}`; },
  toast,
  joy(on, x, y, kx, ky) { const j = $('#joy'); j.style.display = on ? 'block' : 'none'; if (on) { j.style.left = x + 'px'; j.style.top = y + 'px'; $('#joyKnob').style.transform = `translate(${kx}px,${ky}px)`; } },
  shopPrompt(on) { $('#shopBtn').classList.toggle('show', on); },
  openShop() { openCreator(true); },
};
$('#shopBtn').onclick = () => hud.openShop();
$('#jumpBtn').addEventListener('pointerdown', (e) => { e.preventDefault(); cur.level && cur.level.jump(cur.level.me); });

function levelPlayers() { return cur.demo ? cur.demo.players : roster(); }
function isLevelHost() {
  if (cur.demo) return true;
  if (net.mode === 'online') return net.isHub;
  return roster()[0].id === me.id; // local test mode: lowest id runs the puzzle
}
function startLevel(n, cp, dropIn) {
  const G = gateClass(n); if (!G) { toast('This gate is still being built'); return; }
  if (cur.level) { cur.level.exit(); cur.level = null; }
  $('#finish').classList.remove('show'); $('#failBox').classList.remove('show'); hideBrief();
  cur.gate = n; setRealmTheme(LEVELS[n - 1].realm);
  show('play');
  $('#playTag').textContent = cur.demo ? `Preview · ${cur.demo.players.length - 1} AI partner${cur.demo.players.length > 2 ? 's' : ''}` : `${levelPlayers().length} players`;
  cur.level = new G(world, hud, {
    players: levelPlayers(), meId: me.id, isHost: isLevelHost(), net: cur.demo ? null : net, gate: n, checkpoint: cp, dropIn,
    seed: (cur.save?.code || 'demo') + n, onEnd: (r) => levelEnded(r),
  });
}
function levelEnded(r) {
  const n = r.gate;
  if (r.diamonds) { profile.update((p) => { p.diamonds += r.diamonds; }); }
  if (!r.win) {
    $('#failText').textContent = r.checkpoint ? 'You reached a 🚩 checkpoint. Try again from there?' : 'No checkpoint yet. Try the gate again from the start.';
    $('#failRetry').style.display = r.checkpoint ? '' : 'none';
    $('#failBox').classList.add('show'); cur.failCp = r.checkpoint; return;
  }
  if (cur.save) { const s = rooms.clear(cur.save.code, n, r.stars); if (s) cur.save = s; }
  $('#finEyebrow').textContent = `${REALMS[LEVELS[n - 1].realm].name} · Gate ${n}`;
  $('#finTitle').textContent = `${LEVELS[n - 1].title} — cleared`;
  $('#finStars').textContent = '★'.repeat(r.stars) + '☆'.repeat(3 - r.stars);
  $('#finText').textContent = `Time ${fmt(r.time)} · ◆ ${r.diamonds} diamond${r.diamonds === 1 ? '' : 's'} found (wallet ◆ ${profile.get().diamonds})`;
  const hasNext = !!gateClass(n + 1);
  $('#finNext').disabled = !hasNext; $('#finNext').textContent = hasNext ? `Next Gate ${n + 1} ▶` : `You finished all ${GATE_COUNT} gates!`;
  $('#finMap').textContent = cur.demo ? 'Menu' : 'Map';
  $('#finWait').textContent = cur.demo ? 'In the real game this progress is saved in your room.' : '';
  $('#finish').classList.add('show');
}
function leaveLevel(silent) {
  if (cur.level) { cur.level.exit(); cur.level = null; }
  if (cur.flight) { cur.flight.end && (cur.flight.onDone = () => {}); cur.flight.end(); cur.flight = null; }
  $('#finish').classList.remove('show'); $('#failBox').classList.remove('show'); hud.say(''); hud.shopPrompt(false);
  world.showMenuHeroes(true);
  if (silent) return;
  if (cur.demo) { cur.demo = null; show('title'); } else show('map');
}
$('#exitPlay').onclick = async () => {
  if (!cur.demo && !(await ask({ title: 'Leave this gate?', text: 'Everyone in the room goes back to the map. Progress in this gate is lost.', yes: 'Leave' }))) return;
  if (!cur.demo) net.send('tomap'); leaveLevel();
};
$('#finMap').onclick = () => { if (!cur.demo) net.send('tomap'); leaveLevel(); };
$('#failQuit').onclick = $('#finMap').onclick;
$('#finAgain').onclick = () => { if (!cur.demo) net.send('retry', { n: cur.gate, cp: 0 }); startLevel(cur.gate, 0, false); };
$('#failRestart').onclick = $('#finAgain').onclick;
$('#failRetry').onclick = () => { if (!cur.demo) net.send('retry', { n: cur.gate, cp: cur.failCp }); startLevel(cur.gate, cur.failCp, false); };
$('#finNext').onclick = () => { const n = cur.gate + 1; if (!cur.demo) net.send('next', { n }); flyTo(n); };

// Through the portal to the next gate
function flyTo(n) {
  if (cur.level) { cur.level.exit(); cur.level = null; }
  $('#finish').classList.remove('show'); $('#failBox').classList.remove('show'); hud.say(''); hud.shopPrompt(false);
  cur.gate = n;
  const R = REALMS[LEVELS[n - 1].realm];
  $$('.screen').forEach((s) => s.classList.remove('show'));
  cur.flight = new PortalFlight(world, levelPlayers(), [R.color, R.c2], () => {
    cur.flight = null;
    startLevel(n, 0, true);
    setTimeout(() => $('#flash').classList.remove('on'), 120);
  });
  cur.flight.onFlash = () => $('#flash').classList.add('on');
}

// ---------------------------------------------------------------- AI preview
const BOT_NAMES = ['Nila', 'Kiran', 'Meera', 'Arjun', 'Devi'];
function botLook(i) {
  const base = (me.look.base === 'soorya') === (i % 2 === 0) ? 'nila' : 'soorya';
  const L = lookCopy(DEFAULT_LOOK[base]);
  if (i >= 1) { const O = OPTIONS[base]; for (const k of Object.keys(L.colors)) { const opts = O.colors[k]; L.colors[k] = opts[(i + k.length) % Math.min(3, opts.length)]; } L.hair = 1 + (i % 2); }
  return L;
}
function renderDemo() {
  const n = cur.demoN || 2;
  $('#demoN').innerHTML = [2, 3, 4, 5, 6].map((k) => `<button class="${k === n ? 'on' : ''}" data-k="${k}">${k}</button>`).join('');
  $$('#demoN [data-k]').forEach((b) => (b.onclick = () => { cur.demoN = +b.dataset.k; renderDemo(); }));
  const showName = () => { const g = Math.max(1, Math.min(GATE_COUNT, +$('#demoGateN').value || 1)); const m = gateMeta(g, n); $('#demoGateName').textContent = `Gate ${g}: ${LEVELS[g - 1].title} — ${REALMS[LEVELS[g - 1].realm].name} · ${m.puzzles.join(' · ')} · ${fmt(m.time)}`; };
  $$('#demoGate [data-g]').forEach((b) => (b.onclick = () => { $('#demoGateN').value = b.dataset.g; showName(); }));
  $('#demoGateN').oninput = showName; showName();
}
$('#demoGo').onclick = () => {
  const n = cur.demoN || 2, g = Math.max(1, Math.min(GATE_COUNT, +$('#demoGateN').value || 1));
  const players = [{ id: me.id, uid: me.uid, name: me.name, look: me.look }];
  for (let i = 0; i < n - 1; i++) players.push({ id: 'bot' + i, name: BOT_NAMES[i] + ' (AI)', look: botLook(i), bot: true });
  cur.demo = { players };
  startLevel(g, 0, false);
};

// ---------------------------------------------------------------- settings
function renderSettings() {
  const st = settings.get();
  $$('#qSeg button').forEach((b) => b.classList.toggle('on', +b.dataset.q === st.quality));
  $$('#fpsSeg button').forEach((b) => b.classList.toggle('on', +b.dataset.f === st.fps));
  $('#sBloom').checked = st.bloom; $('#sShadows').checked = st.shadows; $('#sMotion').checked = st.motion;
}
function applySettings() { const st = settings.get(); world.setQuality(st.quality, st); world.fpsCap = st.fps; }
$$('#qSeg button').forEach((b) => (b.onclick = () => { settings.set({ ...settings.get(), quality: +b.dataset.q }); renderSettings(); applySettings(); }));
$$('#fpsSeg button').forEach((b) => (b.onclick = () => { settings.set({ ...settings.get(), fps: +b.dataset.f }); renderSettings(); applySettings(); }));
for (const [id, key] of [['#sBloom', 'bloom'], ['#sShadows', 'shadows'], ['#sMotion', 'motion']]) $(id).onchange = (e) => { settings.set({ ...settings.get(), [key]: e.target.checked }); applySettings(); };

// ---------------------------------------------------------------- boot
let menuChars = [];
function refreshMenuChars() { // the title pedestals show the two wardens; yours wears your look
  const mine = me.look.base;
  menuChars.forEach((c, i) => c.setLook(i === (mine === 'soorya' ? 0 : 1) ? me.look : DEFAULT_LOOK[i === 0 ? 'soorya' : 'nila']));
}
const tips = ['Waking the old gate…', 'Calling the wardens…', 'Lighting the braziers…', 'Filling the sea with stars…'];
let tp = 0; const tipT = setInterval(() => { $('#bootTip').textContent = tips[++tp % tips.length]; }, 900);
$('#bootFill').style.width = '10%';
loadChars((k) => ($('#bootFill').style.width = 10 + k * 60 + '%')).then(() => {
  world = new World($('#gl'));
  applySettings(); setRealmTheme(0);
  menuChars = [new Character(DEFAULT_LOOK.soorya), new Character(DEFAULT_LOOK.nila)];
  world.setMenuChars(menuChars); refreshMenuChars();
  creator = new Creator(world, $('#creator'), closeCreator);
  $('#bootFill').style.width = '100%';
  world.start();
  setTimeout(async () => {
    clearInterval(tipT); show('title');
    if (!me.name) await askName(); else startPresence();
    const j = new URLSearchParams(location.search).get('join');
    if (j) joinByCode(j);
  }, 600);
}).catch((e) => { console.error(e); $('#bootTip').textContent = 'Could not start: ' + e.message; });
// Android back button / gesture: step back through the menus instead of closing the app.
window.onBack = () => {
  if ($('#modal').classList.contains('show')) { $('#modalNo').click(); return true; }
  if ($('#creator').classList.contains('show')) { creator.close(false); return true; }
  if (cur.flight) return true;
  if (cur.level) { $('#exitPlay').click(); return true; }
  const back = { rooms: 'title', how: 'title', settings: 'title', demo: 'title', map: 'lobby' }[cur.screen];
  if (back) { show(back); return true; }
  if (cur.screen === 'lobby') { leaveRoom(); return true; }
  return false; // on the title screen: close the app
};
