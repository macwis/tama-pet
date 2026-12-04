// tama-pet — a pocket pet that lives in your top bar and wanders around your desktop.
// Pure GJS + GNOME Shell, no external dependencies. Made for Ubuntu 26.04 (GNOME 50, Wayland).
//
// How it works: GNOME Shell (and therefore this extension) is the only thing on Wayland
// that is allowed to place actors freely on the screen, so the pet is drawn here as a
// pixel-art texture on the shell's stage. The panel button next to your other tray icons
// is its "home" — needs, menu and notifications live there.

import Clutter from 'gi://Clutter';
import St from 'gi://St';
import GLib from 'gi://GLib';
import Gio from 'gi://Gio';
import * as Main from 'resource:///org/gnome/shell/ui/main.js';
import * as PanelMenu from 'resource:///org/gnome/shell/ui/panelMenu.js';
import * as PopupMenu from 'resource:///org/gnome/shell/ui/popupMenu.js';
import * as MessageTray from 'resource:///org/gnome/shell/ui/messageTray.js';
import { SPRITES, PALETTE } from './sprites.js';

const SCALE = 3;                  // on-screen pixels per art pixel
const SPR = 16 * SCALE;           // creature sprite size in px
const TICK_MS = 50;               // physics tick
const ANIM_MS = 160;              // sprite frame interval
const SLOW_MS = 1000;             // needs / menu refresh
const SAVE_EVERY = 15;            // seconds between autosaves
const EGG_SECONDS = 5 * 60;       // how long the egg takes before hatching (first run)
const GRAVITY = 1300;             // px/s^2
const DECAY_PER_HOUR = { hunger: 6.0, clean: 4.0, fun: 8.0, energy: 3.5 };
const NAMES = ['Pip', 'Momo', 'Yuki', 'Bloop', 'Nori', 'Taco', 'Mochi', 'Pixel', 'Gum', 'Bobo', 'Pesto', 'Dumpling'];

log('tama-pet: module loaded');

// GNOME 50 removed Clutter.Image / St.DrawingArea, so sprites are built as
// plain St.Widget rectangles: each horizontal run of same-coloured pixels
// becomes one absolutely-positioned segment. Deterministic, crisp, and uses
// only stable public API.
function makeSpriteActor(rows, scale) {
    const h = rows.length;
    const w = rows[0].length;
    const box = new St.Widget();
    box.set_size(w * scale, h * scale);
    for (let y = 0; y < h; y++) {
        const row = rows[y];
        let x = 0;
        while (x < w) {
            const ch = row[x];
            let len = 1;
            while (x + len < w && row[x + len] === ch)
                len++;
            if (ch !== '.' && ch !== ' ' && PALETTE[ch]) {
                const c = PALETTE[ch];
                const seg = new St.Widget();
                seg.set_position(x * scale, y * scale);
                seg.set_size(len * scale, scale);
                seg.set_style('background-color: rgb(' + c[0] + ',' + c[1] + ',' + c[2] + ');');
                box.add_child(seg);
            }
            x += len;
        }
    }
    return box;
}

// Swap the visible frame inside a holder actor (pre-built frames are reused).
function _setContent(holder, frame) {
    if (holder._curFrame === frame)
        return;
    holder.remove_all_children();
    holder.add_child(frame);
    holder._curFrame = frame;
}

function bar(v) {
    const f = Math.max(0, Math.min(5, Math.round(v / 20)));
    return '●'.repeat(f) + '○'.repeat(5 - f);
}

function fmtAge(seconds) {
    const m = Math.floor(seconds / 60);
    if (m < 60)
        return m + 'm';
    const h = Math.floor(m / 60);
    if (h < 48)
        return h + 'h';
    return Math.floor(h / 24) + 'd';
}

function clamp(v, lo, hi) {
    return Math.max(lo, Math.min(hi, v));
}

export default class TamaPet {

