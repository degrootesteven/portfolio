const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const source = fs.readFileSync(path.join(__dirname, "..", "assets", "js", "home.js"), "utf8");

function homepage({ chance = 0, reducedMotion = false } = {}) {
  let now = 0;
  let nextId = 0;
  let startedAt = null;
  const timers = new Map();
  const events = new Map();

  function element() {
    const classes = new Set();
    const attributes = new Map();
    const properties = new Map();
    let text = "";
    return {
      children: [],
      offsetHeight: 0,
      style: {
        setProperty: (key, value) => properties.set(key, value),
        removeProperty: key => properties.delete(key),
        getPropertyValue: key => properties.get(key) || ""
      },
      classList: {
        add: name => { classes.add(name); if (name === "is-pong") startedAt = now; },
        remove: name => classes.delete(name),
        contains: name => classes.has(name),
        toggle: (name, force) => {
          if (force) classes.add(name);
          else classes.delete(name);
        }
      },
      get textContent() { return this.children.length ? this.children.map(c => c.textContent).join("") : text; },
      set textContent(value) { text = value; this.children = []; },
      appendChild(child) { this.children.push(child); },
      setAttribute: (key, value) => attributes.set(key, value),
      getAttribute: key => attributes.get(key) || null,
      querySelector: () => null,
      querySelectorAll: () => [],
      addEventListener() {},
      removeEventListener() {}
    };
  }

  const board = element();
  const name = element();
  const titles = [element(), element(), element()];
  const label = "Steven De Groote, Director of Marketing & Creative Lead";
  name.setAttribute("data-text", "Steven De Groote");
  board.setAttribute("aria-label", label);
  board.setAttribute("data-rotate", JSON.stringify([
    ["Director of", "Marketing &", "Creative Lead"],
    ["", "Web Developer", ""]
  ]));
  board.querySelector = selector => selector === ".vb-row-name" ? name : null;
  board.querySelectorAll = selector => selector === ".vb-row-title" ? titles : [];

  function schedule(callback, delay, interval = false) {
    const id = ++nextId;
    timers.set(id, { callback, time: now + delay, delay, interval });
    return id;
  }

  function advance(duration) {
    const until = now + duration;
    while (true) {
      const next = [...timers].filter(([, timer]) => timer.time <= until)
        .sort((a, b) => a[1].time - b[1].time || a[0] - b[0])[0];
      if (!next) break;
      const [id, timer] = next;
      now = timer.time;
      if (timer.interval) timer.time += timer.delay;
      else timers.delete(id);
      timer.callback();
    }
    now = until;
  }

  const document = {
    readyState: "complete",
    documentElement: { classList: { add() {} }, scrollHeight: 900 },
    body: element(),
    createElement: element,
    querySelector: selector => selector === ".vestaboard" ? board : null,
    querySelectorAll: () => [],
    getElementById: () => null,
    addEventListener() {}
  };
  const window = {
    innerHeight: 900,
    scrollY: 0,
    matchMedia: query => ({ matches: query.includes("reduced-motion") && reducedMotion }),
    addEventListener: (type, callback) => events.set(type, callback),
    removeEventListener: (type, callback) => { if (events.get(type) === callback) events.delete(type); }
  };
  const math = Object.create(Math);
  math.random = () => chance;
  vm.runInNewContext(source, {
    document, window, Math: math, console,
    setTimeout: (callback, delay) => schedule(callback, delay),
    clearTimeout: id => timers.delete(id),
    setInterval: (callback, delay) => schedule(callback, delay, true),
    clearInterval: id => timers.delete(id),
    IntersectionObserver: class {
      constructor(callback) { this.callback = callback; }
      observe(target) { if (target === board) this.callback([{ target, isIntersecting: true }]); }
      unobserve() {}
    }
  });

  const rows = [name, ...titles];
  function frame() {
    return rows.map(row => row.children.map(cell => {
      const front = cell.children[0].children[0];
      return [front.textContent, front.style.getPropertyValue("--vb-color")];
    }));
  }
  function words() {
    return frame().map(row => row.map(([letter]) => letter).join("").replace(/\u00a0/g, " ").trim());
  }
  return {
    board, label, advance, frame, words, events, timers,
    now: () => now, startedAt: () => startedAt,
    setChance: value => { chance = value; }
  };
}

