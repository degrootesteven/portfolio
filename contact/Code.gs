var CONTACT_RECIPIENT = "contact@stevendegroote.com";
var ALLOWED_HOSTS = ["degrootesteven.github.io", "stevendegroote.com", "www.stevendegroote.com"];
var RATE_LIMIT = 30;
var RATE_WINDOW_MS = 60 * 60 * 1000;

function doPost(event) {
  var submissionId = "";
  try {
    var parameters = event && event.parameters;
    submissionId = singleValue_(parameters, "submission-id");
    if (submissionId && !/^[a-f0-9-]{36}$/.test(submissionId)) {
      throw new Error("Invalid submission ID.");
    }
    var name = singleValue_(parameters, "name").trim();
    var email = singleValue_(parameters, "email").trim();
    var message = singleValue_(parameters, "message").trim();
    var website = singleValue_(parameters, "website");
    var token = singleValue_(parameters, "g-recaptcha-response");

    if (!name || name.length > 100 || !message || message.length > 5000 ||
        email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ||
        website || !token || token.length > 4096) {
      return result_("Please check the form and verification, then try again.", submissionId);
    }
    if (!allowAttempt_()) {
      return result_("The form is temporarily busy. Please try again later or email me directly.", submissionId);
    }

    var secret = PropertiesService.getScriptProperties().getProperty("RECAPTCHA_SECRET");
    if (!secret) throw new Error("Missing RECAPTCHA_SECRET script property.");

    var response = UrlFetchApp.fetch("https://www.google.com/recaptcha/api/siteverify", {
      method: "post",
      payload: { secret: secret, response: token },
      muteHttpExceptions: true
    });
    if (response.getResponseCode() !== 200) throw new Error("reCAPTCHA verification request failed.");
    var verification = JSON.parse(response.getContentText());
    if (verification.success !== true || ALLOWED_HOSTS.indexOf(verification.hostname) === -1) {
      return result_("Verification failed. Please return to the form and try again.", submissionId);
    }

    MailApp.sendEmail({
      to: CONTACT_RECIPIENT,
      replyTo: email,
      subject: "New portfolio contact message",
      body: "Name: " + name + "\nEmail: " + email + "\n\n" + message
    });
    return result_("Thank you. Your message has been sent.", submissionId, true);
  } catch (error) {
    console.error("Contact form processing failed: " + error.message);
    return result_("Sorry, your message could not be sent. Please email me directly.", submissionId);
  }
}

function singleValue_(parameters, name) {
  if (!parameters || !Object.prototype.hasOwnProperty.call(parameters, name)) return "";
  var values = parameters[name];
  if (!Array.isArray(values) || values.length !== 1 || typeof values[0] !== "string") {
    throw new Error("Invalid form field: " + name);
  }
  return values[0];
}

function allowAttempt_() {
  var lock = LockService.getScriptLock();
  if (!lock.tryLock(5000)) throw new Error("Could not acquire contact rate-limit lock.");
  try {
    var properties = PropertiesService.getScriptProperties();
    var now = Date.now();
    var start = Number(properties.getProperty("CONTACT_RATE_START"));
    var count = Number(properties.getProperty("CONTACT_RATE_COUNT"));
    if (!start || !Number.isFinite(count) || count < 0 || now - start >= RATE_WINDOW_MS || now < start) {
      start = now;
      count = 0;
    }
    if (count >= RATE_LIMIT) return false;
    properties.setProperties({
      CONTACT_RATE_START: String(start),
      CONTACT_RATE_COUNT: String(count + 1)
    });
    return true;
  } finally {
    lock.releaseLock();
  }
}

function result_(message, submissionId, success) {
  var notification = submissionId ? "<script>var result=" + JSON.stringify({
    type: "portfolio-contact-result",
    submissionId: submissionId,
    success: success === true,
    message: message
  }).replace(/</g, "\\u003c") + ";" +
    JSON.stringify(ALLOWED_HOSTS) + '.forEach(function(host){window.top.postMessage(result,"https://"+host);});</script>' : "";
  return HtmlService.createHtmlOutput(
    '<!doctype html><html lang="en"><head><meta name="viewport" content="width=device-width, initial-scale=1">' +
    '<title>Contact Steven De Groote</title></head><body style="background:#0b0b0d;color:#f3f2ee;' +
    'font:16px/1.6 sans-serif;padding:3rem 1.5rem;max-width:40rem;margin:auto">' +
    "<h1>Contact</h1><p>" + message + '</p><p><a style="color:#e5c27e" ' +
    'target="_top" href="https://degrootesteven.github.io/portfolio/#contact">Return to the portfolio</a> or ' +
    '<a style="color:#e5c27e" href="mailto:contact@stevendegroote.com">email me directly</a>.</p>' +
    notification + '</body></html>'
  ).setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL);
}