    enable() {
        log('tama-pet: enable() called');
        if (this._enabled)
            return;
        this._enabled = true;

        this._now = () => Math.floor(Date.now() / 1000);

        this._dir = GLib.get_user_data_dir() + '/tama-pet';
        try {
            Gio.File.new_for_path(this._dir).make_directory_sync(null);
        } catch (e) { /* already there */ }
        this._stateFile = this._dir + '/state.json';

        this._state = this._loadState();
        this._applyOfflineDecay();

        // ---- pixel-art frames ----
        this._frames = {};
        this._pixelArt = true;
        try {
            for (const name of Object.keys(SPRITES))
                this._frames[name] = makeSpriteActor(SPRITES[name], SCALE);
            this._frames.faceEgg = makeSpriteActor(SPRITES.egg1, 1);
            this._frames.faceIdle = makeSpriteActor(SPRITES.idle1, 1);
            this._frames.faceSad = makeSpriteActor(SPRITES.sad1, 1);
            this._frames.faceSleep = makeSpriteActor(SPRITES.sleep1, 1);
            this._frames.faceHappy = makeSpriteActor(SPRITES.happy1, 1);
        } catch (e) {
            this._pixelArt = false;
            log('tama-pet: sprite frames unavailable, falling back to emoji: ' + e);
        }

        // ---- panel button (the "home" / tray icon) ----
        let btn;
        try {
            btn = new PanelMenu.Button(0.0, 'Tama Pet', false);
        } catch (e) {
            btn = new PanelMenu.Button('Tama Pet', false);
        }
        this._btn = btn;
        if (this._pixelArt) {
            this._icon = new St.Widget();
            this._icon.set_size(16, 16);
            _setContent(this._icon, this._frames.faceIdle);
            // center the icon: ButtonBox gives children the full panel height,
            // so a fixed-size child would otherwise stick to the top
            this._iconBox = new St.Bin();
            this._iconBox.set_x_align(Clutter.ActorAlign.CENTER);
            this._iconBox.set_y_align(Clutter.ActorAlign.CENTER);
            this._iconBox.add_child(this._icon);
            btn.add_child(this._iconBox);
        } else {
            this._iconLabel = new St.Label({ text: '🥚' });
            btn.add_child(this._iconLabel);
        }
        Main.panel.addToStatusArea('tama-pet', btn);

        // ---- menu ----
        const menu = btn.menu;
        this._mi = {};
        const add = (label, fn) => {
            const item = new PopupMenu.PopupMenuItem(label);
            if (fn)
                item.connect('activate', fn);
            menu.addMenuItem(item);
            return item;
        };
        this._mi.info = add('', null);
        this._mi.hunger = add('', null);
        this._mi.clean = add('', null);
        this._mi.fun = add('', null);
        this._mi.energy = add('', null);
        menu.addMenuItem(new PopupMenu.PopupSeparatorMenuItem());
        this._mi.feed = add('🍎  Feed', () => this._feed());
        this._mi.bath = add('🛁  Bath', () => this._bathe());
        this._mi.play = add('🎾  Play', () => this._play());
        this._mi.pet = add('🤗  Pet', () => this._pet());
        this._mi.nap = add('💤  Nap', () => this._nap());
        menu.addMenuItem(new PopupMenu.PopupSeparatorMenuItem());
        this._mi.home = add('', () => this._toggleHome());
        this._mi.hide = add('', () => this._toggleHide());
        menu.addMenuItem(new PopupMenu.PopupSeparatorMenuItem());
        this._mi.reset = add('🥚  Start over', () => this._reset());

        // ---- the pet on the stage ----
        this._mon = Main.layoutManager.primaryMonitor;
        this._left = this._mon.x + 2;
        this._right = this._mon.x + this._mon.width - SPR - 2;
        this._floor = this._mon.y + this._mon.height - SPR - 2;
        this._top = this._mon.y + 44;

        this._petActor = new St.Widget();
        this._petActor.set_reactive(true);
        global.stage.add_child(this._petActor);
        global.stage.set_child_above_sibling(this._petActor, null);
        if (this._pixelArt) {
            this._petActor.set_width(SPR);
            this._petActor.set_height(SPR);
        } else {
            this._petLabel = new St.Label({ text: '🥚' });
            this._petActor.add_child(this._petLabel);
        }
        this._petActor.connect('button-press-event', (a, ev) => this._onPress(ev));
        this._petActor.connect('button-release-event', (a, ev) => this._onRelease(ev));
        this._petActor.connect('motion-event', (a, ev) => this._onMotion(ev));

        // ---- effect sprite pool ----
        this._fxPool = [];
        for (let i = 0; i < 14; i++) {
            const w = new St.Widget();
            global.stage.add_child(w);
            w.hide();
            this._fxPool.push({ actor: w, busy: false, x: 0, y: 0, vy: 0, ttl: 0 });
        }

        // ---- runtime state ----
        this._pet = { x: 0, y: 0, vx: 0, vy: 0, mode: 'idle', aiTimer: 1.0, target: 0 };
        this._action = null;
        this._peek = false;
        this._sleeping = false;
        this._napUntil = 0;
        this._frame = 0;
        this._blinkT = 2 + Math.random() * 3;
        this._wobbleT = 3 + Math.random() * 3;
        this._wobble = 0;
        this._drag = null;
        this._lastWarn = {};
        this._saveT = 0;
        this._zzzT = 0;
        this._hatching = false;
        this._hatchStep = 0;
        this._hatchT = 0;
        this._petCooldown = 0;

        this._placeEgg();

        // guarded timers: one bad frame must never take the whole pet down
        this._tickErrs = {};
        const guarded = fn => {
            try {
                fn.call(this);
            } catch (e) {
                const key = String(e && e.message);
                const n = this._tickErrs[key] = (this._tickErrs[key] || 0) + 1;
                if (n <= 3)
                    logError(e, 'tama-pet');
            }
        };
        this._timers = [
            GLib.timeout_add(GLib.PRIORITY_DEFAULT, TICK_MS, () => { guarded(this._tickPhysics); return true; }),
            GLib.timeout_add(GLib.PRIORITY_DEFAULT, ANIM_MS, () => { guarded(this._tickAnim); return true; }),
            GLib.timeout_add(GLib.PRIORITY_DEFAULT, SLOW_MS, () => { guarded(this._tickSlow); return true; }),
        ];

        this._updateMenu();
        this._updateIcon();
        if (this._state.stage === 'hatched') {
            if (this._state.out)
                this._letOut();
            else
                this._goHome();
        }
        if (this._state.stage === 'egg' && this._now() >= this._state.eggReadyAt)
            this._startHatch();
        this._applyHide();
        log('tama-pet: enable() done, tray icon + egg placed');
    }

