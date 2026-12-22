const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const root = path.join(__dirname, "..");
const serverSource = fs.readFileSync(path.join(root, "contact", "Code.gs"), "utf8");
const clientSource = fs.readFileSync(path.join(root, "assets", "js", "contact.js"), "utf8");

function server(options = {}) {
  const properties = new Map(options.secret === false ? [] : [["RECAPTCHA_SECRET", "private"]]);
  const sent = [];
  let calls = 0;
  const context = {
    console: { error() {} },
    PropertiesService: { getScriptProperties: () => ({
      getProperty: key => properties.get(key) || null,
      setProperties: values => Object.entries(values).forEach(([key, value]) => properties.set(key, value))
    }) },
    LockService: { getScriptLock: () => ({ tryLock: () => true, releaseLock() {} }) },
    UrlFetchApp: { fetch: () => {
      calls++;
      if (options.fetchError) throw new Error("network error");
      return {
        getResponseCode: () => 200,
        getContentText: () => JSON.stringify(options.verification || {
          success: true, hostname: "degrootesteven.github.io"
        })
      };
    } },
    MailApp: { sendEmail: email => {
      if (options.mailError) throw new Error("mail error");
      sent.push(email);
    } },
    HtmlService: {
      XFrameOptionsMode: { ALLOWALL: "ALLOWALL" },
      createHtmlOutput: html => ({
        setXFrameOptionsMode: () => html
      })
    }
  };
  vm.createContext(context);
  vm.runInContext(serverSource, context);
  const request = overrides => ({ parameters: {
    name: ["Alex"], email: ["alex@example.com"], message: ["Hello"],
    website: [""], "g-recaptcha-response": ["token"], ...overrides
  } });
  return { context, sent, request, calls: () => calls };
}

test("valid verified submission sends to the fixed recipient with a reply-to", () => {
  const app = server();
  const result = app.context.doPost(app.request());
  assert.match(result, /Your message has been sent/);
  assert.equal(app.sent.length, 1);
  assert.equal(app.sent[0].to, "contact@stevendegroote.com");
  assert.equal(app.sent[0].replyTo, "alex@example.com");
  assert.match(app.sent[0].body, /Hello/);
});

test("invalid inputs, duplicate fields and honeypots cannot send mail", () => {
  const app = server();
  for (const fields of [
    { email: ["test@example.com\r\nBcc: other@example.com"] },
    { name: [" "] },
    { message: ["x".repeat(5001)] },
    { website: ["spam"] },
    { "g-recaptcha-response": [""] },
    { email: ["one@example.com", "two@example.com"] }
  ]) {
    assert.doesNotMatch(app.context.doPost(app.request(fields)), /Your message has been sent/);
  }
  assert.equal(app.sent.length, 0);
  assert.equal(app.calls(), 0);
});

test("unverified responses, wrong hostnames and service failures cannot send mail", () => {
  for (const options of [
    { verification: { success: false, hostname: "degrootesteven.github.io" } },
    { verification: { success: true, hostname: "other.example" } },
    { secret: false },
    { fetchError: true },
    { mailError: true }
  ]) {
    const app = server(options);
    assert.doesNotMatch(app.context.doPost(app.request()), /Your message has been sent/);
    assert.equal(app.sent.length, 0);
  }
});

test("shared rate limit prevents additional verification and email", () => {
  const app = server();
  for (let i = 0; i < 30; i++) app.context.doPost(app.request());
  assert.match(app.context.doPost(app.request()), /temporarily busy/);
  assert.equal(app.calls(), 30);
  assert.equal(app.sent.length, 30);
});

function client(endpoint) {
  const fields = { disabled: true };
  const status = { textContent: "The contact form is being set up." };
  const widget = { dataset: { theme: "dark" } };
  let listener;
  let renderOptions;
  const button = { disabled: false };
  const children = [];
  const form = {
    dataset: { endpoint, siteKey: "site-key" },
    querySelector(selector) {
      return { fieldset: fields, ".contact-status": status, ".g-recaptcha": widget,
        'button[type="submit"]': button }[selector];
    },
    appendChild(element) { children.push(element); },
    addEventListener(event, callback) { if (event === "submit") listener = callback; }
  };
  let script;
  let token = "";
  let receive;
  let timeout;
  let destination;
  let resetCount = 0;
  const id = "12345678-1234-1234-1234-123456789abc";
  const document = {
    getElementById: () => form,
    createElement: () => ({}),
    head: { appendChild(element) { script = element; } }
  };
  const window = {
    grecaptcha: {},
    crypto: { randomUUID: () => id },
    addEventListener(event, callback) { if (event === "message") receive = callback; },
    location: { assign: value => { destination = value; } },
    setTimeout(callback, delay) { assert.equal(delay, 60000); timeout = callback; return 1; },
    clearTimeout() { timeout = undefined; }
  };
  vm.runInNewContext(clientSource, { document, window, console });
  return { form, fields, status, button, children, id,
    receive: event => receive(event), destination: () => destination,
    resetCount: () => resetCount,
    expire: () => timeout(), getScript: () => script, setToken: value => { token = value; },
    ready() {
      window.grecaptcha = {
        render: (element, options) => { renderOptions = options; return 0; },
        reset: () => { resetCount++; token = ""; },
        getResponse: () => token
      };
      const callback = new URL(script.src).searchParams.get("onload");
      assert.equal(typeof window[callback], "function");
      window[callback]();
    },
    getRenderOptions: () => renderOptions,
    submit() { let prevented = false; listener({ preventDefault() { prevented = true; } }); return prevented; } };
}

