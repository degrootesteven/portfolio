// Shared navigation and case-study galleries.
document.addEventListener("DOMContentLoaded", function () {
  var backgroundMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
  var backgroundBoard = document.createElement("canvas");
  backgroundBoard.className = "background-board";
  backgroundBoard.setAttribute("aria-hidden", "true");
  var backgroundContext = backgroundBoard.getContext("2d");
  if (backgroundContext) {
    document.body.prepend(backgroundBoard);
    var backgroundCells = new Map();
    var backgroundFrame = null;
    var backgroundColors = ["rgba(201, 161, 90, 0.22)", "rgba(110, 139, 119, 0.22)", "rgba(115, 129, 165, 0.22)"];

    function resizeBackgroundBoard() {
      var scale = Math.min(window.devicePixelRatio || 1, 2);
      backgroundBoard.width = Math.ceil(window.innerWidth * scale);
      backgroundBoard.height = Math.ceil(window.innerHeight * scale);
      backgroundContext.setTransform(scale, 0, 0, scale, 0, 0);
      backgroundCells.clear();
    }

    function drawBackgroundBoard(now) {
      backgroundContext.clearRect(0, 0, window.innerWidth, window.innerHeight);
      backgroundCells.forEach(function (cell, key) {
        var progress = (now - cell.started) / 800;
        if (progress >= 1) {
          backgroundCells.delete(key);
          return;
        }
        var x = cell.column * 56;
        var y = cell.row * 72;
        var fade = Math.min(1, (1 - progress) * 3);
        var flip = Math.abs(Math.cos(progress * Math.PI * 3));
        backgroundContext.globalAlpha = fade;
        backgroundContext.fillStyle = "rgba(8, 8, 10, 0.65)";
        backgroundContext.fillRect(x, y, 52, 68);
        backgroundContext.fillStyle = backgroundColors[cell.color];
        backgroundContext.fillRect(x, y + 34 - 33 * flip, 52, 33 * flip);
        backgroundContext.fillRect(x, y + 35, 52, 33);
      });
      backgroundContext.globalAlpha = 1;
      backgroundFrame = backgroundCells.size ? requestAnimationFrame(drawBackgroundBoard) : null;
    }

    function moveBackgroundBoard(event) {
      if (backgroundMotion.matches || event.pointerType === "touch") return;
      var column = Math.floor(event.clientX / 56);
      var row = Math.floor(event.clientY / 72);
      var key = column + ":" + row;
      if (backgroundCells.has(key)) return;
      backgroundCells.set(key, {
        column: column,
        row: row,
        started: performance.now(),
        color: Math.floor(Math.random() * backgroundColors.length)
      });
      if (backgroundFrame === null) backgroundFrame = requestAnimationFrame(drawBackgroundBoard);
    }

    function updateBackgroundMotion() {
      if (!backgroundMotion.matches) return;
      if (backgroundFrame !== null) cancelAnimationFrame(backgroundFrame);
      backgroundFrame = null;
      backgroundCells.clear();
      backgroundContext.clearRect(0, 0, window.innerWidth, window.innerHeight);
    }

    resizeBackgroundBoard();
    window.addEventListener("resize", resizeBackgroundBoard, { passive: true });
    window.addEventListener("pointermove", moveBackgroundBoard, { passive: true });
    backgroundMotion.addEventListener("change", updateBackgroundMotion);
  }

  function renderStaticBoard(element, className) {
    var name = element.textContent.trim();
    var board = document.createElement("span");
    board.className = className;
    board.setAttribute("aria-hidden", "true");
    name.toUpperCase().split("").forEach(function (letter) {
      var cell = document.createElement("span");
      cell.className = "vb-cell";
      var face = document.createElement("span");
      face.className = "vb-face";
      face.textContent = letter === " " ? "\u00a0" : letter;
      cell.appendChild(face);
      board.appendChild(cell);
    });
    var label = document.createElement("span");
    label.className = "vb-heading-label";
    label.textContent = name;
    element.textContent = "";
    element.appendChild(label);
    element.appendChild(board);
  }

  document.querySelectorAll(".wordmark").forEach(function (wordmark) {
    wordmark.setAttribute("aria-label", wordmark.textContent.trim());
    renderStaticBoard(wordmark, "wordmark-board");
    wordmark.classList.add("is-vb-wordmark");
  });

  document.querySelectorAll(".case-stats .num, [data-board-readout]").forEach(function (readout) {
    renderStaticBoard(readout, "vb-readout");
  });

  var backToTop = document.createElement("button");
  backToTop.type = "button";
  backToTop.className = "back-to-top";
  backToTop.textContent = "\u2191 Back to top";
  backToTop.setAttribute("aria-label", "Back to top");
  backToTop.hidden = true;
  document.body.appendChild(backToTop);

  function updateBackToTop() {
    backToTop.hidden = window.scrollY <= 400;
  }

  backToTop.addEventListener("click", function () {
    var homeLink = document.querySelector(".site-header .wordmark");
    if (homeLink) homeLink.focus({ preventScroll: true });
    var reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    window.scrollTo({ top: 0, behavior: reducedMotion ? "instant" : "smooth" });
  });
  window.addEventListener("scroll", updateBackToTop, { passive: true });
  window.addEventListener("pageshow", updateBackToTop);
  updateBackToTop();

  var icon = document.querySelector('link[rel="icon"]');
  if (icon) {
    var staticIcon = icon.href;
    var motion = window.matchMedia("(prefers-reduced-motion: reduce)");
    var canvas = document.createElement("canvas");
    canvas.width = canvas.height = 64;
    var ctx = canvas.getContext("2d");
    var iconTimer = null;
    var iconColors = ["#b94b4b", "#c9a15a", "#4c8067", "#526e9e", "#754d83", "#d8773b"];

    function stopIcon() {
      clearTimeout(iconTimer);
      iconTimer = null;
      icon.type = "image/svg+xml";
      icon.href = staticIcon;
    }

    function animateIcon() {
      var step = 0;
      var lengths = [3 + Math.floor(Math.random() * 4), 3 + Math.floor(Math.random() * 4)];
      var previous = [-1, -1];

      function frame() {
        ctx.fillStyle = "#050506";
        ctx.fillRect(0, 0, 64, 64);
        ["S", "D"].forEach(function (letter, i) {
          var x = 3 + i * 30;
          ctx.fillStyle = "#1c1c20";
          ctx.fillRect(x, 8, 28, 48);
          if (step < lengths[i]) {
            var color = Math.floor(Math.random() * (iconColors.length - (previous[i] < 0 ? 0 : 1)));
            if (previous[i] >= 0 && color >= previous[i]) color++;
            previous[i] = color;
            var height = step % 2 ? 24 : 48;
            ctx.fillStyle = iconColors[color];
            ctx.fillRect(x, 32 - height / 2, 28, height);
          } else {
            ctx.fillStyle = "#f0ece0";
            ctx.font = "bold 38px 'Courier New', monospace";
            ctx.textAlign = "center";
            ctx.fillText(letter, x + 14, 45);
          }
          ctx.fillStyle = "rgba(5, 5, 6, 0.8)";
          ctx.fillRect(x, 32, 28, 1);
        });
        icon.type = "image/png";
        icon.href = canvas.toDataURL("image/png");
        step++;
        if (step <= Math.max.apply(null, lengths)) iconTimer = setTimeout(frame, 160);
        else {
          stopIcon();
          iconTimer = setTimeout(animateIcon, 7000);
        }
      }
      frame();
    }

    function updateIcon() {
      stopIcon();
      if (ctx && !motion.matches && !document.hidden) {
        iconTimer = setTimeout(animateIcon, 700);
      }
    }

    motion.addEventListener("change", updateIcon);
    document.addEventListener("visibilitychange", updateIcon);
    updateIcon();
  }

  var toggle = document.querySelector(".nav-toggle");
  var nav = document.querySelector(".nav");
  if (toggle && nav) {
    toggle.addEventListener("click", function () {
      var isOpen = nav.classList.toggle("open");
      toggle.setAttribute("aria-expanded", isOpen ? "true" : "false");
    });
  }

  ["contextmenu", "dragstart"].forEach(function (type) {
    document.addEventListener(type, function (event) {
      if (event.target.tagName === "IMG") event.preventDefault();
    });
  });

  document.querySelectorAll(".gallery-grid").forEach(function (gallery) {
    var images = Array.prototype.slice.call(gallery.querySelectorAll("img"));
    if (images.length < 2) return;

    var carousel = document.createElement("section");
    carousel.className = "gallery-carousel";
    carousel.setAttribute("aria-label", "Project image gallery");
    carousel.setAttribute("aria-roledescription", "carousel");

    var controls = document.createElement("div");
    controls.className = "gallery-controls";

    var playback = document.createElement("button");
    playback.type = "button";

    var previous = document.createElement("button");
    previous.type = "button";
    previous.textContent = "Previous";
    previous.setAttribute("aria-label", "Previous image");

    var status = document.createElement("span");
    status.className = "gallery-status";
    status.setAttribute("aria-live", "polite");
    status.setAttribute("aria-atomic", "true");

    var next = document.createElement("button");
    next.type = "button";
    next.textContent = "Next";
    next.setAttribute("aria-label", "Next image");

    controls.appendChild(playback);
    controls.appendChild(previous);
    controls.appendChild(status);
    controls.appendChild(next);

    var lightbox = document.createElement("dialog");
    lightbox.className = "gallery-lightbox";
    lightbox.setAttribute("aria-label", "Enlarged project image");
    var close = document.createElement("button");
    close.type = "button";
    close.className = "gallery-lightbox-close";
    close.textContent = "Close";
    var enlarged = document.createElement("img");
    lightbox.appendChild(close);
    lightbox.appendChild(enlarged);

    gallery.parentNode.insertBefore(carousel, gallery);
    carousel.appendChild(gallery);
    carousel.appendChild(controls);
    carousel.appendChild(lightbox);
    gallery.classList.add("is-carousel");

    var current = 0;
    var playing = !window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    var timer = null;
    var slides = images.map(function (image) {
      var slide = document.createElement("button");
      slide.type = "button";
      slide.className = "gallery-slide";
      slide.setAttribute("aria-label", "Enlarge image: " + image.alt);
      gallery.replaceChild(slide, image);
      slide.appendChild(image);
      slide.addEventListener("click", function () {
        stopTimer();
        enlarged.src = image.currentSrc || image.src;
        enlarged.alt = image.alt;
        lightbox.showModal();
      });
      return slide;
    });

    function stopTimer() {
      if (timer !== null) clearTimeout(timer);
      timer = null;
    }

    function updatePlayback() {
      stopTimer();
      playback.textContent = playing ? "Pause" : "Play";
      playback.setAttribute("aria-label", playing ? "Pause slideshow" : "Play slideshow");
      status.setAttribute("aria-live", playing ? "off" : "polite");
      if (playing && !document.hidden && !lightbox.open) {
        timer = setTimeout(function () {
          showImage(current + 1);
          updatePlayback();
        }, 5000);
      }
    }

    function pause() {
      if (!playing) return;
      playing = false;
      updatePlayback();
    }

    function showImage(index) {
      current = (index + images.length) % images.length;
      slides.forEach(function (slide, i) { slide.hidden = i !== current; });
      status.textContent = "Image " + (current + 1) + " of " + images.length;
    }

    playback.addEventListener("click", function () {
      playing = !playing;
      updatePlayback();
    });
    previous.addEventListener("click", function () { showImage(current - 1); });
    next.addEventListener("click", function () { showImage(current + 1); });
    carousel.addEventListener("mouseenter", pause);
    carousel.addEventListener("focusin", pause);
    carousel.addEventListener("keydown", function (event) {
      if (lightbox.open) return;
      if (event.key === "ArrowLeft") showImage(current - 1);
      else if (event.key === "ArrowRight") showImage(current + 1);
      else return;
      event.preventDefault();
    });
    close.addEventListener("click", function () { lightbox.close(); });
    lightbox.addEventListener("click", function (event) {
      if (event.target === lightbox) lightbox.close();
    });
    lightbox.addEventListener("close", function () {
      slides[current].focus();
      updatePlayback();
    });
    document.addEventListener("visibilitychange", updatePlayback);
    showImage(0);
    updatePlayback();
  });
});