    disable() {
        if (!this._enabled)
            return;
        this._enabled = false;
        for (const id of this._timers || [])
            GLib.source_remove(id);
        this._saveState();
        try { this._btn.destroy(); } catch (e) { /* gone */ }
        try { global.stage.remove_child(this._petActor); } catch (e) { /* gone */ }
        for (const fx of this._fxPool)
            try { global.stage.remove_child(fx.actor); } catch (e) { /* gone */ }
    }

    // ---------------------------------------------------------------- state

    _initState() {
        return {
            stage: 'egg',
            name: NAMES[Math.floor(Math.random() * NAMES.length)],
            hunger: 85, clean: 85, fun: 85, energy: 85,
            eggReadyAt: Math.floor(Date.now() / 1000) + EGG_SECONDS,
            bornAt: 0,
            out: false,
            hide: false,
            lastSeen: Math.floor(Date.now() / 1000),
        };
    }

    _loadState() {
        try {
            const [ok, bytes] = GLib.file_get_contents(this._stateFile);
            if (ok) {
                let str = '';
                for (let i = 0; i < bytes.length; i++)
                    str += String.fromCharCode(bytes[i]);
                const s = JSON.parse(str);
                if (s && s.stage)
                    return Object.assign(this._initState(), s);
            }
        } catch (e) { /* fresh start */ }
        return this._initState();
    }

