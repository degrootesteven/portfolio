// Homepage interactions. Everything here is progressive enhancement: with JS
// off (or prefers-reduced-motion on) the page is the plain static layout.
(function () {
  "use strict";

  var doc = document;
  var root = doc.documentElement;
  var reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  var finePointer = window.matchMedia("(hover: hover) and (pointer: fine)").matches;

  function clamp(n, lo, hi) { return Math.min(hi, Math.max(lo, n)); }
  function lerp(a, b, t) { return a + (b - a) * t; }
  function all(sel, ctx) { return Array.prototype.slice.call((ctx || doc).querySelectorAll(sel)); }

  /* ---------- Split headlines into masked words ---------- */

  function splitWords(el) {
    var words = el.textContent.trim().split(/\s+/);
    el.setAttribute("aria-label", words.join(" "));
    el.textContent = "";
    words.forEach(function (word, i) {
      var outer = doc.createElement("span");
      var inner = doc.createElement("span");
      outer.className = "w";
      outer.setAttribute("aria-hidden", "true");
      inner.className = "wi";
      inner.style.setProperty("--i", i);
      inner.textContent = word;
      outer.appendChild(inner);
      el.appendChild(outer);
      if (i < words.length - 1) el.appendChild(doc.createTextNode(" "));
    });
  }

  /* ---------- Reveal on scroll + stat count-up ---------- */

  function countUp(el, finalText) {
    var m = finalText.match(/^(\D*)([\d.]+)(\D*)$/);
    if (!m) { el.textContent = finalText; return; }
    var target = parseFloat(m[2]);
    var start = null;
    function step(ts) {
      if (start === null) start = ts;
      var t = clamp((ts - start) / 1400, 0, 1);
      var eased = 1 - Math.pow(1 - t, 3);
      el.textContent = m[1] + Math.round(target * eased) + m[3];
      if (t < 1) requestAnimationFrame(step);
    }
    requestAnimationFrame(step);
  }

  function initReveals() {
    var hero = doc.querySelector(".hero");
    if (hero) {
      all(".hero-eyebrow, .vestaboard, .lede, .cta-row", hero).forEach(function (el, i) {
        el.setAttribute("data-reveal", "");
        el.style.setProperty("--d", 300 + i * 120 + "ms");
      });
    }
    all("[data-split]").forEach(splitWords);

    var stats = all(".stat .num");
    var finals = stats.map(function (el) { return el.textContent; });
    if (!reduce) {
      stats.forEach(function (el) {
        el.textContent = el.textContent.replace(/[\d.]+/, "0");
      });
    }
    all(".stat").forEach(function (el, i) { el.style.setProperty("--d", i * 120 + "ms"); });

    root.classList.add("reveal-ready");
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (!entry.isIntersecting) return;
        var el = entry.target;
        el.classList.add("is-in");
        io.unobserve(el);
        var num = el.querySelector(".num");
        if (num && !reduce) countUp(num, finals[stats.indexOf(num)]);
      });
    }, { threshold: 0.15 });

    all("[data-reveal], [data-split], .stat").forEach(function (el) { io.observe(el); });
  }

  /* ---------- Vestaboard: split-flap name/title display ---------- */

  var vbColumns = 22;
  var vbColors = ["#b94b4b", "#c9a15a", "#4c8067", "#526e9e", "#754d83", "#d8773b"];

  function padCenter(str, width) {
    str = str.toUpperCase();
    var extra = width - str.length;
    if (extra <= 0) return str.slice(0, width);
    var left = Math.floor(extra / 2);
    return " ".repeat(left) + str + " ".repeat(extra - left);
  }

  function buildVbRow(container, text) {
    container.textContent = "";
    var cells = [];
    for (var i = 0; i < text.length; i++) {
      var ch = text[i] === " " ? " " : text[i];
      var cell = doc.createElement("span");
      cell.className = "vb-cell";
      var inner = doc.createElement("span");
      inner.className = "vb-inner";
      var front = doc.createElement("span");
      front.className = "vb-face vb-face-front";
      setVbFace(front, ch);
      var back = doc.createElement("span");
      back.className = "vb-face vb-face-back";
      setVbFace(back, ch);
      inner.appendChild(front);
      inner.appendChild(back);
      cell.appendChild(inner);
      container.appendChild(cell);
      cells.push({ cell: cell, inner: inner, front: front, back: back, cur: ch });
    }
    return cells;
  }

  function setVbFace(face, ch, color) {
    face.textContent = ch;
    face.classList.toggle("is-accent", ch === "&" && !color);
    face.classList.toggle("is-color", !!color);
    if (color) face.style.setProperty("--vb-color", color);
    else face.style.removeProperty("--vb-color");
  }

  function paintVbCell(c, ch, color) {
    setVbFace(c.front, ch, color);
    setVbFace(c.back, ch, color);
    c.cur = ch;
  }

  function flipVbCell(c, target, remaining, previousColor, onComplete) {
    var color = null;
    if (remaining > 0) {
      var previousIndex = vbColors.indexOf(previousColor);
      var colorIndex = Math.floor(Math.random() * (vbColors.length - (previousIndex < 0 ? 0 : 1)));
      if (previousIndex >= 0 && colorIndex >= previousIndex) colorIndex++;
      color = vbColors[colorIndex];
    }
    var ch = color ? " " : target;
    setVbFace(c.back, ch, color);
    var done = false;
    var fallback = setTimeout(finish, 500);
    c.inner.addEventListener("transitionend", finish);
    c.inner.classList.add("is-flip");

    function finish(e) {
      if (done || (e && (e.target !== c.inner || e.propertyName !== "transform"))) return;
      done = true;
      clearTimeout(fallback);
      c.inner.removeEventListener("transitionend", finish);
      c.inner.style.transition = "none";
      c.inner.classList.remove("is-flip");
      setVbFace(c.front, ch, color);
      void c.inner.offsetHeight;
      c.inner.style.transition = "";
      if (remaining > 0) flipVbCell(c, target, remaining - 1, color, onComplete);
      else {
        c.cur = target;
        if (onComplete) onComplete();
      }
    }
  }

  function flipVbRow(cells, text, force, onComplete, stagger) {
    var pending = 0;
    cells.forEach(function (c, i) {
      var ch = text[i] === " " ? " " : text[i];
      if (!force && ch === c.cur) return;
      pending++;
      setTimeout(function () {
        flipVbCell(c, ch, 1 + Math.floor(Math.random() * 5), null, function () {
          pending--;
          if (!pending && onComplete) onComplete();
        });
      }, stagger ? i * stagger + Math.random() * Math.min(stagger, 100) : Math.random() * 350);
    });
    if (!pending && onComplete) onComplete();
  }

  function playVbPong(board, rows, onComplete) {
    var normal = rows.map(function (cells) { return cells.map(function (c) { return c.cur; }); });
    var label = board.getAttribute("aria-label");
    var height = rows.length;
    var left = 1, right = 1;
    var leftScore = 0, rightScore = 0;
    var x = (vbColumns - 1) / 2, y = (height - 1) / 2;
    var dx = 0.7, dy = 0.35;
    var finished = false;

    function draw() {
      rows.forEach(function (cells, row) {
        cells.forEach(function (c, column) {
          var color = null;
          var ch = "\u00a0";
          if (column === 0 && row >= Math.round(left) && row < Math.round(left) + 2) color = "#c9a15a";
          else if (column === vbColumns - 1 && row >= Math.round(right) && row < Math.round(right) + 2) color = "#526e9e";
          else if (column === Math.round(x) && row === Math.round(y)) color = "#f3f2ee";
          if (row === 0 && (column === 9 || column === 12)) {
            ch = String((column === 9 ? leftScore : rightScore) % 10);
            color = null;
          }
          paintVbCell(c, ch, color);
        });
      });
    }

    function step() {
      // Paddles must track faster than the ball's vertical movement to sustain rallies.
      left += clamp(y - 0.5 - left, -0.45, 0.45);
      right += clamp(y - 0.5 - right, -0.45, 0.45);
      left = clamp(left, 0, height - 2);
      right = clamp(right, 0, height - 2);
      x += dx;
      y += dy;
      if (y < 0 || y > height - 1) {
        dy = -dy;
        y = clamp(y, 0, height - 1);
      }
      if ((dx < 0 && x <= 1) || (dx > 0 && x >= vbColumns - 2)) {
        var paddle = Math.round(dx < 0 ? left : right);
        var ballRow = Math.round(y);
        if (ballRow >= paddle && ballRow < paddle + 2) {
          x = dx < 0 ? 1 : vbColumns - 2;
          dx = -dx;
        } else {
          if (dx < 0) rightScore++;
          else leftScore++;
          x = (vbColumns - 1) / 2;
          y = (height - 1) / 2;
          dx = -dx;
        }
      }
      draw();
    }

    function finish(event) {
      if (finished) return;
      finished = true;
      clearInterval(timer);
      clearTimeout(end);
      window.removeEventListener("pagehide", finish);
      rows.forEach(function (cells, row) {
        cells.forEach(function (c, column) { paintVbCell(c, normal[row][column]); });
      });
      board.classList.remove("is-pong");
      board.setAttribute("aria-label", label);
      if (event && event.persisted) window.addEventListener("pageshow", onComplete, { once: true });
      else if (!event) onComplete();
    }

    board.classList.add("is-pong");
    board.setAttribute("aria-label", "Pong easter egg: an automatic 15-second match.");
    draw();
    var timer = setInterval(step, 140);
    var end = setTimeout(finish, 15000);
    window.addEventListener("pagehide", finish);
    return finish;
  }

  function initVestaboard() {
    var board = doc.querySelector(".vestaboard");
    if (!board) return;
    var nameRow = board.querySelector(".vb-row-name");
    var titleRows = all(".vb-row-title", board);
    if (!nameRow || !titleRows.length) return;

    var name = (nameRow.getAttribute("data-text") || "").toUpperCase();
    var titles;
    try { titles = JSON.parse(board.getAttribute("data-rotate")); }
    catch (e) {
      console.error("Could not read Vestaboard titles", e);
      return;
    }
    if (!titles || !titles.length) return;

    var nameText = padCenter(name, vbColumns);
    var blank = " ".repeat(vbColumns);
    var nameCells = buildVbRow(nameRow, reduce ? nameText : blank);
    var titleCells = titleRows.map(function (row, i) {
      return buildVbRow(row, reduce ? padCenter(titles[0][i], vbColumns) : blank);
    });

    var rows = [nameCells].concat(titleCells);
    var motion = window.matchMedia("(prefers-reduced-motion: reduce)");
    var idx = 0, pending = 0, timer = null;
    var ready = false, suspended = false, requested = null;
    var effect = null, pongFinish = null;
    var taps = 0, tapTimer = null, keys = "";
    var controls = doc.createElement("div");
    controls.className = "board-easter-eggs";
    controls.hidden = true;
    var menu = doc.createElement("div");
    menu.className = "board-game-menu";
    menu.hidden = true;
    var status = doc.createElement("p");
    status.className = "board-game-status";
    status.setAttribute("role", "status");
    var directions = doc.createElement("div");
    directions.className = "board-arrows";
    directions.hidden = true;
    directions.setAttribute("role", "group");
    directions.setAttribute("aria-label", "Snake directions");

    function button(parent, text, className, callback) {
      var control = doc.createElement("button");
      control.type = "button";
      control.textContent = text;
      control.className = className;
      control.addEventListener("click", callback);
      parent.appendChild(control);
      return control;
    }

    button(menu, "Snake", "board-control", function () { requestEffect("snake"); });
    button(menu, "Gold wave", "board-control", function () { requestEffect("celebration"); });
    var quit = button(menu, "Restore board", "board-control", function () { restoreBoard(); });
    var ticket = button(controls, "\u2605", "board-ticket", openTicket);
    ticket.setAttribute("aria-label", "Open Wonka's Golden Ticket");
    ticket.hidden = true;
    controls.appendChild(menu);
    controls.appendChild(directions);
    controls.appendChild(status);
    board.after(controls);

    [["Up", 0, -1], ["Left", -1, 0], ["Down", 0, 1], ["Right", 1, 0]].forEach(function (direction) {
      button(directions, direction[0], "board-control", function () {
        if (effect && effect.turn) effect.turn(direction[1], direction[2]);
      });
    });

    var dialog = doc.createElement("dialog");
    dialog.className = "golden-dialog";
    dialog.setAttribute("aria-labelledby", "golden-ticket-title");
    var close = button(dialog, "Close ticket", "board-control golden-close", function () { dialog.close(); });
    var heading = doc.createElement("h2");
    heading.id = "golden-ticket-title";
    heading.textContent = "You found the golden ticket!";
    dialog.appendChild(heading);
    var paper = doc.createElement("div");
    paper.className = "golden-paper";
    paper.textContent = "WONKA'S GOLDEN TICKET";
    dialog.appendChild(paper);
    var movie = doc.createElement("img");
    movie.className = "golden-gif";
    movie.alt = "Charlie discovering his golden ticket in Willy Wonka and the Chocolate Factory (1971).";
    movie.hidden = true;
    dialog.appendChild(movie);
    var movieStatus = doc.createElement("p");
    movieStatus.setAttribute("role", "status");
    dialog.appendChild(movieStatus);
    var playback = button(dialog, "Play movie GIF", "board-control", function () {
      if (movie.hidden) playMovie();
      else stopMovie();
    });
    var credit = doc.createElement("a");
    credit.href = "https://tenor.com/view/golden-ticket-charlie-willy-wonka-and-the-chocolate-factory-smile-happy-gif-15411342";
    credit.target = "_blank";
    credit.rel = "noopener noreferrer";
    credit.textContent = "View GIF and attribution on Tenor";
    dialog.appendChild(credit);
    doc.body.appendChild(dialog);

    function playMovie() {
      movieStatus.textContent = "Loading the movie GIF from Tenor.";
      movie.hidden = false;
      movie.src = "https://media1.tenor.com/m/YOkwSip30SEAAAAC/golden-ticket-charlie.gif";
      playback.textContent = "Pause movie GIF";
    }

    function stopMovie() {
      movie.hidden = true;
      movie.removeAttribute("src");
      playback.textContent = "Play movie GIF";
      movieStatus.textContent = "Movie GIF paused.";
    }

    movie.addEventListener("load", function () { movieStatus.textContent = ""; });
    movie.addEventListener("error", function () {
      stopMovie();
      movieStatus.textContent = "The movie GIF could not load. You can view it using the Tenor link.";
    });

    function openTicket() {
      restoreBoard(false);
      clearRotation();
      dialog.showModal();
      close.focus();
      if (!motion.matches) playMovie();
      else movieStatus.textContent = "Animation is paused for reduced motion. Choose Play movie GIF to watch.";
    }

    dialog.addEventListener("click", function (event) {
      if (event.target === dialog) dialog.close();
    });
    dialog.addEventListener("keydown", function (event) {
      if (event.key !== "Escape") return;
      event.preventDefault();
      dialog.close();
    });
    dialog.addEventListener("close", function () {
      stopMovie();
      if (!suspended) ticket.focus({ preventScroll: true });
      resumeRotation();
    });

    function unlock() {
      controls.hidden = false;
      menu.hidden = false;
      ticket.hidden = false;
    }

    function clearRotation() {
      clearInterval(timer);
      timer = null;
    }

    function resumeRotation() {
      clearRotation();
      if (motion.matches || !ready || suspended || doc.hidden || pending || effect ||
          board.classList.contains("is-pong") || dialog.open || titles.length < 2) return;
      timer = setInterval(changeTitle, 7000);
    }

    function restoreBoard(resume) {
      requested = null;
      if (effect) effect.finish(false);
      if (pongFinish) pongFinish();
      if (resume !== false) {
        status.textContent = "Back to the regular board.";
        resumeRotation();
      }
    }

    function requestEffect(mode) {
      if (mode === "night") {
        controls.hidden = false;
        menu.hidden = false;
      } else unlock();
      if (dialog.open) return;
      if (!ready || pending) {
        requested = mode;
        status.textContent = "Your surprise will start when the tiles finish changing.";
        return;
      }
      if (board.classList.contains("is-pong")) {
        status.textContent = "Pong is playing. Choose Restore board to stop it, or try again after the match.";
        return;
      }
      if (mode === "snake" && motion.matches) {
        status.textContent = "Snake is disabled while reduced motion is on.";
        return;
      }
      restoreBoard(false);
      clearRotation();
      var normal = rows.map(function (cells) { return cells.map(function (c) { return c.cur; }); });
      var label = board.getAttribute("aria-label");
      var tick = null, end = null, finished = false;
      var score = 0;
      var current = { finish: finish };
      effect = current;
      board.classList.add("is-" + mode);

      function finish(resume) {
        if (finished) return;
        finished = true;
        clearInterval(tick);
        clearTimeout(end);
        rows.forEach(function (cells, row) {
          cells.forEach(function (c, column) { paintVbCell(c, normal[row][column]); });
        });
        board.classList.remove("is-" + mode);
        board.setAttribute("aria-label", label);
        directions.hidden = true;
        effect = null;
        status.textContent = mode === "snake" ? "Snake ended. Score: " + score + "." : "Back to the regular board.";
        if (resume !== false) resumeRotation();
      }

      if (mode === "snake") {
        var snake = [[4, 1], [3, 1], [2, 1]];
        var dx = 1, dy = 0, nextX = 1, nextY = 0, turned = false;
        var food;
        directions.hidden = false;
        current.turn = function (x, y) {
          if (turned || (x === -dx && y === -dy)) return;
          nextX = x;
          nextY = y;
          turned = true;
        };
        function placeFood() {
          var free = [];
          rows.forEach(function (cells, row) {
            cells.forEach(function (c, column) {
              if (!snake.some(function (part) { return part[0] === column && part[1] === row; })) free.push([column, row]);
            });
          });
          if (!free.length) { finish(); return; }
          food = free[Math.floor(Math.random() * free.length)];
        }
        function drawSnake() {
          rows.forEach(function (cells, row) {
            cells.forEach(function (c, column) {
              var body = snake.some(function (part) { return part[0] === column && part[1] === row; });
              var snack = food[0] === column && food[1] === row;
              paintVbCell(c, "\u00a0", body ? "#c9a15a" : snack ? "#f3f2ee" : null);
            });
          });
        }
        function moveSnake() {
          dx = nextX;
          dy = nextY;
          turned = false;
          var head = [(snake[0][0] + dx + vbColumns) % vbColumns, (snake[0][1] + dy + rows.length) % rows.length];
          var eating = head[0] === food[0] && head[1] === food[1];
          var occupied = eating ? snake : snake.slice(0, -1);
          if (occupied.some(function (part) { return part[0] === head[0] && part[1] === head[1]; })) { finish(); return; }
          snake.unshift(head);
          if (eating) {
            score++;
            placeFood();
            status.textContent = "Snake score: " + score + ".";
          } else snake.pop();
          if (!finished) drawSnake();
        }
        board.setAttribute("aria-label", "Snake easter egg. Use arrow keys or the direction buttons. Edges wrap.");
        status.textContent = "Snake: score 0. Use arrows or buttons; edges wrap. The game lasts up to 20 seconds.";
        placeFood();
        drawSnake();
        tick = setInterval(moveSnake, 240);
        end = setTimeout(finish, 20000);
        board.scrollIntoView({ block: "center", behavior: "smooth" });
        quit.focus({ preventScroll: true });
      } else if (mode === "celebration") {
        board.setAttribute("aria-label", "Celebration easter egg: a gold wave across the board.");
        status.textContent = "A little gold celebration.";
        var column = 0;
        function wave() {
          rows.forEach(function (cells, row) {
            cells.forEach(function (c, i) {
              paintVbCell(c, normal[row][i], motion.matches || (i >= column - 2 && i <= column) ? "#c9a15a" : null);
            });
          });
          column++;
        }
        wave();
        if (!motion.matches) tick = setInterval(wave, 90);
        end = setTimeout(finish, 3000);
      } else {
        var message = mode === "night" ?
          ["STILL MAKING THINGS", "AFTER HOURS", "IDEAS NEVER CLOCK OUT", ""] :
          ["YOU FOUND", "THE CREATIVE", "DEPARTMENT", "WELCOME INSIDE"];
        board.setAttribute("aria-label", message.join(" ").trim());
        rows.forEach(function (cells, row) {
          var text = padCenter(message[row], vbColumns);
          cells.forEach(function (c, i) { paintVbCell(c, text[i] === " " ? "\u00a0" : text[i]); });
        });
        status.textContent = mode === "night" ? "Still making things. An after-hours surprise." : "You found the creative department!";
        end = setTimeout(finish, 7000);
      }
    }

    function changeTitle() {
      if (pending || effect || suspended || doc.hidden || dialog.open) return;
      if (Math.random() < 0.1) {
        clearRotation();
        pongFinish = playVbPong(board, rows, function () { pongFinish = null; resumeRotation(); });
        return;
      }
      idx = (idx + 1) % titles.length;
      pending = titleCells.length;
      titleCells.forEach(function (cells, i) {
        flipVbRow(cells, padCenter(titles[idx][i], vbColumns), false, function () {
          pending--;
          if (!pending && requested) requestEffect(requested);
          else if (!pending && timer === null) resumeRotation();
        });
      });
    }

    var wordmark = doc.querySelector(".site-header .wordmark");
    if (wordmark) wordmark.addEventListener("click", function (event) {
      if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      event.preventDefault();
      window.scrollTo({ top: 0, behavior: motion.matches ? "instant" : "smooth" });
      clearTimeout(tapTimer);
      taps++;
      if (taps === 5) { taps = 0; requestEffect("secret"); }
      else tapTimer = setTimeout(function () { taps = 0; }, 3000);
    });

    doc.addEventListener("keydown", function (event) {
      if (event.defaultPrevented || event.metaKey || event.ctrlKey || event.altKey ||
          (event.target.closest && event.target.closest("input, textarea, select, [contenteditable], dialog"))) return;
      if (event.key === "Escape" && (effect || requested)) { event.preventDefault(); restoreBoard(); return; }
      var arrows = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] };
      if (effect && effect.turn && arrows[event.key]) {
        event.preventDefault();
        effect.turn.apply(null, arrows[event.key]);
        return;
      }
      if (event.key.length !== 1) { keys = ""; return; }
      keys = (keys + event.key.toUpperCase()).slice(-6);
      if (keys.endsWith("SNAKE")) { keys = ""; requestEffect("snake"); }
      else if (keys.endsWith("GOLD")) { keys = ""; requestEffect("celebration"); }
      else if (keys.endsWith("TICKET")) { keys = ""; unlock(); openTicket(); }
    });

    function suspend(event) {
      suspended = true;
      clearRotation();
      clearTimeout(tapTimer);
      taps = 0;
      keys = "";
      restoreBoard(false);
      if (dialog.open) dialog.close();
    }
    window.addEventListener("pagehide", suspend);
    window.addEventListener("pageshow", function () { suspended = false; resumeRotation(); });
    doc.addEventListener("visibilitychange", function () {
      if (doc.hidden) suspend();
      else { suspended = false; resumeRotation(); }
    });
    motion.addEventListener("change", function () {
      if (motion.matches) {
        clearRotation();
        restoreBoard(false);
        stopMovie();
      } else resumeRotation();
    });

    function activateBoard() {
      ready = true;
      if (Math.random() < 0.05) {
        controls.hidden = false;
        ticket.hidden = false;
      }
      var hour = new Date().getHours();
      if (requested) requestEffect(requested);
      else if (!motion.matches && !suspended && !doc.hidden && (hour >= 22 || hour < 5) && Math.random() < 0.25) requestEffect("night");
      else resumeRotation();
    }

    if (reduce) { activateBoard(); return; }

    function revealBoard() {
      var remaining = titleCells.length + 1;
      function rowComplete() {
        remaining--;
        if (!remaining) activateBoard();
      }
      flipVbRow(nameCells, nameText, true, rowComplete, 50);
      titleCells.forEach(function (cells, i) {
        flipVbRow(cells, padCenter(titles[0][i], vbColumns), true, rowComplete, 50);
      });
    }

    var observer = new IntersectionObserver(function (entries) {
      if (!entries[0].isIntersecting) return;
      observer.unobserve(board);
      setTimeout(revealBoard, 700);
    }, { threshold: 0.15 });
    observer.observe(board);
  }

  function initVbHeadings() {
    var observer = reduce ? null : new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (!entry.isIntersecting) return;
        var heading = entry.target;
        flipVbRow(heading._vbCells, heading._vbText, true);
        observer.unobserve(heading);
      });
    }, { threshold: 0.2 });

    all(".vb-heading").forEach(function (heading) {
      var text = heading.textContent.trim();
      var label = doc.createElement("span");
      label.className = "vb-heading-label";
      label.textContent = text;
      var board = doc.createElement("span");
      board.className = "vestaboard";
      board.setAttribute("aria-hidden", "true");
      var row = doc.createElement("span");
      row.className = "vb-row";
      board.appendChild(row);
      heading.textContent = "";
      heading.appendChild(label);
      heading.appendChild(board);
      heading.classList.add("is-vb-heading");
      heading._vbText = padCenter(text, vbColumns);
      heading._vbCells = buildVbRow(row, heading._vbText);
      if (observer) observer.observe(heading);
    });
  }

  /* ---------- Scroll progress bar + auto-hiding header ---------- */

  function initScroll() {
    var bar = doc.createElement("div");
    bar.className = "scroll-progress";
    bar.setAttribute("aria-hidden", "true");
    doc.body.appendChild(bar);

    var header = doc.querySelector(".site-header");
    var nav = doc.querySelector(".nav");
    var lastY = window.scrollY;
    var ticking = false;

    function update() {
      var y = window.scrollY;
      var max = root.scrollHeight - window.innerHeight;
      bar.style.transform = "scaleX(" + (max > 0 ? clamp(y / max, 0, 1) : 0) + ")";
      if (header) {
        var menuOpen = nav && nav.classList.contains("open");
        if (y > 120 && y > lastY + 4 && !menuOpen) header.classList.add("is-hidden");
        else if (y < lastY - 4 || y <= 120) header.classList.remove("is-hidden");
      }
      lastY = y;
      ticking = false;
    }
    window.addEventListener("scroll", function () {
      if (!ticking) { ticking = true; requestAnimationFrame(update); }
    }, { passive: true });
    update();
  }

  /* ---------- Marquee: two opposing rows, steered by scroll, hover and drag ---------- */

  function initMarquee() {
    var marquee = doc.querySelector(".marquee");
    if (!marquee || reduce) return;

    var rows = all(".marquee-track", marquee).map(function (track) {
      var set = Array.prototype.slice.call(track.children);
      var width = track.scrollWidth;
      // Repeat the set enough times that the row never runs out on wide screens.
      for (var n = 0; n < Math.ceil(window.innerWidth / width) + 1; n++) {
        set.forEach(function (child) { track.appendChild(child.cloneNode(true)); });
      }
      return { el: track, width: width, dir: parseFloat(track.getAttribute("data-dir")) || -1, pos: 0 };
    });

    var BASE = 0.7;          // px per frame at rest
    var hovered = false;
    var dragging = false;
    var dragVel = 0;         // px per frame, from the last drag movement
    var lastX = 0;
    var scrollVel = 0;
    var lastY = window.scrollY;
    var inView = true;

    // Scrolling pushes the top row one way and the bottom row the other.
    window.addEventListener("scroll", function () {
      var dy = window.scrollY - lastY;
      lastY = window.scrollY;
      scrollVel = clamp(scrollVel + dy * 0.08, -20, 20);
    }, { passive: true });

    marquee.addEventListener("mouseenter", function () { hovered = true; });
    marquee.addEventListener("mouseleave", function () { hovered = false; });

    marquee.addEventListener("pointerdown", function (e) {
      dragging = true;
      lastX = e.clientX;
      dragVel = 0;
      marquee.classList.add("is-dragging");
      marquee.setPointerCapture(e.pointerId);
    });
    marquee.addEventListener("pointermove", function (e) {
      if (!dragging) return;
      dragVel = e.clientX - lastX;
      lastX = e.clientX;
      // The row follows the pointer 1:1 while dragging (pos grows as content moves left).
      rows.forEach(function (row) { row.pos -= dragVel; });
    });
    function endDrag() {
      dragging = false;
      marquee.classList.remove("is-dragging");
    }
    marquee.addEventListener("pointerup", endDrag);
    marquee.addEventListener("pointercancel", endDrag);

    new IntersectionObserver(function (entries) {
      inView = entries[0].isIntersecting;
    }).observe(marquee);

    var speed = 1;           // eases toward 0.3 while hovered, 1 otherwise
    var skew = 0;

    (function tick() {
      requestAnimationFrame(tick);
      if (!inView) return;

      speed = lerp(speed, hovered ? 0.3 : 1, 0.08);
      scrollVel *= 0.92;
      if (!dragging) dragVel *= 0.94;

      var skewTarget = dragging ? dragVel * 0.3 : -scrollVel * 0.15;
      rows.forEach(function (row) {
        // move = screen-space px this frame (negative = left). dir -1 drifts left, +1 drifts right.
        // Scrolling down speeds each row along its own direction; releasing a drag adds inertia.
        var move = dragging ? 0 : row.dir * (BASE * speed + scrollVel * 0.5) + dragVel;
        // pos increases as the row moves left, so subtract.
        row.pos = (((row.pos - move) % row.width) + row.width) % row.width;
        row.el.style.transform = "translate3d(" + -row.pos + "px,0,0)";
      });
      skew = lerp(skew, clamp(skewTarget, -8, 8), 0.15);
      marquee.style.setProperty("--skew", skew.toFixed(2) + "deg");
    })();
  }

  /* ---------- Magnetic buttons and hero spotlight ---------- */

  var needFrame = null;
  var frameFns = [];

  function requestFrame() {
    if (needFrame) return;
    needFrame = requestAnimationFrame(function () {
      needFrame = null;
      var again = false;
      frameFns.forEach(function (fn) { if (fn()) again = true; });
      if (again) requestFrame();
    });
  }

  function initMagnetic() {
    all("[data-magnetic]").forEach(function (el) {
      el.addEventListener("mousemove", function (e) {
        var r = el.getBoundingClientRect();
        var dx = e.clientX - (r.left + r.width / 2);
        var dy = e.clientY - (r.top + r.height / 2);
        el.style.transform = "translate(" + dx * 0.25 + "px," + dy * 0.35 + "px)";
      });
      el.addEventListener("mouseleave", function () { el.style.transform = ""; });
    });
  }

  function initSpotlight() {
    var hero = doc.querySelector(".hero");
    if (!hero) return;
    var spot = doc.createElement("div");
    spot.className = "spotlight";
    spot.setAttribute("aria-hidden", "true");
    doc.body.appendChild(spot);
    hero.addEventListener("mousemove", function (e) {
      spot.style.setProperty("--mx", e.clientX + "px");
      spot.style.setProperty("--my", e.clientY + "px");
      spot.classList.add("is-lit");
    });
    hero.addEventListener("mouseleave", function () { spot.classList.remove("is-lit"); });
  }

  /* ---------- Work: list view with hover preview, or card grid ---------- */

  function initWork() {
    var section = doc.getElementById("work");
    var grid = section && section.querySelector(".work-grid");
    var toggle = section && section.querySelector(".view-toggle");
    if (!grid) return;

    var cards = all(".work-card", grid);

    // Card tilt + cursor-following sheen (grid view).
    if (finePointer && !reduce) {
      cards.forEach(function (card) {
        card.addEventListener("mousemove", function (e) {
          var r = card.getBoundingClientRect();
          var px = (e.clientX - r.left) / r.width;
          var py = (e.clientY - r.top) / r.height;
          card.style.setProperty("--ry", (px - 0.5) * 8 + "deg");
          card.style.setProperty("--rx", (0.5 - py) * 8 + "deg");
          card.style.setProperty("--sx", px * 100 + "%");
          card.style.setProperty("--sy", py * 100 + "%");
        });
        card.addEventListener("mouseleave", function () {
          card.style.removeProperty("--rx");
          card.style.removeProperty("--ry");
        });
      });
    }

    // List view is only for devices that can hover; touch keeps the grid.
    if (!finePointer) return;

    var list = doc.createElement("div");
    list.className = "work-list";
    var preview = doc.createElement("div");
    preview.className = "work-preview";
    preview.setAttribute("aria-hidden", "true");
    var previewInner = doc.createElement("div");
    previewInner.className = "work-preview-inner";
    preview.appendChild(previewInner);

    var rows = cards.map(function (card, i) {
      var row = doc.createElement("a");
      row.className = "work-row";
      row.href = card.getAttribute("href");
      row.style.setProperty("--d", i * 70 + "ms");
      row.setAttribute("data-reveal", "");

      var idx = doc.createElement("span");
      idx.className = "work-idx";
      idx.textContent = (i < 9 ? "0" : "") + (i + 1);
      var title = doc.createElement("span");
      title.className = "work-title";
      title.textContent = card.querySelector("h3").textContent;
      var tag = doc.createElement("span");
      tag.className = "work-tag";
      tag.textContent = card.getAttribute("data-tag") || "";
      var arrow = doc.createElement("span");
      arrow.className = "work-arrow";
      arrow.setAttribute("aria-hidden", "true");
      arrow.textContent = "→";
      [idx, title, tag, arrow].forEach(function (el) { row.appendChild(el); });
      list.appendChild(row);

      var img = doc.createElement("img");
      img.src = card.getAttribute("data-preview");
      img.alt = "";
      img.decoding = "async";
      previewInner.appendChild(img);
      row._img = img;
      return row;
    });

    grid.parentNode.insertBefore(list, grid.nextSibling);
    doc.body.appendChild(preview);

    var cur = { x: 0, y: 0, rot: 0 };
    var target = { x: 0, y: 0 };
    var active = null;

    function place(x, y) {
      var w = preview.offsetWidth, h = preview.offsetHeight;
      target.x = clamp(x + 32, 16, window.innerWidth - w - 16);
      target.y = clamp(y - h / 2, 16, window.innerHeight - h - 16);
    }

    frameFns.push(function () {
      var speed = reduce ? 1 : 0.14;
      var dx = target.x - cur.x;
      cur.x = lerp(cur.x, target.x, speed);
      cur.y = lerp(cur.y, target.y, speed);
      cur.rot = lerp(cur.rot, clamp(dx * 0.05, -9, 9), 0.2);
      preview.style.transform =
        "translate3d(" + cur.x + "px," + cur.y + "px,0) rotate(" + (reduce ? 0 : cur.rot) + "deg)";
      return Math.abs(dx) > 0.1 || Math.abs(target.y - cur.y) > 0.1 || Math.abs(cur.rot) > 0.05;
    });

    function show(row) {
      if (active === row) return;
      active = row;
      rows.forEach(function (r) { r._img.classList.toggle("on", r === row); });
      list.classList.add("has-active");
      preview.classList.add("on");
    }
    function hide() {
      active = null;
      list.classList.remove("has-active");
      preview.classList.remove("on");
    }

    rows.forEach(function (row) {
      row.addEventListener("mouseenter", function (e) {
        if (!preview.classList.contains("on")) {
          // Start at the pointer so the preview doesn't fly in from a corner.
          place(e.clientX, e.clientY);
          cur.x = target.x;
          cur.y = target.y;
        }
        show(row);
      });
      row.addEventListener("mousemove", function (e) {
        place(e.clientX, e.clientY);
        requestFrame();
      });
      row.addEventListener("mouseleave", hide);
      row.addEventListener("focus", function () {
        if (!row.matches(":focus-visible")) return;
        var r = row.getBoundingClientRect();
        place(r.right - 360, r.top + r.height / 2);
        show(row);
        requestFrame();
      });
      row.addEventListener("blur", hide);
    });
    window.addEventListener("scroll", hide, { passive: true });

    // List/Grid switch, remembered between visits.
    var view = "list";
    try { view = localStorage.getItem("work-view") || "list"; } catch (e) { /* private mode */ }
    function setView(v) {
      view = v;
      section.setAttribute("data-view", v);
      if (toggle) {
        all("button", toggle).forEach(function (b) {
          b.setAttribute("aria-pressed", b.getAttribute("data-view") === v ? "true" : "false");
        });
      }
      hide();
      try { localStorage.setItem("work-view", v); } catch (e) { /* private mode */ }
    }
    if (toggle) {
      toggle.hidden = false;
      toggle.addEventListener("click", function (e) {
        var btn = e.target.closest("button");
        if (btn) setView(btn.getAttribute("data-view"));
      });
    }
    setView(view);
    list.classList.add("is-ready");
  }

  /* ---------- Experience: sheen follows the pointer over each role ---------- */

  function initExperience() {
    all(".exp-item summary").forEach(function (summary) {
      summary.addEventListener("mousemove", function (e) {
        var r = summary.getBoundingClientRect();
        summary.style.setProperty("--sx", e.clientX - r.left + "px");
        summary.style.setProperty("--sy", e.clientY - r.top + "px");
      });
    });
  }

  /* ---------- Fade out before navigating to another page ---------- */

  function initPageExit() {
    doc.addEventListener("click", function (e) {
      var a = e.target.closest && e.target.closest("a[href]");
      if (!a || e.defaultPrevented || e.button !== 0) return;
      if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      if (a.target && a.target !== "_self") return;
      var url = new URL(a.href, location.href);
      if (["http:", "https:", "file:"].indexOf(url.protocol) < 0) return;
      if (url.origin !== location.origin || url.pathname === location.pathname) return;
      e.preventDefault();
      doc.body.classList.add("is-leaving");
      setTimeout(function () { location.href = a.href; }, 260);
    });
    // Back/forward cache can restore the page in its faded-out state.
    window.addEventListener("pageshow", function () { doc.body.classList.remove("is-leaving"); });
  }

  /* ---------- Boot ---------- */

  function boot() {
    initVestaboard();
    initVbHeadings();
    initWork(); // builds the list rows, so it must run before initReveals() observes them
    initReveals();
    initScroll();
    initMarquee();
    if (!reduce) initPageExit();
    if (finePointer) {
      initMagnetic();
      initSpotlight();
      initExperience();
    }
  }

  if (doc.readyState === "loading") doc.addEventListener("DOMContentLoaded", boot);
  else boot();
})();
