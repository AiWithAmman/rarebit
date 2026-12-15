(function () {
  let ctx = null, on = true;
  const ready = () => {
    if (!on) return null;
    ctx = ctx || new AudioContext();
    if (ctx.state === 'suspended') ctx.resume();
    return ctx;
  };
  function tone(freq, at, len, type = 'triangle', vol = 0.12) {
    const c = ready(); if (!c) return;
    const o = c.createOscillator(), g = c.createGain(), t = c.currentTime + at;
    o.type = type; o.frequency.value = freq;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t + len);
    o.connect(g).connect(c.destination);
    o.start(t); o.stop(t + len + 0.02);
  }
  function scrape(at, vol) {
    const c = ready(); if (!c) return;
    const len = 0.09, buf = c.createBuffer(1, c.sampleRate * len, c.sampleRate), d = buf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / d.length);
    const s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
    s.buffer = buf; f.type = 'bandpass'; f.frequency.value = 500 + Math.random() * 500; f.Q.value = 0.8; g.gain.value = vol;
    s.connect(f).connect(g).connect(c.destination);
    s.start(c.currentTime + at);
  }
  window.RBSound = {
    set(v) { on = v; },
    dig(ms) { for (let t = 0; t < ms / 1000 - 0.1; t += 0.11) scrape(t, 0.35); },
    tier(n) {
      const scale = [0, 262, 294, 330, 392, 440, 523];
      const top = scale[n];
      tone(top, 0, 0.18);
      if (n >= 4) tone(top * 1.25, 0.09, 0.2);
      if (n >= 5) tone(top * 1.5, 0.18, 0.25);
      if (n === 6) { tone(top * 2, 0.27, 0.5); tone(top * 2.5, 0.36, 0.6); }
    },
    miss() { tone(196, 0, 0.2); tone(147, 0.14, 0.35); },
    no() { tone(170, 0, 0.1, 'square', 0.04); },
    tick() { tone(880, 0, 0.05, 'square', 0.025); }
  };
})();

// Leaderboard names are picked from these lists, never typed, so nothing needs moderating.
(function (root) {
  const FIRST = 'Muddy Sleepy Brave Dusty Sneaky Jolly Wobbly Fuzzy Grumpy Lucky Nimble Rusty Zippy Cosmic Crunchy Mellow Plucky Quiet Salty Snappy Speedy Spicy Sunny Tiny Velvet Wild Witty Bouncy Curious Daring Golden Peppy'.split(' ');
  const LAST = 'Carrot Burrow Thumper Digger Turnip Clover Pebble Shovel Whisker Radish Tunnel Acorn Badger Beetle Biscuit Boulder Button Comet Fossil Gopher Lantern Magnet Mole Muffin Nugget Parsnip Pickle Pumpkin Rocket Teapot Truffle Wombat'.split(' ');
  const text = p => `${FIRST[p[0]]} ${LAST[p[1]]} ${p[2]}`;
  const valid = p => Array.isArray(p) && p.length === 3 && p.every(Number.isInteger) && !!FIRST[p[0]] && !!LAST[p[1]] && p[2] >= 10 && p[2] <= 99;
  const pick = () => [Math.floor(Math.random() * FIRST.length), Math.floor(Math.random() * LAST.length), 10 + Math.floor(Math.random() * 90)];
  root.RBNames = { text, valid, pick };
})(globalThis);

// From your Supabase project: Project Settings, then Data API and API Keys.
// Use the publishable key only. It is meant to be public. Never put the secret key here.
// While these are empty the game stays fully offline and the leaderboard is hidden.
window.RB_BOARD = {
  url: 'https://kfodgqeiefztfyuqnfoh.supabase.co',
  key: 'sb_publishable_tXfaQG7359AOlXCEIQBr0g_M-rhREM5'
};

(function () {
  const { url, key } = window.RB_BOARD || {};
  const base = (url || '').replace(/\/+$/, '');
  const WHY = {
    no_crew: 'No crew has that code. Check it and try again.',
    bad_code: 'Crew codes are six letters and numbers.',
    crew_full: 'That crew is full.',
    bad_day: 'Your computer’s date looks off. Fix it to send today’s score.',
    offline: 'Can’t reach the leaderboard. Check your connection and try again.'
  };
  async function call(name, token, args) {
    let res, data;
    try {
      res = await fetch(`${base}/rest/v1/rpc/rarebit_${name}`, {
        method: 'POST', headers: { 'Content-Type': 'application/json', apikey: key },
        body: JSON.stringify({ ...args, token }), signal: AbortSignal.timeout(9000)
      });
      data = await res.json();
      if (!res.ok) data = { error: 'server' };
    } catch (e) { data = { error: 'offline' }; }
    if (data.error) throw Object.assign(new Error(WHY[data.error] || 'The leaderboard hit a problem. Try again in a minute.'), { code: data.error });
    return data;
  }
  window.RBBoard = { on: !!(base && key), call };
})();