    _saveState() {
        this._state.lastSeen = this._now();
        const str = JSON.stringify(this._state);
        try {
            const bytes = new Uint8Array(str.length);
            for (let i = 0; i < str.length; i++)
                bytes[i] = str.charCodeAt(i);
            Gio.File.new_for_path(this._stateFile).replace_contents(bytes, null, false, 0, null);
        } catch (e) {
            try {
                GLib.file_set_contents(this._stateFile, str);
            } catch (e2) { /* try next time */ }
        }
    }

    _applyOfflineDecay() {
        let dt = (this._now() - (this._state.lastSeen || this._now())) / 3600;
        dt = clamp(dt, 0, 24);
        if (dt > 0 && this._state.stage === 'hatched') {
            for (const k of Object.keys(DECAY_PER_HOUR))
                this._state[k] = Math.max(0, this._state[k] - DECAY_PER_HOUR[k] * dt);
        }
    }

    _mood() {
        const s = this._state;
        return (s.hunger + s.clean + s.fun + s.energy) / 4;
    }

    // ---------------------------------------------------------------- ticks

    _tickSlow() {
        const s = this._state;
        if (s.stage === 'hatched') {
            for (const k of Object.keys(DECAY_PER_HOUR))
                s[k] = Math.max(0, s[k] - DECAY_PER_HOUR[k] / 3600);

            // auto-nap when exhausted
            if (!this._sleeping && s.energy < 12)
                this._setSleeping(true);
            if (this._sleeping) {
                s.energy = Math.min(100, s.energy + 40 / 60);
                const target = this._napUntil ? 85 : 70;
                if (s.energy >= target || (this._napUntil === 0 && s.energy >= 70))
                    this._setSleeping(false);
            }

            // gentle warnings
            const checks = [
                ['hunger', 'is hungry! 🍎', s.hunger < 25],
                ['clean', 'needs a bath! 🛁', s.clean < 25],
                ['fun', 'is bored… 🎾', s.fun < 25],
                ['energy', 'is exhausted… 💤', s.energy < 12],
            ];
            for (const [key, msg, cond] of checks) {
                if (cond && this._now() - (this._lastWarn[key] || 0) > 20 * 60) {
                    this._lastWarn[key] = this._now();
                    this._notify(s.name, msg);
                }
            }
        }
        if (s.stage === 'egg' && this._now() >= s.eggReadyAt && !this._hatching)
            this._startHatch();

        this._saveT += 1;
        if (this._saveT >= SAVE_EVERY) {
            this._saveT = 0;
            this._saveState();
        }
        this._updateMenu();
        this._updateIcon();
    }