test("form stays disabled until a valid endpoint and reCAPTCHA are ready", () => {
  const unconfigured = client("");
  assert.equal(unconfigured.fields.disabled, true);
  assert.equal(unconfigured.getScript(), undefined);
  const invalid = client("https://other.example/macros/s/abc_123/exec");
  assert.equal(invalid.fields.disabled, true);
  assert.equal(invalid.getScript(), undefined);
  for (const endpoint of [
    "https://script.google.com/macros/s/abc_123/exec",
    "https://script.google.com/a/macros/stevendegroote.com/s/abc_123/exec"
  ]) {
    const app = client(endpoint);
    assert.equal(app.fields.disabled, true);
    if (app.getScript().onload) app.getScript().onload();
    assert.equal(app.fields.disabled, true);
    assert.equal(app.getRenderOptions(), undefined);
    app.ready();
    assert.equal(app.fields.disabled, false);
    assert.equal(app.getRenderOptions().sitekey, "site-key");
    assert.equal(app.getRenderOptions().theme, "dark");
    assert.equal(app.submit(), true);
    app.setToken("verified");
    assert.equal(app.submit(), false);
  }
});

test("only a matching Google success response opens the thank-you page", () => {
  const app = client("https://script.google.com/macros/s/abc_123/exec");
  app.ready();
  app.setToken("verified");
  assert.equal(app.submit(), false);
  assert.equal(app.button.disabled, true);
  assert.equal(app.submit(), true);
  assert.equal(app.form.target, "contact-response");
  assert.equal(app.children.find(element => element.name === "submission-id").value, app.id);
  const data = { type: "portfolio-contact-result", submissionId: app.id,
    success: true, message: "Sent" };
  for (const event of [
    { origin: "https://other.example", data },
    { origin: "https://script.googleusercontent.com.evil.example", data },
    { origin: "https://script.googleusercontent.com", data: { ...data, submissionId: "wrong" } }
  ]) {
    app.receive(event);
    assert.equal(app.destination(), undefined);
  }
  app.receive({ origin: "https://n-example-script.googleusercontent.com", data });
  assert.equal(app.destination(), "thank-you.html");
});

test("server failure and missing responses stay on the form without claiming delivery", () => {
  for (const failure of ["server", "timeout"]) {
    const app = client("https://script.google.com/macros/s/abc_123/exec");
    app.ready();
    app.setToken("verified");
    app.submit();
    if (failure === "server") {
      app.receive({ origin: "https://script.googleusercontent.com", data: {
        type: "portfolio-contact-result", submissionId: app.id,
        success: false, message: "Verification failed."
      } });
      assert.equal(app.status.textContent, "Verification failed.");
    } else {
      app.expire();
      assert.match(app.status.textContent, /Could not confirm delivery/);
    }
    assert.equal(app.destination(), undefined);
    assert.equal(app.button.disabled, false);
    assert.equal(app.resetCount(), 1);
  }
});

test("handler reports confirmed success or failure with the submission ID", () => {
  const id = "12345678-1234-1234-1234-123456789abc";
  for (const options of [{}, { mailError: true }]) {
    const app = server(options);
    const html = app.context.doPost(app.request({ "submission-id": [id] }));
    const notifications = [];
    const script = html.match(/<script>([\s\S]*?)<\/script>/)[1];
    vm.runInNewContext(script, { window: { top: { postMessage: (data, origin) => {
      notifications.push({ data, origin });
    } } } });
    assert.equal(notifications.length, 3);
    assert.equal(notifications[0].origin, "https://degrootesteven.github.io");
    assert.equal(notifications[0].data.submissionId, id);
    assert.equal(notifications[0].data.success, !options.mailError);
    assert.equal(app.sent.length, options.mailError ? 0 : 1);
  }
});

test("form reports verification load failure without enabling submissions", () => {
  const app = client("https://script.google.com/macros/s/abc_123/exec");
  app.getScript().onerror();
  assert.equal(app.fields.disabled, true);
  assert.match(app.status.textContent, /email me directly/);
});
