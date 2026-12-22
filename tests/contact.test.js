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
    HtmlService: { createHtmlOutput: html => html }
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
  const form = {
    dataset: { endpoint, siteKey: "site-key" },
    querySelector(selector) {
      return { fieldset: fields, ".contact-status": status, ".g-recaptcha": widget }[selector];
    },
    addEventListener(event, callback) { if (event === "submit") listener = callback; }
  };
  let script;
  let token = "";
  const document = {
    getElementById: () => form,
    createElement: () => ({}),
    head: { appendChild(element) { script = element; } }
  };
  const window = { grecaptcha: {} };
  vm.runInNewContext(clientSource, { document, window, console });
  return { form, fields, status, getScript: () => script, setToken: value => { token = value; },
    ready() {
      window.grecaptcha = {
        render: (element, options) => { renderOptions = options; return 0; },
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

test("form reports verification load failure without enabling submissions", () => {
  const app = client("https://script.google.com/macros/s/abc_123/exec");
  app.getScript().onerror();
  assert.equal(app.fields.disabled, true);
  assert.match(app.status.textContent, /email me directly/);
});