    _tickAnim() {
        this._frame++;
        const s = this._state;

        // effects float & fade
        for (const fx of this._fxPool) {
            if (!fx.busy)
                continue;
            fx.ttl -= ANIM_MS / 1000;
            fx.y += fx.vy * (ANIM_MS / 1000);
            if (fx.ttl <= 0) {
                fx.busy = false;
                fx.actor.hide();
                continue;
            }
            fx.actor.set_position(fx.x, fx.y);
            fx.actor.set_opacity(fx.ttl < 0.5 ? Math.floor(fx.ttl / 0.5 * 255) : 255);
        }

        // egg: wobble now and then, crack when hatching
        if (s.stage === 'egg') {
            this._wobbleT -= ANIM_MS / 1000;
            if (this._wobbleT <= 0) {
                this._wobbleT = 3 + Math.random() * 4;
                this._wobble = 6;
            }
            if (this._wobble > 0) {
                this._wobble--;
                this._petActor.set_position(this._pet.x + (this._frame % 2 ? 2 : -2), this._pet.y);
            }
        }
        if (this._hatching) {
            this._hatchT -= ANIM_MS / 1000;
            if (this._hatchT <= 0) {
                this._hatchT = 0.55;
                this._hatchStep++;
                this._petActor.set_position(this._pet.x + (this._frame % 2 ? 2 : -2), this._pet.y);
                if (this._hatchStep >= 4) {
                    this._hatching = false;
                    s.stage = 'hatched';
                    s.bornAt = this._now();
                    this._saveState();
                    for (let i = 0; i < 5; i++)
                        this._spawn('sparkle', this._pet.x + 8 + Math.random() * 30, this._pet.y - 6 - Math.random() * 20);
                    this._notify(s.name, 'hatched! Say hi to your new friend 🐣');
                    // little showcase hop, then back to the tray if it was home
                    this._peekOut();
                    this._startAction('play', 1.6);
                }
            }
        }

        // blinking
        this._blinkT -= ANIM_MS / 1000;
        const blinking = this._blinkT < 0.16;
        if (this._blinkT <= 0)
            this._blinkT = 2.5 + Math.random() * 3.5;

        // pick a frame
        let name;
        if (s.stage === 'egg') {
            // eggs show egg art only — creature frames must never leak in here
            if (this._hatching) {
                const cracks = ['egg1', 'egg2', 'egg3', 'egg4'];
                name = cracks[Math.min(this._hatchStep, cracks.length - 1)];
            } else {
                name = 'egg1';
            }
        } else if (this._action) {
            const a = this._action.name;
            if (a === 'eat')
                name = this._frame % 2 ? 'eat1' : 'idle1';
            else if (a === 'bath') {
                name = 'blink1';
                this._zzzT -= ANIM_MS / 1000;
                if (this._zzzT <= 0) {
                    this._zzzT = 0.35;
                    this._spawn('bubble', this._pet.x + 4 + Math.random() * 36, this._pet.y - 4);
                }
            } else if (a === 'play' || a === 'pet')
                name = 'happy1';
        } else if (this._sleeping) {
            name = 'sleep1';
            this._zzzT -= ANIM_MS / 1000;
            if (this._zzzT <= 0) {
                this._zzzT = 0.9;
                this._spawn('zzz', this._pet.x + SPR - 6, this._pet.y - 8);
            }
        } else if (this._drag)
            name = 'idle2';
        else if (this._mood() < 35)
            name = 'sad1';
        else if (blinking)
            name = 'blink1';
        else
            name = this._frame % 2 ? 'idle2' : 'idle1';

        this._setSprite(name);

        // end of actions
        if (this._action && Date.now() >= this._action.until) {
            this._action = null;
            if (this._peek) {
                this._peek = false;
                if (!s.out)
                    this._goHome();
            }
        }
    }

    _tickPhysics() {
        const p = this._pet;
        const s = this._state;
        if (s.stage === 'egg' || this._hatching || this._sleeping || this._drag || p.mode === 'hidden')
            return;
        const dt = TICK_MS / 1000;

        // playful bouncing during a play session
        if (this._action && this._action.name === 'play' && p.y >= this._floor - 1 && p.vy >= 0) {
            p.vy = -(300 + Math.random() * 120);
            p.mode = 'air';
        }

        if (p.mode === 'walk') {
            p.x += p.vx * dt;
            if ((p.vx > 0 && p.x >= p.target) || (p.vx < 0 && p.x <= p.target) || p.x <= this._left || p.x >= this._right) {
                p.mode = 'idle';
                p.vx = 0;
                p.aiTimer = 0.6 + Math.random() * 2.2;
            }
        } else if (p.mode === 'air') {
            p.vy += GRAVITY * dt;
            p.x += p.vx * dt;
            p.y += p.vy * dt;
            if (p.x <= this._left) { p.x = this._left; p.vx = Math.abs(p.vx) * 0.5; }
            if (p.x >= this._right) { p.x = this._right; p.vx = -Math.abs(p.vx) * 0.5; }
            if (p.y <= this._top) { p.y = this._top; p.vy = Math.abs(p.vy) * 0.4; }
            if (p.y >= this._floor) {
                p.y = this._floor;
                p.vy = 0;
                p.vx = 0;
                p.mode = 'idle';
                p.aiTimer = 0.4 + Math.random() * 1.6;
            }
        } else if (p.mode === 'idle') {
            p.aiTimer -= dt;
            if (p.aiTimer <= 0)
                this._decide();
        }

        p.x = clamp(p.x, this._left, this._right);
        p.y = clamp(p.y, this._top, this._floor);
        this._applyPos(0, 0);

        // safety: if a release event got lost while dragging, drop anyway
        if (this._drag && Date.now() - this._drag.t0 > 4000)
            this._endDrag(0, 0);
    }

