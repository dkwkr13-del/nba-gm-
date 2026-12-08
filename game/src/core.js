// Core utilities: seeded RNG with serializable state, IDs, ledger, helpers.
(function (G) {
  'use strict';
  let WBUF = new Float64Array(64); // shared scratch for RNG.weighted (re-entrancy safe: weights are read before any nested call)
  const VERSION = { game: '0.90.0', save: 3, engine: 'match-poss-1', rules: 'cba2023-v1' };

  // sfc32 RNG — state is 4 uint32s so it can be saved and restored exactly.
  class RNG {
    constructor(seed) {
      if (Array.isArray(seed)) { this.s = seed; return; }
      let h = 1779033703 ^ String(seed).length;
      const str = String(seed);
      for (let i = 0; i < str.length; i++) { h = Math.imul(h ^ str.charCodeAt(i), 3432918353); h = (h << 13) | (h >>> 19); }
      const next = () => { h = Math.imul(h ^ (h >>> 16), 2246822507); h = Math.imul(h ^ (h >>> 13), 3266489909); return (h ^= h >>> 16) >>> 0; };
      this.s = [next(), next(), next(), next()];
      for (let i = 0; i < 15; i++) this.next();
    }
    // state lives in four numeric fields (no array allocation per draw); `s` stays the serialisable view
    get s() { return [this._a >>> 0, this._b >>> 0, this._c >>> 0, this._d >>> 0]; }
    set s(v) { this._a = v[0] >>> 0; this._b = v[1] >>> 0; this._c = v[2] >>> 0; this._d = v[3] >>> 0; }
    next() {
      let a = this._a >>> 0, b = this._b >>> 0, c = this._c >>> 0, d = this._d >>> 0;
      let t = (a + b) | 0; a = b ^ (b >>> 9); b = (c + (c << 3)) | 0; c = (c << 21) | (c >>> 11); d = (d + 1) | 0; t = (t + d) | 0; c = (c + t) | 0;
      this._a = a; this._b = b; this._c = c; this._d = d;
      return (t >>> 0) / 4294967296;
    }
    state() { return this.s; }
    int(lo, hi) { return lo + Math.floor(this.next() * (hi - lo + 1)); }
    range(lo, hi) { return lo + this.next() * (hi - lo); }
    chance(p) { return this.next() < p; }
    pick(arr) { return arr[Math.floor(this.next() * arr.length)]; }
    normal(mu = 0, sd = 1) { let u = 0, v = 0; while (u === 0) u = this.next(); while (v === 0) v = this.next(); return mu + sd * Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); }
    weighted(items, wfn) {
      // v0.31: reuses one buffer instead of allocating a weight array per call (same arithmetic, same results)
      const n = items.length; let ws = WBUF; if (ws.length < n) ws = WBUF = new Float64Array(Math.max(n, ws.length * 2));
      let tot = 0; for (let i = 0; i < n; i++) { const w = Math.max(0, wfn(items[i])); ws[i] = w; tot += w; }
      if (tot <= 0) return items[Math.floor(this.next() * n)];
      let r = this.next() * tot;
      for (let i = 0; i < n; i++) { r -= ws[i]; if (r <= 0) return items[i]; }
      return items[n - 1];
    }
    shuffle(arr) { for (let i = arr.length - 1; i > 0; i--) { const j = Math.floor(this.next() * (i + 1)); [arr[i], arr[j]] = [arr[j], arr[i]]; } return arr; }
  }

  // Stable hash -> [0,1) used for deterministic per-observer noise without storing it.
  function hash01(...parts) {
    let h = 2166136261;
    const s = parts.join('|');
    for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
    h ^= h >>> 13; h = Math.imul(h, 1274126177); h ^= h >>> 16;
    return (h >>> 0) / 4294967296;
  }
  function hashNormal(...parts) {
    const u = Math.max(1e-9, hash01(...parts, 'a')), v = hash01(...parts, 'b');
    return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
  }

  const clamp = (x, lo, hi) => Math.max(lo, Math.min(hi, x));
  const round = (x, d = 0) => { const f = 10 ** d; return Math.round(x * f) / f; };
  const sum = arr => arr.reduce((a, b) => a + b, 0);
  const avg = arr => arr.length ? sum(arr) / arr.length : 0;
  const deepClone = o => JSON.parse(JSON.stringify(o));
  const fmtM = x => (x < 0 ? '-' : '') + '$' + (Math.abs(x) / 1e6).toFixed(Math.abs(x) >= 1e8 ? 1 : 2) + 'M';
  const seasonLabel = y => `${y - 1}-${String(y).slice(2)}`;

  // granular difficulty (v0.24): AI negotiation, scouting fog, owner patience. Defaults follow the old single difficulty.
  const TUNING_PRESET = { easy: { ai: 'easy', scout: 'sharp', owner: 'lenient' }, normal: { ai: 'normal', scout: 'normal', owner: 'normal' }, hard: { ai: 'hard', scout: 'foggy', owner: 'strict' } };
  function tuning(world) { const s = world.settings || {}; return Object.assign({}, TUNING_PRESET[s.difficulty] || TUNING_PRESET.normal, s.tuning || {}); }
  function nextId(world, prefix) {
    world.counters[prefix] = (world.counters[prefix] || 0) + 1;
    return `${prefix}${world.counters[prefix]}`;
  }

  // Append-only ledger of confirmed events. Corrections are new entries of kind 'audit'.
  function ledger(world, kind, data) {
    const id = nextId(world, 'E');
    const e = { id, seq: Number(String(id).replace(/\D/g, '')) || world.ledger.length, season: world.season, day: world.day, phase: world.phase, ...data, kind }; // kind always wins (payload fields must not clobber it)
    world.ledger.push(e);
    return e;
  }

  function news(world, text, opts = {}) {
    const n = { id: nextId(world, 'N'), season: world.season, day: world.day, text, teams: opts.teams || [], tag: opts.tag || 'league', status: opts.status || 'confirmed', important: !!opts.important };
    world.news.unshift(n);
    if (world.news.length > 600) world.news.length = 600;
    return n;
  }

  // Live RNG kept off the serialized world; its state is written to world.rngState on save.
  function rngOf(world) {
    if (!world._rng) Object.defineProperty(world, '_rng', { value: new RNG(world.rngState || world.seed), writable: true, enumerable: false, configurable: true });
    return world._rng;
  }
  function syncRng(world) { if (world._rng) world.rngState = world._rng.state(); }

  G.rngOf = rngOf; G.syncRng = syncRng;
  G.START_SEASON = 2027; // v0.42: games start before 2026-27 (season label = ending year)
  G.VERSION = VERSION; G.RNG = RNG; G.hash01 = hash01; G.hashNormal = hashNormal;
  // Player-facing text guard (v0.84; was UI.scrub/UI.effText): in normal play, drop the parts of a stored line that state
  // a hidden magnitude — relationship, trust, mood numbers and odds. Dollars, dates and plain consequences stay.
  // Debug mode shows the raw text (the UI decides). Tests use this to check every mail, inbox line and reply result.
  const TONES = {
    rel: [[2, '각별함'], [0.8, '우호적'], [-0.8, '무난함'], [-2, '서먹함'], [-Infinity, '냉랭함']],
    morale: [[72, '밝음'], [50, '보통'], [35, '불만'], [-Infinity, '심각한 불만']],
    trust: [[70, '두터운 신뢰'], [50, '지켜보는 중'], [35, '의구심'], [-Infinity, '불신']],
    media: [[65, '우호적'], [45, '중립'], [30, '비판적'], [-Infinity, '적대적']],
    coach: [[70, '굳건함'], [50, '원만함'], [35, '삐걱거림'], [-Infinity, '갈등']],
  };
  const toneWord = (kind, v) => (TONES[kind].find(([x]) => v >= x) || [0, '—'])[1];
  G.Text = {
    TONES, toneWord,
    scrub: t => !t ? '' : String(t)
      .replace(/\s*\((?:[^()]*?)(?:신뢰|관계|기분)[^()]*?\d[^()]*\)/g, '')
      .replace(/(구단주 )?신뢰도? \d+ → \d+/g, '구단주 평가가 갱신됐습니다')
      .replace(/\s*현재 (구단주 )?신뢰도 \d+\.?/g, '')
      .replace(/\s*현재 기분 지수 \d+\.?/g, '')
      .replace(/\s*구단주 신뢰 [+−-]?\d+\.?/g, '')
      .replace(/언론 관계 (\d+)\/100/g, (m, n) => '언론 관계 ' + toneWord('media', +n)),
    effText: t => !t ? '' : String(t).split(/\s*[·,]\s*/).filter(x => !/(^|[^$\d])[+−-]\s?\d|\d+(\.\d+)?%|확률/.test(x)).join(' · '),
    // what the information boundary forbids in normal play (the UI smoke test uses the same list)
    LEAK: [/관계\s?[+−-]?\d/, /신뢰도?\s?[+−-]?\d/, /신뢰는\s?[+−-]?\d/, /기분 지수/, /기분\s?[+−-]?\d/, /\d+(\.\d+)?%\s?(확률|로 거부)/, /수락 확률/, /가능성\s?\d+%/, /평가\s?[+−-]0\.\d/],
  };
  G.util = { tuning, TUNING_PRESET, clamp, round, sum, avg, deepClone, fmtM, seasonLabel, nextId, ledger, news };
})(globalThis.NBAGM = globalThis.NBAGM || {});
