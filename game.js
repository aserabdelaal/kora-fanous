'use strict';
/* ==========================================================================
   كورة — لعبة كرة قدم على المتصفح
   الجزء 1: الأساسيات، البيانات، الصوت، التخزين
   ========================================================================== */

const W = 1000, H = 640;
const FIELD = { x: 56, y: 64, w: 888, h: 512 };
const GOAL_H = 122;
const GOAL_TOP = H / 2 - GOAL_H / 2;
const GOAL_BOT = H / 2 + GOAL_H / 2;
const GOAL_DEPTH = 26;
const PR = 14;
const BR = 8;
const MID = H / 2;

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const lerp = (a, b, t) => a + (b - a) * t;
const rnd = (a, b) => a + Math.random() * (b - a);
const dist = (ax, ay, bx, by) => Math.hypot(ax - bx, ay - by);
const norm = (x, y) => { const l = Math.hypot(x, y) || 1; return [x / l, y / l]; };
const $ = (s) => document.querySelector(s);
const $$ = (s) => Array.from(document.querySelectorAll(s));
const AR = (n) => String(n).replace(/[0-9]/g, (d) => '٠١٢٣٤٥٦٧٨٩'[+d]);

/* مولد أرقام شبه عشوائي ثابت لكل فريق */
function seeded(seed) {
  let s = seed >>> 0;
  return function () {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

/* ===================== الفرق ===================== */
const TEAMS = [
  { id: 'portsaid', name: 'نادي بورسعيد', short: 'بورسعيد', c1: '#00a85a', c2: '#ffffff', c3: '#06381f' },
  { id: 'nile', name: 'نادي النيل', short: 'النيل', c1: '#1565c0', c2: '#ffffff', c3: '#0a2440' },
  { id: 'ahram', name: 'نادي الأهرام', short: 'الأهرام', c1: '#f9a825', c2: '#1b1b1b', c3: '#3a2a00' },
  { id: 'alex', name: 'نادي الإسكندرية', short: 'الإسكندرية', c1: '#c62828', c2: '#ffffff', c3: '#3d0a0a' },
  { id: 'said', name: 'نادي الصعيد', short: 'الصعيد', c1: '#6a1b9a', c2: '#ffe082', c3: '#26092f' },
  { id: 'canal', name: 'نادي القناة', short: 'القناة', c1: '#00838f', c2: '#ffffff', c3: '#00272b' },
  { id: 'sinai', name: 'نادي سيناء', short: 'سيناء', c1: '#2e7d32', c2: '#ffd54f', c3: '#0d2b10' },
  { id: 'waha', name: 'نادي الواحة', short: 'الواحة', c1: '#ef6c00', c2: '#1a237e', c3: '#3a1a00' },
];

const FIRST_NAMES = ['أحمد', 'محمد', 'مصطفى', 'كريم', 'عمرو', 'يوسف', 'طارق', 'حسام', 'سيف', 'زياد', 'مروان', 'إبراهيم', 'شادي', 'رامي', 'هشام', 'نادر', 'أيمن', 'باسم', 'خالد', 'محمود'];
const LAST_NAMES = ['عبد الله', 'السيد', 'فتحي', 'صبري', 'منصور', 'الشريف', 'الجندي', 'عادل', 'سليم', 'النجار', 'حمدي', 'رشدي', 'عوض', 'شعبان', 'قنديل', 'عبد الرحمن', 'درويش', 'الطحاوي', 'بدوي', 'الشامي'];

const SQUAD_ROLES = ['GK', 'DF', 'DF', 'MF', 'FW'];

function buildSquad(teamIdx) {
  const r = seeded(1000 + teamIdx * 77);
  const used = new Set();
  return SQUAD_ROLES.map((role, i) => {
    let name;
    do { name = FIRST_NAMES[(r() * FIRST_NAMES.length) | 0] + ' ' + LAST_NAMES[(r() * LAST_NAMES.length) | 0]; }
    while (used.has(name) && used.size < 60);
    used.add(name);
    const skill = 0.82 + r() * 0.3;
    return { role, name, num: role === 'GK' ? 1 : 2 + i + ((r() * 6) | 0), skill, speed: 0.94 + r() * 0.14 };
  });
}

/* ===================== الصوت ===================== */
const Sound = {
  ctx: null,
  on: true,
  master: null,
  init() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    this.master = this.ctx.createGain();
    this.master.gain.value = 0.5;
    this.master.connect(this.ctx.destination);
  },
  tone(freq, dur, type, vol, slideTo) {
    if (!this.on || !this.ctx) return;
    const t = this.ctx.currentTime;
    const o = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    o.type = type || 'sine';
    o.frequency.setValueAtTime(freq, t);
    if (slideTo) o.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol || 0.2, t + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(this.master);
    o.start(t); o.stop(t + dur + 0.02);
  },
  noise(dur, vol, filterFreq) {
    if (!this.on || !this.ctx) return;
    const ctx = this.ctx, t = ctx.currentTime;
    const len = Math.floor(ctx.sampleRate * dur);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = ctx.createBufferSource(); src.buffer = buf;
    const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = filterFreq || 900; bp.Q.value = 0.8;
    const g = ctx.createGain(); g.gain.value = vol || 0.2;
    src.connect(bp); bp.connect(g); g.connect(this.master);
    src.start(t);
  },
  kick(power) { this.noise(0.09, 0.18 + 0.2 * (power || 0.5), 260); this.tone(120, 0.07, 'triangle', 0.16, 60); },
  pass() { this.noise(0.05, 0.1, 700); },
  save() { this.noise(0.12, 0.22, 420); this.tone(90, 0.12, 'sine', 0.14, 60); },
  post() { this.tone(880, 0.22, 'triangle', 0.22, 620); },
  whistle() { this.tone(2100, 0.16, 'sine', 0.14, 2500); setTimeout(() => this.tone(2300, 0.22, 'sine', 0.12, 2050), 150); },
  goal() {
    if (!this.on || !this.ctx) return;
    const notes = [523, 659, 784, 1046];
    notes.forEach((f, i) => setTimeout(() => this.tone(f, 0.28, 'square', 0.13), i * 95));
    this.noise(0.9, 0.16, 1500);
    setTimeout(() => this.noise(1.4, 0.1, 800), 200);
  },
  ui() { this.tone(660, 0.06, 'sine', 0.08); },
};

/* ===================== التخزين ===================== */
const Store = {
  key: 'kora_save_v1',
  data: null,
  load() {
    if (this.data) return this.data;
    try { this.data = JSON.parse(localStorage.getItem(this.key)) || {}; } catch (e) { this.data = {}; }
    return this.data;
  },
  save() {
    try { localStorage.setItem(this.key, JSON.stringify(this.data || {})); } catch (e) {}
  },
  get(k, d) { const v = this.load()[k]; return v === undefined ? d : v; },
  set(k, v) { this.load()[k] = v; this.save(); },
};

/* ===================== الإعدادات ===================== */
const DIFF = [
  { key: 'easy', name: 'سهل', speed: 0.87, react: 0.32, passErr: 0.20, tackle: 0.34, gkReach: 34, gkSpeed: 140, gkSave: 0.56, gkErr: 58, shootRange: 310, press: 0.7, aim: 0.20 },
  { key: 'mid', name: 'متوسط', speed: 0.97, react: 0.15, passErr: 0.10, tackle: 0.55, gkReach: 42, gkSpeed: 180, gkSave: 0.76, gkErr: 26, shootRange: 350, press: 1.0, aim: 0.11 },
  { key: 'hard', name: 'صعب', speed: 1.07, react: 0.06, passErr: 0.04, tackle: 0.74, gkReach: 50, gkSpeed: 215, gkSave: 0.88, gkErr: 12, shootRange: 390, press: 1.3, aim: 0.05 },
];

const Settings = {
  get(k, d) { const s = Store.get('settings', {}); return s[k] === undefined ? d : s[k]; },
  set(k, v) { const s = Store.get('settings', {}); s[k] = v; Store.set('settings', s); },
};

/* ===================== الحالة العامة ===================== */
const G = {
  screen: 'menu',
  mode: 'quick',
  twoPlayer: false,
  diff: 1,
  halfLen: 120,
  match: null,
  players: [],
  ball: null,
  particles: [],
  cam: { shake: 0 },
  input: {
    p1: { x: 0, y: 0, shoot: false, pass: false, tackle: false, shootHeld: 0 },
    p2: { x: 0, y: 0, shoot: false, pass: false, tackle: false, shootHeld: 0 },
  },
  keys: {},
  paused: false,
  lastTime: 0,
  flash: 0,
  banner: null,
  toast: null,
};
'use strict';
/* الجزء 2: إنشاء المباراة + المدخلات */

function makePlayer(teamIdx, slot, side) {
  const sq = buildSquad(teamIdx)[slot];
  const team = TEAMS[teamIdx];
  const base = [
    { x: FIELD.x + 34, y: MID },
    { x: FIELD.x + 190, y: MID - 118 },
    { x: FIELD.x + 190, y: MID + 118 },
    { x: FIELD.x + 340, y: MID },
    { x: FIELD.x + 470, y: MID - 30 },
  ][slot];
  const home = side === 0 ? { x: base.x, y: base.y } : { x: W - base.x, y: H - base.y };
  return {
    teamIdx, side, slot, role: sq.role, name: sq.name, num: sq.num,
    x: home.x, y: home.y, vx: 0, vy: 0, dirX: side === 0 ? 1 : -1, dirY: 0,
    home, base, speed: 170 * sq.speed, skill: sq.skill, grace: 0,
    tackleTimer: 0, stun: 0, cooldown: 0, kickAnim: 0, aiTimer: 0, aiTarget: null,
  };
}

function newMatch(opts) {
  const o = opts || {};
  const teamA = o.teamA === undefined ? 0 : o.teamA;
  let teamB = o.teamB === undefined ? 1 : o.teamB;
  if (teamB === teamA) teamB = (teamA + 1) % TEAMS.length;
  G.twoPlayer = !!o.twoPlayer;
  G.diff = o.diff === undefined ? G.diff : o.diff;
  G.halfLen = o.halfLen === undefined ? G.halfLen : o.halfLen;
  G.players = [];
  for (let s = 0; s < 5; s++) G.players.push(makePlayer(teamA, s, 0));
  for (let s = 0; s < 5; s++) G.players.push(makePlayer(teamB, s, 1));
  G.ball = { x: W / 2, y: MID, vx: 0, vy: 0, owner: null, lastTouch: null, spin: 0, trail: [] };
  G.match = {
    teamA, teamB, twoPlayer: G.twoPlayer, diff: G.diff,
    scoreA: 0, scoreB: 0, clock: 0, half: 1, halfLen: G.halfLen,
    state: 'kickoff', stateTimer: 1.6, kickoffSide: 0,
    stats: { shotsA: 0, shotsB: 0, savesA: 0, savesB: 0, possA: 0, possB: 0, tacklesA: 0, tacklesB: 0 },
    controlledA: 3, controlledB: 3, lastGoalBy: null, finished: false,
    league: o.league || null, round: o.round || null,
    commentary: [], bannerTimer: 0,
  };
  resetPositions(0);
  return G.match;
}

function resetPositions(kickoffSide) {
  for (const p of G.players) {
    const f = p.side === 0 ? 1 : -1;
    const bx = p.side === 0 ? p.base.x : W - p.base.x;
    const by = p.side === 0 ? p.base.y : H - p.base.y;
    p.x = bx; p.y = by; p.vx = 0; p.vy = 0; p.stun = 0; p.tackleTimer = 0; p.cooldown = 0;
    p.dirX = p.side === 0 ? 1 : -1; p.dirY = 0;
    p.aiTimer = 0; p.aiTarget = null;
    // فريق يبدأ الهجمة يقرب من الكرة
    if (p.slot === 3 || p.slot === 4) {
      if (p.side === kickoffSide) { p.x = W / 2 + (p.side === 0 ? -60 : 60); p.y = MID + (p.slot === 3 ? -40 : 40); }
    }
  }
  const b = G.ball;
  b.x = W / 2; b.y = MID; b.vx = 0; b.vy = 0; b.owner = null; b.lastTouch = null; b.trail = [];
  const kicker = G.players.find((p) => p.side === kickoffSide && p.slot === 3);
  if (kicker) { kicker.x = W / 2 + (kickoffSide === 0 ? -26 : 26); kicker.y = MID; b.owner = kicker; }
}

function teamOf(side) { return side === 0 ? G.match.teamA : G.match.teamB; }

function activePlayer(side) {
  if (side === 0) return G.players[G.match.controlledA];
  return G.players[5 + G.match.controlledB];
}

function nearestToBall(side, excludeGK) {
  let best = null, bd = 1e9;
  for (const p of G.players) {
    if (p.side !== side) continue;
    if (excludeGK && p.role === 'GK') continue;
    const d = dist(p.x, p.y, G.ball.x, G.ball.y);
    if (d < bd) { bd = d; best = p; }
  }
  return best;
}

function switchControlled(side) {
  const cur = activePlayer(side);
  const cand = nearestToBall(side, true);
  if (!cand) return;
  if (G.ball.owner && G.ball.owner.side === side && G.ball.owner.role !== 'GK') {
    const idx = G.players.indexOf(G.ball.owner);
    if (side === 0) G.match.controlledA = idx; else G.match.controlledB = idx - 5;
    return;
  }
  if (cand === cur) {
    const list = G.players.filter((p) => p.side === side && p.role !== 'GK' && p !== cur);
    if (!list.length) return;
    list.sort((a, b) => dist(a.x, a.y, G.ball.x, G.ball.y) - dist(b.x, b.y, G.ball.x, G.ball.y));
    const pick = list[0];
    if (side === 0) G.match.controlledA = G.players.indexOf(pick); else G.match.controlledB = G.players.indexOf(pick) - 5;
    return;
  }
  if (side === 0) G.match.controlledA = G.players.indexOf(cand); else G.match.controlledB = G.players.indexOf(cand) - 5;
}

function autoSwitchForPossession() {
  if (G.match && G.match.noHuman) return;
  const b = G.ball;
  if (b.owner && b.owner.side === 0 && b.owner.role !== 'GK' && b.owner !== G.players[G.match.controlledA]) {
    if (!G.match.manualHold) G.match.controlledA = G.players.indexOf(b.owner);
  }
  if (b.owner && b.owner.side === 1 && G.twoPlayer && b.owner.role !== 'GK' && b.owner !== G.players[5 + G.match.controlledB]) {
    G.match.controlledB = G.players.indexOf(b.owner) - 5;
  }
}
'use strict';
/* الجزء 3: الحركة والكرة والأفعال */

function goalX(side) { return side === 0 ? FIELD.x + FIELD.w : FIELD.x; }
function attackDir(side) { return side === 0 ? 1 : -1; }

function kickBall(p, dx, dy, power, kind) {
  const b = G.ball;
  b.owner = null; b.lastTouch = p;
  b.x = p.x + dx * (PR + BR + 2);
  b.y = p.y + dy * (PR + BR + 2);
  b.vx = dx * power; b.vy = dy * power;
  p.cooldown = 0.22; p.kickAnim = 0.18;
  Sound.kick(Math.min(1, power / 1100));
  if (kind === 'shot') {
    if (p.side === 0) G.match.stats.shotsA++; else G.match.stats.shotsB++;
  }
  spawnDust(b.x, b.y, 5);
}

function passTo(p, aimX, aimY, accuracy) {
  const mates = G.players.filter((q) => q.side === p.side && q !== p && q.role !== 'GK');
  if (!mates.length) return false;
  let best = null, bestScore = -1e9;
  for (const q of mates) {
    const dx = q.x - p.x, dy = q.y - p.y;
    const d = Math.hypot(dx, dy) || 1;
    if (d > 620) continue;
    const dot = (dx / d) * aimX + (dy / d) * aimY;
    const forward = (q.x - p.x) * attackDir(p.side) / 900;
    const score = dot * 2.2 + forward * 1.2 - d / 900;
    if (score > bestScore) { bestScore = score; best = q; }
  }
  if (!best) return false;
  let [dx, dy] = norm(best.x - p.x, best.y - p.y);
  const err = (Math.random() - 0.5) * 2 * (accuracy === undefined ? 0.06 : accuracy);
  const ang = Math.atan2(dy, dx) + err;
  dx = Math.cos(ang); dy = Math.sin(ang);
  const d = dist(p.x, p.y, best.x, best.y);
  const power = clamp(300 + d * 0.95, 360, 820);
  kickBall(p, dx, dy, power, 'pass');
  best.cooldown = 0;
  Sound.pass();
  return true;
}

function shoot(p, aimY, power, spread) {
  const gx = goalX(p.side);
  const corner = Math.random() < 0.55 ? (Math.random() < 0.5 ? GOAL_TOP + 26 : GOAL_BOT - 26) : MID;
  const gy = clamp(lerp(MID, corner, 0.75) + aimY * 80 + rnd(-1, 1) * 40, GOAL_TOP + 20, GOAL_BOT - 20);
  let [dx, dy] = norm(gx - p.x, gy - p.y);
  const ang = Math.atan2(dy, dx) + (Math.random() - 0.5) * 2 * (spread === undefined ? 0.06 : spread);
  dx = Math.cos(ang); dy = Math.sin(ang);
  const d = dist(p.x, p.y, gx, gy);
  const pw = clamp(power * (1 - d / 2600), 820, 1320);
  kickBall(p, dx, dy, pw, 'shot');
  G.ball.shotSeq = (G.ball.shotSeq || 0) + 1;
  say(Math.random() < 0.5 ? 'تسديدة!' : 'بيردها على المرمى!');
}

function tackle(p) {
  if (p.tackleTimer > 0 || p.cooldown > 0) return;
  p.tackleTimer = 0.34;
  p.cooldown = 0.5;
  const b = G.ball;
  const d = dist(p.x, p.y, b.x, b.y);
  if (d < 62) {
    if (b.owner && b.owner.side !== p.side) {
      const chance = DIFF[G.match.diff].tackle * (p.side === 0 ? 1 : 1);
      if (Math.random() < chance) {
        b.owner = null; b.lastTouch = p;
        const [dx, dy] = norm(b.x - p.x, b.y - p.y);
        b.vx = dx * 240 + rnd(-60, 60); b.vy = dy * 240 + rnd(-60, 60);
        if (p.side === 0) G.match.stats.tacklesA++;
        Sound.noise(0.12, 0.2, 500);
        say('تدخل قوي! الكرة اتحولت');
      } else {
        p.stun = 0.45;
      }
    } else if (!b.owner && d < 40) {
      b.lastTouch = p; b.owner = p;
    }
  }
}

function spawnDust(x, y, n) {
  for (let i = 0; i < n; i++) {
    G.particles.push({ x, y, vx: rnd(-70, 70), vy: rnd(-70, 70), life: 0.45, max: 0.45, c: '#d8f0c0', r: rnd(2, 4) });
  }
}

function movePlayer(p, dx, dy, dt, speedMul) {
  const sp = p.speed * (speedMul || 1);
  const accel = 1500;
  p.vx += (dx * sp - p.vx) * Math.min(1, accel * dt / sp);
  p.vy += (dy * sp - p.vy) * Math.min(1, accel * dt / sp);
  if (dx || dy) { const [nx, ny] = norm(dx, dy); p.dirX = nx; p.dirY = ny; }
}

function updatePlayers(dt) {
  const M = G.match;
  for (const p of G.players) {
    p.cooldown = Math.max(0, p.cooldown - dt);
    p.stun = Math.max(0, p.stun - dt);
    p.kickAnim = Math.max(0, p.kickAnim - dt);
    p.grace = Math.max(0, (p.grace || 0) - dt);
    p.passCd = Math.max(0, (p.passCd || 0) - dt);
    if (p.tackleTimer > 0) p.tackleTimer = Math.max(0, p.tackleTimer - dt);
    if (p.stun > 0) { p.vx *= 0.9; p.vy *= 0.9; }
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    const minX = FIELD.x + 6, maxX = FIELD.x + FIELD.w - 6;
    const minY = FIELD.y + 6, maxY = FIELD.y + FIELD.h - 6;
    if (p.x < minX) { p.x = minX; p.vx = 0; }
    if (p.x > maxX) { p.x = maxX; p.vx = 0; }
    if (p.y < minY) { p.y = minY; p.vy = 0; }
    if (p.y > maxY) { p.y = maxY; p.vy = 0; }
  }
  // تباعد بين اللاعبين
  for (let i = 0; i < G.players.length; i++) {
    for (let j = i + 1; j < G.players.length; j++) {
      const a = G.players[i], b = G.players[j];
      const dx = b.x - a.x, dy = b.y - a.y;
      const d = Math.hypot(dx, dy);
      const min = PR * 1.85;
      if (d > 0.01 && d < min) {
        const push = (min - d) / 2;
        const [nx, ny] = [dx / d, dy / d];
        a.x -= nx * push; a.y -= ny * push;
        b.x += nx * push; b.y += ny * push;
      }
    }
  }
  if (M.state === 'play') {
    // ملكية الكرة عند الاقتراب
    const b = G.ball;
    if (!b.owner) {
      let cand = null, cd = 1e9;
      for (const p of G.players) {
        if (p.cooldown > 0 || p.stun > 0 || p.role === 'GK') continue;
        const d = dist(p.x, p.y, b.x, b.y);
        if (d < PR + BR + 8 && d < cd) { cd = d; cand = p; }
      }
      if (cand && Math.hypot(b.vx, b.vy) < 760) {
        b.owner = cand; b.vx *= 0.2; b.vy *= 0.2; b.lastTouch = cand; cand.grace = 0.45;
      }
    }
    // ضغط: الخصم القريب بياخد الكرة
    if (b.owner) {
      const own = b.owner;
      for (const q of G.players) {
        if (q.side === own.side || q.stun > 0 || q.cooldown > 0) continue;
        const d = dist(q.x, q.y, b.x, b.y);
        if (d < PR + BR + 8) {
          const pSteal = (q.tackleTimer > 0 ? 6 : 1.15) * (own.grace > 0 ? 0.25 : 1) * dt;
          if (Math.random() < pSteal) {
            b.owner = q; b.vx = 0; b.vy = 0; b.lastTouch = q;
            q.cooldown = 0.12; own.cooldown = 0.4; q.grace = 0.3;
            Sound.noise(0.06, 0.12, 620);
            break;
          }
        }
      }
    }
  }
}

function updateBall(dt) {
  const b = G.ball;
  if (b.owner) {
    const p = b.owner;
    const ahead = p.tackleTimer > 0 ? 26 : 20;
    const tx = p.x + p.dirX * ahead, ty = p.y + p.dirY * ahead;
    b.x = lerp(b.x, tx, Math.min(1, 22 * dt));
    b.y = lerp(b.y, ty, Math.min(1, 22 * dt));
    b.vx = p.vx; b.vy = p.vy;
    b.spin += Math.hypot(p.vx, p.vy) * dt * 0.02;
  } else {
    b.x += b.vx * dt; b.y += b.vy * dt;
    const damp = Math.pow(0.42, dt);
    b.vx *= damp; b.vy *= damp;
    b.spin += Math.hypot(b.vx, b.vy) * dt * 0.01;
    if (Math.hypot(b.vx, b.vy) < 6) { b.vx = 0; b.vy = 0; }
  }
  // الجدران (كرة صالة): ارتداد من الخطوط الجانبية، ما عدا فتحة المرمى
  const l = FIELD.x + BR, r = FIELD.x + FIELD.w - BR;
  const t = FIELD.y + BR, bo = FIELD.y + FIELD.h - BR;
  const throughMouth = b.y > GOAL_TOP + BR && b.y < GOAL_BOT - BR;
  if (!throughMouth) {
    if (b.x < l) { b.x = l; b.vx = Math.abs(b.vx) * 0.72; }
    if (b.x > r) { b.x = r; b.vx = -Math.abs(b.vx) * 0.72; }
  }
  if (b.y < t) { b.y = t; b.vy = Math.abs(b.vy) * 0.72; }
  if (b.y > bo) { b.y = bo; b.vy = -Math.abs(b.vy) * 0.72; }
  // داخل الشبكة
  const inNetL = b.x < FIELD.x, inNetR = b.x > FIELD.x + FIELD.w;
  if (inNetL || inNetR) {
    if (b.y < GOAL_TOP + BR) { b.y = GOAL_TOP + BR; b.vy = Math.abs(b.vy) * 0.5; }
    if (b.y > GOAL_BOT - BR) { b.y = GOAL_BOT - BR; b.vy = -Math.abs(b.vy) * 0.5; }
    const minX = FIELD.x - GOAL_DEPTH + BR, maxX = FIELD.x + FIELD.w + GOAL_DEPTH - BR;
    if (b.x < minX) { b.x = minX; b.vx = Math.abs(b.vx) * 0.3; }
    if (b.x > maxX) { b.x = maxX; b.vx = -Math.abs(b.vx) * 0.3; }
  }
  // القوائم
  for (const gx of [FIELD.x, FIELD.x + FIELD.w]) {
    for (const gy of [GOAL_TOP, GOAL_BOT]) {
      const d = dist(b.x, b.y, gx, gy);
      if (d < BR + 4) {
        const [nx, ny] = norm(b.x - gx, b.y - gy);
        b.x = gx + nx * (BR + 4); b.y = gy + ny * (BR + 4);
        const dot = b.vx * nx + b.vy * ny;
        b.vx -= 2 * dot * nx; b.vy -= 2 * dot * ny;
        b.vx *= 0.8; b.vy *= 0.8;
        Sound.post();
      }
    }
  }
  // أثر الكرة
  b.trail.push({ x: b.x, y: b.y });
  if (b.trail.length > 12) b.trail.shift();
}

function checkGoal() {
  const M = G.match, b = G.ball;
  if (M.state !== 'play') return;
  if (b.y < GOAL_TOP || b.y > GOAL_BOT) return;
  if (b.x < FIELD.x - 6 && b.x > FIELD.x - GOAL_DEPTH - 12) goalFor(1);
  else if (b.x > FIELD.x + FIELD.w + 6 && b.x < FIELD.x + FIELD.w + GOAL_DEPTH + 12) goalFor(0);
}

function goalFor(side) {
  const M = G.match;
  if (side === 0) M.scoreA++; else M.scoreB++;
  M.lastGoalBy = side;
  M.state = 'goal'; M.stateTimer = 3.2;
  M.bannerTimer = 2.6;
  G.flash = 0.6;
  Sound.goal();
  for (let i = 0; i < 60; i++) {
    G.particles.push({
      x: rnd(W * 0.2, W * 0.8), y: rnd(60, 300), vx: rnd(-60, 60), vy: rnd(40, 180),
      life: rnd(1.2, 2.4), max: 2.4, c: ['#ffd54f', '#ffffff', '#7ce38b', '#ff8a65'][(Math.random() * 4) | 0], r: rnd(3, 6),
    });
  }
  const who = side === 0 ? TEAMS[M.teamA].short : TEAMS[M.teamB].short;
  const lines = ['هدف! ' + who + ' بيسجل', 'شبكة! هدف رائع لـ' + who, 'جووول! ' + who + ' بيفتح النتيجة', 'هدف ولا أروع من ' + who];
  say(lines[(Math.random() * lines.length) | 0], true);
  if (M.league) M.league.pending = M.league.pending || {};
}
'use strict';
/* الجزء 4: الذكاء الاصطناعي وحارس المرمى ولعب اللاعب */

function oppNearest(p) {
  let best = null, bd = 1e9;
  for (const q of G.players) {
    if (q.side === p.side) continue;
    const d = dist(p.x, p.y, q.x, q.y);
    if (d < bd) { bd = d; best = q; }
  }
  return { p: best, d: bd };
}

function updateGK(p, dt) {
  const D = DIFF[G.match.diff];
  const b = G.ball;
  const homeX = p.side === 0 ? FIELD.x + 30 : FIELD.x + FIELD.w - 30;
  const speed = Math.hypot(b.vx, b.vy);

  // خطأ تقدير جديد مع كل تسديدة
  if (p.errShot !== (b.shotSeq || 0)) { p.errShot = b.shotSeq || 0; p.err = rnd(-1, 1) * D.gkErr; }

  let ty = clamp(b.y, GOAL_TOP - 6, GOAL_BOT + 6);
  const towardGoal = p.side === 0 ? b.vx < -60 : b.vx > 60;
  if (towardGoal && !b.owner) {
    const t = (homeX - b.x) / (b.vx || 1);
    if (t > 0 && t < 1.8) ty = clamp(b.y + b.vy * t + p.err, GOAL_TOP - 22, GOAL_BOT + 22);
  }
  let tx = homeX;
  if (dist(b.x, b.y, homeX, MID) < 150 && (!b.owner || b.owner.side !== p.side)) tx = homeX + (p.side === 0 ? 14 : -14);

  const dx = tx - p.x, dy = ty - p.y;
  const d = Math.hypot(dx, dy) || 1;
  const step = Math.min(d, D.gkSpeed * dt);
  p.x += (dx / d) * step;
  p.y += (dy / d) * step;
  p.x = clamp(p.x, FIELD.x + 8, FIELD.x + FIELD.w - 8);
  p.vx = 0; p.vy = 0;
  p.dirX = p.side === 0 ? 1 : -1;

  const stepLen = speed * dt;
  const near = dist(p.x, p.y, b.x, b.y);
  // محاولة تصدي واحدة لكل تسديدة
  if (!b.owner && speed > 200 && near < D.gkReach + stepLen * 0.6) {
    if (p.attemptShot !== (b.shotSeq || 0)) {
      p.attemptShot = b.shotSeq || 0;
      if (Math.random() < D.gkSave) {
        const away = p.side === 0 ? 1 : -1;
        b.owner = null;
        b.vx = away * rnd(340, 620);
        b.vy = rnd(-340, 340);
        b.x += away * 14;
        if (p.side === 0) G.match.stats.savesA++; else G.match.stats.savesB++;
        Sound.save();
        say(['إنقاذ رائع من الحارس!', 'الحارس بيطير وبيحولها!', 'تصدي مذهل!', 'حارس المرمى أنقذ فريقه!'][(Math.random() * 4) | 0]);
        spawnDust(b.x, b.y, 8);
      }
    }
  }
  // التقاط الكرة الهادية القريبة
  if (!b.owner && speed < 220 && near < 28) {
    b.owner = p; b.vx = 0; b.vy = 0;
    p.holdTimer = 0.85;
  }
  if (p.holdTimer > 0) {
    p.holdTimer -= dt;
    if (p.holdTimer <= 0) {
      const dir = p.side === 0 ? 1 : -1;
      kickBall(p, dir * 0.9, rnd(-0.4, 0.4), 720, 'pass');
      say('الحارس بيبدأ الهجمة');
    }
  }
}

function formationTarget(p, b, mode) {
  const fwd = attackDir(p.side);
  const line = { GK: 0, DF: -215, MF: -60, FW: 150 }[p.role] || 0;
  let tx = clamp(b.x + fwd * line, FIELD.x + 34, FIELD.x + FIELD.w - 34);
  let ty = clamp(p.home.y + (b.y - MID) * 0.3, FIELD.y + 26, FIELD.y + FIELD.h - 26);
  if (mode === 'defend') tx = clamp(tx - fwd * 40, FIELD.x + 34, FIELD.x + FIELD.w - 34);
  if (mode === 'attack' && p.role === 'FW') ty = clamp(ty + (p.slot === 4 ? (b.y > MID ? -70 : 70) : 0), FIELD.y + 26, FIELD.y + FIELD.h - 26);
  return { x: tx, y: ty };
}

function aiThink(p, D) {
  const M = G.match, b = G.ball;
  const ownBall = b.owner === p;
  const gx = goalX(p.side);
  const dGoal = dist(p.x, p.y, gx, MID);

  if (ownBall) {
    const near = oppNearest(p);
    const inBox = dGoal < 250;
    if (p.cooldown <= 0 && Math.abs(p.y - MID) < 285 && (inBox || (dGoal < D.shootRange * 1.25 && near.d > 65))) {
      if (Math.random() < (inBox ? 0.34 : 0.12)) {
        shoot(p, clamp((MID - p.y) / 140, -1, 1) + rnd(-D.aim, D.aim), 1050, 0.03 + D.aim);
        return;
      }
    }
    if (near.d < 90 && p.passCd <= 0 && p.cooldown <= 0 && Math.random() < 0.7) {
      const [ax, ay] = norm(gx - p.x, MID - p.y);
      if (passTo(p, ax, ay, D.passErr)) { p.passCd = 1.1; return; }
    }
    let [dx, dy] = norm(gx - p.x, MID - p.y);
    if (near.p && near.d < 95) {
      const [ox, oy] = norm(p.x - near.p.x, p.y - near.p.y);
      dx = dx * 0.55 + ox * 0.85; dy = dy * 0.55 + oy * 0.85;
      const [nx, ny] = norm(dx, dy); dx = nx; dy = ny;
    }
    p.target = { x: p.x + dx * 170, y: p.y + dy * 170 };
    return;
  }

  const chaser = nearestToBall(p.side, true);
  if (b.owner && b.owner.side !== p.side) {
    const carrier = b.owner;
    if (p === chaser) {
      p.target = { x: carrier.x + carrier.vx * 0.1, y: carrier.y + carrier.vy * 0.1 };
      if (dist(p.x, p.y, b.x, b.y) < 58 && p.cooldown <= 0 && Math.random() < 0.6 + D.press * 0.2) tackle(p);
    } else {
      p.target = formationTarget(p, b, 'defend');
    }
    return;
  }

  if (b.owner && b.owner.side === p.side) {
    p.target = formationTarget(p, b, 'attack');
    return;
  }

  if (p === chaser) {
    p.target = { x: b.x + b.vx * 0.18, y: b.y + b.vy * 0.18 };
  } else {
    p.target = formationTarget(p, b, 'attack');
  }
}

function aiUpdate(dt) {
  const D = DIFF[G.match.diff];
  const b = G.ball;
  for (const p of G.players) {
    if (p.role === 'GK') continue;
    const human = (p.side === 0) || (G.match.twoPlayer && p.side === 1);
    if (human && p === activePlayer(p.side)) continue;
    p.think = (p.think || 0) - dt;
    if (p.think <= 0) { p.think = 0.09 + D.react; aiThink(p, D); }
    const t = p.target || p.home;
    let dx = t.x - p.x, dy = t.y - p.y;
    const d = Math.hypot(dx, dy);
    if (d < 6) { movePlayer(p, 0, 0, dt, 1); continue; }
    dx /= d; dy /= d;
    const speedMul = D.speed * (p.role === 'FW' ? 1.02 : 1) * (G.ball.owner === p ? 1.07 : 1);
    movePlayer(p, dx, dy, dt, speedMul);
  }
}

function handleHuman(side, inp, dt) {
  if (G.match && G.match.noHuman) return;
  const p = activePlayer(side);
  if (!p) return;
  const M = G.match;
  const prev = inp._prev || {};
  const hasBall = G.ball.owner === p;

  if (p.role !== 'GK') {
    movePlayer(p, inp.x, inp.y, dt, 1.06);
  }

  // تدخل
  if (inp.tackle && !prev.tackle) tackle(p);

  // تمرير / تبديل
  if (inp.pass && !prev.pass) {
    if (hasBall) {
      let ax = inp.x, ay = inp.y;
      if (!ax && !ay) { ax = p.dirX; ay = p.dirY; }
      const [nx, ny] = norm(ax, ay);
      if (!passTo(p, nx, ny, 0.05)) switchControlled(side);
    } else {
      switchControlled(side);
    }
  }

  // تسديد مع شحن
  if (inp.shoot) {
    inp._charge = (inp._charge || 0) + dt;
  } else if (prev.shoot) {
    if (hasBall && p.cooldown <= 0) {
      const power = clamp(820 + (inp._charge || 0) * 520, 820, 1350);
      shoot(p, clamp(inp.y, -1, 1), power, 0.04);
    }
    inp._charge = 0;
  }
  inp._prev = { shoot: inp.shoot, pass: inp.pass, tackle: inp.tackle };
}
'use strict';
/* الجزء 5: الرسم */

let canvas, ctx, view = { s: 1, ox: 0, oy: 0, w: 0, h: 0, rot: false };

function setupCanvas() {
  canvas = $('#pitch');
  ctx = canvas.getContext('2d');
  resizeCanvas();
  window.addEventListener('resize', resizeCanvas);
  window.addEventListener('orientationchange', () => setTimeout(resizeCanvas, 200));
}

function resizeCanvas() {
  if (!canvas) return;
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const rect = canvas.getBoundingClientRect();
  view.w = rect.width; view.h = rect.height;
  canvas.width = Math.max(1, Math.floor(rect.width * dpr));
  canvas.height = Math.max(1, Math.floor(rect.height * dpr));
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  const portrait = rect.height > rect.width * 1.05;
  view.rot = portrait;
  if (portrait) {
    // الملعب بيتلف في الوضع الطولي عشان ياخد أكبر مساحة
    const s = Math.min(rect.width / H, rect.height / W);
    view.s = s;
    view.ox = (rect.width - H * s) / 2;
    view.oy = (rect.height - W * s) / 2;
  } else {
    const s = Math.min(rect.width / W, rect.height / H);
    view.s = s;
    view.ox = (rect.width - W * s) / 2;
    view.oy = (rect.height - H * s) / 2;
  }
}

function w2s(x, y) {
  if (view.rot) return [view.ox + (H - y) * view.s, view.oy + x * view.s];
  return [view.ox + x * view.s, view.oy + y * view.s];
}

function drawPitch() {
  const { s } = view;
  ctx.save();
  if (view.rot) {
    ctx.translate(view.ox + H * s, view.oy);
    ctx.rotate(Math.PI / 2);
  } else {
    ctx.translate(view.ox, view.oy);
  }
  ctx.scale(s, s);

  // نجيلة
  const stripes = 10;
  for (let i = 0; i < stripes; i++) {
    ctx.fillStyle = i % 2 ? '#1f7a3f' : '#1a6b37';
    ctx.fillRect(FIELD.x + (FIELD.w / stripes) * i, FIELD.y, FIELD.w / stripes + 0.5, FIELD.h);
  }
  // إضاءة خفيفة
  const g = ctx.createRadialGradient(W / 2, MID, 80, W / 2, MID, 620);
  g.addColorStop(0, 'rgba(255,255,255,0.10)');
  g.addColorStop(1, 'rgba(0,0,0,0.22)');
  ctx.fillStyle = g;
  ctx.fillRect(FIELD.x, FIELD.y, FIELD.w, FIELD.h);

  ctx.strokeStyle = 'rgba(255,255,255,0.85)';
  ctx.lineWidth = 3;
  ctx.strokeRect(FIELD.x, FIELD.y, FIELD.w, FIELD.h);

  // خط المنتصف ودائرة المنتصف
  ctx.beginPath(); ctx.moveTo(W / 2, FIELD.y); ctx.lineTo(W / 2, FIELD.y + FIELD.h); ctx.stroke();
  ctx.beginPath(); ctx.arc(W / 2, MID, 70, 0, Math.PI * 2); ctx.stroke();
  ctx.beginPath(); ctx.arc(W / 2, MID, 5, 0, Math.PI * 2); ctx.fillStyle = 'rgba(255,255,255,0.9)'; ctx.fill();

  // مناطق الجزاء والحراس
  for (const side of [0, 1]) {
    const gx = side === 0 ? FIELD.x : FIELD.x + FIELD.w;
    const dir = side === 0 ? 1 : -1;
    ctx.strokeRect(side === 0 ? gx : gx - 132, MID - 150, 132, 300);
    ctx.strokeRect(side === 0 ? gx : gx - 52, MID - 92, 52, 184);
    ctx.beginPath(); ctx.arc(gx + dir * 96, MID, 4, 0, Math.PI * 2); ctx.fillStyle = 'rgba(255,255,255,0.9)'; ctx.fill();
    // قوس منطقة الجزاء
    ctx.beginPath();
    ctx.arc(gx + dir * 96, MID, 62, side === 0 ? -Math.PI / 2.6 : Math.PI - Math.PI / 2.6, side === 0 ? Math.PI / 2.6 : Math.PI + Math.PI / 2.6);
    ctx.stroke();
    // أقواس الكورنر
    for (const cy of [FIELD.y, FIELD.y + FIELD.h]) {
      ctx.beginPath();
      ctx.arc(gx, cy, 14, 0, Math.PI * 2);
      ctx.stroke();
    }
  }

  // المرمى والشبكة
  for (const side of [0, 1]) {
    const gx = side === 0 ? FIELD.x : FIELD.x + FIELD.w;
    const dir = side === 0 ? -1 : 1;
    ctx.save();
    ctx.strokeStyle = 'rgba(255,255,255,0.55)';
    ctx.lineWidth = 1.2;
    const bx = gx + dir * GOAL_DEPTH;
    for (let i = 0; i <= 7; i++) {
      const yy = GOAL_TOP + (GOAL_H / 7) * i;
      ctx.beginPath(); ctx.moveTo(gx, yy); ctx.lineTo(bx, yy); ctx.stroke();
    }
    for (let i = 0; i <= 5; i++) {
      const xx = gx + (dir * GOAL_DEPTH / 5) * i;
      ctx.beginPath(); ctx.moveTo(xx, GOAL_TOP); ctx.lineTo(xx, GOAL_BOT); ctx.stroke();
    }
    ctx.strokeStyle = '#f4f7f4';
    ctx.lineWidth = 5;
    ctx.beginPath(); ctx.moveTo(gx, GOAL_TOP); ctx.lineTo(gx, GOAL_BOT); ctx.stroke();
    ctx.restore();
  }
  ctx.restore();
}

function drawPlayer(p, isControlled) {
  const [x, y] = w2s(p.x, p.y);
  const s = view.s;
  const r = PR * s;
  const team = TEAMS[p.teamIdx];

  // ظل
  ctx.fillStyle = 'rgba(0,0,0,0.28)';
  ctx.beginPath(); ctx.ellipse(x + 3, y + r * 0.75, r * 0.95, r * 0.42, 0, 0, Math.PI * 2); ctx.fill();

  // حلقة اللاعب المتحكم فيه
  if (isControlled) {
    ctx.beginPath();
    ctx.arc(x, y, r + 6, 0, Math.PI * 2);
    ctx.strokeStyle = 'rgba(255,213,79,0.95)';
    ctx.lineWidth = 3;
    ctx.stroke();
  }

  // الجسم
  ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fillStyle = p.role === 'GK' ? '#2b2b2b' : team.c1;
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = p.role === 'GK' ? '#ffe082' : team.c2;
  ctx.stroke();

  // شريط القميص
  ctx.save();
  ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.clip();
  ctx.fillStyle = team.c2;
  ctx.globalAlpha = 0.55;
  ctx.fillRect(x - r, y - r * 0.22, r * 2, r * 0.44);
  ctx.restore();

  // الرقم
  ctx.fillStyle = p.role === 'GK' ? '#ffe082' : team.c3;
  ctx.font = `bold ${Math.max(8, r * 0.95)}px system-ui, sans-serif`;
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(String(p.num), x, y + 1);

  // اسم اللاعب المتحكم فيه
  if (isControlled) {
    ctx.font = `bold ${Math.max(9, 13 * s)}px system-ui, sans-serif`;
    ctx.fillStyle = 'rgba(0,0,0,0.55)';
    const label = p.name;
    const tw = ctx.measureText(label).width;
    ctx.fillRect(x - tw / 2 - 5, y - r - 22, tw + 10, 16);
    ctx.fillStyle = '#fff';
    ctx.fillText(label, x, y - r - 14);
  }
}

function drawBall() {
  const b = G.ball;
  const [x, y] = w2s(b.x, b.y);
  const s = view.s;
  const r = BR * s;

  // أثر
  for (let i = 0; i < b.trail.length; i++) {
    const t = b.trail[i];
    const [tx, ty] = w2s(t.x, t.y);
    ctx.globalAlpha = (i / b.trail.length) * 0.18;
    ctx.fillStyle = '#ffffff';
    ctx.beginPath(); ctx.arc(tx, ty, r * 0.7, 0, Math.PI * 2); ctx.fill();
  }
  ctx.globalAlpha = 1;

  ctx.fillStyle = 'rgba(0,0,0,0.3)';
  ctx.beginPath(); ctx.ellipse(x + 2, y + r * 0.8, r * 0.9, r * 0.4, 0, 0, Math.PI * 2); ctx.fill();

  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(b.spin);
  ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI * 2);
  ctx.fillStyle = '#ffffff'; ctx.fill();
  ctx.strokeStyle = '#bdbdbd'; ctx.lineWidth = 1; ctx.stroke();
  ctx.fillStyle = '#212121';
  ctx.beginPath(); ctx.arc(0, 0, r * 0.34, 0, Math.PI * 2); ctx.fill();
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2;
    ctx.beginPath();
    ctx.arc(Math.cos(a) * r * 0.66, Math.sin(a) * r * 0.66, r * 0.2, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function drawParticles(dt) {
  for (let i = G.particles.length - 1; i >= 0; i--) {
    const p = G.particles[i];
    p.life -= dt;
    if (p.life <= 0) { G.particles.splice(i, 1); continue; }
    p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 120 * dt;
    const [x, y] = w2s(p.x, p.y);
    ctx.globalAlpha = Math.max(0, p.life / p.max);
    ctx.fillStyle = p.c;
    ctx.beginPath(); ctx.arc(x, y, p.r * view.s, 0, Math.PI * 2); ctx.fill();
  }
  ctx.globalAlpha = 1;
}

function render(dt) {
  if (!ctx) return;
  ctx.clearRect(0, 0, view.w, view.h);
  ctx.fillStyle = '#0b1512';
  ctx.fillRect(0, 0, view.w, view.h);

  ctx.save();
  if (G.cam.shake > 0) {
    ctx.translate(rnd(-1, 1) * G.cam.shake * 8, rnd(-1, 1) * G.cam.shake * 8);
    G.cam.shake = Math.max(0, G.cam.shake - dt * 2.2);
  }
  drawPitch();

  const M = G.match;
  if (M) {
    for (const p of G.players) {
      if (p.role === 'GK') continue;
      drawPlayer(p, p === activePlayer(p.side) && (p.side === 0 || M.twoPlayer || false));
    }
    for (const p of G.players) if (p.role === 'GK') drawPlayer(p, false);
    drawBall();
    // شحن التسديد
    const act = activePlayer(0);
    if (act && G.input.p1.shoot && G.ball.owner === act) {
      const [x, y] = w2s(act.x, act.y);
      const ch = Math.min(1, (G.input.p1._charge || 0) / 0.7);
      ctx.beginPath();
      ctx.arc(x, y, PR * view.s + 10, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * ch);
      ctx.strokeStyle = '#ff5252'; ctx.lineWidth = 4; ctx.stroke();
    }
  }
  drawParticles(dt);
  ctx.restore();

  if (G.flash > 0) {
    ctx.fillStyle = `rgba(255,255,255,${G.flash * 0.35})`;
    ctx.fillRect(0, 0, view.w, view.h);
    G.flash = Math.max(0, G.flash - dt * 1.6);
  }
}
'use strict';
/* الجزء 6: سير المباراة + الدوري */

function say(text, big) {
  const el = $('#commentary');
  if (!el) return;
  el.textContent = text;
  el.classList.remove('show');
  void el.offsetWidth;
  el.classList.add('show');
  clearTimeout(say._t);
  say._t = setTimeout(() => el.classList.remove('show'), big ? 3600 : 2600);
  if (Settings.get('voice', false) && window.speechSynthesis) {
    try {
      const u = new SpeechSynthesisUtterance(text);
      u.lang = 'ar-EG'; u.rate = 1.05;
      window.speechSynthesis.speak(u);
    } catch (e) {}
  }
}

function fmtClock(sec) {
  const m = Math.floor(sec / 60), s = Math.floor(sec % 60);
  return m + ':' + (s < 10 ? '0' + s : s);
}

function startKickoff(side) {
  const M = G.match;
  M.state = 'kickoff';
  M.stateTimer = 1.5;
  M.kickoffSide = side;
  resetPositions(side);
  switchControlled(0);
  if (M.twoPlayer) switchControlled(1);
}

function beginPlay() {
  const M = G.match;
  M.state = 'play';
  Sound.whistle();
  say('يلا بينا!');
}

function endHalf() {
  const M = G.match;
  Sound.whistle();
  if (M.half === 1) {
    M.state = 'halftime';
    M.half = 2;
    M.clock = 0;
    showScreen('halftime');
  } else {
    endMatch();
  }
}

function endMatch() {
  const M = G.match;
  M.state = 'end';
  M.finished = true;
  Sound.whistle();
  showResult();
}

function tickMatch(dt) {
  const M = G.match;
  if (!M) return;
  if (M.state === 'kickoff') {
    M.stateTimer -= dt;
    if (M.stateTimer <= 0) beginPlay();
  } else if (M.state === 'goal') {
    M.stateTimer -= dt;
    if (M.stateTimer <= 0) startKickoff(M.lastGoalBy === 0 ? 1 : 0);
  } else if (M.state === 'play') {
    M.clock += dt;
    if (G.ball.owner) {
      if (G.ball.owner.side === 0) M.stats.possA += dt; else M.stats.possB += dt;
    }
    if (M.clock >= M.halfLen) endHalf();
  }
}

/* ===================== الدوري ===================== */
const League = {
  fixtures(n) {
    const ids = Array.from({ length: n }, (_, i) => i);
    const rounds = [];
    const half = n / 2;
    let arr = ids.slice();
    for (let r = 0; r < n - 1; r++) {
      const round = [];
      for (let i = 0; i < half; i++) {
        const a = arr[i], b = arr[n - 1 - i];
        round.push(r % 2 === 0 ? [a, b] : [b, a]);
      }
      rounds.push(round);
      arr = [arr[0], arr[n - 1], ...arr.slice(1, n - 1)];
    }
    return rounds;
  },
  create(teamIdx, diff, halfLen) {
    const table = TEAMS.map((t, i) => ({ i, p: 0, w: 0, d: 0, l: 0, gf: 0, ga: 0, pts: 0 }));
    return { teamIdx, diff, halfLen, round: 0, table, fixtures: this.fixtures(TEAMS.length), results: [], season: 1, done: false };
  },
  load() { return Store.get('league', null); },
  save(l) { Store.set('league', l); },
  sortTable(t) {
    t.sort((a, b) => b.pts - a.pts || (b.gf - b.ga) - (a.gf - a.ga) || b.gf - a.gf || a.i - b.i);
    return t;
  },
  applyResult(l, a, b, ga, gb) {
    const ta = l.table[a], tb = l.table[b];
    ta.p++; tb.p++;
    ta.gf += ga; ta.ga += gb; tb.gf += gb; tb.ga += ga;
    if (ga > gb) { ta.w++; tb.l++; ta.pts += 3; }
    else if (ga < gb) { tb.w++; ta.l++; tb.pts += 3; }
    else { ta.d++; tb.d++; ta.pts++; tb.pts++; }
  },
  simOther(l, roundIdx, skipPair) {
    const round = l.fixtures[roundIdx];
    for (const [a, b] of round) {
      if (skipPair && ((a === skipPair[0] && b === skipPair[1]) || (a === skipPair[1] && b === skipPair[0]))) continue;
      const strA = 0.5 + ((a * 37) % 11) / 10;
      const strB = 0.5 + ((b * 53) % 11) / 10;
      let ga = 0, gb = 0;
      const chances = 9;
      for (let i = 0; i < chances; i++) {
        if (Math.random() < 0.32 * strA) ga++;
        if (Math.random() < 0.32 * strB) gb++;
      }
      ga = Math.min(ga, 6); gb = Math.min(gb, 6);
      this.applyResult(l, a, b, ga, gb);
      l.results.push({ round: roundIdx, a, b, ga, gb });
    }
  },
  playerPair(l) {
    const round = l.fixtures[l.round];
    return round.find((m) => m[0] === l.teamIdx || m[1] === l.teamIdx) || round[0];
  },
  commitPlayerResult(l, ga, gb) {
    const pair = this.playerPair(l);
    const homeIsPlayer = pair[0] === l.teamIdx;
    const pa = homeIsPlayer ? ga : gb;
    const pb = homeIsPlayer ? gb : ga;
    this.applyResult(l, pair[0], pair[1], pa, pb);
    l.results.push({ round: l.round, a: pair[0], b: pair[1], ga: pa, gb: pb });
    this.simOther(l, l.round, pair);
    l.round++;
    if (l.round >= l.fixtures.length) l.done = true;
    this.save(l);
  },
};
'use strict';
/* الجزء 7: الواجهة والتحكم والحلقة الرئيسية */

const Screens = ['menu', 'setup', 'league', 'halftime', 'result', 'pause', 'help'];
let setupMode = 'quick';
let selectedTeam = 0;
let deferredPrompt = null;

function showScreen(name) {
  for (const s of Screens) {
    const el = $('#screen-' + s);
    if (el) el.classList.toggle('active', s === name);
  }
  G.screen = name;
  document.body.classList.toggle('in-match', name === null || name === 'match');
  const showTouch = (name === null || name === 'match');
  $('#touch').classList.toggle('hidden', !showTouch);
  $('#hud').classList.toggle('hidden', !showTouch);
  if (name === 'league') renderLeague();
}

function hideScreens() {
  for (const s of Screens) {
    const el = $('#screen-' + s);
    if (el) el.classList.remove('active');
  }
  G.screen = 'match';
  document.body.classList.toggle('two', !!(G.match && G.match.twoPlayer));
  $('#touch').classList.remove('hidden');
  $('#hud').classList.remove('hidden');
}

/* ===== إعداد الفريق ===== */
function buildTeamGrid() {
  const grid = $('#team-grid');
  grid.innerHTML = '';
  TEAMS.forEach((t, i) => {
    const b = document.createElement('button');
    b.className = 'team-card' + (i === selectedTeam ? ' sel' : '');
    b.dataset.i = i;
    b.innerHTML = `<span class="kit" style="background:${t.c1};border-color:${t.c2}"></span><span class="tn">${t.name}</span>`;
    b.addEventListener('click', () => {
      selectedTeam = i;
      $$('.team-card').forEach((c) => c.classList.toggle('sel', +c.dataset.i === i));
      Sound.ui();
    });
    grid.appendChild(b);
  });
}

function openSetup(mode) {
  setupMode = mode;
  buildTeamGrid();
  $('#setup-title').textContent = mode === 'league' ? 'اختر فريقك في الدوري' : 'اختر فريقك';
  $('#setup-start').textContent = mode === 'league' ? 'ابدأ الدوري' : 'ابدأ المباراة';
  showScreen('setup');
}

/* ===== شاشة الدوري ===== */
function renderLeague() {
  const l = League.load();
  if (!l) return;
  const sorted = League.sortTable(l.table.slice());
  const rows = sorted.map((r, idx) => {
    const t = TEAMS[r.i];
    const me = r.i === l.teamIdx ? ' me' : '';
    return `<tr class="${me}"><td>${AR(idx + 1)}</td><td class="tn-cell"><span class="kit sm" style="background:${t.c1};border-color:${t.c2}"></span>${t.short}</td>
      <td>${AR(r.p)}</td><td>${AR(r.w)}</td><td>${AR(r.d)}</td><td>${AR(r.l)}</td><td>${AR(r.gf)}:${AR(r.ga)}</td><td><b>${AR(r.pts)}</b></td></tr>`;
  }).join('');
  $('#league-table').innerHTML = `<thead><tr><th>#</th><th>الفريق</th><th>لعب</th><th>ف</th><th>ت</th><th>خ</th><th>أهداف</th><th>نقاط</th></tr></thead><tbody>${rows}</tbody>`;
  const pair = League.playerPair(l);
  const opp = pair[0] === l.teamIdx ? pair[1] : pair[0];
  $('#league-info').innerHTML = l.done
    ? `<b>الموسم خلص.</b> ${TEAMS[sorted[0].i].name} بطل الدوري.`
    : `الجولة ${AR(l.round + 1)} من ${AR(l.fixtures.length)} — مباراتك ضد <b>${TEAMS[opp].name}</b>`;
  $('#btn-play-round').textContent = l.done ? 'موسم جديد' : 'العب الجولة';
}

function startLeagueMatch() {
  const l = League.load();
  if (!l) return;
  if (l.done) {
    const nl = League.create(selectedTeam, G.diff, G.halfLen);
    League.save(nl);
    renderLeague();
    return;
  }
  const pair = League.playerPair(l);
  const opp = pair[0] === l.teamIdx ? pair[1] : pair[0];
  const meIsHome = pair[0] === l.teamIdx;
  newMatch({
    teamA: meIsHome ? l.teamIdx : opp,
    teamB: meIsHome ? opp : l.teamIdx,
    diff: l.diff, halfLen: l.halfLen, league: l,
  });
  G.mySide = meIsHome ? 0 : 1;
  hideScreens();
  updateHudStatic();
  startKickoff(0);
  say('الجولة ' + AR(l.round + 1) + ' — يلا!');
}

/* ===== النتيجة ===== */
function showResult() {
  const M = G.match;
  const a = TEAMS[M.teamA], b = TEAMS[M.teamB];
  const sa = M.scoreA, sb = M.scoreB;
  const totalPoss = M.stats.possA + M.stats.possB || 1;
  $('#result-score').textContent = AR(sa) + ' - ' + AR(sb);
  $('#result-teams').innerHTML = `<span class="rt"><span class="kit" style="background:${a.c1};border-color:${a.c2}"></span>${a.name}</span>
    <span class="rt"><span class="kit" style="background:${b.c1};border-color:${b.c2}"></span>${b.name}</span>`;
  const winner = sa === sb ? 'تعادل' : (sa > sb ? a.name + ' كسب' : b.name + ' كسب');
  $('#result-title').textContent = winner;
  $('#result-stats').innerHTML = `
    <div class="stat"><span>الاستحواذ</span><b>${AR(Math.round((M.stats.possA / totalPoss) * 100))}% — ${AR(Math.round((M.stats.possB / totalPoss) * 100))}%</b></div>
    <div class="stat"><span>تسديدات</span><b>${AR(M.stats.shotsA)} — ${AR(M.stats.shotsB)}</b></div>
    <div class="stat"><span>تصديات</span><b>${AR(M.stats.savesA)} — ${AR(M.stats.savesB)}</b></div>
    <div class="stat"><span>تدخلات</span><b>${AR(M.stats.tacklesA)} — ${AR(M.stats.tacklesB)}</b></div>`;
  const l = M.league;
  if (l) {
    const ga = G.mySide === 0 ? sa : sb;
    const gb = G.mySide === 0 ? sb : sa;
    League.commitPlayerResult(l, ga, gb);
    $('#btn-result-league').classList.remove('hidden');
  } else {
    $('#btn-result-league').classList.add('hidden');
    const st = Store.get('career', { played: 0, wins: 0, goals: 0 });
    st.played++; st.goals += (G.mySide === 0 ? sa : sb);
    if ((G.mySide === 0 ? sa : sb) > (G.mySide === 0 ? sb : sa)) st.wins++;
    Store.set('career', st);
  }
  showScreen('result');
}

/* ===== HUD ===== */
function updateHudStatic() {
  const M = G.match;
  if (!M) return;
  const a = TEAMS[M.teamA], b = TEAMS[M.teamB];
  $('#name-a').textContent = a.short;
  $('#name-b').textContent = b.short;
  $('#name-a').style.color = a.c1;
  $('#name-b').style.color = b.c1;
}

let hudCache = '';
function updateHud() {
  const M = G.match;
  if (!M) return;
  const key = M.scoreA + '|' + M.scoreB + '|' + Math.floor(M.clock) + '|' + M.half;
  if (key === hudCache) return;
  hudCache = key;
  $('#score-a').textContent = AR(M.scoreA);
  $('#score-b').textContent = AR(M.scoreB);
  $('#clock').textContent = fmtClock(M.clock).replace(/[0-9]/g, (d) => '٠١٢٣٤٥٦٧٨٩'[+d]);
  $('#half-label').textContent = M.half === 1 ? 'الشوط الأول' : 'الشوط الثاني';
}

/* ===== التحكم باللمس ===== */
const touch = { sticks: {}, buttons: {} };

function setupTouch() {
  const zone = $('#touch');
  const mkStick = (stickEl, knobEl, side, maxR) => {
    let id = null, cx = 0, cy = 0;
    const start = (e) => {
      if (id !== null) return;
      id = e.pointerId;
      const r = stickEl.getBoundingClientRect();
      cx = r.left + r.width / 2; cy = r.top + r.height / 2;
      stickEl.classList.add('active');
      move(e);
      e.preventDefault();
    };
    const move = (e) => {
      if (e.pointerId !== id) return;
      let dx = e.clientX - cx, dy = e.clientY - cy;
      const d = Math.hypot(dx, dy);
      if (d > maxR) { dx = dx / d * maxR; dy = dy / d * maxR; }
      knobEl.style.transform = `translate(${dx}px, ${dy}px)`;
      const inp = side === 0 ? G.input.p1 : G.input.p2;
      let nx = dx / maxR, ny = dy / maxR;
      if (view.rot) { const t = nx; nx = ny; ny = -t; }
      inp.x = nx; inp.y = ny;
      if (Math.hypot(inp.x, inp.y) < 0.18) { inp.x = 0; inp.y = 0; }
      e.preventDefault();
    };
    const end = (e) => {
      if (e.pointerId !== id) return;
      id = null;
      knobEl.style.transform = 'translate(0,0)';
      const inp = side === 0 ? G.input.p1 : G.input.p2;
      inp.x = 0; inp.y = 0;
      stickEl.classList.remove('active');
    };
    stickEl.addEventListener('pointerdown', start);
    stickEl.addEventListener('pointermove', move);
    stickEl.addEventListener('pointerup', end);
    stickEl.addEventListener('pointercancel', end);
    stickEl.addEventListener('pointerleave', end);
  };

  mkStick($('#stick1'), $('#knob1'), 0, 46);
  mkStick($('#stick2'), $('#knob2'), 1, 40);

  const bindBtn = (el, side, key) => {
    if (!el) return;
    const on = (e) => {
      const inp = side === 0 ? G.input.p1 : G.input.p2;
      inp[key] = true;
      el.classList.add('down');
      e.preventDefault();
    };
    const off = (e) => {
      const inp = side === 0 ? G.input.p1 : G.input.p2;
      inp[key] = false;
      el.classList.remove('down');
    };
    el.addEventListener('pointerdown', on);
    el.addEventListener('pointerup', off);
    el.addEventListener('pointercancel', off);
    el.addEventListener('pointerleave', off);
  };
  bindBtn($('#btn-shoot'), 0, 'shoot');
  bindBtn($('#btn-pass'), 0, 'pass');
  bindBtn($('#btn-tackle'), 0, 'tackle');
  bindBtn($('#btn-shoot2'), 1, 'shoot');
  bindBtn($('#btn-pass2'), 1, 'pass');
  bindBtn($('#btn-tackle2'), 1, 'tackle');

  // سحب أي مكان في النص الشمال يحرك العصا
  const leftZone = $('#zone-left');
  leftZone.addEventListener('pointerdown', (e) => {
    const st = $('#stick1');
    const r = st.getBoundingClientRect();
    st.style.left = (e.clientX - 46) + 'px';
    st.style.bottom = 'auto';
    st.style.top = (e.clientY - 46) + 'px';
    st.dispatchEvent(new PointerEvent('pointerdown', { pointerId: e.pointerId, clientX: e.clientX, clientY: e.clientY, bubbles: true }));
  });
}

/* ===== لوحة المفاتيح ===== */
function setupKeys() {
  const map = {
    ArrowUp: ['p1', 'y', -1], ArrowDown: ['p1', 'y', 1], ArrowLeft: ['p1', 'x', -1], ArrowRight: ['p1', 'x', 1],
    KeyZ: ['p1', 'shoot'], KeyX: ['p1', 'pass'], KeyC: ['p1', 'tackle'],
    KeyW: ['p2', 'y', -1], KeyS: ['p2', 'y', 1], KeyA: ['p2', 'x', -1], KeyD: ['p2', 'x', 1],
    KeyJ: ['p2', 'shoot'], KeyK: ['p2', 'pass'], KeyL: ['p2', 'tackle'],
    Space: ['p1', 'shoot'],
  };
  const set = (code, down) => {
    const m = map[code];
    if (!m) return;
    const inp = m[0] === 'p1' ? G.input.p1 : G.input.p2;
    if (m.length === 3) {
      const v = down ? m[2] : 0;
      if (view.rot) {
        if (m[1] === 'x') { inp.y = -v; inp._kx = v; }
        else { inp.x = v; inp._ky = v; }
      } else {
        inp[m[1]] = v;
      }
    } else {
      inp[m[1]] = down;
    }
    if (code === 'Escape') return;
    G.keys[code] = down;
  };
  window.addEventListener('keydown', (e) => {
    if (e.code === 'Escape') { togglePause(); e.preventDefault(); return; }
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) e.preventDefault();
    set(e.code, true);
  });
  window.addEventListener('keyup', (e) => set(e.code, false));
}

function togglePause() {
  if (G.screen !== 'match') return;
  G.paused = !G.paused;
  showScreen(G.paused ? 'pause' : 'match');
  if (!G.paused) hideScreens();
}

/* ===== المشاركة والتثبيت ===== */
function shareGame() {
  const url = 'https://aserabdelaal.github.io/kora-fanous/';
  const text = 'لعبة كورة — العب كورة على موبايلك، مجانًا ومن غير حساب: ' + url;
  if (navigator.share) {
    navigator.share({ title: 'كورة', text: 'لعبة كورة على موبايلك', url }).catch(() => {});
  } else {
    window.open('https://wa.me/?text=' + encodeURIComponent(text), '_blank');
  }
}

function setupInstall() {
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    deferredPrompt = e;
    $('#btn-install').classList.remove('hidden');
  });
  $('#btn-install').addEventListener('click', async () => {
    if (!deferredPrompt) {
      alert('التثبيت بيظهر لما تفتح اللعبة من اللينك على الموبايل. من قائمة المتصفح اختار «إضافة إلى الشاشة الرئيسية».');
      return;
    }
    deferredPrompt.prompt();
    await deferredPrompt.userChoice;
    deferredPrompt = null;
    $('#btn-install').classList.add('hidden');
  });
}

