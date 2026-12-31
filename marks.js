// X Keys: shows on each face whether you follow that person.
//
// Sets data-xk-follows="yes" / "no" on the link around the face; content.css draws the
// badge. Runs in the page's own world (manifest: "world": "MAIN"), because the answer is
// in X's own data: the Relay store behind its React components. It only reads what
// X has loaded already and never sends a request.
//
// X doesn't load the answer for people who only liked something or followed you
// (notifications). Those get "yes" if they were seen as followed before, else no
// badge: a remembered "no" would go stale with every follow on the phone.
(() => {
  'use strict';
  if (window.__xKeysMarks) return;
  window.__xKeysMarks = true;

  const CELL = '[data-navigation-stop]';
  const FACE = `main ${CELL} a[href] img[alt^="@"]`;
  const ATTR = 'data-xk-follows';
  const MAX_UP = 25; // components between a face and the one that was given its user

  const fiberOf = (el) => el[Object.keys(el).find((k) => k.startsWith('__reactFiber$'))];
  const handleOf = (link) => ((link.getAttribute('href') || '').match(/^\/(\w{1,15})$/) || ['', ''])[1].toLowerCase();

  // X's store of everything it has loaded, by id.
  function storeAbove(el) {
    for (let f = fiberOf(el); f; f = f.return) {
      const env = f.memoizedProps && f.memoizedProps.value && f.memoizedProps.value.environment;
      if (env && env.getStore) return env.getStore().getSource();
    }
    return null;
  }

  // true / false, or undefined if X hasn't loaded it. is_following comes with the hover
  // card and is what X's own button goes by, so it is the one that changes on a follow;
  // posts bring only relationship_perspectives. The record has to carry the handle in
  // the link, so a mark can't end up on someone else.
  function follows(link, handle, store) {
    const linked = (record, field) => record && record[field] && store.get(record[field].__ref);
    for (let f = fiberOf(link), i = 0; f && i < MAX_UP; f = f.return, i++) {
      const user = f.memoizedProps && f.memoizedProps.user;
      const record = user && user.__id && store.get(user.__id);
      const core = linked(record, 'core');
      if (!core || String(core.screen_name).toLowerCase() !== handle) continue;
      if (typeof record.is_following === 'boolean') return record.is_following;
      const relation = linked(record, 'relationship_perspectives');
      return relation && typeof relation.following === 'boolean' ? relation.following : undefined;
    }
    return undefined;
  }

  // Your own handle: from the link to your profile, or, where the screen is too narrow for X to
  // show that link, from the user X's data says is logged in.
  function myHandle(store) {
    const link = document.querySelector('a[aria-label="Profile"]');
    if (link) return handleOf(link);
    const root = store.get('client:root') || {};
    const at = (record, ...path) => path.reduce((r, field) => (r && r[field] && r[field].__ref ? store.get(r[field].__ref) : null), record);
    const viewers = Object.keys(root).filter((key) => key.startsWith('viewer_v2'));
    const me = at(root, 'retained_viewer_user', 'core') || viewers.map((key) => at(root, key, 'user_results', 'result', 'core')).find(Boolean);
    return me && me.screen_name ? String(me.screen_name).toLowerCase() : '';
  }

  // Who was seen as followed, per account of yours, shared by all tabs.
  const memoryKey = (me) => `xk-following:${me}`;
  function recall(me) {
    try {
      return new Set(JSON.parse(localStorage.getItem(memoryKey(me))) || []);
    } catch {
      return new Set();
    }
  }
  function remember(me, handles) {
    try {
      localStorage.setItem(memoryKey(me), JSON.stringify([...handles]));
    } catch { /* storage full or off: the live answers still work */ }
  }

  function scan() {
    const links = [...document.querySelectorAll(FACE)].map((img) => img.closest('a')).filter(handleOf);
    const store = links.length && storeAbove(links[0]);
    if (!store) return;
    const me = myHandle(store);
    const followed = me ? recall(me) : new Set();
    let changed = false;
    for (const link of links) {
      const handle = handleOf(link);
      const live = follows(link, handle, store);
      if (live === true && !followed.has(handle)) changed = !!followed.add(handle);
      if (live === false && followed.delete(handle)) changed = true;
      // Followers lists say it themselves, with a button in the row.
      const itsButton = new RegExp(`follow( back)? @${handle}$`, 'i');
      const hasButton = [...link.closest(CELL).querySelectorAll('button[aria-label*="@"]')].some((b) => itsButton.test(b.getAttribute('aria-label')));
      const mark = handle === me || hasButton ? null : followed.has(handle) ? 'yes' : live === false ? 'no' : null;
      if (mark === link.getAttribute(ATTR)) continue;
      if (mark) link.setAttribute(ATTR, mark);
      else link.removeAttribute(ATTR);
    }
    if (changed && me) remember(me, followed);
  }

  // New rows, and buttons that change from "Follow" to "Unfollow".
  let timer = 0;
  const soon = () => {
    if (!timer) timer = setTimeout(() => { timer = 0; scan(); }, 150);
  };
  new MutationObserver(soon).observe(document.documentElement, {
    childList: true, subtree: true, attributes: true, attributeFilter: ['aria-label', 'href'],
  });
  soon();
})();
