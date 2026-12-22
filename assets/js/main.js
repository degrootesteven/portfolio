// Mobile nav toggle. No framework needed for a site this size.
document.addEventListener("DOMContentLoaded", function () {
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
  if (!toggle || !nav) return;
  ["contextmenu", "dragstart"].forEach(function (type) {
    document.addEventListener(type, function (event) {
      if (event.target.tagName === "IMG") event.preventDefault();
    });
  });


  toggle.addEventListener("click", function () {
    var isOpen = nav.classList.toggle("open");
    toggle.setAttribute("aria-expanded", isOpen ? "true" : "false");
  });
});
