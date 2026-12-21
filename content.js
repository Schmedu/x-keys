// X Keys: follow people on X with one key.
//
// - w   follow the person in the current row (a notification, someone in a
//       followers list, a post's author): the row X's own j/k selected, or the
//       face/name under the mouse if you moved it last.
//       In a group ("… and 14 others liked your post") each press follows the
//       next person shown whom you don't follow yet.
//
// It never unfollows. It presses X's own "Follow @handle" button: the one in the
// row if there is one (followers lists), else the one in the person's hover
// card, which it opens and closes again.
//
// X's class names are generated, so everything keys off roles, data attributes,
// aria-labels and hrefs.
(() => {
  'use strict';
  if (window.__xKeys) return; // injected twice (e.g. by a test harness)
  window.__xKeys = true;

  const KEY = 'w';
  const CELL = 'main [data-navigation-stop]';
  const CARD_TIMEOUT = 3000; // X opens the card after ~600 ms, plus loading the profile
  const CONFIRM_TIMEOUT = 3000;

  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  async function until(fn, timeout) {
    for (const end = Date.now() + timeout; Date.now() < end; await sleep(40)) {
      const v = fn();
      if (v) return v;
    }
    return null;
  }

  let toastEl = null;
  let toastTimer = 0;
  function toast(msg) {
    if (!toastEl) {
      toastEl = document.createElement('div');
      toastEl.className = 'xk-toast';
      toastEl.setAttribute('role', 'status');
      document.documentElement.appendChild(toastEl);
    }
    toastEl.textContent = msg;
    toastEl.setAttribute('data-shown', '');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toastEl.removeAttribute('data-shown'), 2200);
  }

  // ---------- who

  // The handle a profile link points to ("/someone"), if it is one.
  const handleOf = (link) => (link && (link.getAttribute('href') || '').match(/^\/(\w{1,15})$/) || [])[1] || null;

  // The people a row is about: a post's author, the person in a followers list,
  // or every face in a "liked / followed / reposted" notification.
  function peopleIn(cell) {
    const seen = new Map();
    for (const img of cell.querySelectorAll('a[href] img[alt^="@"]')) {
      const link = img.closest('a');
      const handle = handleOf(link);
      if (handle && !seen.has(handle)) seen.set(handle, { handle, el: link });
    }
    const people = [...seen.values()];
    return cell.getAttribute('role') === 'article' ? people.slice(0, 1) : people;
  }

  // Where the mouse is, but only while it was the last thing used: after j/k the
  // list moves under a resting mouse, which must not pick anyone.
  let hovered = null;
  document.addEventListener('pointermove', (e) => { if (e.isTrusted) hovered = e.target; }, { capture: true, passive: true });

  function target() {
    const under = hovered && hovered.isConnected && hovered.closest ? hovered : null;
    const link = under && under.closest('main a[href]');
    const cellUnder = under && under.closest(CELL);
    if (cellUnder && handleOf(link)) return [{ handle: handleOf(link), el: link }];
    const focused = document.activeElement && document.activeElement.closest(CELL);
    const cell = cellUnder || focused;
    return cell ? peopleIn(cell) : null;
  }

  // ---------- follow

  // The button is matched by handle, so a card that is still showing someone
  // else can never be pressed. English UI ("Follow @x", "Unfollow @x").
  function button(handle, re) {
    const h = handle.toLowerCase();
    return [...document.querySelectorAll('button[aria-label*="@"]')].find((b) => {
      const label = b.getAttribute('aria-label').toLowerCase();
      return label.endsWith('@' + h) && re.test(label);
    });
  }
  const followButton = (h) => button(h, /^follow( back)? @/);
  const followedButton = (h) => button(h, /^(unfollow|following|cancel|pending)\b/);

  // What a real mouse sends when it moves onto or off an element: over/out
  // bubble, enter/leave go to every ancestor by themselves.
  function mouse(el, onto) {
    const r = el.getBoundingClientRect();
    const init = { cancelable: true, composed: true, view: window, clientX: r.x + r.width / 2, clientY: r.y + r.height / 2 };
    const send = (node, type, bubbles) => {
      node.dispatchEvent(new PointerEvent('pointer' + type, { ...init, bubbles, pointerType: 'mouse', pointerId: 1, isPrimary: true }));
      node.dispatchEvent(new MouseEvent('mouse' + type, { ...init, bubbles }));
    };
    send(el, onto ? 'over' : 'out', true);
    for (let p = el; p && !p.matches(CELL); p = p.parentElement) send(p, onto ? 'enter' : 'leave', false);
    if (onto) send(el, 'move', true);
  }

  const following = new Set(); // seen as followed since the page loaded; lets a group skip them at once

  // → 'followed' | 'already' | 'unconfirmed' | 'nocard' | 'dry'
  async function follow({ handle, el }) {
    const find = () => followedButton(handle) || followButton(handle);
    let btn = find();
    const viaCard = !btn;
    try {
      for (let i = 0; i < 2 && !btn; i++) {
        mouse(el, true);
        btn = await until(find, CARD_TIMEOUT);
        if (!btn) mouse(el, false);
      }
      if (!btn) return 'nocard';
      if (btn === followedButton(handle)) {
        following.add(handle);
        return 'already';
      }
      // For tests that must not follow anyone: set data-xk-dry-run on <html>.
      if (document.documentElement.hasAttribute('data-xk-dry-run')) {
        btn.setAttribute('data-xk-would-click', handle);
        return 'dry';
      }
      btn.click();
      if (!(await until(() => followedButton(handle), CONFIRM_TIMEOUT))) return 'unconfirmed';
      following.add(handle);
      return 'followed';
    } finally {
      if (viaCard) mouse(el, false);
    }
  }

  const SAY = {
    followed: (h) => `Followed @${h}`,
    already: (h) => `Already following @${h}`,
    unconfirmed: (h) => `X didn't confirm following @${h}`,
    nocard: (h) => `No Follow button for @${h}`,
    dry: (h) => `(dry run) would follow @${h}`,
  };

  async function run(people) {
    if (people.length === 1) {
      const { handle } = people[0];
      toast(`Checking @${handle}…`);
      toast(SAY[await follow(people[0])](handle));
      return;
    }
    for (const person of people) {
      if (following.has(person.handle)) continue;
      toast(`Checking @${person.handle}…`);
      const result = await follow(person);
      if (result === 'already') continue;
      toast(`${SAY[result](person.handle)} (${people.indexOf(person) + 1} of ${people.length} shown)`);
      return;
    }
    toast(`You already follow all ${people.length} shown here`);
  }

  // ---------- keys

  // One at a time: a second press while a card is still open waits its turn.
  let queue = Promise.resolve();

  const typing = (el) => !!(el && el.closest && el.closest('input, textarea, select, [contenteditable]:not([contenteditable="false"])'));
  const dialogOpen = () => !!document.querySelector('[role="dialog"][aria-modal="true"], dialog[open], [role="menu"]');

  // On document, not window: Vimium C listens on window, so its hint mode gets
  // the letter first. In normal mode neither Vimium C nor X uses "w".
  document.addEventListener(
    'keydown',
    (e) => {
      const mine = e.key === KEY && !e.metaKey && !e.ctrlKey && !e.altKey;
      if (!mine) {
        if (e.isTrusted) hovered = null; // the keyboard is in charge now
        return;
      }
      if (e.defaultPrevented || e.isComposing || typing(e.composedPath()[0]) || dialogOpen()) return;
      e.preventDefault();
      e.stopImmediatePropagation();
      if (e.repeat) return; // holding the key must not follow a whole row
      const people = target();
      if (!people) return toast('Pick someone first: j / k, or point at them');
      if (!people.length) return toast('Nobody to follow in this one');
      queue = queue.then(() => run(people)).catch((err) => {
        console.error('[X Keys]', err);
        toast('Something went wrong, see the console');
      });
    },
    true,
  );
})();
