// X Keys: in Home > "For you", show only posts up to 1, 2 or 5 hours old.
//
// A row of buttons above the feed picks the age (shift+a in content.js presses the next
// one). Older posts are taken out of X's own feed data in the page, the Relay store, before X
// draws them. So X's list, its loading and its j/k only know the posts that are left.
// (Hiding the rows instead doesn't work: X measures them, loads more without end
// and loses its place.) Nothing is sent or asked for; a post's age is in its id.
//
// Runs in the page's own world (manifest: "world": "MAIN") to reach that store.
(() => {
  'use strict';
  if (window.__xKeysAge) return;
  window.__xKeysAge = true;

  const STEPS = [0, 1, 2, 5]; // hours, 0 = any age
  const DRY = 6; // this many loads in a row without a fresh post, and it stops
  const MEMORY = 'xk-max-age';
  const FEED = /:__home_timeline_urt_urt$/; // the record of "For you"; "Following" has (…) after it
  const ENTRIES = 'entries';
  const END = 'is_terminated_at_bottom'; // X's own "there is no more"

  const name = (h) => (h ? `${h}h` : 'Any age');
  let hours = 0;
  try {
    const saved = Number(localStorage.getItem(MEMORY));
    if (STEPS.includes(saved)) hours = saved;
  } catch { /* no storage: starts with any age */ }

  // ---------- X's feed data

  let env = null; // X's Relay environment
  const fresh = new Set(); // entries let through: they stay, also when they get older meanwhile
  const hidden = new Set(); // entries taken out, to put them back
  const known = new Set(); // all entries X has ever put in, to tell a load from other changes
  let dry = 0; // loads since the last one with a fresh post
  let stopped = false;
  let count = 0; // rows X has got

  // X loads on only if the last load changed the number of rows, and says "No posts yet"
  // when there are none. So the last old post or two stay in at the end; the page
  // shows "Looking for more" in their place. By row key:
  let fillers = [];

  const postedAt = (id) => Number((BigInt(id) >> 22n) + 1288834974657n);

  // Reads records by id, from what is being written first, then from the store.
  const reader = (...sources) => (id) => Object.assign({}, ...sources.map((s) => s.get(id)).reverse());
  const follow = (get, record, ...path) => path.reduce((r, field) => (r && r[field] && r[field].__ref ? get(r[field].__ref) : null), record);

  // When the post in a list item was written; for a repost the original, whose age X shows.
  function timeOf(get, item) {
    const post = follow(get, item, 'content', 'tweet_results', 'result') || follow(get, item, 'itemContent', 'tweet_results', 'result');
    if (!post) return null;
    const original = follow(get, post, 'legacy', 'retweeted_status_results', 'result');
    const id = (original && original.rest_id) || post.rest_id;
    return id ? postedAt(id) : null;
  }

  // A conversation counts as old as its oldest post: a fresh reply doesn't bring an
  // old post back. Null for what isn't a post (suggestions, trends).
  function oldest(get, entry) {
    const content = follow(get, entry, 'content');
    if (!content) return null;
    const items = content.items && content.items.__refs;
    const times = (items ? items.map((ref) => follow(get, get(ref), 'item')) : [content]).map((item) => timeOf(get, item)).filter(Boolean);
    return times.length ? Math.min(...times) : null;
  }

  // Takes the old posts out of a feed record that is about to be written.
  function prune(source, base) {
    const get = reader(source, base);
    for (const id of source.getRecordIDs()) {
      const feed = FEED.test(id) && source.get(id);
      if (!feed || !feed[ENTRIES] || !feed[ENTRIES].__refs) continue;
      const since = Date.now() - hours * 3600e3;
      const before = fresh.size;
      const left = feed[ENTRIES].__refs.filter((ref) => {
        const entry = get(ref);
        if (/^cursor/.test(entry.entry_id) || fresh.has(ref)) return true;
        const time = oldest(get, entry);
        const ok = time !== null && time >= since;
        (ok ? fresh : hidden).add(ref);
        return ok;
      });
      const loaded = feed[ENTRIES].__refs.some((ref) => !known.has(ref));
      feed[ENTRIES].__refs.forEach((ref) => known.add(ref));
      dry = fresh.size > before ? 0 : dry + (loaded ? 1 : 0);
      stopped = dry >= DRY;

      const rows = left.filter((ref) => fresh.has(ref)).length;
      const spare = stopped ? [] : [...hidden].filter((ref) => /^tweet-/.test(get(ref).entry_id));
      const fill = spare.slice(rows + 1 === count ? -2 : -1);
      fillers = fill.map((ref) => get(ref).entry_id);
      count = rows + fill.length;
      source.set(id, { ...feed, [ENTRIES]: { ...feed[ENTRIES], __refs: [...left, ...fill] }, ...(stopped ? { [END]: true } : {}) });
    }
  }

  // Finds X's store, once there is a page to start from, and filters all that is written to it.
  function connect() {
    const main = document.querySelector('main');
    const key = main && Object.keys(main).find((k) => k.startsWith('__reactFiber$'));
    for (let f = key && main[key]; f && !env; f = f.return) {
      const value = f.memoizedProps && f.memoizedProps.value;
      if (value && value.environment && value.environment.getStore) env = value.environment;
    }
    if (!env) return;
    const store = env.getStore();
    const publish = store.publish.bind(store);
    store.publish = (source, ...rest) => {
      try {
        if (hours) prune(source, store.getSource());
      } catch (err) {
        console.error('[X Keys]', err); // then the feed stays as X has it
      }
      return publish(source, ...rest);
    };
    if (hours) refill();
  }

  // X's store throws away what no list refers to, so also the posts taken out here. While a
  // filter is on that waits, or there would be nothing to put back.
  let cleanup = null;
  function keepRecords(on) {
    if (on && !cleanup) cleanup = env.getStore().holdGC();
    else if (!on && cleanup) {
      cleanup.dispose();
      cleanup = null;
    }
  }

  // Writes the feed again with everything that was taken out, for prune() to sort anew.
  function refill() {
    if (!env) return;
    if (hours) keepRecords(true);
    const source = env.getStore().getSource();
    const id = source.getRecordIDs().find((i) => FEED.test(i) && source.get(i) && source.get(i)[ENTRIES]);
    const wasStopped = stopped;
    const back = [...hidden];
    hidden.clear();
    fresh.clear();
    fillers = [];
    dry = 0;
    stopped = false;
    if (!id) return;
    env.commitUpdate((store) => {
      const feed = store.get(id);
      const all = new Map(feed.getLinkedRecords(ENTRIES).filter(Boolean).map((entry) => [entry.getDataID(), entry]));
      for (const ref of back) if (!all.has(ref) && store.get(ref)) all.set(ref, store.get(ref)); // unless X has dropped it
      const place = (entry) => BigInt(entry.getValue('sort_index') || 0);
      feed.setLinkedRecords([...all.values()].sort((a, b) => (place(a) < place(b) ? 1 : place(a) > place(b) ? -1 : 0)), ENTRIES);
      if (wasStopped) feed.setValue(false, END);
    });
    if (!hours) keepRecords(false);
  }

  // ---------- on the page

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

  const note = document.createElement('div');
  note.className = 'xk-note';
  const noteText = document.createElement('span');
  note.append(noteText, button('Keep looking', () => {
    refill();
    update();
  }));

  function choose(h) {
    hours = h;
    try {
      localStorage.setItem(MEMORY, String(h));
    } catch { /* then it only holds for this page */ }
    window.scrollTo(0, 0);
    refill();
    update();
  }

  // Only touch the page where something differs: every change calls update() again.
  const setText = (el, text) => { if (el.textContent !== text) el.textContent = text; };
  const setAttr = (el, attr, value) => { if (el.getAttribute(attr) !== value) el.setAttribute(attr, value); };

  function update() {
    if (!env) connect();
    // "For you" is always the first tab of Home.
    const tab = location.pathname === '/home' && document.querySelector('main header [role="tablist"] [role="tab"]');
    const open = !!tab && tab.getAttribute('aria-selected') === 'true';
    choices.forEach((btn, i) => setAttr(btn, 'aria-pressed', String(STEPS[i] === hours)));

    // The feed is the last thing in the column, whether X shows posts or "No posts yet".
    const column = open && tab.closest('header').parentElement;
    const feed = column && [...column.children].filter((el) => el !== bar && el !== note && el.tagName !== 'HEADER').pop();
    if (!open) bar.remove();
    else if (feed && bar.nextElementSibling !== feed) column.insertBefore(bar, feed);
    if (!open || !hours || !stopped) note.remove();
    else if (feed) {
      setText(noteText, `Nothing more under ${name(hours)} right now`);
      if (note.previousElementSibling !== feed) feed.after(note);
    }

    // All rows, for X uses them again for other posts.
    for (const row of document.querySelectorAll('main ul[data-virtualized] > li')) {
      const place = hours && open ? fillers.indexOf(row.dataset.key) : -1;
      if (place < 0 && !row.hasAttribute('data-xk-filler')) continue;
      row.inert = place >= 0; // no key or click may act on the post behind it
      if (place < 0) row.removeAttribute('data-xk-filler');
      else setAttr(row, 'data-xk-filler', place === fillers.length - 1 ? `Looking for more under ${name(hours)}…` : '');
    }

    // The buttons scroll away, so the tab says it too.
    for (const label of tab ? tab.querySelectorAll('span') : []) {
      if (label.children.length || !label.textContent.trim()) continue;
      if (hours) setAttr(label, 'data-xk-max', name(hours));
      else label.removeAttribute('data-xk-max');
    }
  }

  new MutationObserver(update).observe(document.documentElement, {
    childList: true, subtree: true, attributes: true, attributeFilter: ['aria-selected', 'data-key'],
  });
  update();
})();
