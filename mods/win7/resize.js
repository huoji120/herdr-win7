// Resizing a terminal window. Its frame carries handles (grip) on the edges
// and corners, and dragging one opens the window again at each new size: an
// overlay can't be resized in place (see placeWindow). The drag is followed by
// the desktop, which outlives those re-opens (a window's own views don't).

import { div } from "gpui-kit";
import { shared } from "herdr";
import { DESK, TOPBAR, CAPTION, EDGE, zoom, records, windowSize, windowSpot, originOf, focusWindow, placeWindow } from "./kit.js";

// The smallest a window gets (px at zoom 1), and the least time between two re-opens while dragging (ms).
const MIN_W = 300, MIN_H = 170, STEP = 50;
// The caption buttons hanging from the title bar's right: 27 + 27 + 47.
const CAPS_W = 101;

const CURSOR = {
  n: "cursor_ns_resize", s: "cursor_ns_resize", e: "cursor_ew_resize", w: "cursor_ew_resize",
  nw: "cursor_nwse_resize", se: "cursor_nwse_resize", ne: "cursor_nesw_resize", sw: "cursor_nesw_resize",
};

// The drag in progress: { t, dir, key?, x0, y0, w0, h0 } the window as the press found it,
// { px, py } where the pointer was then and { p } where it is, { last } what was applied.
let G = null;

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

/** The window's geometry (window px) for the pointer where it is now. It stays on the desktop, or where it already reached beyond it. */
function geometry(g) {
  const d = shared(DESK);
  const z = zoom();
  const dx = g.p.x - g.px, dy = g.p.y - g.py;
  const right = g.x0 + g.w0, bottom = g.y0 + g.h0;
  const L = Math.min(0, g.x0), T = Math.min(TOPBAR, g.y0);
  const R = Math.max(d ? d.w : right, right), B = Math.max(d ? TOPBAR + d.h : bottom, bottom);
  let x = g.x0, y = g.y0, w = g.w0, h = g.h0;
  if (g.dir.includes("e")) w = Math.round(clamp(g.w0 + dx, MIN_W * z, R - g.x0));
  if (g.dir.includes("s")) h = Math.round(clamp(g.h0 + dy, MIN_H * z, B - g.y0));
  if (g.dir.includes("w")) { x = Math.round(clamp(g.x0 + dx, L, right - MIN_W * z)); w = right - x; }
  if (g.dir.includes("n")) { y = Math.round(clamp(g.y0 + dy, T, bottom - MIN_H * z)); h = bottom - y; }
  return { x, y, w, h };
}

function stop() {
  G?.timer?.cancel();
  G = null;
}

/** Re-opens the window at the geometry of the pointer now, unless that is what it already has. */
function flush(g) {
  g.timer?.cancel();
  g.timer = null;
  g.at = Date.now();
  const r = geometry(g);
  const l = g.last ?? { x: g.x0, y: g.y0, w: g.w0, h: g.h0 };
  if (r.x === l.x && r.y === l.y && r.w === l.w && r.h === l.h) return;
  g.last = r;
  // The window is gone (closed, minimized or maximized meanwhile): the drag ends.
  if (!placeWindow(g.t, r, g.key)) stop();
}

/** A press on a handle. `box`: where the handle is in the window, to find the window's top left from the pointer. */
function begin(t, dir, e, box) {
  const rec = records()[t];
  const size = windowSize(t, false);
  const z = zoom();
  const o = originOf(e);
  const at = o ? { x: o.x - box.x * z, y: o.y - box.y * z } : windowSpot(t, false);
  if (!rec?.open || rec.max || !size || !at) return;
  stop();
  G = {
    t, dir,
    // Herdr opens a window with a remembered spot there, whatever `at` says: moving the top left takes a key it has none for.
    key: /[nw]/.test(dir) ? `win7:${t}.${Date.now().toString(36)}` : undefined,
    x0: Math.round(at.x), y0: Math.round(at.y), w0: size.w, h0: size.h,
    px: e.position.x, py: e.position.y, p: e.position, last: null, at: 0, timer: null,
  };
  focusWindow(t);
}

/** The pointer moved anywhere in the window (see `follow`). */
export function resizeMove(e, cx) {
  const g = G;
  if (!g) return;
  // The release happened outside the window: end the drag where the last pressed move left it.
  if (e.pressed_button !== "left") { flush(g); stop(); return; }
  g.p = e.position;
  const wait = STEP - (Date.now() - g.at);
  if (wait <= 0) flush(g);
  else if (!g.timer) g.timer = cx.timer.after(wait, () => { g.timer = null; if (G === g) flush(g); });
}

/** The left button was released anywhere in the window (see `follow`). */
export function resizeUp(e) {
  const g = G;
  if (!g) return;
  g.p = e.position;
  flush(g);
  stop();
}

/** Has an element follow a drag. The desktop does: it lives on while a re-open replaces the window's own views. */
export const follow = (el) => el.on_window_mouse_move(resizeMove).on_window_mouse_up("left", resizeUp);

/**
 * A handle on a window's frame. `dir`: the sides it drags (n, s, e, w, or a corner).
 * `box`: where it is, { x, y, w, h } from the window's top left; `root`: the view
 * that holds it, { x, y } the same way. All px at zoom 1.
 */
function grip(t, dir, box, root) {
  const el = div().id(`grip-${dir}`).absolute().left(box.x - root.x).top(box.y - root.y).w(box.w).h(box.h);
  return el[CURSOR[dir]]()
    .on_mouse_down("left", (e, cx) => { cx.stop_propagation(); begin(t, dir, e, box); })
    .on_click((_e, cx) => cx.stop_propagation());
}

/**
 * The handles of one part of a window's frame: "title" (the top edge and its
 * corner, the sides beside the caption buttons), "l", "r" (the sides, their
 * bottom ends the lower corners) or "b" (the bottom, its ends the lower corners).
 * `W`, `H`: the window's size, px at zoom 1. The caption buttons hang flush from
 * the top right, so there is no handle in that corner.
 */
export function grips(t, part, W, H) {
  const g = (dir, x, y, w, h, root) => grip(t, dir, { x, y, w, h }, root);
  const side = 1 + CAPTION;
  const mid = H - 2 - CAPTION - EDGE;
  const low = 8;
  if (part === "title") {
    const root = { x: 1, y: 1 };
    return [
      g("nw", 1, 1, 8, 8, root),
      g("n", 9, 1, W - 10 - CAPS_W, 4, root),
      g("w", 1, 9, EDGE, CAPTION - 8, root),
      g("e", W - 1 - EDGE, 21, EDGE, CAPTION - 20, root),
    ];
  }
  if (part === "l" || part === "r") {
    const x = part === "l" ? 1 : W - 1 - EDGE;
    const root = { x, y: side };
    return [g(part === "l" ? "w" : "e", x, side, EDGE, mid - low, root), g(part === "l" ? "sw" : "se", x, side + mid - low, EDGE, low, root)];
  }
  const y = H - 1 - EDGE;
  const root = { x: 1, y };
  return [g("sw", 1, y, 14, EDGE, root), g("s", 15, y, W - 30, EDGE, root), g("se", W - 15, y, 14, EDGE, root)];
}
