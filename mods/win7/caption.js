// The caption bar over the desktop: the glass title bar of the Herdr window
// itself, with minimize, maximize (restore) and close for the whole Win7. The
// layout's window_drag moves the window by it and maximizes it on a double-click.

import { div, image } from "gpui-kit";
import { h_flex } from "gpui-base";
import { run, window as appWindow } from "herdr";
import { A, FONT, frost } from "./kit.js";
import { GLASS, GLASS_DIM, captions, streaks } from "./frame.js";
import { t } from "./i18n.js";

export default class Caption {
  init() {
    this.hot = null;
    this.down = null;
  }

  render(_cx) {
    const w = appWindow();
    const max = Boolean(w?.maximized);
    const front = w?.active !== false;
    const caps = captions(this, {
      id: "main-cap", max, front,
      tips: { min: t("Minimize"), max: t("Maximize"), restore: t("Restore"), close: t("Close") },
      onMin: () => run("window.minimize"),
      onMax: () => run("window.maximize"),
      onClose: () => run("window.close"),
    });
    const label = div().px(6).py(1).rounded(9).bg(front ? "#ffffff42" : "#ffffff22")
      .text_size(12).text_color(front ? "#000000" : "#2e3a46").truncate().child("Herdr 7");
    // Where the system keeps its own buttons (macOS traffic lights) leave them room, as the shipped layouts do.
    const lights = w?.buttons === false;
    return h_flex().id("main-caption").relative().size_full().items_center().pl(lights ? 76 : 8).pr(110).overflow_hidden()
      .font_family(FONT)
      .child(frost({ x: 0, y: 0 }, front ? GLASS : GLASS_DIM))
      .child(streaks())
      .child(div().absolute().top(0).left(0).right(0).h(1).bg("#ffffffa8"))
      .child(div().absolute().bottom(1).left(0).right(0).h(1).bg("#ffffff50"))
      .child(div().absolute().bottom(0).left(0).right(0).h(1).bg("#0a1522b0"))
      .child(h_flex().relative().min_w(0).items_center().gap(5)
        .child(image(`${A}/orb.svg`).w(20).h(20).flex_none())
        .child(label))
      // The system draws its own buttons where `buttons` is false.
      .when(w?.buttons !== false, (el) => el.child(caps));
  }
}