/* ===== الحلقة الرئيسية ===== */
function loop(ts) {
  const dt = Math.min(0.05, (ts - (G.lastTime || ts)) / 1000);
  G.lastTime = ts;
  if (G.match && !G.paused && (G.screen === 'match')) {
    if (G.match.state === 'play' || G.match.state === 'kickoff' || G.match.state === 'goal') {
      handleHuman(0, G.input.p1, dt);
      if (G.match.twoPlayer) handleHuman(1, G.input.p2, dt);
      aiUpdate(dt);
      updatePlayers(dt);
      updateBall(dt);
      for (const p of G.players) if (p.role === 'GK') updateGK(p, dt);
      autoSwitchForPossession();
      checkGoal();
      tickMatch(dt);
      updateHud();
    }
  }
  if (G.match) render(dt);
  requestAnimationFrame(loop);
}

/* ===== الأزرار ===== */
function wireUI() {
  const on = (sel, ev, fn) => { const el = $(sel); if (el) el.addEventListener(ev, fn); };
  const click = (sel, fn) => on(sel, 'click', fn);

  click('#btn-quick', () => { Sound.init(); Sound.ui(); openSetup('quick'); });
  click('#btn-league', () => {
    Sound.init(); Sound.ui();
    const l = League.load();
    if (l) { renderLeague(); showScreen('league'); } else { openSetup('league'); }
  });
  click('#btn-settings', () => { Sound.ui(); showScreen('help'); });
  click('#btn-help-close', () => showScreen('menu'));
  click('#btn-back-menu', () => showScreen('menu'));
  click('#btn-setup-back', () => showScreen('menu'));
  click('#btn-share', shareGame);
  click('#btn-share2', shareGame);
  click('#btn-share3', shareGame);

  on('#diff-row', 'click', (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    G.diff = +b.dataset.d;
    Settings.set('diff', G.diff);
    $$('#diff-row button').forEach((x) => x.classList.toggle('sel', x === b));
    Sound.ui();
  });
  on('#half-row', 'click', (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    G.halfLen = +b.dataset.m * 60;
    Settings.set('halves', +b.dataset.m);
    $$('#half-row button').forEach((x) => x.classList.toggle('sel', x === b));
    Sound.ui();
  });
  on('#two-row', 'click', (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    G.twoPlayer = b.dataset.p === '2';
    $$('#two-row button').forEach((x) => x.classList.toggle('sel', x === b));
    Sound.ui();
  });

  click('#setup-start', () => {
    Sound.init(); Sound.ui();
    if (setupMode === 'league') {
      const l = League.create(selectedTeam, G.diff, G.halfLen);
      League.save(l);
      G.mySide = 0;
      renderLeague();
      showScreen('league');
    } else {
      newMatch({ teamA: selectedTeam, teamB: (selectedTeam + 1 + ((Math.random() * 6) | 0)) % TEAMS.length, diff: G.diff, halfLen: G.halfLen, twoPlayer: G.twoPlayer });
      G.mySide = 0;
      hideScreens();
      updateHudStatic();
      startKickoff(0);
      say('يلا بينا! ' + TEAMS[G.match.teamA].short + ' ضد ' + TEAMS[G.match.teamB].short);
    }
  });

  click('#btn-play-round', () => { Sound.ui(); startLeagueMatch(); });
  click('#btn-league-back', () => showScreen('menu'));
  click('#btn-reset-league', () => {
    if (confirm('تحب تبدأ الدوري من الأول؟')) { Store.set('league', null); showScreen('menu'); }
  });

  click('#btn-second-half', () => { hideScreens(); startKickoff(1); });
  click('#btn-resume', () => { G.paused = false; hideScreens(); });
  click('#btn-quit', () => { G.paused = false; G.match = null; showScreen('menu'); });
  click('#btn-pause', togglePause);
  click('#btn-again', () => {
    const m = G.match;
    newMatch({ teamA: m.teamA, teamB: m.teamB, diff: m.diff, halfLen: m.halfLen, twoPlayer: m.twoPlayer });
    G.mySide = 0;
    hideScreens(); updateHudStatic(); startKickoff(0);
  });
  click('#btn-result-menu', () => { G.match = null; showScreen('menu'); });
  click('#btn-result-league', () => { G.match = null; renderLeague(); showScreen('league'); });

  $$('#help input[type=checkbox]').forEach((cb) => {
    const k = cb.dataset.set;
    cb.checked = Settings.get(k, k === 'sound');
    cb.addEventListener('change', () => {
      Settings.set(k, cb.checked);
      if (k === 'sound') { Sound.on = cb.checked; if (cb.checked) Sound.init(); }
    });
  });
  Sound.on = Settings.get('sound', true);
}

