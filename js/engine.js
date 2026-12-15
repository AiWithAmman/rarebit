// Day number in the player's own time zone. Hole 1 is 15 December 2026.
globalThis.RBDay = {
  today(d = new Date()) {
    return Math.round((Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) - Date.UTC(2026, 11, 15)) / 864e5) + 1;
  },
  untilTomorrow(d = new Date()) {
    return new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1) - d;
  }
};

(function (root) {
  // Turns anything a player types into one comparable form.
  function norm(s) {
    const raw = String(s).toLowerCase().trim();
    const t = raw
      .normalize('NFD').replace(/[̀-ͯ]/g, '')
      .replace(/ø/g, 'o').replace(/æ/g, 'ae').replace(/œ/g, 'oe').replace(/ß/g, 'ss').replace(/ð/g, 'd').replace(/þ/g, 'th').replace(/ł/g, 'l').replace(/ı/g, 'i')
      .replace(/&/g, ' and ')
      .replace(/['’‘`]s\b/g, 's').replace(/['’‘`]/g, '')
      .replace(/\+/g, 'plus').replace(/#/g, 'sharp')
      .replace(/[^a-z0-9]+/g, ' ').trim()
      .replace(/^(the|a|an) (?=.)/, '');
    const squashed = t.replace(/ /g, '');
    return squashed || raw.replace(/\s+/g, '');
  }

  const ODD = { geese: 'goose', mice: 'mouse', oxen: 'ox', teeth: 'tooth', feet: 'foot', fishes: 'fish', cacti: 'cactus', octopi: 'octopus', hippopotami: 'hippopotamus' };

  function variants(n) {
    const v = [n];
    if (ODD[n]) v.push(ODD[n]);
    if (n.length > 3) {
      if (n.endsWith('ies')) v.push(n.slice(0, -3) + 'y');
      if (n.endsWith('ves')) v.push(n.slice(0, -3) + 'f');
      if (n.endsWith('es')) v.push(n.slice(0, -2));
      if (n.endsWith('s')) v.push(n.slice(0, -1));
      v.push(n + 's');
    }
    return v;
  }

  // Edit distance with swaps, giving up once it passes max.
  function distance(a, b, max) {
    if (Math.abs(a.length - b.length) > max) return max + 1;
    let p2 = [], p1 = Array.from({ length: b.length + 1 }, (_, i) => i);
    for (let i = 1; i <= a.length; i++) {
      const row = [i];
      let best = i;
      for (let j = 1; j <= b.length; j++) {
        const cost = a[i - 1] === b[j - 1] ? 0 : 1;
        let d = Math.min(p1[j] + 1, row[j - 1] + 1, p1[j - 1] + cost);
        if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d = Math.min(d, p2[j - 2] + 1);
        row.push(d);
        if (d < best) best = d;
      }
      if (best > max) return max + 1;
      p2 = p1; p1 = row;
    }
    return p1[b.length];
  }

  root.RBText = { norm, variants, distance };
  if (typeof module !== 'undefined') module.exports = root.RBText;
})(typeof window !== 'undefined' ? window : globalThis);

(function () {
  const { norm, variants, distance } = window.RBText;
  const PROMPTS = window.RB_PROMPTS;
  const BY_ID = new Map(PROMPTS.map(p => [p.id, p]));
  const ROUNDS = 7, SECONDS = 25, CORE = 6371;

  const TIERS = [null,
    { name: 'Grass', points: 10, color: '#DCD6DF', mark: '🟩' },
    { name: 'Topsoil', points: 25, color: '#D9C6C6', mark: '🟫' },
    { name: 'Clay', points: 45, color: '#E2BBA5', mark: '🟧' },
    { name: 'Bedrock', points: 65, color: '#EAB083', mark: '⬜' },
    { name: 'Fossil', points: 85, color: '#F0A05F', mark: '🦴' },
    { name: 'Rarebit', points: 100, color: '#F08A3C', mark: '🐇' }
  ];
  const LAYERS = [
    { name: 'the crust', to: 35 }, { name: 'the upper mantle', to: 660 }, { name: 'the lower mantle', to: 2890 },
    { name: 'the outer core', to: 5150 }, { name: 'the inner core', to: CORE }
  ];

  const toKm = points => Math.round(points / (ROUNDS * 100) * CORE);
  const layerAt = km => (LAYERS.find(l => km <= l.to) || LAYERS[4]).name;

  function rng(seed) {
    let a = seed >>> 0;
    return () => {
      a = (a + 0x6D2B79F5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function shuffle(list, rand) {
    const a = list.slice();
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(rand() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  }

  // Each day: two geography prompts, five others, never two element prompts together.
  // Both decks run out completely before any prompt repeats.
  const isElement = id => id.startsWith('element');
  const geo = PROMPTS.filter(p => p.g === 'geo').map(p => p.id);
  const mix = PROMPTS.filter(p => p.g !== 'geo').map(p => p.id);

  function dailySet(day) {
    const d = Math.max(0, day - 1);
    const geoDays = Math.floor(geo.length / 2);
    const gRand = rng(7001 + Math.floor(d / geoDays) * 97);
    const isCity = id => /^(cap|state)/.test(id);
    // Countries fill one slot a day; capitals, states and leftover countries fill the other.
    const lands = shuffle(geo.filter(id => !isCity(id)), gRand);
    const second = shuffle([...geo.filter(isCity), ...lands.splice(geoDays)], gRand);
    const g = [lands[d % geoDays], second[d % geoDays]];
    const mixDays = Math.floor(mix.length / 5);
    const rand = rng(1301 + Math.floor(d / mixDays) * 131);
    const days = Array.from({ length: mixDays }, () => []);
    const order = shuffle(days.map((_, i) => i), rand);
    shuffle(mix.filter(isElement), rand).forEach((id, i) => { if (i < mixDays) days[order[i]].push(id); });
    const rest = shuffle(mix.filter(id => !isElement(id)), rand);
    days.forEach(x => { while (x.length < 5 && rest.length) x.push(rest.pop()); });
    return shuffle([...g, ...days[d % mixDays]], rng(day * 7919));
  }

  function practiceSet(avoid) {
    const skip = new Set(avoid);
    const pool = shuffle(PROMPTS.map(p => p.id).filter(id => !skip.has(id)), Math.random);
    const out = []; let g = 0, e = 0;
    for (const id of pool) {
      if (BY_ID.get(id).g === 'geo') { if (g === 2) continue; g++; }
      if (isElement(id)) { if (e === 1) continue; e++; }
      out.push(id);
      if (out.length === ROUNDS) break;
    }
    return out;
  }

  const indexes = new Map();
  function indexOf(id) {
    if (!indexes.has(id)) {
      const m = new Map();
      BY_ID.get(id).a.forEach((a, i) => a.slice(2).forEach(k => { if (!m.has(k)) m.set(k, i); }));
      indexes.set(id, m);
    }
    return indexes.get(id);
  }

  // → { hit } for a match, { near } for a likely typo, {} for nothing.
  function check(id, text) {
    const p = BY_ID.get(id), idx = indexOf(id), n = norm(text);
    if (!n) return {};
    const tries = new Set([n]);
    const words = String(text).toLowerCase().trim().split(/\s+/);
    for (const w of p.x) {
      if (words.length > 1 && words[words.length - 1] === w) tries.add(norm(words.slice(0, -1).join(' ')));
      if (words.length > 1 && words[0] === w) tries.add(norm(words.slice(1).join(' ')));
      tries.add(n + norm(w));
    }
    for (const t of tries) if (idx.has(t)) return { hit: p.a[idx.get(t)] };
    if (id === 'key' || id === 'fileext' || id === 'htmltag' || id === 'proglang' && n.length < 4) return {};
    for (const t of tries) for (const v of variants(t)) if (idx.has(v)) return { hit: p.a[idx.get(v)] };
    const max = n.length >= 8 ? 2 : n.length >= 4 ? 1 : 0;
    if (!max) return {};
    let best = null, bestD = max + 1;
    for (const [k, i] of idx) {
      if (k.length < 4) continue;
      const d = distance(n, k, max);
      if (d < bestD) { bestD = d; best = i; }
    }
    return best === null ? {} : { near: p.a[best] };
  }

  function rarer(id, not) {
    const top = BY_ID.get(id).a.filter(a => a[1] === 6 && a[0] !== not).map(a => a[0]);
    return shuffle(top, Math.random).slice(0, 3);
  }

  const store = {
    async load() {
      let s = null;
      try { s = JSON.parse(localStorage.getItem('rb')); } catch (e) { /* first run or private mode */ }
      return Object.assign({ sound: true, daily: null, stats: { streak: 0, longest: 0, last: 0, played: 0, best: 0, bestPractice: 0 }, found: [], rejected: [], recent: [] }, s);
    },
    save(s) {
      try { localStorage.setItem('rb', JSON.stringify(s)); } catch (e) { /* private mode */ }
    }
  };

  window.RB = { PROMPTS, BY_ID, TIERS, ROUNDS, SECONDS, CORE, toKm, layerAt, dailySet, practiceSet, check, rarer, store, rng };
})();
