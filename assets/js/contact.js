(function () {
  var form = document.getElementById("contact-form");
  if (!form) return;

  var endpoint = form.dataset.endpoint;
  var siteKey = form.dataset.siteKey;
  var fields = form.querySelector("fieldset");
  var status = form.querySelector(".contact-status");
  var widget = form.querySelector(".g-recaptcha");

  if (!/^https:\/\/script\.google\.com\/(?:macros\/s|a\/macros\/stevendegroote\.com\/s)\/[a-zA-Z0-9_-]+\/exec$/.test(endpoint) || !siteKey) return;

  form.action = endpoint;
  var script = document.createElement("script");
  script.src = "https://www.google.com/recaptcha/api.js?onload=contactRecaptchaReady&render=explicit";
  script.async = true;
  window.contactRecaptchaReady = function () {
    try {
      var widgetId = window.grecaptcha.render(widget, {
        sitekey: siteKey,
        theme: widget.dataset.theme || "light"
      });
      fields.disabled = false;
      status.textContent = "Complete the verification before sending your message.";
      form.addEventListener("submit", function (event) {
        if (!window.grecaptcha.getResponse(widgetId)) {
          event.preventDefault();
          status.textContent = "Please complete the reCAPTCHA verification before sending.";
        }
      });
    } catch (error) {
      console.error("Could not initialize contact verification.", error);
      status.textContent = "Verification could not load. Please email me directly.";
    }
  };
  script.onerror = function () {
    status.textContent = "Verification could not load. Please email me directly.";
  };
  document.head.appendChild(script);
})();
