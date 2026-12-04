# tama-pet

A tiny pixel-art pet that lives in your top bar (next to your other tray
icons) and wanders around your desktop. An egg sits on your screen, hatches
after a few minutes, and then needs feeding, bathing, play and pets. You can
pick it up, throw it, tap it, put it to sleep, and send it home back to the
tray.

Built as a GNOME Shell extension in pure GJS - no pip, no npm, no apt
packages. It uses only what Ubuntu 26.04 already has (GNOME 50's own
JavaScript environment).

## Install

    ./install.sh

then log out and back in (Wayland requires a new session to load shell
extensions) and enable it if it did not turn on by itself:

    gnome-extensions enable tama-pet@local

Uninstall: `gnome-extensions disable tama-pet@local` and delete
`~/.local/share/gnome-shell/extensions/tama-pet@local`.
Pet data (needs, name, age) lives in `~/.local/share/tama-pet/state.json`
and survives reboots; delete it to start over.

## Playing

- The egg appears on your desktop right away and hatches by itself after
  5 minutes (crack, crack, crack - pop!).
- Top bar icon = the tray. Click it for the menu:
  - status lines: age, mood, and bars for hunger / cleanliness / fun /
    energy (they decay over real time, even while logged out)
  - Feed, Bath, Play, Pet, Nap
  - Send home / Let out - home hides the pet back to the tray
  - Start over - new egg, new pet
- On the desktop: the pet walks, hops, naps when exhausted, gets sad when
  neglected, and shows hearts / bubbles / Zzz effects.
  - tap it = pet it (hearts)
  - drag & throw it - it tumbles and lands
  - right-click it = open the menu
- If a need gets low you get a desktop notification.

## Tweaking

Everything is at the top of `extension/extension.js`:

| constant | meaning | default |
|---|---|---|
| `SCALE` | on-screen pixels per art pixel | `3` |
| `EGG_SECONDS` | time until the egg hatches | `300` |
| `DECAY_PER_HOUR` | need decay rates | 6 / 4 / 8 / 3.5 |
| `NAMES` | name pool | 12 names |

The sprites themselves are plain text grids in `extension/sprites.js`
(one char per pixel, `.` = transparent) - edit them with any text editor
and log out/in to see your changes.

## Why an extension and not a normal app?

Ubuntu 26.04 runs GNOME on Wayland only (the X11 session is gone).
Wayland deliberately forbids apps from moving their own windows or placing
windows over each other, so a "pet window" could never wander the desktop.
A shell extension draws directly on the desktop stage instead - that is
also why it needs zero external dependencies.

## Troubleshooting

- No icon in the top bar? `gnome-extensions list | grep tama` should show
  it as ENABLED. If not: log out/in, then enable it.
- Debug logs: `journalctl -f -o cat /usr/bin/gnome-shell` (lines prefixed
  `tama-pet:`).
- Targets GNOME 45+ (Ubuntu 26.04 = GNOME 50).
