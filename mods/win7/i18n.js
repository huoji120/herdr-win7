// Languages of the Win7 mod: English (the source text), Spanish and Chinese
// (the strings of the original mod). The choice is the shared key "win7.lang"
// and every string is translated as it is drawn, so switching is instant and
// no copy of the mod caches a translation.
//
// A dictionary maps the English text to its translation; a missing entry
// shows the English text. UI is what the interface says. MSG is what the
// Dou Dizhu server and client send: they run in node, outside herdr, cannot
// read shared state and always speak English, so the UI translates what they
// send with tx() (exact messages, or templates with {placeholders}).

import { shared, setShared } from "herdr";
import { UI as ES_UI, MSG as ES_MSG } from "./i18n.es.js";
import { UI as ZH_UI, MSG as ZH_MSG } from "./i18n.zh.js";

export const LANG = "win7.lang";

// Shown until a language is chosen: Chinese, the language the mod was written in.
const DEFAULT = "zh";

export const LANGS = [
  { id: "en", tag: "EN", name: "English (United States)" },
  { id: "es", tag: "ES", name: "Español" },
  { id: "zh", tag: "CH", name: "中文(简体，中国)" },
];

const DICT = { es: { ...ES_UI, ...ES_MSG }, zh: { ...ZH_UI, ...ZH_MSG } };
const MSGS = { es: ES_MSG, zh: ZH_MSG };
const LIST_SEP = { es: ", ", zh: "、" };
const WEEKDAYS = {
  en: ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"],
  es: ["domingo", "lunes", "martes", "miércoles", "jueves", "viernes", "sábado"],
  zh: ["日", "一", "二", "三", "四", "五", "六"],
};
const MONTHS = {
  en: ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"],
  es: ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"],
};
// The computer players and the default name cross the network in English.
const PEOPLE = ["Computer 1", "Computer 2", "Computer 3", "Player"];
// How the server ends a game: "The Landlord wins (Spring!). A, B went broke".
const END = /^(The (?:Landlord wins|Farmers win))( \(Spring!\))?(?:\. ([\s\S]+) went broke)?$/;

const has = (o, k) => Object.prototype.hasOwnProperty.call(o, k);

/** The language shown: "en", "es" or "zh" (Chinese when nothing is chosen). */
export function lang() {
  const v = shared(LANG);
  return LANGS.some((l) => l.id === v) ? v : DEFAULT;
}

export function langInfo() {
  const id = lang();
  return LANGS.find((l) => l.id === id) ?? LANGS[0];
}

export function setLang(id) {
  if (LANGS.some((l) => l.id === id)) setShared(LANG, id);
}

function fill(text, vars) {
  return vars ? text.replace(/\{(\w+)\}/g, (m, k) => (has(vars, k) ? String(vars[k]) : m)) : text;
}

/** The text in the shown language; {placeholders} take their values from vars. */
export function t(key, vars) {
  const d = DICT[lang()];
  return fill(d && has(d, key) ? d[key] : key, vars);
}

/** A menu entry. Chinese Windows shows the accelerator key after the label: "Refresh(E)". */
export function tmenu(label, acc) {
  return t(label) + (acc && lang() === "zh" ? `(${acc})` : "");
}

/** A seat or player name: the computer players and the default name are translated, people's own names are not. */
export function tn(name) {
  if (typeof name !== "string") return name;
  if (PEOPLE.includes(name)) return t(name);
  const seat = /^Seat (\d+)$/.exec(name);
  return seat ? t("Seat {n}", { n: seat[1] }) : name;
}

// How the values of a message's {placeholders} are translated; `ok` rejects a
// match whose value isn't one of the known words (so a template can't swallow
// a message it wasn't written for).
const PARTS = {
  name: { to: (v) => tn(v) },
  landlord: { to: (v) => tn(v) },
  double: { ok: (v, d) => has(d, v), to: (v) => t(v) },
  combo: { ok: (v, d) => has(d, v), to: (v) => t(v) },
  why: { to: (v) => tx(v) },
};

const TEMPLATES = {};

// The MSG keys with {placeholders}, as anchored patterns, the one with the
// most literal text first so "{name}: {double}. {landlord} to play" wins over "{name} to play".
function templates(l) {
  if (TEMPLATES[l]) return TEMPLATES[l];
  const list = [];
  for (const key of Object.keys(MSGS[l])) {
    const names = [];
    let size = 0;
    const source = key.split(/(\{\w+\})/).map((part) => {
      const m = /^\{(\w+)\}$/.exec(part);
      if (m) {
        names.push(m[1]);
        return "([\\s\\S]+?)";
      }
      size += part.length;
      return part.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    }).join("");
    if (names.length) list.push({ key, names, size, re: new RegExp(`^${source}$`) });
  }
  list.sort((a, b) => b.size - a.size);
  return (TEMPLATES[l] = list);
}

/** An English message from the game's node processes (or a status built from one), translated; anything unknown is kept. */
export function tx(msg) {
  const l = lang();
  if (l === "en" || typeof msg !== "string" || !msg) return msg;
  const d = DICT[l];
  if (has(d, msg)) return d[msg];
  const end = END.exec(msg);
  if (end) {
    const names = end[3] ? end[3].split(", ").map(tn).join(LIST_SEP[l]) : "";
    return t(end[1]) + (end[2] ? t(" (Spring!)") : "") + (end[3] ? t(". {names} went broke", { names }) : "");
  }
  for (const tpl of templates(l)) {
    const m = tpl.re.exec(msg);
    if (!m) continue;
    const vars = {};
    tpl.names.forEach((k, i) => { vars[k] = m[i + 1]; });
    if (tpl.names.some((k) => PARTS[k]?.ok && !PARTS[k].ok(vars[k], d))) continue;
    for (const k of tpl.names) if (PARTS[k]) vars[k] = PARTS[k].to(vars[k]);
    return fill(d[tpl.key], vars);
  }
  return msg;
}

/** "Friday, December 4, 2026", as the language writes it. */
export function longDate(d) {
  const l = lang();
  const [y, m, n, w] = [d.getFullYear(), d.getMonth(), d.getDate(), d.getDay()];
  if (l === "zh") return `${y}年${m + 1}月${n}日 星期${WEEKDAYS.zh[w]}`;
  if (l === "es") return `${WEEKDAYS.es[w]}, ${n} de ${MONTHS.es[m]} de ${y}`;
  return `${WEEKDAYS.en[w]}, ${MONTHS.en[m]} ${n}, ${y}`;
}
