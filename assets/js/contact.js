(function () {
  var form = document.getElementById("contact-form");
  if (!form) return;

  var endpoint = form.dataset.endpoint;
  var siteKey = form.dataset.siteKey;
  var fields = form.querySelector("fieldset");
  var status = form.querySelector(".contact-status");
  var widget = form.querySelector(".g-recaptcha");
  var button = form.querySelector('button[type="submit"]');
  var pendingId = "";
  var responseTimer;
  var widgetId;

  if (!/^https:\/\/script\.google\.com\/(?:macros\/s|a\/macros\/stevendegroote\.com\/s)\/[a-zA-Z0-9_-]+\/exec$/.test(endpoint) || !siteKey) return;

  form.action = endpoint;
  var responseFrame = document.createElement("iframe");
  responseFrame.name = "contact-response";
  responseFrame.hidden = true;
  responseFrame.title = "Contact form response";
  form.appendChild(responseFrame);
  form.target = responseFrame.name;
  var submissionId = document.createElement("input");
  submissionId.type = "hidden";
  submissionId.name = "submission-id";
  form.appendChild(submissionId);
  window.addEventListener("message", function (event) {
    if (!/^https:\/\/(?:[a-z0-9-]+-)?script\.googleusercontent\.com$/.test(event.origin) ||
        !pendingId || !event.data || event.data.type !== "portfolio-contact-result" ||
        event.data.submissionId !== pendingId ||
        typeof event.data.success !== "boolean" || typeof event.data.message !== "string") return;
    window.clearTimeout(responseTimer);
    pendingId = "";
    if (event.data.success) {
      window.location.assign("thank-you.html");
    } else {
      window.grecaptcha.reset(widgetId);
      button.disabled = false;
      status.textContent = event.data.message;
    }
  });
  var script = document.createElement("script");
  script.src = "https://www.google.com/recaptcha/api.js?onload=contactRecaptchaReady&render=explicit";
  script.async = true;
  window.contactRecaptchaReady = function () {
    try {
      widgetId = window.grecaptcha.render(widget, {
        sitekey: siteKey,
        theme: widget.dataset.theme || "light"
      });
      fields.disabled = false;
      status.textContent = "Complete the verification before sending your message.";
      form.addEventListener("submit", function (event) {
        if (pendingId) {
          event.preventDefault();
          return;
        }
        if (!window.grecaptcha.getResponse(widgetId)) {
          event.preventDefault();
          status.textContent = "Please complete the reCAPTCHA verification before sending.";
          return;
        }
        pendingId = window.crypto.randomUUID();
        submissionId.value = pendingId;
        button.disabled = true;
        status.textContent = "Sending your message...";
        responseTimer = window.setTimeout(function () {
          pendingId = "";
          window.grecaptcha.reset(widgetId);
          button.disabled = false;
          status.textContent = "Could not confirm delivery. Please check your connection or email me directly.";
        }, 60000);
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