/* ===== الإقلاع ===== */
function boot() {
  setupCanvas();
  setupTouch();
  setupKeys();
  wireUI();
  setupInstall();
  Sound.on = Settings.get('sound', true);
  G.diff = Settings.get('diff', 1);
  G.halfLen = Settings.get('halves', 2) * 60;
  $$('#diff-row button').forEach((b) => b.classList.toggle('sel', +b.dataset.d === G.diff));
  $$('#half-row button').forEach((b) => b.classList.toggle('sel', +b.dataset.m === Math.round(G.halfLen / 60)));
  const l = League.load();
  $('#btn-league').textContent = l && !l.done ? 'كمّل الدوري' : 'الدوري';
  showScreen('menu');
  requestAnimationFrame(loop);
  if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
    navigator.serviceWorker.register('sw.js').catch(() => {});
  }
  window.addEventListener('resize', () => { hudCache = ''; });
}

document.addEventListener('DOMContentLoaded', boot);

/* خطافات للاختبار الآلي — نفس مسار مدخلات اللمس */
window.__kora = {
  G,
  startQuick(opts) {
    const o = opts || {};
    newMatch({ teamA: o.teamA || 0, teamB: o.teamB || 1, diff: o.diff === undefined ? 1 : o.diff, halfLen: o.halfLen || 60 });
    G.mySide = 0;
    hideScreens(); updateHudStatic(); startKickoff(0);
    return true;
  },
  setInput(side, obj) {
    const inp = side === 0 ? G.input.p1 : G.input.p2;
    Object.assign(inp, obj);
  },
  state() {
    const M = G.match;
    return {
      screen: G.screen, state: M && M.state, scoreA: M && M.scoreA, scoreB: M && M.scoreB,
      clock: M && M.clock, half: M && M.half, shotsA: M && M.stats.shotsA, shotsB: M && M.stats.shotsB,
      savesA: M && M.stats.savesA, savesB: M && M.stats.savesB,
      ball: G.ball && { x: Math.round(G.ball.x), y: Math.round(G.ball.y), owner: G.ball.owner ? G.ball.owner.name : null },
      players: G.players.map((p) => ({ n: p.name, s: p.side, r: p.role, x: Math.round(p.x), y: Math.round(p.y) })),
    };
  },
  finishHalf() { if (G.match) { G.match.state = 'play'; G.match.stateTimer = 0; G.match.clock = G.match.halfLen; } },
  aiOnly() { if (G.match) { G.match.noHuman = true; G.match.controlledA = 0; } return true; },
  skipToEnd() { if (G.match) { G.match.half = 2; G.match.clock = G.match.halfLen; endMatch(); } },
};