    _decide() {
        const p = this._pet;
        const r = Math.random();
        if (r < 0.5) {
            const dir = Math.random() < 0.5 ? -1 : 1;
            p.target = clamp(p.x + dir * (80 + Math.random() * 240), this._left, this._right);
            p.vx = dir * (40 + Math.random() * 45);
            p.mode = 'walk';
            p.aiTimer = 8;
        } else if (r < 0.68) {
            p.vy = -(330 + Math.random() * 140);
            p.vx = (Math.random() - 0.5) * 130;
            p.mode = 'air';
        } else if (r < 0.86) {
            p.aiTimer = 1.5 + Math.random() * 3;
        } else {
            p.vy = -230;
            p.mode = 'air';
        }
    }

    // ---------------------------------------------------------------- home / out

    _placeEgg() {
        this._pet.x = (this._left + this._right) / 2;
        this._pet.y = this._floor;
        this._pet.mode = 'idle';
        this._state.hide = false;
        this._setSprite('egg1');
        this._petActor.show();
        this._applyPos(0, 0);
    }

    _letOut() {
        this._state.out = true;
        this._peek = false;
        this._pet.x = (this._left + this._right) / 2;
        this._pet.y = this._top + 10;
        this._pet.vx = 0;
        this._pet.vy = 0;
        this._pet.mode = 'air';
        this._petActor.show();
        this._applyPos(0, 0);
        this._saveState();
    }

    _goHome() {
        for (let i = 0; i < 4; i++)
            this._spawn('sparkle', this._pet.x + Math.random() * SPR, this._pet.y + Math.random() * SPR);
        this._pet.mode = 'hidden';
        this._petActor.hide();
        this._state.out = false;
        this._saveState();
    }

    _toggleHome() {
        if (this._state.stage !== 'hatched' || this._hatching)
            return;
        if (this._state.out) {
            this._goHome();
        } else {
            this._state.hide = false;
            this._letOut();
        }
        this._updateMenu();
    }

    _toggleHide() {
        this._state.hide = !this._state.hide;
        this._applyHide();
        this._saveState();
        this._updateMenu();
    }

    _applyHide() {
        if (this._state.hide) {
            this._pet.mode = 'hidden';
            this._petActor.hide();
        } else if (this._state.stage === 'hatched' && this._state.out) {
            this._pet.mode = 'idle';
            this._petActor.show();
        }
    }

    // pop out for a care action while living in the tray
    _peekOut() {
        if (this._state.out)
            return;
        this._peek = true;
        this._state.hide = false;
        this._pet.x = (this._left + this._right) / 2;
        this._pet.y = this._floor;
        this._pet.mode = 'idle';
        this._petActor.show();
        this._applyPos(0, 0);
    }

    // ---------------------------------------------------------------- care

    _feed() {
        if (this._state.stage !== 'hatched' || this._action)
            return;
        if (this._sleeping)
            this._setSleeping(false);
        this._peekOut();
        this._state.hunger = Math.min(100, this._state.hunger + 55);
        this._startAction('eat', 2.4);
        this._spawn('apple', this._pet.x + SPR - 8, this._pet.y + 26);
        this._saveState();
    }

    _bathe() {
        if (this._state.stage !== 'hatched' || this._action)
            return;
        this._peekOut();
        this._state.clean = 100;
        this._startAction('bath', 2.6);
        this._saveState();
    }

    _play() {
        if (this._state.stage !== 'hatched' || this._action)
            return;
        if (this._sleeping)
            this._setSleeping(false);
        this._peekOut();
        this._state.fun = Math.min(100, this._state.fun + 35);
        this._startAction('play', 3.0);
        this._saveState();
    }

