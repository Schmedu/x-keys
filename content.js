// X Keys: follow, unfollow and expand on X with one key each.
//
// - w   follow the person in the current row (a notification, someone in a
//       followers list, a post's author): the row X's own j/k selected, or the
//       face/name under the mouse if you moved it last.
//       In a group ("… and 14 others liked your post") each press follows the
//       next person shown whom you don't follow yet.
//
// - q   unfollow that person, X's "Unfollow @handle?" question included. In a
//       group it needs the mouse on a face: it never picks someone itself.
// - e   press "Show more" in the current post.
// - a   sound of the current post's video on / off; if it has none, of the video
//       that is playing.
// - c   go to that person's profile; in a group, the first one shown.
// - C   (shift+c) the same in a new tab.
// - ,   that person's hover card (bio, how many they follow and followers); again closes it. In
//       a group each press shows the next person.
// - A   (shift+a) in Home > "For you": only posts up to 1h, 2h, 5h old, any age (age.js).
//
// Following presses X's own "Follow @handle" button: the one in the row if there is one
// (followers lists), else the one in the person's hover card, which it opens and
// closes again.
//
// X's class names are generated, so everything keys off roles, data attributes,
// aria-labels and hrefs.
(() => {
  'use strict';
  if (window.__xKeys) return; // injected twice (e.g. by a test harness)
  window.__xKeys = true;

  // Lets background.js check for a newer version; not there in the demo video.
  if (window.chrome && chrome.runtime && chrome.runtime.id) chrome.runtime.sendMessage('loaded').catch(() => {});

  const FOLLOW_KEY = 'w';
  const UNFOLLOW_KEY = 'q';
  const EXPAND_KEY = 'e';
  const SOUND_KEY = 'a';
  const PROFILE_KEY = 'c';
  const PROFILE_TAB_KEY = 'C';
  const AGE_KEY = 'A';
  const CARD_KEY = ',';
  const MORE_TEXT = /^(show more|mehr anzeigen)$/i;
  const SOUND_LABEL = /^(un)?mute$/i;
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

  const underMouse = () => (hovered && hovered.isConnected && hovered.closest(CELL) ? hovered : null);
  const currentRow = () => (underMouse() || document.activeElement || document.body).closest(CELL);

  function target() {
    const link = underMouse() && underMouse().closest('a[href]');
    if (handleOf(link)) return [{ handle: handleOf(link), el: link }];
    const row = currentRow();
    return row && peopleIn(row);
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

  // For tests that must not change anything: set data-xk-dry-run on <html>.
  const dryRun = (btn, handle) => {
    if (!document.documentElement.hasAttribute('data-xk-dry-run')) return false;
    btn.setAttribute('data-xk-would-click', handle);
    return true;
  };

  // Finds the person's button, opening their hover card if it isn't on the page,
  // and hands it to use(btn, isFollowed).
  async function withButton({ handle, el }, use) {
    const find = () => followedButton(handle) || followButton(handle);
    let btn = find();
    const viaCard = !btn;
    try {
      for (let i = 0; i < 2 && !btn; i++) {
        mouse(el, true);
        btn = await until(find, CARD_TIMEOUT);
        if (!btn) mouse(el, false);
      }
      return btn ? await use(btn, btn === followedButton(handle)) : 'nocard';
    } finally {
      if (viaCard) mouse(el, false);
    }
  }

  const follow = (person) => withButton(person, async (btn, isFollowed) => {
    const { handle } = person;
    if (isFollowed) {
      following.add(handle);
      return 'already';
    }
    if (dryRun(btn, handle)) return 'dryFollow';
    btn.click();
    if (!(await until(() => followedButton(handle), CONFIRM_TIMEOUT))) return 'unconfirmed';
    following.add(handle);
    return 'followed';
  });

  // X's "Unfollow @handle?" dialog, only if it names this person.
  function question(handle) {
    const asks = new RegExp(`^unfollow @${handle}\\?`, 'i');
    return [...document.querySelectorAll('[role="dialog"], [role="alertdialog"]')].find((d) => asks.test(d.innerText.trim()));
  }
  const buttonIn = (dialog, text) => dialog && [...dialog.querySelectorAll('button')].find((b) => b.innerText.trim().toLowerCase() === text);

  const unfollow = (person) => withButton(person, async (btn, isFollowed) => {
    const { handle, el } = person;
    if (!isFollowed) return 'notFollowing';
    const row = document.activeElement;
    btn.click();
    const yes = await until(() => buttonIn(question(handle), 'unfollow'), CONFIRM_TIMEOUT);
    if (!yes) return 'stillFollowing';
    const dry = dryRun(yes, handle);
    (dry ? buttonIn(question(handle), 'cancel') : yes).click();
    await until(() => !question(handle), CONFIRM_TIMEOUT);
    // The dialog took the focus; give it back to the row, or j/k start over.
    if (row && row.isConnected && !(document.activeElement && document.activeElement.matches(CELL))) row.focus({ preventScroll: true });
    if (dry) return 'dryUnfollow';
    // The dialog may have closed the hover card: open it again to see the result.
    let done = await until(() => followButton(handle), 1000);
    if (!done && !followedButton(handle)) {
      mouse(el, true);
      done = await until(() => followButton(handle), CONFIRM_TIMEOUT);
      mouse(el, false);
    }
    if (!done) return 'stillFollowing';
    following.delete(handle);
    return 'unfollowed';
  });

  const SAY = {
    followed: (h) => `Followed @${h}`,
    already: (h) => `Already following @${h}`,
    unconfirmed: (h) => `X didn't confirm following @${h}`,
    nocard: (h) => `No Follow button for @${h}`,
    unfollowed: (h) => `Unfollowed @${h}`,
    notFollowing: (h) => `You don't follow @${h}`,
    stillFollowing: (h) => `X didn't confirm unfollowing @${h}`,
    dryFollow: (h) => `(dry run) would follow @${h}`,
    dryUnfollow: (h) => `(dry run) would unfollow @${h}`,
  };

  async function run(people, act) {
    if (people.length === 1) {
      const { handle } = people[0];
      toast(`Checking @${handle}…`);
      toast(SAY[await act(people[0])](handle));
      return;
    }
    if (act === unfollow) return toast('Several people here: point at the one to unfollow');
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

  // ---------- show more

  function expand() {
    const row = currentRow();
    if (!row) return toast('Pick a post first: j / k, or point at it');
    const btn = [...row.querySelectorAll('button')].find((b) => MORE_TEXT.test(b.innerText.trim()));
    if (btn) btn.click();
    else toast('Nothing to expand here');
  }

  // ---------- sound

  const onScreen = (el) => {
    const r = el.getBoundingClientRect();
    return r.height > 0 && r.bottom > 0 && r.top < innerHeight;
  };

  // The current row's video (the playing one if it has several), else whichever
  // is playing on screen.
  function currentVideo() {
    const row = currentRow();
    const inRow = row ? [...row.querySelectorAll('video')] : [];
    const playing = (v) => !v.paused && onScreen(v);
    return inRow.find(playing) || inRow[0] || [...document.querySelectorAll('video')].find(playing);
  }

  // X's own sound button for this video: the nearest one around it that isn't
  // shared with another video. X only shows it once the video has played.
  function soundButton(video) {
    for (let p = video.parentElement; p && p.querySelectorAll('video').length === 1; p = p.parentElement) {
      const btn = [...p.querySelectorAll('button')].find((b) => SOUND_LABEL.test(b.getAttribute('aria-label') || ''));
      if (btn) return btn;
      if (p.matches(CELL)) break;
    }
    return null;
  }

  function toggleSound() {
    const video = currentVideo();
    if (!video) return toast('No video here');
    const mute = !video.muted;
    const btn = soundButton(video);
    if (btn) btn.click();
    else video.muted = mute;
    toast(mute ? 'Sound off' : 'Sound on');
  }

  // ---------- profile

  // X's own link, so it opens in place and "back" returns to the same spot.
  function openProfile(newTab) {
    const people = chosen();
    if (!people) return toast('Pick someone first: j / k, or point at them');
    if (!people.length) return toast('Nobody in this one');
    if (newTab) window.open(people[0].el.href, '_blank', 'noopener');
    else people[0].el.click();
  }

  // ---------- hover card

  // X's own card, opened as a mouse would: one press, one person, and X loads what it always loads.
  // X closes it when the list scrolls.
  let card = null; // the person whose card the key opened
  function cardOpen() {
    const opener = card && card.el.isConnected && card.el.closest(CELL).querySelector('[data-popup-open]');
    return !!opener && handleOf(opener.closest('a[href]') || opener.querySelector('a[href]')) === card.handle;
  }
  // Whom w, q and c mean: the person whose card is open, else the row's.
  const chosen = () => (cardOpen() ? [card] : target());

  function closeCard() {
    if (card) mouse(card.el, false);
    card = null;
  }

  function nextCard() {
    const people = target();
    if (!people) return toast('Pick someone first: j / k, or point at them');
    if (!people.length) return toast('Nobody in this one');
    const shown = cardOpen() ? people.findIndex((p) => p.handle === card.handle) : -1;
    closeCard();
    const person = people[shown + 1];
    if (!person) return; // that was the last one
    card = person;
    mouse(person.el, true);
    until(() => card !== person || cardOpen(), CARD_TIMEOUT).then((ok) => { if (!ok) toast(`X shows no card for @${person.handle}`); });
  }

  // ---------- age of posts

  // Presses the next of age.js's buttons, which are only there in Home > "For you".
  function nextAge() {
    const choices = [...document.querySelectorAll('.xk-ages button')];
    if (!choices.length) return toast('Only in Home › For you');
    const next = choices[(choices.findIndex((b) => b.getAttribute('aria-pressed') === 'true') + 1) % choices.length];
    next.click();
    toast(next === choices[0] ? 'For you: any age' : `For you: up to ${next.textContent} old`);
  }

  // ---------- keys

  // One at a time: a second press while a card is still open waits its turn.
  let queue = Promise.resolve();
  function enqueue(people, act) {
    queue = queue.then(() => run(people, act)).catch((err) => {
      console.error('[X Keys]', err);
      toast('Something went wrong, see the console');
    });
  }

  function withPeople(act) {
    const people = chosen(); // now, not when its turn comes: j/k may have moved on
    if (!people) return toast('Pick someone first: j / k, or point at them');
    if (!people.length) return toast('Nobody in this one');
    enqueue(people, act);
  }

  const KEYS = {
    [FOLLOW_KEY]: () => withPeople(follow),
    [UNFOLLOW_KEY]: () => withPeople(unfollow),
    [EXPAND_KEY]: expand,
    [SOUND_KEY]: toggleSound,
    [PROFILE_KEY]: () => openProfile(false),
    [PROFILE_TAB_KEY]: () => openProfile(true),
    [AGE_KEY]: nextAge,
    [CARD_KEY]: nextCard,
  };

  // For a phone, which has no keys: Perch, the iPhone app around this extension, sends one of these to
  // the link of the person whose face or name was held. Same way, same checks as w and q.
  for (const [type, act] of [['xk-follow', follow], ['xk-unfollow', unfollow]]) {
    document.addEventListener(type, (e) => {
      const link = e.target.closest && e.target.closest('a[href]');
      const handle = handleOf(link);
      if (handle) enqueue([{ handle, el: link }], act);
    });
  }

  const typing = (el) => !!(el && el.closest && el.closest('input, textarea, select, [contenteditable]:not([contenteditable="false"])'));
  const dialogOpen = () =>
    [...document.querySelectorAll('[role="dialog"], [role="alertdialog"], dialog[open], [role="menu"]')].some((d) => d.getClientRects().length > 0);

  // On document, not window: Vimium C listens on window, so its hint mode gets
  // the letter first. In normal mode neither Vimium C nor X uses these keys,
  // except X's "g e" (Explore), which is left alone.
  let afterG = 0;
  document.addEventListener(
    'keydown',
    (e) => {
      if (e.key === 'Shift') return; // on its way to shift+c / shift+a: the mouse still counts
      const action = KEYS[e.key];
      const second = Date.now() - afterG < 1000;
      afterG = e.key === 'g' ? Date.now() : 0;
      if (!action || second || e.metaKey || e.ctrlKey || e.altKey) {
        if (e.isTrusted) hovered = null; // the keyboard is in charge now
        if (!e.metaKey && !e.ctrlKey && !e.altKey) closeCard(); // cmd+… may be a screenshot of it
        return;
      }
      if (e.defaultPrevented || e.isComposing || typing(e.composedPath()[0]) || dialogOpen()) return;
      e.preventDefault();
      e.stopImmediatePropagation();
      if (!e.repeat) action(); // holding the key must not follow a whole row
    },
    true,
  );
})();
