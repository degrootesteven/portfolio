const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const source = fs.readFileSync(path.join(__dirname, "..", "assets", "js", "home.js"), "utf8");

function homepage({ chance = 0, reducedMotion = false, hour = 12, headingTexts = [] } = {}) {
  let now = 0;
  let nextId = 0;
  let startedAt = null;
  const timers = new Map();
  const created = [];
  const observers = [];
  let focused = null;

  function eventTarget() {
    const events = new Map();
    const listeners = new Map();
    return {
      events,
      addEventListener(type, callback, options) {
        if (!listeners.has(type)) listeners.set(type, []);
        listeners.get(type).push({ callback, once: options && options.once });
        events.set(type, event => {
          for (const listener of [...listeners.get(type)]) {
            if (!listeners.get(type).includes(listener)) continue;
            listener.callback(event);
            if (listener.once) this.removeEventListener(type, listener.callback);
          }
        });
      },
      removeEventListener(type, callback) {
        if (listeners.has(type)) listeners.set(type, listeners.get(type).filter(item => item.callback !== callback));
      }
    };
  }

  const windowTarget = eventTarget();
  const documentTarget = eventTarget();
  const events = windowTarget.events;
  const motion = Object.assign(eventTarget(), { matches: reducedMotion });

  function element(tagName = "div") {
    const classes = new Set();
    const attributes = new Map();
    const properties = new Map();
    let text = "";
    const node = {
      ...eventTarget(),
      tagName: tagName.toUpperCase(),
      hidden: false,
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
      after() {},
      focus() { focused = this; },
      scrollIntoView() {},
      closest() { return null; },
      contains(other) { return this === other || this.children.some(child => child.contains(other)); },
      getBoundingClientRect() { return { top: 0, height: 400 }; },
      showModal() { this.open = true; },
      close() { this.open = false; this.events.get("close")?.({ target: this }); },
      click() {
        const event = { target: this, button: 0, preventDefault() { this.defaultPrevented = true; } };
        this.events.get("click")?.(event);
        return event;
      },
      setAttribute: (key, value) => attributes.set(key, value),
      removeAttribute(key) { attributes.delete(key); if (key === "src") delete this.src; },
      getAttribute: key => attributes.get(key) || null,
      querySelector: () => null,
      querySelectorAll: () => []
    };
    created.push(node);
    return node;
  }

  const board = element();
  const name = element();
  const titles = [element(), element(), element()];
  const label = "Steven De Groote, Director of Marketing & Creative Lead";
  const wordmark = element("a");
  const headings = headingTexts.map(text => {
    const heading = element("h2");
    heading.textContent = text;
    return heading;
  });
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
    ...documentTarget,
    readyState: "complete",
    hidden: false,
    get activeElement() { return focused; },
    documentElement: { classList: { add() {} }, scrollHeight: 900 },
    body: element(),
    createElement: element,
    querySelector: selector => selector === ".vestaboard" ? board :
      selector === ".site-header .wordmark" ? wordmark : null,
    querySelectorAll: selector => selector === ".vb-heading" ? headings : [],
    getElementById: () => null
  };
  const window = {
    ...windowTarget,
    innerHeight: 900,
    scrollY: 0,
    matchMedia: query => query.includes("reduced-motion") ? motion : { matches: false },
    scrollTo: options => { window.scrollY = options.top; }
  };
  const math = Object.create(Math);
  math.random = () => chance;
  vm.runInNewContext(source, {
    document, window, Math: math, console,
    Date: class extends Date { getHours() { return hour; } },
    setTimeout: (callback, delay) => schedule(callback, delay),
    clearTimeout: id => timers.delete(id),
    setInterval: (callback, delay) => schedule(callback, delay, true),
    clearInterval: id => timers.delete(id),
    IntersectionObserver: class {
      constructor(callback) {
        this.callback = callback;
        this.targets = new Set();
        observers.push(this);
      }
      observe(target) {
        this.targets.add(target);
        if (target === board) this.callback([{ target, isIntersecting: true }]);
      }
      unobserve(target) { this.targets.delete(target); }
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
    board, label, advance, frame, words, events, timers, wordmark, created, motion, headings,
    intersectHeading(index, isIntersecting, intersectionRatio = isIntersecting ? 1 : 0) {
      const target = headings[index];
      for (const observer of observers) {
        if (observer.targets.has(target)) observer.callback([{ target, isIntersecting, intersectionRatio }]);
      }
    },
    key: (key, target = document.body) => {
      const event = { key, target, preventDefault() { this.defaultPrevented = true; } };
      document.events.get("keydown")(event);
      return event;
    },
    type: text => { for (const key of text) document.events.get("keydown")({ key, target: document.body }); },
    control: text => created.find(node => node.tagName === "BUTTON" && node.textContent === text),
    focused: () => focused,
    setHidden: value => { document.hidden = value; document.events.get("visibilitychange")({}); },
    now: () => now, startedAt: () => startedAt,
    setChance: value => { chance = value; }
  };
}

test("a winning title-change roll plays moving Pong and resumes rotation after 15 idle seconds", () => {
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
  assert.match(app.created.find(node => node.className === "board-game-status").textContent, /15 seconds without input/);
  assert.equal(app.board.getAttribute("aria-label"), app.label);
  assert.deepEqual(app.words(), ["STEVEN DE GROOTE", "DIRECTOR OF", "MARKETING &", "CREATIVE LEAD"]);
  assert.ok(app.frame().flat().every(([, color]) => !color));
  app.setChance(0.1);
  app.advance(11000);
  assert.deepEqual(app.words(), ["STEVEN DE GROOTE", "", "WEB DEVELOPER", ""]);
});

test("keyboard, touch, and pointer input keep Pong active beyond the original 15 seconds", () => {
  for (const interact of [
    app => app.key("ArrowUp"),
    app => app.control("Up").click(),
    app => app.board.events.get("pointermove")({ clientY: 150 })
  ]) {
    const app = homepage({ chance: 0.5 });
    app.advance(5000);
    app.type("PONG");
    app.advance(14000);
    interact(app);
    app.advance(1500);
    assert.equal(app.board.classList.contains("is-pong"), true);
  }
});

test("active Pong can run longer than 15 seconds and ends exactly 15 seconds after the last input", () => {
  const app = homepage({ chance: 0.5 });
  app.advance(5000);
  app.type("PONG");
  for (let tick = 0; tick < 150; tick++) {
    const cells = app.frame();
    const ball = cells.flat().findIndex(([, color]) => color === "#f3f2ee");
    const row = ball < 0 ? 1 : Math.floor(ball / 22);
    const top = Math.max(0, row - 1);
    app.board.events.get("pointermove")({ clientY: (top + 1.5) * 100 });
    app.advance(140);
  }
  assert.equal(app.board.classList.contains("is-pong"), true);
  app.board.events.get("pointermove")({ clientY: 150 });
  app.advance(14999);
  assert.equal(app.board.classList.contains("is-pong"), true);
  app.advance(1);
  assert.equal(app.board.classList.contains("is-pong"), false);
  assert.equal(app.board.getAttribute("aria-label"), app.label);
  assert.deepEqual(app.words(), ["STEVEN DE GROOTE", "DIRECTOR OF", "MARKETING &", "CREATIVE LEAD"]);
  assert.match(app.created.find(node => node.className === "board-game-status").textContent, /15 seconds without input/);
});

test("either side winning four goals ends Pong immediately and resumes title rotation", () => {
  for (const playerWins of [true, false]) {
    const app = homepage({ chance: playerWins ? 0.99 : 0.5 });
    app.advance(5000);
    app.type("PONG");
    let lastYou = 0, lastComputer = 0;
    for (let tick = 0; tick < 1500 && app.board.classList.contains("is-pong"); tick++) {
      const cells = app.frame();
      lastYou = Number(cells[0][9][0]);
      lastComputer = Number(cells[0][12][0]);
      assert.ok(lastYou < 4 && lastComputer < 4);
      const ball = cells.flat().findIndex(([, color]) => color === "#f3f2ee");
      const row = ball < 0 ? 1 : Math.floor(ball / 22);
      const top = playerWins ? Math.max(0, row - 1) : row <= 1 ? 2 : 0;
      app.board.events.get("pointermove")({ clientY: (top + 1.5) * 100 });
      app.advance(140);
    }
    assert.equal(app.board.classList.contains("is-pong"), false);
    const status = app.created.find(node => node.className === "board-game-status").textContent;
    assert.match(status, playerWins ? /^You win! You: 4\. Computer: [0-3]\./ : /^Computer wins\. You: [0-3]\. Computer: 4\./);
    assert.equal(playerWins ? lastYou : lastComputer, 3);
    assert.equal(app.board.getAttribute("aria-label"), app.label);
    app.setChance(0.5);
    app.advance(11000);
    assert.deepEqual(app.words(), ["STEVEN DE GROOTE", "", "WEB DEVELOPER", ""]);
  }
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
  const app = homepage({ chance: 0.5 });
  app.advance(5000);
  app.type("PONG");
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
      const top = cells.findIndex(row => row[0][1] === "#c9a15a");
      const target = Math.min(2, Math.max(0, Math.floor(ball / 22) - 1));
      if (top > target) app.key("ArrowUp");
      else if (top < target) app.key("ArrowDown");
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

test("medium computer returns most shots but gives a responsive player scoring opportunities", () => {
  let computerReturns = 0, playerReturns = 0, playerPoints = 0, computerPoints = 0;
  for (let game = 0; game < 24; game++) {
    const app = homepage({ chance: 0.1 });
    app.advance(5000);
    app.type("PONG");
    let previousColumn = null, direction = 0, previousScore = 0, seed = game + 1;
    for (let tick = 0; tick < 107; tick++) {
      const before = app.frame();
      const ball = before.flat().findIndex(([, color]) => color === "#f3f2ee");
      if (ball >= 0 && (game % 3 !== 2 || tick % 3 === 0)) {
        const row = Math.floor(ball / 22);
        const top = before.findIndex(cells => cells[0][1] === "#c9a15a");
        const target = game % 3 === 1 && playerReturns % 2 ? Math.min(2, row) : Math.max(0, row - 1);
        if (top > target) app.control("Up").click();
        else if (top < target) app.control("Down").click();
      }
      seed = (seed * 1664525 + 1013904223) >>> 0;
      app.setChance(seed / 4294967296);
      app.advance(140);
      const cells = app.frame();
      const score = Number(cells[0][9][0]) + Number(cells[0][12][0]);
      if (score !== previousScore) { previousColumn = null; direction = 0; }
      const position = cells.flat().findIndex(([, color]) => color === "#f3f2ee");
      if (position >= 0) {
        const column = position % 22;
        if (previousColumn !== null) {
          const movement = Math.sign(column - previousColumn);
          if (movement && direction && movement !== direction) {
            if (movement < 0) computerReturns++;
            else playerReturns++;
          }
          if (movement) direction = movement;
        }
        previousColumn = column;
      }
      previousScore = score;
    }
    const final = app.frame();
    playerPoints += Number(final[0][9][0]);
    computerPoints += Number(final[0][12][0]);
  }
  const returnRate = computerReturns / (computerReturns + playerPoints);
  const results = JSON.stringify({ computerReturns, playerReturns, playerPoints, computerPoints, returnRate });
  assert.ok(returnRate >= 0.6 && returnRate <= 0.95, results);
  assert.ok(playerReturns >= 24 && computerReturns >= 24, results);
  assert.ok(playerPoints > 0, results);
});

test("medium computer can score against an idle player without moving the player's paddle", () => {
  const app = homepage({ chance: 0.5 });
  app.advance(5000);
  app.type("PONG");
  app.advance(14980);
  const cells = app.frame();
  assert.ok(Number(cells[0][12][0]) >= 1);
  assert.equal(cells.findIndex(row => row[0][1] === "#c9a15a"), 1);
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

test("section headings replay after leaving view without overlapping or leaving unfinished flips", () => {
  const app = homepage({ chance: 0.1, headingTexts: ["Selected work"] });
  app.advance(5000);
  const heading = app.headings[0];
  const flipping = () => heading._vbCells.some(cell => cell.inner.classList.contains("is-flip"));
  const text = () => heading._vbCells.map(cell => cell.front.textContent).join("").replaceAll("\u00a0", " ").trim();
  app.intersectHeading(0, true, 0.1);
  app.advance(100);
  assert.equal(flipping(), false);
  app.intersectHeading(0, true);
  app.advance(100);
  assert.equal(flipping(), true);
  const pending = app.timers.size;
  app.intersectHeading(0, true, 0.1);
  app.intersectHeading(0, true);
  assert.equal(app.timers.size, pending);
  app.advance(3500);
  assert.equal(text(), "SELECTED WORK");
  assert.equal(flipping(), false);
  app.intersectHeading(0, true);
  app.advance(100);
  assert.equal(flipping(), false);
  app.intersectHeading(0, false);
  app.intersectHeading(0, true);
  app.advance(100);
  assert.equal(flipping(), true);
  app.intersectHeading(0, false);
  assert.equal(flipping(), false);
  assert.equal(text(), "SELECTED WORK");
  app.advance(3500);
  assert.equal(text(), "SELECTED WORK");
});

test("heading replays respect reduced motion and cancel when the preference changes", () => {
  const app = homepage({ chance: 0.1, reducedMotion: true, headingTexts: ["Experience"] });
  const heading = app.headings[0];
  const flipping = () => heading._vbCells.some(cell => cell.inner.classList.contains("is-flip"));
  app.intersectHeading(0, true);
  app.advance(100);
  assert.equal(flipping(), false);
  app.motion.matches = false;
  app.motion.events.get("change")({});
  app.intersectHeading(0, false);
  app.intersectHeading(0, true);
  app.advance(100);
  assert.equal(flipping(), true);
  app.motion.matches = true;
  app.motion.events.get("change")({});
  assert.equal(flipping(), false);
  app.advance(3500);
  assert.equal(heading._vbCells.map(cell => cell.front.textContent).join("").replaceAll("\u00a0", " ").trim(), "EXPERIENCE");
  app.intersectHeading(0, false);
  app.intersectHeading(0, true);
  app.advance(100);
  assert.equal(flipping(), false);
});

test("five header taps reveal a temporary message and restore the current title", () => {
  const app = homepage({ chance: 0.1 });
  app.advance(13000);
  const normal = app.words();
  for (let tap = 0; tap < 5; tap++) assert.equal(app.wordmark.click().defaultPrevented, true);
  app.advance(26);
  assert.ok(app.created.some(node => node.classList.contains("is-flip")));
  app.advance(3474);
  assert.deepEqual(app.words(), ["YOU FOUND", "THE CREATIVE", "DEPARTMENT", "WELCOME INSIDE"]);
  app.advance(3499);
  assert.equal(app.board.classList.contains("is-secret"), true);
  app.advance(1);
  assert.deepEqual(app.words(), normal);
  assert.equal(app.board.getAttribute("aria-label"), app.label);
  app.advance(11000);
  assert.deepEqual(app.words(), ["STEVEN DE GROOTE", "DIRECTOR OF", "MARKETING &", "CREATIVE LEAD"]);
});

test("interrupting the secret reveal cancels flips before restoring or replacing the board", () => {
  for (const delay of [0, 100, 800]) {
    const app = homepage({ chance: 0.1 });
    app.advance(5000);
    const normal = app.words();
    for (let tap = 0; tap < 5; tap++) app.wordmark.click();
    app.advance(delay);
    app.key("Escape");
    app.advance(4000);
    assert.deepEqual(app.words(), normal);
    assert.equal(app.created.some(node => node.classList.contains("is-flip")), false);
    for (let tap = 0; tap < 5; tap++) app.wordmark.click();
    app.advance(100);
    app.type("TICKET");
    app.advance(3500);
    assert.deepEqual(app.words(), ["WONKA'S", "GOLDEN TICKET", "YOU FOUND IT!", ""]);
  }
});

test("reduced motion shows the creative-department message directly on the tiles", () => {
  const app = homepage({ chance: 0.1, reducedMotion: true });
  for (let tap = 0; tap < 5; tap++) app.wordmark.click();
  assert.deepEqual(app.words(), ["YOU FOUND", "THE CREATIVE", "DEPARTMENT", "WELCOME INSIDE"]);
  assert.equal(app.created.some(node => node.classList.contains("is-flip")), false);
  app.advance(7000);
  assert.deepEqual(app.words(), ["STEVEN DE GROOTE", "DIRECTOR OF", "MARKETING &", "CREATIVE LEAD"]);
});

test("header taps expire, modified clicks stay normal, and form typing cannot start games", () => {
  const app = homepage({ chance: 0.1 });
  app.advance(5000);
  for (let tap = 0; tap < 4; tap++) app.wordmark.click();
  app.advance(3001);
  app.wordmark.click();
  assert.equal(app.board.classList.contains("is-secret"), false);
  const modified = { button: 0, ctrlKey: true, preventDefault() { this.defaultPrevented = true; } };
  app.wordmark.events.get("click")(modified);
  assert.equal(modified.defaultPrevented, undefined);
  for (const key of "SNAKE") app.key(key, { closest: () => ({}) });
  assert.equal(app.board.classList.contains("is-snake"), false);
});

test("Snake moves, rejects reversal, wraps edges, grows on food, and ends on body collision", () => {
  const app = homepage({ chance: 0 });
  app.advance(5000);
  app.type("SNAKE");
  const body = () => app.frame().flat().filter(([, color]) => color === "#c9a15a").length;
  assert.equal(body(), 3);
  const left = app.key("ArrowLeft");
  assert.equal(left.defaultPrevented, true);
  app.advance(240);
  assert.equal(app.frame()[1][5][1], "#c9a15a");
  app.control("Up").click();
  app.advance(240);
  app.control("Left").click();
  app.advance(5 * 240);
  assert.equal(body(), 4);
  assert.match(app.created.find(node => node.className === "board-game-status").textContent, /score: 1/);
  app.control("Up").click(); app.advance(240);
  assert.equal(app.frame()[3][0][1], "#c9a15a");
  app.control("Right").click(); app.advance(240);
  app.control("Down").click(); app.advance(240);
  app.control("Right").click(); app.advance(3 * 240);
  assert.equal(body(), 5);
  app.control("Down").click(); app.advance(240);
  app.control("Left").click(); app.advance(240);
  app.control("Up").click(); app.advance(240);
  assert.equal(app.board.classList.contains("is-snake"), false);
  assert.deepEqual(app.words(), ["STEVEN DE GROOTE", "DIRECTOR OF", "MARKETING &", "CREATIVE LEAD"]);
});

test("Snake expires after twenty seconds and Escape restores the board early", () => {
  const app = homepage({ chance: 0 });
  app.advance(5000);
  app.type("SNAKE");
  app.advance(19999);
  assert.equal(app.board.classList.contains("is-snake"), true);
  app.advance(1);
  assert.equal(app.board.classList.contains("is-snake"), false);
  app.type("SNAKE");
  assert.equal(app.key("Escape").defaultPrevented, true);
  assert.equal(app.board.classList.contains("is-snake"), false);
});

test("gold waves change the tiles for three seconds without changing the title", () => {
  const app = homepage({ chance: 0.1 });
  app.advance(5000);
  const normal = app.words();
  app.type("GOLD");
  const initial = app.frame();
  app.advance(180);
  assert.notDeepEqual(app.frame(), initial);
  assert.deepEqual(app.words(), normal);
  app.advance(2820);
  assert.equal(app.board.classList.contains("is-celebration"), false);
  assert.deepEqual(app.words(), normal);
  assert.ok(app.frame().flat().every(([, color]) => !color));
});

test("after-hours surprises respect their probability thresholds without exposing a picker", () => {
  const night = homepage({ chance: 0.249999, hour: 23 });
  night.advance(5000);
  assert.equal(night.board.classList.contains("is-night"), true);
  assert.equal(night.words()[0], "STILL MAKING THINGS");
  assert.equal(night.created.some(node => node.className === "board-ticket"), false);
  assert.equal(night.created.find(node => node.className === "board-actions").hidden, true);
  night.advance(7000);
  assert.equal(night.board.classList.contains("is-night"), false);
  const quiet = homepage({ chance: 0.25, hour: 23 });
  quiet.advance(5000);
  assert.equal(quiet.board.classList.contains("is-night"), false);
});

test("the ticket loads movie media only on discovery and stops it when dismissed or unavailable", () => {
  const app = homepage({ chance: 0.1 });
  app.advance(5000);
  const dialog = app.created.find(node => node.className === "golden-dialog");
  const movie = app.created.find(node => node.className === "golden-gif");
  assert.equal(movie.src, undefined);
  app.type("TICKET");
  assert.equal(dialog.open, undefined);
  assert.deepEqual(app.words(), ["WONKA'S", "GOLDEN TICKET", "YOU FOUND IT!", ""]);
  app.advance(1999);
  assert.equal(movie.src, undefined);
  app.advance(1);
  assert.equal(dialog.open, true);
  assert.equal(app.board.classList.contains("is-ticket"), true);
  assert.match(movie.src, /^https:\/\/media1\.tenor\.com\//);
  movie.events.get("error")({});
  assert.equal(movie.hidden, true);
  assert.match(dialog.children.find(node => node.getAttribute("role") === "status").textContent, /could not load/);
  app.control("Play movie GIF").click();
  const escape = { key: "Escape", preventDefault() { this.defaultPrevented = true; } };
  dialog.events.get("keydown")(escape);
  assert.equal(escape.defaultPrevented, true);
  assert.equal(dialog.open, false);
  assert.equal(movie.src, undefined);
  assert.equal(movie.hidden, true);
  assert.equal(app.focused(), app.wordmark);
  assert.equal(dialog.children.some(node => node.tagName === "A"), false);
  app.advance(11000);
  assert.deepEqual(app.words(), ["STEVEN DE GROOTE", "", "WEB DEVELOPER", ""]);
});

test("reduced motion blocks Snake and automatic night effects, keeps gold still, and requires movie opt-in", () => {
  const app = homepage({ reducedMotion: true, hour: 23 });
  app.type("SNAKE");
  assert.equal(app.board.classList.contains("is-snake"), false);
  assert.equal(app.board.classList.contains("is-night"), false);
  app.type("GOLD");
  const frame = app.frame();
  app.advance(2999);
  assert.deepEqual(app.frame(), frame);
  app.advance(1);
  app.type("TICKET");
  app.advance(2000);
  const movie = app.created.find(node => node.className === "golden-gif");
  assert.equal(movie.src, undefined);
  app.control("Play movie GIF").click();
  assert.equal(movie.hidden, false);
  app.created.find(node => node.className === "golden-dialog").close();
  app.advance(30000);
  assert.deepEqual(app.words(), ["STEVEN DE GROOTE", "DIRECTOR OF", "MARKETING &", "CREATIVE LEAD"]);
});

test("effects queue behind flips, replace Pong cleanly, and clean up on hiding or navigation", () => {
  const app = homepage({ chance: 0.1 });
  app.type("GOLD");
  app.advance(5000);
  assert.equal(app.board.classList.contains("is-celebration"), true);
  app.events.get("pagehide")({ persisted: true });
  assert.equal(app.timers.size, 0);
  assert.equal(app.board.classList.contains("is-celebration"), false);
  app.events.get("pageshow")({ persisted: true });
  app.type("SNAKE");
  app.setHidden(true);
  assert.equal(app.timers.size, 0);
  app.setHidden(false);
  app.setChance(0);
  app.advance(7000);
  assert.equal(app.board.classList.contains("is-pong"), true);
  app.type("GOLD");
  assert.equal(app.board.classList.contains("is-celebration"), true);
  assert.equal(app.board.classList.contains("is-pong"), false);
  app.control("Restore board").click();
  assert.equal(app.board.classList.contains("is-pong"), false);
  app.type("GOLD");
  app.motion.matches = true;
  app.motion.events.get("change")({});
  assert.equal(app.board.classList.contains("is-celebration"), false);
  assert.equal(app.timers.size, 0);
});

test("five taps select a surprise directly, with rare tickets and no choice buttons", () => {
  for (const [chance, mode] of [[0.049999, "ticket"], [0.05, "secret"], [0.4, "snake"], [0.6, "celebration"], [0.9, "pong"]]) {
    const app = homepage({ chance: 0.1 });
    app.advance(5000);
    app.setChance(chance);
    for (let tap = 0; tap < 5; tap++) app.wordmark.click();
    assert.equal(app.board.classList.contains("is-" + mode), true, mode);
    assert.equal(app.created.some(node => node.tagName === "BUTTON" && ["Snake", "Gold wave", "\u2605"].includes(node.textContent)), false);
    const actions = app.created.find(node => node.className === "board-actions");
    assert.equal(actions.hidden, mode !== "snake" && mode !== "pong");
  }
  const reduced = homepage({ reducedMotion: true, chance: 0.9 });
  for (let tap = 0; tap < 5; tap++) reduced.wordmark.click();
  assert.equal(reduced.board.classList.contains("is-celebration"), true);
});

test("Pong leaves the player paddle still and responds to keys, touch controls, and pointer position", () => {
  const app = homepage({ chance: 0.1 });
  app.advance(5000);
  app.type("PONG");
  const paddle = column => app.frame().findIndex(row => row[column][1] === (column === 0 ? "#c9a15a" : "#526e9e"));
  app.advance(3 * 140);
  assert.equal(paddle(0), 1);
  assert.equal(paddle(21), 2);
  assert.equal(app.key("ArrowUp").defaultPrevented, true);
  assert.equal(paddle(0), 0);
  app.control("Down").click();
  assert.equal(paddle(0), 1);
  app.key("s");
  assert.equal(paddle(0), 2);
  app.key("w");
  assert.equal(paddle(0), 1);
  app.board.events.get("pointermove")({ clientY: 10 });
  assert.equal(paddle(0), 0);
  assert.equal(app.control("Left").hidden, true);
  assert.equal(app.control("Right").hidden, true);
  app.key("Escape");
  assert.equal(app.board.classList.contains("is-pong"), false);
  assert.equal(app.focused(), app.wordmark);
});

test("canceling or leaving the ticket reveal prevents the delayed GIF popup", () => {
  for (const leave of [false, true]) {
    const app = homepage({ chance: 0.1 });
    app.advance(5000);
    app.type("TICKET");
    app.advance(1000);
    if (leave) app.events.get("pagehide")({ persisted: false });
    else app.key("Escape");
    app.advance(3000);
    assert.notEqual(app.created.find(node => node.className === "golden-dialog").open, true);
    assert.equal(app.created.find(node => node.className === "golden-gif").src, undefined);
  }
});
