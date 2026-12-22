# X Keys — Product Requirements Document

A Chrome extension (Manifest V3) for following and unfollowing people on X and opening
"Show more", switching a video's sound and going to a profile, with one key each, from the notifications, a followers list or a timeline. Sibling of LinkedIn Keys; sits next to
X's own shortcuts and **Vimium C**.

- **Repo:** `~/WebStormProjects/x-keys` (git, branch `main`), private on GitHub: `Schmedu/x-keys`
- **Last updated:** 2026-12-22 · full history in [§ Changelog](#changelog)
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
- **Deploy:** none; unpacked in Eddie's Chrome.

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
- Never follow or unfollow the wrong person.
- No change to Vimium C or X's own keys.

**Non-goals**
- Following in bulk or on a timer. One key press follows or unfollows at most one person.
- X's private API. It only presses X's own button.

---

## 2. Architecture

| File | Role |
|------|------|
| `manifest.json` | MV3, one content script on `https://x.com/*`, no permissions |
| `content.js` | everything: who is meant, opening the card, pressing Follow, the key |
| `content.css` | the toast |
| `background.js` | reloads the extension when the version in the folder differs from the running one; asked on every page load of X |
| `popup.html` | toolbar popup listing the keys |
| `video/` | the demo video: `record.sh` plays `content.js` on a stand-in for X's notifications page and records `x-keys-demo.mp4`. The people are invented (handles checked as unused on 2026-12-21), avatars are DiceBear "notionists" (CC0) |

The key works on every x.com page where X's `j`/`k` select something.

**How it follows.** If the person's Follow button is already on the page (followers lists
have it in the row), it presses that one at once. Otherwise it uses the hover card every
face has: it sends the face the events of a real mouse, waits for the card (X's delay is
about 0.6 s), presses the button and closes the card.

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
| video sound | `button[aria-label="Mute"]` / `"Unmute"` around the `video`; missing until the video has played, then `video.muted` is set directly |

**Why `w`, `q`, `e`, `a`, `c`.** Vimium C passes only `? j k l n r` through on X, so its own keys (`f`
hints, `m` marks, …) would never arrive. These five are used by neither (X's own list, `?`, checked 2026-12-21). X's `g e`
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

---

## 5. Known issues

- **Groups show at most 10 faces.** For "… and 18 others", `w` reaches the 10 shown. ↵
  on "followed you" opens the full followers list.
- **Finding the next person in a group takes about 0.6 s per person already followed**, the
  first time; after that they are skipped at once.
- **Quoted posts are rows of their own** (X's `j`/`k` stop there too): with the quote
  selected or under the mouse, the keys act on the quote, not on the post around it.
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
- Search results and post pages: same markup, not tried.
- A real follow and a real unfollow (so far only dry runs): the toast says "Followed @…" /
  "Unfollowed @…", the profile shows it.
- A protected account: what the button says after a follow request.

---

## Changelog

- 2026-12-22 — 0.5.0: `shift`+`c` opens the profile in a new tab; the extension reloads itself after a version bump.
- 2026-12-21 — 0.4.0: `a` switches a video's sound on / off, `c` goes to the person's profile.
- 2026-12-21 — 0.3.1: long toasts stay on one line in narrow windows; demo video in `video/`.
- 2026-12-21 — 0.3.0: `q` unfollows, `e` opens "Show more"; keys are now really ignored while one of X's dialogs is open.
- 2026-12-21 — 0.2.0: `w` works in followers / following lists (at once, with the row's button) and everywhere else `j`/`k` select something, not only on notifications.
- 2026-12-21 — First version: `w` follows the person in the current notification.
