# X Keys

A Chrome extension that lets you follow, unfollow and expand posts on X with one key
each. Move with X's own `j` / `k`, press `w` to follow. No profile page, no mouse.

![X Keys in action: j moves, w follows, e opens "Show more", q unfollows](video/x-keys-demo.gif)

The people in the demo are made up. Full-size video: [video/x-keys-demo.mp4](video/x-keys-demo.mp4).

## Keys

| Key | Action |
|-----|--------|
| `j` / `k` | next / previous row (X's own keys) |
| `w` | follow the person in the row |
| `q` | unfollow them, and answer X's "Unfollow?" question for you |
| `e` | open "Show more" in the post |
| `a` | sound of the post's video on / off |
| `c` | go to the person's profile |
| `shift`+`c` | open the profile in a new tab |
| `,` | show the person's card (bio, following and follower counts); again to close it |
| `shift`+`a` | in Home › For you: only posts up to 1h / 2h / 5h old, or any age |

The keys work in notifications, followers and following lists, and timelines: anywhere
X's `j` / `k` select a row. You can also point at a face with the mouse and press `w`.
In a group ("… and 14 others liked your post"), each `w` follows the next person shown
whom you don't follow yet; `q` there needs the mouse on a face. Each `,` shows the next
person's card, and `w`, `q` and `c` then mean the person on the card.

Faces get a badge: a green ✓ if you follow the person, a grey + if you don't. Like and
follow notifications don't say, so there the ✓ shows for people X Keys has seen you
follow before (scroll through your Following list once to fill it).

Above Home › For you there are buttons to show only posts up to 1, 2 or 5 hours old.

## Before you install

- **Your X interface must be in English.** X Keys finds X's buttons by their English
  labels ("Follow @…", "Unfollow @…"). To check: on X, Settings and privacy →
  Accessibility, display, and languages → Languages → Display language → English.
- **Chrome on a desktop.** Other Chromium browsers that can load unpacked extensions
  (Edge, Brave, Arc) should work too, but are not tested.
- It is not in the Chrome Web Store. You load it from this folder, which takes a minute.

## Install

1. Get the code, either way:
   - with git: `git clone https://github.com/Schmedu/x-keys.git`
   - or without: on this page, click **Code** → **Download ZIP**, then unzip it.
     You get a folder named `x-keys-main`.
2. Keep that folder where it is. Chrome loads the extension from it each time it starts.
3. In Chrome, open `chrome://extensions` (type it into the address bar).
4. Turn on **Developer mode** (switch at the top right).
5. Click **Load unpacked** and choose the folder from step 1 (the one with
   `manifest.json` in it).
6. Reload any open x.com tab.
7. Optional: pin X Keys in the toolbar (puzzle icon → pin). Its popup lists the keys.

Try it: open your notifications, press `j` to select a row, then `w`.

**Update:** run `git pull` in the folder (or download the ZIP again and replace the
folder's contents), then click the reload arrow on X Keys in `chrome://extensions` and
reload X.

**Remove:** `chrome://extensions` → X Keys → **Remove**.

## What it does and doesn't do

- It presses X's own buttons, one person per key press. No bulk following, no timers.
- It runs only on x.com, asks for no other permissions and sends no requests of its own.
- It remembers whom it has seen you follow, in your browser's storage for x.com, so the
  ✓ shows in like and follow notifications too. Nothing leaves your browser.
- Its keys don't clash with X's own shortcuts or with Vimium C.

## Known limits

- English X interface only (see above).
- A group notification shows at most 10 faces, so `w` reaches those 10.
- X changes its web app often. When it does, a key can stop working until X Keys is
  updated.

Details, how it works and the full list of known issues: [PRD.md](PRD.md).

## License

[MIT](LICENSE)