test("a winning title-change roll plays moving Pong for 15 seconds and resumes rotation", () => {
  const app = homepage({ chance: 0.099999 });
  app.advance(5000);
  assert.equal(app.startedAt(), null);
  assert.deepEqual(app.words(), ["STEVEN DE GROOTE", "DIRECTOR OF", "MARKETING &", "CREATIVE LEAD"]);
  app.advance(5000);
  assert.equal(app.board.classList.contains("is-pong"), true);
  assert.match(app.board.getAttribute("aria-label"), /Pong/);
  const startedAt = app.startedAt();
  const initial = app.frame();
  assert.ok(initial.flat().some(([, color]) => color));
  app.advance(1000);
  assert.notDeepEqual(app.frame(), initial);
  app.advance(startedAt + 14999 - app.now());
  assert.equal(app.startedAt(), startedAt);
  assert.equal(app.board.classList.contains("is-pong"), true);
  app.advance(1);
  assert.equal(app.board.classList.contains("is-pong"), false);
  assert.equal(app.board.getAttribute("aria-label"), app.label);
  assert.deepEqual(app.words(), ["STEVEN DE GROOTE", "DIRECTOR OF", "MARKETING &", "CREATIVE LEAD"]);
  assert.ok(app.frame().flat().every(([, color]) => !color));
  app.setChance(0.1);
  app.advance(11000);
  assert.deepEqual(app.words(), ["STEVEN DE GROOTE", "", "WEB DEVELOPER", ""]);
});

test("each title change rolls again, preserves the current title, and can trigger another match", () => {
  const app = homepage({ chance: 0.1 });
  app.advance(5000);
  assert.equal(app.startedAt(), null);
  assert.equal(app.board.getAttribute("aria-label"), app.label);
  app.advance(8000);
  assert.deepEqual(app.words(), ["STEVEN DE GROOTE", "", "WEB DEVELOPER", ""]);
  app.setChance(0.099999);
  app.advance(7000);
  assert.equal(app.board.classList.contains("is-pong"), true);
  app.advance(app.startedAt() + 15000 - app.now());
  assert.equal(app.board.classList.contains("is-pong"), false);
  assert.deepEqual(app.words(), ["STEVEN DE GROOTE", "", "WEB DEVELOPER", ""]);
  app.setChance(0.1);
  app.advance(11000);
  assert.deepEqual(app.words(), ["STEVEN DE GROOTE", "DIRECTOR OF", "MARKETING &", "CREATIVE LEAD"]);
  app.setChance(0.099999);
  app.advance(4000);
  assert.equal(app.board.classList.contains("is-pong"), true);
});

test("reduced motion disables Pong and leaves the board static", () => {
  const app = homepage({ reducedMotion: true });
  const initial = app.frame();
  app.advance(30000);
  assert.equal(app.startedAt(), null);
  assert.deepEqual(app.frame(), initial);
  assert.deepEqual(app.words(), ["STEVEN DE GROOTE", "DIRECTOR OF", "MARKETING &", "CREATIVE LEAD"]);
});

test("Pong returns at least three shots instead of scoring on every crossing", () => {
  const app = homepage();
  app.advance(10000);
  let previousColumn = null;
  let previousScore = 0;
  let direction = 0;
  let leftReturns = 0;
  let rightReturns = 0;
  let score = 0;
  for (let frame = 0; frame < 100; frame++) {
    app.advance(140);
    const cells = app.frame();
    score = Number(cells[0][9][0]) + Number(cells[0][12][0]);
    if (score !== previousScore) { previousColumn = null; direction = 0; }
    const ball = cells.flat().findIndex(([, color]) => color === "#f3f2ee");
    if (ball >= 0) {
      const column = ball % 22;
      if (previousColumn !== null) {
        const movement = Math.sign(column - previousColumn);
        if (movement && direction && movement !== direction) {
          if (movement > 0) leftReturns++;
          else rightReturns++;
        }
        if (movement) direction = movement;
      }
      previousColumn = column;
    }
    previousScore = score;
  }
  assert.ok(leftReturns >= 1 && rightReturns >= 1 && leftReturns + rightReturns >= 3,
    `Expected rallies from both paddles; got ${leftReturns} left returns, ${rightReturns} right returns, and ${score} points`);
  assert.ok(score <= 1, `Too many missed shots: ${score} points`);
});

test("leaving during Pong clears its timers and restores the normal board", () => {
  const app = homepage();
  app.advance(10000);
  app.events.get("pagehide")({ persisted: false });
  assert.equal(app.board.classList.contains("is-pong"), false);
  assert.equal(app.timers.size, 0);
  assert.deepEqual(app.words(), ["STEVEN DE GROOTE", "DIRECTOR OF", "MARKETING &", "CREATIVE LEAD"]);
});

test("returning from the back-forward cache resumes normal title rotation", () => {
  const app = homepage();
  app.advance(10000);
  app.events.get("pagehide")({ persisted: true });
  assert.equal(app.timers.size, 0);
  app.setChance(0.1);
  app.events.get("pageshow")({ persisted: true });
  app.advance(11000);
  assert.equal(app.board.classList.contains("is-pong"), false);
  assert.deepEqual(app.words(), ["STEVEN DE GROOTE", "", "WEB DEVELOPER", ""]);
});