    _pet() {
        if (this._state.stage !== 'hatched' || this._action)
            return;
        if (this._now() < this._petCooldown)
            return;
        this._petCooldown = this._now() + 3;
        this._peekOut();
        this._state.fun = Math.min(100, this._state.fun + 8);
        this._startAction('pet', 1.4);
        for (let i = 0; i < 3; i++)
            this._spawn('heart', this._pet.x + 6 + i * 12, this._pet.y - 4 - i * 6);
        this._saveState();
    }

    _nap() {
        if (this._state.stage !== 'hatched')
            return;
        if (this._sleeping) {
            this._napUntil = 0;
            this._setSleeping(false);
        } else {
            this._napUntil = Date.now();
            this._setSleeping(true);
        }
    }

    _setSleeping(on) {
        this._sleeping = on;
        this._zzzT = 0;
        this._updateMenu();
    }

    _startAction(name, seconds) {
        this._action = { name, until: Date.now() + seconds * 1000 };
    }

    _reset() {
        this._state = this._initState();
        this._saveState();
        this._sleeping = false;
        this._action = null;
        this._hatching = false;
        this._placeEgg();
        this._updateMenu();
        this._updateIcon();
        this._notify('tama-pet', 'A new egg appears… take good care of it!');
    }

    // ---------------------------------------------------------------- input

    _pointer(ev) {
        try {
            const c = ev.get_coords();
            if (c && c.length >= 2)
                return [c[0], c[1]];
        } catch (e) { /* fall through */ }
        try {
            const p = global.get_pointer();
            return [p[0], p[1]];
        } catch (e) { /* fall through */ }
        return null;
    }

    _onPress(ev) {
        if (this._state.stage !== 'hatched')
            return 0;
        let b = 1;
        try { b = ev.get_button(); } catch (e) { /* assume left */ }
        if (b === 3) {
            this._btn.menu.open();
            return true;
        }
        if (b !== 1)
            return 0;
        this._drag = { t0: Date.now(), moved: 0, last: this._pointer(ev) || [0, 0], samples: [] };
        return true;
    }

    _onMotion(ev) {
        if (!this._drag)
            return false;
        const p = this._pointer(ev);
        if (!p)
            return false;
        const d = this._drag;
        d.moved += Math.abs(p[0] - d.last[0]) + Math.abs(p[1] - d.last[1]);
        d.samples.push([Date.now(), p[0], p[1]]);
        if (d.samples.length > 6)
            d.samples.shift();
        d.last = p;
        this._pet.x = clamp(p[0] - SPR / 2, this._left, this._right);
        this._pet.y = clamp(p[1] - SPR / 2, this._top, this._floor);
        this._applyPos(0, 0);
        return true;
    }

    _onRelease(ev) {
        if (!this._drag)
            return 0;
        this._endDrag(ev);
        return true;
    }

    _endDrag(ev) {
        const d = this._drag;
        this._drag = null;
        const secs = (Date.now() - d.t0) / 1000;
        if (d.moved < 8 && secs < 0.45) {
            this._pet(); // a tap counts as petting
            return;
        }
        let vx = 0;
        let vy = 0;
        if (d.samples.length >= 2) {
            const a = d.samples[0];
            const b = d.samples[d.samples.length - 1];
            const s = Math.max(0.03, (b[0] - a[0]) / 1000);
            vx = clamp((b[1] - a[1]) / s, -750, 750);
            vy = clamp((b[2] - a[2]) / s, -750, 750);
        }
        this._pet.vx = vx;
        this._pet.vy = vy;
        this._pet.mode = 'air';
    }

    // ---------------------------------------------------------------- visuals

    _applyPos(dx, dy) {
        this._pet.x += dx;
        this._pet.y += dy;
        this._petActor.set_position(this._pet.x, this._pet.y);
    }

