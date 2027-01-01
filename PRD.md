# X Keys — Product Requirements Document

A Chrome extension (Manifest V3) for following and unfollowing people on X and opening
"Show more", switching a video's sound and going to a profile, with one key each, from the notifications, a followers list or a timeline. A badge on each face shows whether you
follow that person already, and Home can be limited to posts up to 1, 2 or 5 hours old. Sibling of LinkedIn Keys; sits next to
X's own shortcuts and **Vimium C**.

- **Repo:** `~/WebStormProjects/x-keys` (git, branch `main`), public on GitHub under the MIT license:
  [`Schmedu/x-keys`](https://github.com/Schmedu/x-keys)
- **Last updated:** 2027-01-01 · full history in [§ Changelog](#changelog)
- **Build:** none: plain JS/CSS, no bundler. Icons come from `icons/icon.svg`
  (`for s in 16 48 128; do rsvg-convert -w $s -h $s icons/icon.svg -o icons/$s.png; done`).
- **Test:** no automated suite. Manual check on x.com/notifications and /followers. For a test that
  must not follow anyone, set `data-xk-dry-run` on `<html>` (DevTools:
  `document.documentElement.setAttribute('data-xk-dry-run','')`): the Follow button is
  only marked (`data-xk-would-click`) and a toast says who it would have been; for
  unfollow, X's question is opened and answered with Cancel.
- **Run:** `chrome://extensions` → Developer mode → **Load unpacked** → this folder.
  After changing code: bump `version` in `manifest.json`, then reload X twice (the first load
  makes the extension reload itself, the second gets the new code).
- **Deploy:** none; unpacked in Eddie's Chrome. Others clone or download the repo and load it
  unpacked (steps in the README); pushing `main` is the release.

---

## Status legend

| Mark | Meaning |
|------|---------|
| ✅ | Seen working |
| 🟡 | Built, not yet verified |
| 🔧 | Works, with a known rough edge |
| 💡 | Proposed, not built |

---

## 1. Vision & goals

X has keys for like, reply, repost, mute and block, but none for follow. Following back
from the notifications means a mouse trip per person.

**Goals**
- `j`/`k` to a notification, a follower or a post, one key to follow. No profile page, no mouse.
- See whom you already follow before pressing anything.
- See only fresh posts in "For you", where a reply still gets read.
- Never follow or unfollow the wrong person.
- No change to Vimium C or X's own keys.

**Non-goals**
- Following in bulk or on a timer. One key press follows or unfollows at most one person.
- X's private API. It only presses X's own button and works with what X has loaded already
  (the age filter takes posts out of that, in the page only).

---

## 2. Architecture

| File | Role |
|------|------|
| `manifest.json` | MV3, content scripts on `https://x.com/*`, no permissions |
| `content.js` | the keys: who is meant, opening the card, pressing Follow |
| `marks.js` | whether you follow each person shown; runs in the page's own world, sets `data-xk-follows` on the face's link |
| `age.js` | the age filter of Home › For you: its buttons, taking old posts out of X's feed data, when to stop loading; runs in the page's own world from `document_start`. `shift`+`a` in `content.js` presses its next button |
| `content.css` | the toast, the badges, the age filter |
| `xk-follow`, `xk-unfollow` | DOM events for a phone, which has no keys: sent to a person's link, they do what `w` and `q` do for that person (`content.js`) |
| `background.js` | reloads the extension when the version in the folder differs from the running one; asked on every page load of X |
| `popup.html` | toolbar popup listing the keys |
| `video/` | the demo video: `record.sh` plays `content.js` on a stand-in for X's notifications page and records `x-keys-demo.mp4`, and the GIF of it the README shows (`x-keys-demo.gif`). The people are invented (handles checked as unused on 2026-12-21), avatars are DiceBear "notionists" (CC0) |

The key works on every x.com page where X's `j`/`k` select something.

**How it follows.** If the person's Follow button is already on the page (followers lists
have it in the row), it presses that one at once. Otherwise it uses the hover card every
face has: it sends the face the events of a real mouse, waits for the card (X's delay is
about 0.6 s), presses the button and closes the card.

**How `,` shows the card.** The same mouse events open X's hover card and it stays open. X loads the follower
counts only with that card, one request per person (limit seen: 500 in 15 minutes); the lists don't contain them.
So the counts are not filled in for every row: that would be many requests nobody hovered for, which Eddie
doesn't want to risk his account for (2027-01-01). The opener carries `data-popup-open` while the card is there.

**How it knows whom you follow.** X keeps everything it has loaded in a Relay store behind its
React components. `marks.js` walks up from a face to its user id, reads that record and only
uses it if its handle is the one in the link. `is_following` (loaded with the hover card,
what X's button goes by) wins over `relationship_perspectives.following` (comes with posts).
Like and follow notifications bring neither, so everyone seen as followed is remembered, per
account, in x.com's `localStorage` (`xk-following:<your handle>`). Only "followed" is
remembered: a remembered "not followed" would be wrong after every follow on the phone. It sends
no requests.

**How the age filter works.** A post's id contains the time it was posted (`id >> 22`, plus
1288834974657 ms), so the age needs no request. `age.js` wraps the `publish` of X's Relay
store and takes old posts out of the `entries` of the "For you" record (id ends in
`:__home_timeline_urt_urt`) before X draws them. X's list, loading, scrolling and `j`/`k` then only
know the posts that are left. Details that matter:
- X loads the next page only if the last one changed the number of rows, and with no rows it says "No posts
  yet" and stops. So one or two old posts stay in at the end, shown as "Looking for more…" and `inert`,
  so that no key can act on the post behind.
- After 6 loads in a row without a fresh post it sets X's own `is_terminated_at_bottom` and shows "Keep looking".
- While a filter is on, the store's cleanup is paused (`holdGC`), or the posts taken out would be gone when the
  filter is switched off.
- A post that was let through stays, also when it gets too old meanwhile.
- The choice is kept in x.com's `localStorage` (`xk-max-age`).

Hiding the rows instead (0.7.1) doesn't work: X measures them, loads about once a second without end,
reorders its list meanwhile, and `j`/`k` get stuck.

**Finding things on X.** X rebuilt its web app in late 2026: class names are generated and
nearly all `data-testid`s are gone. Anchors used:

| What | Anchor |
|------|--------|
| a row | `main [data-navigation-stop]`; `role="article"` is a post, `role="link"` a like / follow / repost notification or a person in a list |
| the selected one | `document.activeElement` (X's `j`/`k` move the focus) |
| a person | `a[href="/handle"]` around `img[alt="@handle"]` |
| Follow | `button[aria-label="Follow @handle"]` or `"Follow back @handle"`, for exactly that handle |
| already followed | `button[aria-label="Unfollow @handle"]` |
| the unfollow question | `[role=dialog]` whose text starts with "Unfollow @handle?", its buttons by text ("Unfollow", "Cancel"); it has no `aria-modal` |
| Show more | `button` in the row whose text is "Show more" |
| follow state | React fiber (`__reactFiber$…`) of the face's link → `user.__id` → Relay store, found via the context value with an `environment` |
| a row of the feed | `main ul[data-virtualized] > li[data-key]`, the key is the `entry_id` (`tweet-<id>`, `home-conversation-<id>`); X uses the `li` again for other rows |
| X's store | the `environment` in a context value above `main` in the React tree |
| "For you" | on `/home` the first `[role=tab]` in the `header`, open when `aria-selected="true"` |
| your own handle | `a[aria-label="Profile"]`; at the width of a phone X leaves it out, then `retained_viewer_user` (or `viewer_v2…`) under `client:root` in the Relay store |
| video sound | `button[aria-label="Mute"]` / `"Unmute"` around the `video`; missing until the video has played, then `video.muted` is set directly |

**Why `w`, `q`, `e`, `a`, `c`, `,`.** Vimium C passes only `? j k l n r` through on X, so its own keys (`f`
hints, `m` marks, …) would never arrive. These are used by neither (X's own list, `?`, checked 2026-12-21; `,` 2027-01-01). `,` sits right below `k`. X's `g e`
(Explore) is left alone: a key right after `g` is ignored.

---

## 3. Features & status

| # | Feature | Status |
|---|---------|--------|
| 1 | `w` on a reply or mention: its author | 🟡 (live page, dry run: right button for "Follow" and "Follow back") |
| 2 | `w` on a single like / follow: that person | 🟡 (dry run: right person found) |
| 3 | `w` on a group: the next person shown you don't follow yet, one per press | 🟡 (dry run: skipped the followed one, picked the second of 10) |
| 4 | already followed: a toast says so, nothing is pressed | ✅ |
| 5 | `w j w j w` without waiting: presses queue up, each for the right person | ✅ (dry run) |
| 6 | mouse over a face or name, then `w`: that person | ✅ (dry run) |
| 7 | after `j`/`k` a resting mouse is ignored | ✅ (dry run, followers list) |
| 8 | `w` in a text field types a w | ✅ (search field) |
| 9 | after pressing Follow, waits for X to show "Unfollow" and says if it didn't | 🟡 |
| 10 | holding a key counts once; ignored while a dialog or menu is open (before 0.3.0 X's dialogs weren't recognised) | 🟡 |
| 11 | `w` in a followers / following list: the selected person, at once, with the row's own button | 🟡 (dry run on /followers: right button, no delay) |
| 12 | `w` on a post in a timeline: its author | 🟡 (dry run on the home timeline: right author and button) |
| 13 | `q` unfollows the person and answers X's "Unfollow @…?" itself; the row stays selected | 🟡 (dry run via hover card and in /followers: right dialog, answered Cancel) |
| 14 | `q` on someone you don't follow: a toast, nothing pressed | ✅ |
| 15 | `q` on a group never picks someone itself: it asks you to point at a face | ✅ |
| 16 | `e` opens "Show more" in the selected post, in place, the row stays selected | ✅ (home timeline) |
| 17 | `e` on the post under the mouse | 🟡 |
| 18 | `a` turns the sound of the selected post's video on, and off again; with no video there, of the one playing on screen | ✅ (selected post, installed extension; the fallback only with the code run in the page) |
| 19 | `c` goes to the person's profile, in the same tab; in a group, the first one shown | ✅ (post and mention; group not tried) |
| 20 | `shift`+`c` opens the profile in a new tab, in front; the list stays where it was | ✅ (selected row, and row under the mouse) |
| 21 | the extension reloads itself after a version bump | ✅ |
| 22 | badge on each face: green ✓ = you follow them, grey + = you don't | ✅ (home timeline, replies in notifications) |
| 23 | like / follow notifications: ✓ from memory, + once their card was open; no badge = not seen as followed so far | ✅ |
| 24 | the badge changes right after a follow or unfollow | 🟡 (seen with the change made only in the page's own data, both ways) |
| 25 | no badge on yourself, nor where the row has its own Follow button | ✅ |
| 26 | Home › For you: buttons "Any age / 1h / 2h / 5h" above the feed; older posts are gone, also a conversation whose first post is older | ✅ |
| 27 | `shift`+`a` steps through the same choices; the tab says "For you · 2h" while it is on | ✅ |
| 28 | the choice survives a reload; the other Home tabs are never filtered | ✅ |
| 29 | X's own `j`/`k` go from one shown post to the next, also while X is loading | ✅ (5h: 45 presses, 45 steps, none missed) |
| 30 | after 6 loads without a fresh post it stops and offers "Keep looking" | ✅ |
| 31 | `,` shows the person's hover card with following and follower counts; again closes it, so does `j`/`k` | ✅ (followers list, home, notifications) |
| 32 | `,` in a group: each press shows the next person; after the last one it closes | ✅ (stepping; the end of a group not tried) |
| 33 | with a card open, `w`, `q` and `c` mean the person on it, also in a group | ✅ `w` (dry run) · 🟡 `q`, `c` |

---

## 4. Keys

| Key | Where | Action |
|-----|-------|--------|
| `j` / `k` | X's own | next / previous notification |
| `w` | any row X's `j`/`k` can select | follow the person |
| `q` | same | unfollow the person |
| `e` | same | open "Show more" |
| `a` | same, or any playing video | sound on / off |
| `c` | same as `w` | go to the profile |
| `shift`+`c` | same | profile in a new tab |
| `,` | same | show the person's card, close it; in a group the next person |
| `shift`+`a` | Home › For you | posts up to 1h / 2h / 5h old / any age |

---

## 5. Known issues

- **Groups show at most 10 faces.** For "… and 18 others", `w` reaches the 10 shown. ↵
  on "followed you" opens the full followers list.
- **Finding the next person in a group takes about 0.6 s per person already followed**, the
  first time; after that they are skipped at once.
- **Quoted posts are rows of their own** (X's `j`/`k` stop there too): with the quote
  selected or under the mouse, the keys act on the quote, not on the post around it.
- **No badge in a like / follow notification** means X hasn't said and the person was never seen as
  followed. After following many people on the phone, scroll through your Following list once and
  they all have their ✓.
- **An unfollow on the phone** leaves the remembered ✓ until X shows that person's state again.
- **1h leaves little:** on 2026-12-23 about 3 of 124 posts in "For you" were that fresh, 15 of 145 at 2h,
  26 of 82 at 5h. X loads more to fill the screen, so a short age means more loading.
- **Suggestions and trends** between the posts are left out too while a filter is on.
- **Deep in the feed X has little new:** after about 120 posts each load brings only a few, so at 1h the end comes soon.
- **Quoted posts have no badge** (their face links to the post, not to a person).
- **English UI assumed** (button labels "Follow @…", "Unfollow @…").
- **X redesigns** can move any anchor in §2.

---

## 6. Backlog

| # | Idea | Status |
|---|------|--------|
| – | nothing open | |

---

## 7. Verification owed

- `w`, `q`, `e` in the installed version (`a`, `c` and `shift`+`c` were seen working there with real key presses).
- `c` on a group notification and on a face under the mouse; `a` in a post with several videos.
- The age filter over a long session, and with "Show … posts" pressed while it is on.
- `q` and `c` with a card open, and `,` after the last person of a group.
- Search results and post pages: same markup, not tried.
- A real follow and a real unfollow (so far only dry runs): the toast says "Followed @…" /
  "Unfollowed @…", the profile shows it, the badge changes.
- A protected account: what the button says after a follow request.
- An install by someone else from the GitHub ZIP, following the README.

---

## Changelog

- 2027-01-01 — 0.9.1: `,` shows the person's hover card (bio, following, followers) without the mouse; in a group each press shows the next person, and `w` / `q` / `c` then mean the one on the card.
- 2026-12-31 — 0.8.0: ready for a phone (Perch, Eddie's iPhone app around the extension): `xk-follow` / `xk-unfollow` events on a person's link do what `w` / `q` do, your handle comes from X's own data where X shows no link to your profile, the toast sits above X's bottom bar, the popup explains touch and has a dark mode.
- 2026-12-27 — Open source: public on GitHub under MIT; README for people installing it (steps, English-only note, demo GIF).
- 2026-12-23 — 0.7.10: with the age filter on, `j`/`k` work again and X no longer loads without end: old posts are now taken out of X's feed data instead of being hidden.
- 2026-12-23 — 0.7.1: Home › For you can show only posts up to 1, 2 or 5 hours old (buttons above the feed, or `shift`+`a`).
- 2026-12-23 — 0.6.1: a badge on each face shows whether you follow the person (✓ / +).
- 2026-12-22 — 0.5.0: `shift`+`c` opens the profile in a new tab; the extension reloads itself after a version bump.
- 2026-12-21 — 0.4.0: `a` switches a video's sound on / off, `c` goes to the person's profile.
- 2026-12-21 — 0.3.1: long toasts stay on one line in narrow windows; demo video in `video/`.
- 2026-12-21 — 0.3.0: `q` unfollows, `e` opens "Show more"; keys are now really ignored while one of X's dialogs is open.
- 2026-12-21 — 0.2.0: `w` works in followers / following lists (at once, with the row's button) and everywhere else `j`/`k` select something, not only on notifications.
- 2026-12-21 — First version: `w` follows the person in the current notification.
