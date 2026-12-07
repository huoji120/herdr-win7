// The desktop: icons down the left (click selects, double-click opens), the
// desktop menu on a right-click (Refresh blinks the icons and puts every window
// back in step), and the desktop's size for maximized windows and the menus
// over the taskbar. When that size changes (the Herdr window was maximized,
// restored or resized) maximized windows are opened again at the new size.
// It also follows a window being resized (resize.js): it lives on while the
// window's own views are replaced at every step of the drag.

import { div } from "gpui-kit";
import { v_flex } from "gpui-base";
import { shared, setShared } from "herdr";
import { FONT, DESK, own, icon, shadowed, perform, openMenu, refitWindows } from "./kit.js";
import { follow } from "./resize.js";
import { FXQ, FXQ_ICON } from "./fxq.js";
import { t } from "./i18n.js";

const ICONS = [
  ["computer", "Computer", "computer", { explorer: null }],
  ["bin", "Recycle Bin", "recycle", null],
  ["ps", "Windows PowerShell", "ps", { run: ["tab.new", {}] }],
  ["cmd", "Command Prompt", "cmd", { run: ["tab.new", { argv: ["cmd.exe"] }] }],
  ["control", "Control Panel", "control", { run: ["app.settings", {}] }],
  ["ddz", "Dou Dizhu", "cards", { game: true }],
  ["fxq", "Aeroplane Chess", FXQ_ICON, { fxq: true }, () => Boolean(shared(FXQ)?.installed)],
];

const MENU = [
  { label: "View", acc: "V", act: { run: ["app.settings", { section: "look" }] } },
  { label: "Refresh", acc: "E", act: { refresh: true } },
  { sep: true },
  { label: "New terminal", acc: "W", act: { run: ["tab.new", {}] } },
  { label: "New workspace", acc: "F", act: { run: ["space.new", {}] } },
  { sep: true },
  { label: "Screen resolution", acc: "C", act: { run: ["app.settings", { section: "look" }] } },
  { label: "Personalize", acc: "R", icon: "control", act: { run: ["app.settings", { section: "look" }] } },
];

export default class Desktop {
  init() {
    this.sel = null;
    this.hot = null;
    this.seen = shared("win7.refresh") ?? null;
    this.blink = false;
  }

  render(cx) {
    const icons = ICONS.filter((x) => !x[4] || x[4]());
    const stamp = shared("win7.refresh") ?? null;
    if (stamp !== this.seen) {
      this.seen = stamp;
      this.blink = true;
      this.sel = null;
      cx.timer.after(160, (cx) => { this.blink = false; cx.notify(); });
    }
    const cells = icons.map(([id, label, pic, act]) => {
      const sel = this.sel === id, hot = this.hot === id;
      return own(v_flex().id(`d-${id}`)).w(78).py(4).px(2).gap(3).items_center().rounded(3).flex_none()
        .border_1().border_color(sel ? "#99d1ffb0" : hot ? "#ffffff50" : "#00000000")
        .bg(sel ? "#66b4ff48" : hot ? "#ffffff1c" : "#00000000")
        .opacity(this.blink ? 0 : 1)
        .tooltip(act ? t(label) : t("Recycle Bin is empty"))
        .on_hover((on, cx) => { this.hot = on ? id : this.hot === id ? null : this.hot; cx.notify(); })
        .on_click((e, cx) => {
          cx.stop_propagation();
          this.sel = id;
          if (e.click_count >= 2 && act) { perform(act); this.sel = null; }
          cx.notify();
        })
        .on_mouse_down("right", (e, cx) => { cx.stop_propagation(); this.sel = id; openMenu([{ label: "Open", acc: "O", bold: true, act, disabled: !act }], e.position, { width: 150 }); cx.notify(); })
        .child(icon(pic, 48))
        .child(div().w_full().text_center().text_size(12).line_height("15px").child(shadowed(t(label))));
    });
    return follow(v_flex().id("desktop")).size_full().pt(6).pl(4).gap(10).font_family(FONT)
      .flex_wrap()
      .on_size_change((size, cx) => {
        const d = shared(DESK);
        if (!d || Math.abs(d.w - size.width) > 0.5 || Math.abs(d.h - size.height) > 0.5) {
          setShared(DESK, { w: size.width, h: size.height });
          // Dragging the window's edge reports many sizes: open the maximized windows again once it settles.
          this.fit?.cancel();
          this.fit = cx.timer.after(250, () => refitWindows());
        }
      })
      .on_click((_e, cx) => { this.sel = null; cx.notify(); })
      .on_mouse_down("right", (e, cx) => { this.sel = null; openMenu(MENU, e.position, { width: 190 }); cx.notify(); })
      .children(cells);
  }
}