    _setSprite(name) {
        if (this._pixelArt) {
            _setContent(this._petActor, this._frames[name]);
        } else {
            const map = {
                egg1: '🥚', egg2: '🥚', egg3: '🥚', egg4: '🪨',
                sleep1: '😴', sad1: '😢', happy1: '😄', eat1: '😋',
                idle1: '🐣', idle2: '🐤', blink1: '🐤',
            };
            this._petLabel.set_text(map[name] || '🐤');
        }
    }

    _spawn(kind, x, y) {
        if (!this._pixelArt)
            return;
        const fx = this._fxPool.find(f => !f.busy);
        if (!fx)
            return;
        fx.busy = true;
        _setContent(fx.actor, this._frames[kind]);
        fx.actor.set_width(SPRITES[kind][0].length * SCALE);
        fx.actor.set_height(SPRITES[kind].length * SCALE);
        fx.x = x;
        fx.y = y;
        fx.vy = -36;
        fx.ttl = 1.5;
        fx.actor.set_position(x, y);
        fx.actor.set_opacity(255);
        fx.actor.show();
        global.stage.set_child_above_sibling(fx.actor, null);
    }

    _updateIcon() {
        const s = this._state;
        if (!this._pixelArt) {
            this._iconLabel.set_text(s.stage === 'egg' ? '🥚' : this._sleeping ? '😴' : this._mood() < 35 ? '😢' : '🐤');
            return;
        }
        let face = this._frames.faceIdle;
        if (s.stage === 'egg')
            face = this._frames.faceEgg;
        else if (this._sleeping)
            face = this._frames.faceSleep;
        else if (this._mood() < 35)
            face = this._frames.faceSad;
        _setContent(this._icon, face);
    }

    _updateMenu() {
        const s = this._state;
        const hatched = s.stage === 'hatched';
        const mood = this._mood();
        const word = !hatched
            ? (this._now() >= s.eggReadyAt ? 'ready to hatch!' : 'still an egg…')
            : this._sleeping ? 'napping 💤'
            : mood >= 70 ? 'happy'
            : mood >= 45 ? 'okay'
            : mood >= 25 ? 'grumpy'
            : 'miserable';
        const info = hatched
            ? s.name + ' · age ' + fmtAge(this._now() - s.bornAt) + ' · ' + word
            : this._hatching
                ? 'Something is moving inside!'
                : 'Egg · hatching in ' + fmtAge(Math.max(0, s.eggReadyAt - this._now()));
        this._mi.info.label.set_text(info);
        this._mi.hunger.label.set_text(hatched ? 'Hunger  ' + bar(s.hunger) : 'Hunger  —');
        this._mi.clean.label.set_text(hatched ? 'Clean   ' + bar(s.clean) : 'Clean   —');
        this._mi.fun.label.set_text(hatched ? 'Fun     ' + bar(s.fun) : 'Fun     —');
        this._mi.energy.label.set_text(hatched ? 'Energy  ' + bar(s.energy) : 'Energy  —');
        this._mi.home.label.set_text(hatched ? (s.out ? '🏠  Send home' : '🌿  Let out') : '—');
        this._mi.hide.label.set_text(s.hide ? '👀  Show pet' : '🙈  Hide pet');
        this._mi.nap.label.set_text(this._sleeping ? '⏰  Wake up' : '💤  Nap');
        for (const k of ['feed', 'bath', 'play', 'pet', 'nap', 'home']) {
            const it = this._mi[k];
            try {
                it.setSensitive(hatched);
            } catch (e) {
                try { it.sensitive = hatched; } catch (e2) { /* ignore */ }
            }
        }
    }

    _notify(title, body) {
        try {
            const source = new MessageTray.Source('Tama Pet', 'application-x-executable');
            Main.messageTray.add(source);
            const n = new MessageTray.Notification(source, title, body);
            source.notify(n);
        } catch (e) { /* notifications are a bonus */ }
    }

    _startHatch() {
        if (this._hatching || this._state.stage !== 'egg')
            return;
        this._hatching = true;
        this._hatchStep = 0;
        this._hatchT = 0.55;
        this._placeEgg();
    }
}
