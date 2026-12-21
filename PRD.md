# X Keys — Product Requirements Document

A Chrome extension (Manifest V3) for following people on X with one key, from the
notifications, a followers list or a timeline, without opening their profile. Sibling of LinkedIn Keys; sits next to
X's own shortcuts and **Vimium C**.

- **Repo:** `~/WebStormProjects/x-keys` (git, branch `main`)
- **Last updated:** 2026-12-21 · full history in [§ Changelog](#changelog)
- **Build:** none: plain JS/CSS, no bundler. Icons come from `icons/icon.svg`
  (`for s in 16 48 128; do rsvg-convert -w $s -h $s icons/icon.svg -o icons/$s.png; done`).
- **Test:** no automated suite. Manual check on x.com/notifications and /followers. For a test that
  must not follow anyone, set `data-xk-dry-run` on `<html>` (DevTools:
  `document.documentElement.setAttribute('data-xk-dry-run','')`): the Follow button is
  only marked (`data-xk-would-click`) and a toast says who it would have been.
- **Run:** `chrome://extensions` → Developer mode → **Load unpacked** → this folder.
  After changing code: the reload arrow on the extension's card, then reload X.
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
- Never follow the wrong person, never unfollow by accident.
- No change to Vimium C or X's own keys.

**Non-goals**
- Following in bulk or on a timer. One key press follows at most one person.
- X's private API. It only presses X's own button.

---

## 2. Architecture

| File | Role |
|------|------|
| `manifest.json` | MV3, one content script on `https://x.com/*`, no permissions |
| `content.js` | everything: who is meant, opening the card, pressing Follow, the key |
| `content.css` | the toast |
| `popup.html` | toolbar popup listing the keys |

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

**Why `w`.** `f` is Vimium C's link hints on X (only `? j k l n r` are passed through
there), so it would never arrive. `w` is used by neither X nor Vimium C.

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
| 10 | holding `w` counts once; ignored while a dialog or menu is open | 🟡 |
| 11 | `w` in a followers / following list: the selected person, at once, with the row's own button | 🟡 (dry run on /followers: right button, no delay) |
| 12 | `w` on a post in a timeline: its author | 🟡 (dry run on the home timeline: right author and button) |

---

## 4. Keys

| Key | Where | Action |
|-----|-------|--------|
| `j` / `k` | X's own | next / previous notification |
| `w` | any row X's `j`/`k` can select | follow the person |

---

## 5. Known issues

- **Groups show at most 10 faces.** For "… and 18 others", `w` reaches the 10 shown. ↵
  on "followed you" opens the full followers list.
- **Finding the next person in a group takes about 0.6 s per person already followed**, the
  first time; after that they are skipped at once.
- **English UI assumed** (button labels "Follow @…", "Unfollow @…").
- **X redesigns** can move any anchor in §2.

---

## 6. Backlog

| # | Idea | Status |
|---|------|--------|
| 1 | A self-reload, so a code change doesn't need the arrow in `chrome://extensions` | 💡 |

---

## 7. Verification owed

- Version 0.2.0 as the installed extension (0.1.0 was seen working with real key presses).
- Search results and post pages: same markup, not tried.
- A real follow (so far only dry runs): the toast says "Followed @…", the profile shows it.
- A protected account: what the button says after a follow request.

---

## Changelog

- 2026-12-21 — 0.2.0: `w` works in followers / following lists (at once, with the row's button) and everywhere else `j`/`k` select something, not only on notifications.
- 2026-12-21 — First version: `w` follows the person in the current notification.
