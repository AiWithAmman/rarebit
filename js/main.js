(async function () {
  const { BY_ID, TIERS, ROUNDS, SECONDS, CORE, toKm, layerAt, dailySet, practiceSet, check, rarer, store } = window.RB;
  const Board = window.RBBoard, Names = window.RBNames;
  const $ = id => document.getElementById(id);
  const app = $('app'), sheet = $('sheet');
  const state = await store.load();
  await document.fonts.load('20px "Bagel Fat One"').catch(() => {});
  const scene = new window.RBScene($('scene'));
  const save = () => store.save(state);

  // Small DOM helper: h('p.quiet', { onclick }, 'text', child)
  function h(tag, props, ...kids) {
    const [name, ...cls] = tag.split('.');
    const el = document.createElement(name);
    if (cls.length) el.className = cls.join(' ');
    for (const [k, v] of Object.entries(props || {})) k in el ? el[k] = v : el.setAttribute(k, v);
    el.append(...kids.flat().filter(k => k !== null && k !== undefined && k !== false));
    return el;
  }
  const show = (view, ...kids) => { app.dataset.view = view; sheet.replaceChildren(...kids.filter(Boolean)); sheet.scrollTop = 0; };
  const say = t => { $('live').textContent = t; };
  const fmt = n => n.toLocaleString('en');
  const touch = matchMedia('(pointer: coarse)').matches;
  const shareLabel = touch && navigator.share ? 'Share result' : 'Copy result';
  // One scale, always in the same order, so a colour only ever means "how rare".
  const scale = t => h('div.scale', {}, h('div.steps', { 'aria-hidden': 'true' }, TIERS.slice(1).map((x, i) => h('i' + (i + 1 === t ? '.on' : ''), { style: i + 1 <= t ? 'background:' + x.color : '' }))),
    h('p.ends', {}, h('span', {}, 'Obvious'), h('span', {}, 'Rare')));
  const tierTag = (t, cls = 'tier') => h('span.' + cls, { style: 'background:' + TIERS[t].color }, TIERS[t].name);

  // run = { mode, day, ids, answers: [{ s, t } | { s: null, t: 0 }], deadline, done }
  let run = null, ticker = 0;
  const points = r => r.answers.reduce((n, a) => n + (a.t ? TIERS[a.t].points : 0), 0);

  function hud() {
    $('hud').hidden = !run || ['home', 'info'].includes(app.dataset.view);
    if (!run) return;
    $('km').textContent = fmt(toKm(points(run)));
    $('pips').replaceChildren(...run.ids.map((_, i) => {
      const a = run.answers[i];
      const li = h('li' + (a ? (a.t ? '' : '.miss') : i === run.answers.length && !run.done ? '.now' : ''), { title: a ? (a.t ? TIERS[a.t].name : 'Missed') : 'Question ' + (i + 1) });
      if (a && a.t) li.style.background = TIERS[a.t].color;
      return li;
    }));
  }
  function rebuildTunnel() {
    scene.reset();
    let p = 0;
    for (const a of run.answers) if (a.t) { p += TIERS[a.t].points; scene.sign(toKm(p), a.s, TIERS[a.t].color); }
    scene.place(toKm(p));
  }

  function currentDaily() { return state.daily && state.daily.day === RBDay.today() ? state.daily : null; }

  function home() {
    clearInterval(ticker); run = null;
    const day = RBDay.today(), d = currentDaily();
    const streak = state.stats.last >= day - 1 ? state.stats.streak : 0;
    show('home',
      h('h2', {}, 'Give a right answer nobody else would think of'),
      h('p', {}, `Seven questions, ${SECONDS} seconds each. The rarer your answer, the deeper you dig.`),
      h('dl.eg', { 'aria-label': 'Example: name a fruit' }, h('dt', {}, 'Name a fruit'),
        h('dd', {}, h('b', {}, 'Apple'), h('i', { style: `width:10%;background:${TIERS[1].color}` }), h('span', {}, '91 km')),
        h('dd', {}, h('b', {}, 'Cloudberry'), h('i', { style: `width:100%;background:${TIERS[6].color}` }), h('span', {}, '910 km'))),
      h('div.actions', {},
        h('button.btn.main.wide', { type: 'button', onclick: daily }, d && d.done ? `See today’s hole` : d ? `Keep digging hole ${day}` : `Dig hole ${day}`),
        h('button.btn', { type: 'button', onclick: practice }, 'Practice'),
        Board.on ? h('button.btn', { type: 'button', onclick: () => board(false) }, 'Leaderboard') : h('button.btn', { type: 'button', onclick: burrow }, 'Your burrow')),
      h('div.links', {}, Board.on && h('button.link', { type: 'button', onclick: burrow }, 'Your burrow'), h('button.link', { type: 'button', onclick: scoring }, 'How scoring works'),
        !Board.on && streak > 1 && h('span', { style: 'padding:6px 0;font-weight:600' }, `${streak} day streak`)));
    $('peek').hidden = true; hud(); scene.reset();
  }

  function daily() {
    let d = currentDaily();
    if (!d) {
      d = state.daily = { mode: 'daily', day: RBDay.today(), ids: dailySet(RBDay.today()), answers: [], deadline: 0, done: false };
      save();
    }
    start(d);
  }
  function practice() {
    const ids = practiceSet(state.recent);
    state.recent = [...ids, ...state.recent].slice(0, 49); save();
    start({ mode: 'practice', ids, answers: [], deadline: 0, done: false });
  }
  function start(r) {
    run = r; $('peek').hidden = true;
    rebuildTunnel();
    if (run.done) return results();
    ask();
  }

  function ask() {
    const mine = run, n = run.answers.length, id = run.ids[n], p = BY_ID.get(id);
    // The deadline is saved, so reloading doesn't stop the clock.
    if (!run.deadline) { run.deadline = Date.now() + SECONDS * 1000; if (run.mode === 'daily') save(); }
    let pending = null, over = false, lastTick = 99;

    const input = h('input', { type: 'text', placeholder: 'Your answer', autocomplete: 'off', spellcheck: false, maxLength: 60 });
    input.setAttribute('aria-label', p.q);
    const hint = h('span.say');
    const bite = h('div.bite'), secs = h('output'), root = h('div.root');
    root.innerHTML = '<svg viewBox="0 0 300 26" preserveAspectRatio="none"><path d="M2 5 C2 0 12 1 22 1 C120 2 240 7 296 12 C300 13 300 14 296 15 C240 20 120 25 22 25 C12 25 2 26 2 21 Z" fill="#E8792B"/><g stroke="#C9611A" stroke-width="2" stroke-linecap="round" vector-effect="non-scaling-stroke"><path d="M40 2v7M78 24v-7M120 3v6M165 22v-5M205 6v4"/></g></svg>';
    root.append(bite);
    const leaves = h('div.leaves');
    leaves.innerHTML = '<svg viewBox="0 0 30 32" width="30" height="32"><g fill="#7FA98C"><ellipse cx="13" cy="8" rx="11" ry="4.5" transform="rotate(28 13 8)"/><ellipse cx="13" cy="24" rx="11" ry="4.5" transform="rotate(-28 13 24)"/><ellipse cx="13" cy="16" rx="12" ry="4.5"/></g></svg>';
    const timer = h('div.timer', { role: 'timer' }, leaves, root, secs);

    const finish = hit => {
      if (over) return; over = true; clearInterval(ticker);
      run.answers.push(hit ? { s: hit[0], t: hit[1] } : { s: null, t: 0 });
      run.deadline = 0;
      if (hit && hit[1] === 6 && !state.found.some(f => f[0] === hit[0] && f[1] === id)) state.found.unshift([hit[0], id]);
      save();
      reveal(id, hit);
    };
    const submit = e => {
      e.preventDefault();
      if (over || !input.value.trim()) return;
      if (pending && pending.text === input.value) return finish(pending.near);
      const r = check(id, input.value);
      if (r.hit) return finish(r.hit);
      if (r.near) { pending = { text: input.value, near: r.near }; hint.textContent = `Did you mean ${r.near[0]}? Press Enter to take it.`; say(hint.textContent); return; }
      pending = null;
      state.rejected = [[input.value.trim().slice(0, 60), id], ...state.rejected].slice(0, 200); save();
      hint.textContent = `“${input.value.trim().slice(0, 24)}” isn’t on our list. Try another.`; say(hint.textContent);
      window.RBSound.no();
      input.classList.remove('no'); void input.offsetWidth; input.classList.add('no'); input.select();
    };

    show('play',
      h('p.step', {}, `Question ${n + 1} of ${ROUNDS}`), h('h2', {}, p.q), timer,
      h('form', { onsubmit: submit }, input, h('button.btn.main', { type: 'submit' }, 'Dig')),
      h('div.hintrow', {}, hint, h('button.link', { type: 'button', onclick: () => finish(null) }, 'Skip')));
    hud(); say(`Question ${n + 1} of ${ROUNDS}. ${p.q}. ${SECONDS} seconds.`);
    input.focus();

    const tick = () => {
      if (run !== mine) return clearInterval(ticker);
      const left = Math.max(0, run.deadline - Date.now()), s = Math.ceil(left / 1000);
      bite.style.width = (100 - left / (SECONDS * 10)) + '%';
      secs.textContent = s; timer.classList.toggle('low', s <= 5);
      if (s !== lastTick && s <= 5 && s > 0) window.RBSound.tick();
      lastTick = s;
      if (!left) {
        // Whatever is in the box when the carrot runs out still counts.
        const r = input.value.trim() ? check(id, input.value) : {};
        finish(r.hit || (pending && pending.text === input.value ? pending.near : null));
      }
    };
    clearInterval(ticker); ticker = setInterval(tick, 100); tick();
  }

  async function reveal(id, hit) {
    const mine = run, last = run.answers.length === ROUNDS;
    const before = toKm(points({ answers: run.answers.slice(0, -1) })), now = toKm(points(run));
    const rest = rarer(id, hit && hit[0]);
    const next = h('button.btn.main.wide', { type: 'button', onclick: () => last ? end() : ask() }, last ? 'See how deep you got' : 'Next question');
    show('play',
      h('div', {},
        h('p.answer', {}, hit ? hit[0] : 'No dig this time'),
        h('p.gain', {}, hit ? h('strong', {}, `${fmt(now - before)} km deeper`) : 'No answer, so you stay where you are.', hit ? ` ${TIERS[hit[1]].name}, ${TIERS[hit[1]].points} points` : ''),
        hit ? scale(hit[1]) : null),
      h('p.others', {}, hit && hit[1] === 6 ? 'As rare as it gets. Others down here: ' : 'Rarer still: ', rest.join(', ')),
      h('div.actions', {}, next));
    hud();
    say(hit ? `${hit[0]}. ${TIERS[hit[1]].name}, ${TIERS[hit[1]].points} points.` : 'No answer.');
    next.focus({ preventScroll: true });
    if (!hit) { window.RBSound.miss(); scene.react('sad'); return; }
    await scene.digTo(now);
    if (run !== mine) return;
    scene.sign(now, hit[0], TIERS[hit[1]].color);
    scene.react('happy'); window.RBSound.tier(hit[1]);
  }

  function end() {
    if (!run.done) {
      run.done = true;
      const km = toKm(points(run)), st = state.stats;
      if (run.mode === 'daily') {
        st.streak = st.last === run.day - 1 ? st.streak + 1 : 1;
        st.longest = Math.max(st.longest, st.streak); st.last = run.day; st.played++;
        run.best = km > st.best; st.best = Math.max(st.best, km);
      } else { run.best = km > st.bestPractice; st.bestPractice = Math.max(st.bestPractice, km); }
      save();
    }
    results();
  }

  function shareText() {
    return `Rarebit hole ${run.day}: ${fmt(toKm(points(run)))} km down\n` + run.answers.map(a => a.t ? TIERS[a.t].mark : '⬛').join('') + '\n' + location.origin + location.pathname;
  }

  function results() {
    clearInterval(ticker);
    const km = toKm(points(run)), isDaily = run.mode === 'daily';
    const copy = h('button.btn.main', { type: 'button', onclick: async () => {
      if (touch && navigator.share) {
        try { await navigator.share({ text: shareText() }); return; } catch (e) { if (e.name === 'AbortError') return; }
      }
      try { await navigator.clipboard.writeText(shareText()); copy.textContent = 'Copied'; }
      catch (e) { copy.textContent = 'Couldn’t copy'; }
      setTimeout(() => { copy.textContent = shareLabel; }, 1600);
    } }, shareLabel);
    const where = km === 0 ? 'You never left the grass.' : km >= CORE ? 'You hit the center of the Earth.' : `You made it to ${layerAt(km)}.`;
    const mins = Math.ceil(RBDay.untilTomorrow() / 6e4);
    show('results',
      h('p.total', {}, fmt(km) + ' km'),
      h('p', { style: 'font-weight:600' }, where + (run.best && km ? ' Your deepest yet.' : '')),
      isDaily && Board.on ? rankLine() : null,
      isDaily ? h('p.quiet', {}, `Next hole in ${Math.floor(mins / 60)} h ${mins % 60} min.`) : null,
      h('div.actions', {},
        isDaily ? copy : h('button.btn.main', { type: 'button', onclick: practice }, 'Dig again'),
        isDaily ? h('button.btn', { type: 'button', onclick: practice }, 'Practice') : h('button.btn', { type: 'button', onclick: home }, 'Home')),
      h('ul.finds', {}, run.answers.map((a, i) => {
        const p = BY_ID.get(run.ids[i]);
        return h('li', {},
          a.t ? tierTag(a.t, 'tag') : h('span.tag.none', {}, 'Missed'),
          a.t ? h('a', { href: 'https://en.wikipedia.org/w/index.php?search=' + encodeURIComponent(`${a.s.replace(/[<>]/g, '')} ${p.n}`), target: '_blank', rel: 'noopener', title: 'Look it up on Wikipedia' }, a.s)
            : h('span', {}, 'Could have been ' + rarer(p.id)[0]),
          h('span.q', {}, p.q));
      })),
      isDaily ? h('div.links', {}, h('button.link', { type: 'button', onclick: home }, 'Home')) : null);
    hud(); $('hud').hidden = true;
    scene.canPeek = true; $('peek').hidden = km < 200;
  }
  $('scene').addEventListener('wheel', () => { $('peek').hidden = true; }, { passive: true });
  $('scene').addEventListener('pointerdown', () => { $('peek').hidden = true; });

  function burrow() {
    const s = state.stats, day = RBDay.today();
    const num = (label, v) => h('div', {}, h('dt', {}, label), h('dd', {}, v));
    const copyMissed = h('button.link', { type: 'button', onclick: async () => {
      try { await navigator.clipboard.writeText(state.rejected.map(r => `${r[1]}: ${r[0]}`).join('\n')); copyMissed.textContent = 'Copied'; } catch (e) { copyMissed.textContent = 'Couldn’t copy'; }
    } }, 'Copy answers we didn’t accept');
    show('info',
      h('h2', {}, 'Your burrow'),
      h('dl.nums', {}, num('Deepest daily hole', fmt(s.best) + ' km'), num('Deepest practice', fmt(s.bestPractice) + ' km'),
        num('Streak', String(s.last >= day - 1 ? s.streak : 0)), num('Daily holes dug', String(s.played))),
      h('h3', {}, 'Rarebits found: ' + state.found.length),
      state.found.length ? h('ul.chips', {}, state.found.slice(0, 120).map(f => h('li', { title: (BY_ID.get(f[1]) || {}).q || '' }, f[0])))
        : h('p.quiet', {}, 'Answers in the rarest tier are kept here. Dig one up to start the collection.'),
      h('div.actions', {}, h('button.btn.wide', { type: 'button', onclick: home }, 'Back')),
      state.rejected.length ? h('div.links', {}, copyMissed) : null);
    hud();
  }

  function scoring() {
    show('info',
      h('h2', {}, 'How scoring works'),
      h('p', {}, `Every right answer sits in one of six tiers. Seven Rarebits gets you to the center of the Earth, ${fmt(CORE)} km down.`),
      h('table', {}, h('tbody', {}, TIERS.slice(1).map((t, i) => h('tr', {}, h('td', {}, tierTag(i + 1)), h('td', {}, `${t.points} points, ${fmt(toKm(t.points))} km`))))),
      h('p', { style: 'margin-top:12px' }, 'Wrong guesses cost nothing but time. Close misspellings get a second look.'),
      h('p.quiet', {}, 'Tiers are an estimate, not a live count of players. They blend studies where people listed what came to mind, Wikipedia lookups and our own ranking. Your answers stay in this browser.'),
      h('div.actions', {}, h('button.btn.wide', { type: 'button', onclick: home }, 'Back')));
    hud();
  }

  // Leaderboard. state.board = { token, name, crew } once the player has joined.
  async function sendScore() {
    const d = currentDaily();
    if (!state.board || !d || !d.done || d.sent) return;
    await Board.call('score', state.board.token, { day: d.day, tiers: d.answers.map(a => a.t) });
    d.sent = true; save();
  }

  function rankLine() {
    const line = h('p', { style: 'margin-top:8px' });
    if (!state.board) { line.append(h('button.link', { type: 'button', onclick: () => board(false) }, 'Join the leaderboard')); return line; }
    const open = h('button.link', { type: 'button', onclick: () => board(false) }, 'Leaderboard');
    line.append(open);
    (async () => {
      try {
        await sendScore();
        const b = await Board.call('board', state.board.token, { day: run.day });
        if (b.me) open.textContent = `#${fmt(b.me.rank)} of ${fmt(b.players)} today`;
      } catch (e) { /* the leaderboard screen explains and retries */ }
    })();
    return line;
  }

  let boardView = 0;
  async function board(crew) {
    const mine = ++boardView, here = () => mine === boardView && app.dataset.view === 'info' && sheet.contains(body);
    const back = h('div.actions', {}, h('button.btn.wide', { type: 'button', onclick: home }, 'Back'));
    const body = h('div');
    if (!state.board) return joinBoard();

    const tab = (label, on, go) => h('button.tab', { type: 'button', 'aria-pressed': String(on), onclick: go }, label);
    show('info', h('h2', {}, 'Today’s leaderboard'),
      h('div.tabs', {}, tab('Everyone', !crew, () => board(false)), tab('Your crew', crew, () => board(true))), body, back,
      h('div.links', {}, h('button.link', { type: 'button', onclick: leaveBoard }, 'Leave the leaderboard')));
    hud(); body.append(h('p.quiet', {}, 'Loading…'));

    let data;
    try {
      await sendScore();
      data = await Board.call('board', state.board.token, { day: RBDay.today(), crew: !!crew });
    } catch (e) {
      if (!here()) return;
      if (e.code === 'not_joined') { state.board = null; if (state.daily) state.daily.sent = false; save(); return joinBoard(); }
      return body.replaceChildren(h('p', {}, e.message), h('button.link', { type: 'button', onclick: () => board(crew) }, 'Try again'));
    }
    if (!here()) return;
    if (crew && !data.crew) return body.replaceChildren(...crewSetup());

    let rank = 0, prev = null;
    const rows = data.top.map((r, i) => {
      if (r.points !== prev) { rank = i + 1; prev = r.points; }
      return h('li' + (r.me ? '.me' : ''), {}, h('span.rank', {}, r.points === null ? '' : String(rank)), h('span', {}, r.name + (r.me ? ' (you)' : '')),
        h('span.km', {}, r.points === null ? 'Not yet' : fmt(toKm(r.points)) + ' km'));
    });
    const d = currentDaily(), onList = data.top.some(r => r.me);
    const note = (data.me ? `You’re #${fmt(data.me.rank)} of ${fmt(data.players)}.` : d && d.done ? '' : 'Dig today’s hole to get on the board.');
    body.replaceChildren(...[
      note && h('p', { style: 'font-weight:600' }, note),
      rows.length ? h('ol.board', {}, rows, data.me && !onList ? h('li.me', {}, h('span.rank', {}, fmt(data.me.rank)), h('span', {}, Names.text(state.board.name) + ' (you)'), h('span.km', {}, fmt(toKm(data.me.points)) + ' km')) : null)
        : h('p.quiet', {}, 'Nobody has finished today’s hole yet.'),
      crew && crewFooter(data.crew)].filter(Boolean));
  }

  function joinBoard() {
    let name = Names.pick();
    const shown = h('p.answer', {}, Names.text(name)), err = h('p.say');
    const go = h('button.btn.main.wide', { type: 'button', onclick: async () => {
      go.disabled = true; err.textContent = '';
      const token = crypto.randomUUID();
      try { await Board.call('join', token, { first: name[0], last: name[1], num: name[2] }); } catch (e) { err.textContent = e.message; go.disabled = false; return; }
      state.board = { token, name }; save(); board(false);
    } }, 'Join with this name');
    show('info', h('h2', {}, 'Join the leaderboard'), shown,
      h('button.link', { type: 'button', onclick: () => { name = Names.pick(); shown.textContent = Names.text(name); } }, 'Pick another name'),
      h('p', {}, 'Joining sends this name and your daily scores to our server. Not your answers, no email, no account. You can leave and delete it all anytime.'),
      err, h('div.actions', {}, go, h('button.btn.wide', { type: 'button', onclick: home }, 'Back')));
    hud();
  }

  function crewSetup() {
    const err = h('p.say'), input = h('input', { type: 'text', placeholder: 'Crew code', maxLength: 6, autocomplete: 'off', spellcheck: false });
    input.setAttribute('aria-label', 'Crew code');
    const set = async code => {
      try { await Board.call('crew', state.board.token, { code }); board(true); } catch (e) { err.textContent = e.message; say(e.message); }
    };
    return [
      h('p', {}, 'A crew is a private board for friends. Start one and share the code, or join with theirs.'),
      h('form', { onsubmit: e => { e.preventDefault(); if (input.value.trim()) set(input.value); } }, input, h('button.btn', { type: 'submit' }, 'Join')),
      err, h('div.actions', {}, h('button.btn.main.wide', { type: 'button', onclick: () => set('new') }, 'Start a crew'))];
  }
  function crewFooter(code) {
    const copy = h('button.link', { type: 'button', onclick: async () => {
      try { await navigator.clipboard.writeText(code); copy.textContent = 'Copied'; } catch (e) { copy.textContent = 'Couldn’t copy'; }
    } }, 'Copy code');
    const leave = h('button.link', { type: 'button', onclick: async () => {
      try { await Board.call('crew', state.board.token, { code: null }); board(true); } catch (e) { leave.textContent = 'Couldn’t leave, try again'; }
    } }, 'Leave crew');
    return h('p.crew', {}, 'Crew code ', h('strong', {}, code), copy, leave);
  }

  function leaveBoard() {
    const err = h('p.say');
    show('info', h('h2', {}, 'Leave the leaderboard?'),
      h('p', {}, 'This deletes your name and every score you sent. Your burrow stays in this browser.'), err,
      h('div.actions', {},
        h('button.btn', { type: 'button', onclick: () => board(false) }, 'Stay'),
        h('button.btn.main', { type: 'button', onclick: async () => {
          try { await Board.call('forget', state.board.token, {}); } catch (e) { err.textContent = e.message; return; }
          state.board = null; if (state.daily) state.daily.sent = false; save(); home();
        } }, 'Leave and delete')));
    hud();
  }

  const sound = $('sound');
  function paintSound() {
    window.RBSound.set(state.sound);
    sound.setAttribute('aria-pressed', state.sound);
    sound.title = state.sound ? 'Turn sound off' : 'Turn sound on'; sound.setAttribute('aria-label', sound.title);
    sound.innerHTML = '<svg viewBox="0 0 20 20" fill="none" stroke="#2B1F33" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M3 8v4h3l4 3.5v-11L6 8z" fill="#2B1F33"/>' + (state.sound ? '<path d="M13.5 7.5c1.4 1.5 1.4 3.5 0 5M16 5c2.8 3 2.8 7 0 10"/>' : '<path d="M13.5 8l4 4M17.5 8l-4 4"/>') + '</svg>';
  }
  sound.onclick = () => { state.sound = !state.sound; save(); paintSound(); };
  paintSound();

  // A tab left open overnight should offer the new hole.
  let seen = RBDay.today();
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden && seen !== RBDay.today()) { seen = RBDay.today(); if (['home', 'results'].includes(app.dataset.view)) home(); }
  });

  home();
})();
