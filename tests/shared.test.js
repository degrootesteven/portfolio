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
  const frames = new Map();
  const drawing = [];
  let nextFrame = 0;
  let now = 0;
  let motionChange;
  const motion = { matches: false, addEventListener: (type, callback) => { motionChange = callback; } };
  const canvas = {
    ...element(),
    getContext: () => ({
      setTransform() {},
      clearRect() { drawing.push("clear"); },
      fillRect() { drawing.push("fill"); }
    })
  };
  const window = {
    scrollY: initialScroll,
    innerWidth: 1200,
    innerHeight: 800,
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
    createElement: tag => tag === "canvas" ? canvas : ({
      ...element(),
      addEventListener: (type, callback) => buttonEvents.set(type, callback)
    }),
    body: { appendChild: button => buttons.push(button), prepend() {} },
    addEventListener: (type, callback) => documentEvents.set(type, callback)
  };
  vm.runInNewContext(source, {
    document, window, performance: { now: () => now },
    requestAnimationFrame: callback => { const id = ++nextFrame; frames.set(id, callback); return id; },
    cancelAnimationFrame: id => frames.delete(id)
  });
  documentEvents.get("DOMContentLoaded")();
  return {
    button: buttons[0], window, motion, scrolls, focus, canvas, drawing, frames,
    move: event => windowEvents.get("pointermove")(event),
    animate: time => {
      now = time;
      const callbacks = [...frames.values()];
      frames.clear();
      callbacks.forEach(callback => callback(time));
    },
    changeMotion: value => { motion.matches = value; motionChange(); },
    scroll: position => { window.scrollY = position; windowEvents.get("scroll")(); },
    pageshow: () => windowEvents.get("pageshow")(),
    click: () => buttonEvents.get("click")()
  };
}

test("background tiles flip on mouse movement and stop after the animation", () => {
  const app = navigation();
  assert.equal(app.canvas.attributes["aria-hidden"], "true");
  app.move({ pointerType: "mouse", clientX: 120, clientY: 100 });
  assert.equal(app.frames.size, 1);
  app.animate(200);
  assert.ok(app.drawing.includes("fill"));
  app.animate(801);
  assert.equal(app.frames.size, 0);
});

test("background respects touch and changes to reduced motion", () => {
  const app = navigation();
  app.move({ pointerType: "touch", clientX: 10, clientY: 10 });
  assert.equal(app.frames.size, 0);
  app.move({ pointerType: "mouse", clientX: 10, clientY: 10 });
  assert.equal(app.frames.size, 1);
  app.changeMotion(true);
  assert.equal(app.frames.size, 0);
  assert.ok(app.drawing.includes("clear"));
  app.move({ pointerType: "mouse", clientX: 50, clientY: 50 });
  assert.equal(app.frames.size, 0);
  app.changeMotion(false);
  app.move({ pointerType: "pen", clientX: 50, clientY: 50 });
  assert.equal(app.frames.size, 1);
});

test("Back to top appears only after 400 pixels and tracks restored scroll positions", () => {
  const app = navigation();
  assert.equal(app.button.hidden, true);
  app.scroll(400);
  assert.equal(app.button.hidden, true);
  app.scroll(401);
  assert.equal(app.button.hidden, false);
  app.window.scrollY = 0;
  app.pageshow();
  assert.equal(app.button.hidden, true);
  assert.equal(navigation(600).button.hidden, false);
});

test("Back to top scrolls smoothly, restores header focus, and hides at the top", () => {
  const app = navigation(600);
  app.click();
  assert.equal(app.scrolls[0].top, 0);
  assert.equal(app.scrolls[0].behavior, "smooth");
  assert.equal(app.focus[0].preventScroll, true);
  assert.equal(app.button.hidden, true);
});

test("Back to top uses the current reduced-motion preference for instant scrolling", () => {
  const app = navigation(600);
  app.motion.matches = true;
  app.click();
  assert.equal(app.scrolls[0].top, 0);
  assert.equal(app.scrolls[0].behavior, "instant");
  assert.equal(app.button.hidden, true);
});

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
