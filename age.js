// X Keys: in Home > "For you", show only posts up to 1, 2 or 5 hours old.
//
// A row of buttons above the feed (or shift+a, see content.js) picks the age. Older
// posts are collapsed; X then fills the screen by loading more, as if you had scrolled.
// A post's age is in its id, so nothing has to be asked for.
(() => {
  'use strict';
  if (window.__xKeysAge) return;

  const STEPS = [0, 1, 2, 5]; // hours, 0 = any age
  const MISSES = 150; // this many old posts in a row, and it stops loading until told to go on
  const MEMORY = 'xk-max-age';
  const ROW = 'main ul[data-virtualized] > li[data-key]';
  const STOP = 'data-navigation-stop';

  const name = (h) => (h ? `${h}h` : 'Any age');
  let hours = 0;
  try {
    const saved = Number(localStorage.getItem(MEMORY));
    if (STEPS.includes(saved)) hours = saved;
  } catch { /* no storage: starts with any age */ }

  // ---------- which posts

  // By row key: 'keep', 'old', or, once it has stopped, 'note' (the row that says so) and
  // 'held' (those after it). Decided once, so a post doesn't vanish while you read it.
  const verdicts = new Map();
  let misses = 0;
  let stopped = false;

  const postedAt = (id) => Number((BigInt(id) >> 22n) + 1288834974657n);

  // The oldest post in the row, so nothing older is ever shown: a fresh reply doesn't
  // bring back an old post. Posts that are only quoted have no data-href and don't
  // count; for a repost it is the original, whose age X shows.
  function oldestIn(row) {
    const ids = [...row.querySelectorAll('[role="article"][data-href]')]
      .map((post) => (post.getAttribute('data-href').match(/\/status\/(\d+)/) || [])[1])
      .filter(Boolean);
    return ids.length ? Math.min(...ids.map(postedAt)) : null;
  }

  function judge(row) {
    const key = row.dataset.key;
    if (verdicts.has(key)) return verdicts.get(key);
    const time = oldestIn(row);
    if (!time) return 'keep'; // not a post, or not there yet
    let verdict = 'held';
    if (!stopped) {
      const fresh = Date.now() - time <= hours * 3600e3;
      misses = fresh ? 0 : misses + 1;
      stopped = misses > MISSES;
      verdict = fresh ? 'keep' : stopped ? 'note' : 'old';
    }
    verdicts.set(key, verdict);
    return verdict;
  }

  function apply(row, verdict) {
    if ((row.getAttribute('data-xk-age') || 'keep') === verdict) return;
    const off = verdict !== 'keep';
    if (off) row.setAttribute('data-xk-age', verdict);
    else row.removeAttribute('data-xk-age');
    // X's j/k would stop at every collapsed post.
    const [from, to] = off ? [STOP, 'data-xk-stop'] : ['data-xk-stop', STOP];
    for (const el of row.querySelectorAll(`[${from}]`)) {
      el.setAttribute(to, el.getAttribute(from));
      el.removeAttribute(from);
    }
    const note = row.querySelector('.xk-note');
    if (verdict === 'note' && !note) row.append(makeNote());
    else if (verdict !== 'note' && note) note.remove();
  }

  function makeNote() {
    const note = document.createElement('div');
    note.className = 'xk-note';
    note.append(`Nothing under ${name(hours)} in the last ${MISSES} posts`);
    note.append(button('Keep looking', () => {
      restart((verdict) => verdict === 'note' || verdict === 'held');
    }));
    return note;
  }

  function restart(forget) {
    for (const [key, verdict] of verdicts) if (forget(verdict)) verdicts.delete(key);
    misses = 0;
    stopped = false;
    update();
  }

  // ---------- the buttons

  function button(text, onClick) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.textContent = text;
    btn.addEventListener('click', () => {
      btn.blur(); // or X's j/k would start from here
      onClick();
    });
    return btn;
  }

  const bar = document.createElement('div');
  bar.className = 'xk-ages';
  bar.setAttribute('role', 'group');
  bar.setAttribute('aria-label', 'Maximum age of posts');
  const choices = STEPS.map((h) => button(name(h), () => choose(h)));
  bar.append(...choices);

  function choose(h) {
    hours = h;
    try {
      localStorage.setItem(MEMORY, String(h));
    } catch { /* then it only holds for this page */ }
    restart(() => true);
    window.scrollTo(0, 0);
  }

  // "For you" is always the first tab of Home.
  function forYou() {
    const tab = location.pathname === '/home' && document.querySelector('main header [role="tablist"] [role="tab"]');
    return tab || null;
  }

  function update() {
    const tab = forYou();
    const open = !!tab && tab.getAttribute('aria-selected') === 'true';
    choices.forEach((btn, i) => btn.setAttribute('aria-pressed', String(STEPS[i] === hours)));

    const list = document.querySelector('main ul[data-virtualized]');
    if (!open) bar.remove();
    else if (list) {
      const column = tab.closest('header').parentElement;
      const feed = [...column.children].find((el) => el.contains(list));
      if (feed && bar.nextElementSibling !== feed) column.insertBefore(bar, feed);
    }

    // The buttons scroll away, so the tab says it too.
    for (const label of tab ? tab.querySelectorAll('span') : []) {
      if (label.children.length || !label.textContent.trim()) continue;
      if (hours) label.setAttribute('data-xk-max', name(hours));
      else label.removeAttribute('data-xk-max');
    }

    for (const row of document.querySelectorAll(ROW)) apply(row, open && hours ? judge(row) : 'keep');
  }

  // Straight in the callback, so an old post is gone before it is ever painted.
  new MutationObserver(update).observe(document.documentElement, {
    childList: true, subtree: true, attributes: true, attributeFilter: ['aria-selected', 'data-key', 'data-href'],
  });
  update();

  window.__xKeysAge = {
    // The next step; returns what to say.
    next() {
      const tab = forYou();
      if (!tab || tab.getAttribute('aria-selected') !== 'true') return 'Only in Home › For you';
      choose(STEPS[(STEPS.indexOf(hours) + 1) % STEPS.length]);
      return hours ? `For you: up to ${name(hours)} old` : 'For you: any age';
    },
  };
})();
