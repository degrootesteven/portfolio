const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const source = fs.readFileSync(path.join(__dirname, "..", "assets", "js", "main.js"), "utf8");

function element(text = "") {
  return {
    textContent: text,
    children: [],
    attributes: {},
    classList: { add() {} },
    appendChild(child) { this.children.push(child); },
    setAttribute(name, value) { this.attributes[name] = value; }
  };
}

function navigation(initialScroll = 0, wordmarks = [], readouts = []) {
  const documentEvents = new Map();
  const windowEvents = new Map();
  const buttonEvents = new Map();
  const buttons = [];
  const scrolls = [];
  const focus = [];
  const motion = { matches: false };
  const window = {
    scrollY: initialScroll,
    matchMedia: () => motion,
    addEventListener: (type, callback) => windowEvents.set(type, callback),
    scrollTo: options => {
      scrolls.push(options);
      window.scrollY = options.top;
      windowEvents.get("scroll")();
    }
  };
  const document = {
    querySelectorAll: selector => {
      if (selector === ".wordmark") return wordmarks;
      if (selector === ".case-stats .num, [data-board-readout]") return readouts;
      return [];
    },
    querySelector: selector => selector === ".site-header .wordmark" ? {
      focus: options => focus.push(options)
    } : null,
    createElement: () => ({
      ...element(),
      addEventListener: (type, callback) => buttonEvents.set(type, callback)
    }),
    body: { appendChild: button => buttons.push(button) },
    addEventListener: (type, callback) => documentEvents.set(type, callback)
  };
  vm.runInNewContext(source, { document, window });
  documentEvents.get("DOMContentLoaded")();
  return {
    button: buttons[0], window, motion, scrolls, focus,
    scroll: position => { window.scrollY = position; windowEvents.get("scroll")(); },
    pageshow: () => windowEvents.get("pageshow")(),
    click: () => buttonEvents.get("click")()
  };
}

test("Static result boards preserve readable text, spaces, and numeric punctuation", () => {
  const readouts = [element("1,566"), element("$4M+"), element("Brand launch")];
  navigation(0, [], readouts);
  for (const [index, expected] of ["1,566", "$4M+", "Brand launch"].entries()) {
    const [label, board] = readouts[index].children;
    assert.equal(label.textContent, expected);
    assert.equal(label.className, "vb-heading-label");
    assert.equal(board.attributes["aria-hidden"], "true");
    assert.equal(board.className, "vb-readout");
    assert.equal(board.children.map(cell => cell.children[0].textContent).join(""),
      expected.toUpperCase().replaceAll(" ", "\u00a0"));
  }
});

test("Shared static rendering keeps the header separate from the animated hero board", () => {
  const wordmark = element("Steven De Groote");
  const readout = element("IRONCLAW");
  navigation(0, [wordmark], [readout]);
  assert.equal(wordmark.attributes["aria-label"], "Steven De Groote");
  assert.equal(wordmark.children[1].className, "wordmark-board");
  assert.equal(readout.children[1].className, "vb-readout");
  assert.equal(wordmark.children[1].children.length, 16);
});
