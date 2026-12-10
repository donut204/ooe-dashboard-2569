"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const source = fs.readFileSync(path.join(__dirname, "..", "auth.js"), "utf8");
const pageFiles = ["index.html", "ai-tutor.html", "podcast.html", "login.html"];
const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
function encode64(raw) {
  let out = "";
  for (let i = 0; i < raw.length; i += 3) {
    const a = raw.charCodeAt(i), b = i + 1 < raw.length ? raw.charCodeAt(i + 1) : 0;
    const c = i + 2 < raw.length ? raw.charCodeAt(i + 2) : 0;
    out += alphabet[a >> 2] + alphabet[((a & 3) << 4) | (b >> 4)] +
      (i + 1 < raw.length ? alphabet[((b & 15) << 2) | (c >> 6)] : "=") +
      (i + 2 < raw.length ? alphabet[c & 63] : "=");
  }
  return out;
}
function decode64(raw) {
  let bits = 0, acc = 0, out = "";
  for (const ch of raw.replace(/=/g, "")) {
    const n = alphabet.indexOf(ch);
    if (n < 0) throw new Error("invalid base64");
    acc = (acc << 6) | n; bits += 6;
    if (bits >= 8) { bits -= 8; out += String.fromCharCode((acc >> bits) & 255); }
  }
  return out;
}
function createHarness({
  expiresIn = 1800, tokenPresent = true, email = "test@spu.ac.th",
  aud = "test-id", page = "index.html", search = "?lang=th", promptMode = "skip"
} = {}) {
  let clock = 1700000000000;
  const tokens = new Map(), timers = new Map(), handlers = {};
  const stats = { initializations: 0, prompts: 0, buttons: 0, redirects: [], disabled: 0, cancelled: 0, configs: [] };
  let timerId = 0, googleCallback = null;
  const localStorage = {
    getItem: key => tokens.get(key) || null,
    setItem: (key, value) => tokens.set(key, String(value)),
    removeItem: key => tokens.delete(key)
  };
  const sessionItems = new Map();
  const sessionStorage = {
    getItem: key => sessionItems.get(key) || null,
    setItem: (key, value) => sessionItems.set(key, String(value)),
    removeItem: key => sessionItems.delete(key)
  };
  function token(offset, override = {}) {
    const payload = {
      aud: "test-id", exp: Math.floor(clock / 1000) + offset,
      email: "test@spu.ac.th", email_verified: true, hd: "spu.ac.th", ...override
    };
    return encode64("{}").replace(/=/g, "") + "." +
      encode64(JSON.stringify(payload)).replace(/=/g, "") + ".signature";
  }
  if (tokenPresent) tokens.set("cred", token(expiresIn, { email, aud }));
  class Element {
    constructor(tag) {
      this.tag = tag; this.id = ""; this.children = []; this.parent = null;
      this.style = {}; this.dataset = {}; this.attrs = {}; this.textContent = "";
      this.className = ""; this.href = ""; this.innerHTML = "";
    }
    appendChild(el) { el.parent = this; this.children.push(el); return el; }
    setAttribute(key, value) { this.attrs[key] = value; }
    remove() { if (this.parent) this.parent.children = this.parent.children.filter(child => child !== this); }
    querySelector(selector) {
      const wanted = selector[0] === "#" ? selector.slice(1) : "";
      const scan = node => {
        if (node.id === wanted) return node;
        for (const child of node.children) { const found = scan(child); if (found) return found; }
        return null;
      };
      return scan(this);
    }
  }
  const body = new Element("body");
  const emailNode = new Element("span"); emailNode.id = "authUserEmail"; body.appendChild(emailNode);
  const loginMessage = new Element("div"); loginMessage.id = "loginMessage"; body.appendChild(loginMessage);
  const googleSignIn = new Element("div"); googleSignIn.id = "googleSignIn"; body.appendChild(googleSignIn);
  const document = {
    body, head: new Element("head"), readyState: "complete", visibilityState: "visible",
    documentElement: { classList: { remove() {}, add() {} } },
    getElementById(id) { return body.querySelector("#" + id); },
    createElement(tag) { return new Element(tag); },
    querySelector() { return null; },
    addEventListener(name, callback) { (handlers["doc:" + name] ||= []).push(callback); }
  };
  const location = {
    pathname: "/ooe-dashboard-2569/" + page, search, hash: "#GR",
    replace(url) { stats.redirects.push(url); }
  };
  const google = { accounts: { id: {
    initialize(options) {
      stats.initializations++;
      stats.configs.push({ auto_select: options.auto_select, hd: options.hd });
      googleCallback = options.callback;
    },
    prompt(listener) {
      stats.prompts++;
      if (promptMode === "skip" && listener) listener({
        isNotDisplayed: () => false, isSkippedMoment: () => true, isDismissedMoment: () => false
      });
    },
    renderButton(host) { stats.buttons++; stats.buttonHost = host; },
    disableAutoSelect() { stats.disabled++; },
    cancel() { stats.cancelled++; }
  } } };
  const window = {
    OOE_AUTH_CONFIG: { googleClientId: "test-id", allowedDomain: "spu.ac.th", storageKey: "cred" },
    google,
    addEventListener(name, callback) { (handlers["win:" + name] ||= []).push(callback); }
  };
  const setTimeoutFake = (fn, ms) => { const id = ++timerId; timers.set(id, { fn, ms }); return id; };
  const clearTimeoutFake = id => timers.delete(id);
  const FakeDate = { now: () => clock };
  new Function("window", "document", "location", "localStorage", "sessionStorage",
    "setTimeout", "clearTimeout", "Date", "atob", "URLSearchParams", source)(
      window, document, location, localStorage, sessionStorage, setTimeoutFake,
      clearTimeoutFake, FakeDate, decode64, URLSearchParams
    );
  const flush = async () => { for (let i = 0; i < 12; i++) await Promise.resolve(); };
  return {
    auth: window.OOEAuth, document, location, stats, timers, tokens, flush,
    nextTimer() { return [...timers.entries()][0]; },
    advance(ms) { clock += ms; },
    setVisibility(value) {
      document.visibilityState = value;
      (handlers["doc:visibilitychange"] || []).forEach(fn => fn());
    },
    async runNextTimer() {
      const item = [...timers.entries()][0];
      assert.ok(item, "expected a scheduled timer");
      timers.delete(item[0]); clock += item[1].ms;
      await item[1].fn(); await flush();
    },
    resume() { (handlers["win:pageshow"] || []).forEach(fn => fn()); },
    signInFresh(offset = 3600, override = {}) {
      assert.ok(googleCallback, "Google credential callback must be initialized");
      googleCallback({ credential: token(offset, override) });
    }
  };
}

test("valid credential schedules proactive renewal 10 minutes before expiry", () => {
  const h = createHarness({ expiresIn: 3600 });
  h.auth.requireAuth();
  assert.ok(h.auth.getUser());
  assert.equal(h.stats.redirects.length, 0);
  assert.equal(h.nextTimer()[1].ms, 3000000);
  assert.equal(h.stats.initializations, 0);
});

test("hidden tab cancels timers and does not redirect after a long absence", async () => {
  const h = createHarness({ expiresIn: 1800 });
  h.auth.requireAuth();
  h.setVisibility("hidden");
  assert.equal(h.timers.size, 0);
  h.advance(4 * 3600 * 1000);
  h.setVisibility("visible"); await h.flush();
  assert.equal(h.stats.redirects.length, 0);
  assert.equal(h.stats.initializations, 1);
  assert.equal(h.auth.getUser(), null);
});

test("skipped One Tap retries while token is valid and initializes GIS only once", async () => {
  const h = createHarness({ expiresIn: 900 });
  h.auth.requireAuth();
  await h.runNextTimer();
  assert.equal(h.stats.prompts, 1);
  assert.equal(h.stats.initializations, 1);
  assert.equal(h.stats.redirects.length, 0);
  assert.ok(h.auth.getUser());
  assert.equal(h.nextTimer()[1].ms, 120000);
});

test("expired tab offers a blocking button using the already initialized GIS client", async () => {
  const h = createHarness({ expiresIn: 60 });
  h.auth.requireAuth();
  h.setVisibility("hidden");
  h.advance(3 * 3600 * 1000);
  h.setVisibility("visible");
  await h.flush();
  assert.equal(h.stats.redirects.length, 0);
  assert.equal(h.auth.getUser(), null);
  assert.equal(h.stats.initializations, 1);
  assert.equal(h.stats.prompts, 1);
  assert.equal(h.stats.buttons, 1);
  assert.equal(h.document.getElementById("ooeSessionRecovery").attrs["aria-modal"], "true");
});

test("clicking the in-page Google button sends a fresh token to the single callback and unlocks", async () => {
  const h = createHarness({ expiresIn: -10 });
  h.auth.requireAuth();
  await h.flush();
  assert.equal(h.stats.initializations, 1);
  assert.equal(h.stats.buttons, 1);
  h.signInFresh();
  await h.flush();
  assert.ok(h.auth.getUser());
  assert.equal(h.document.getElementById("ooeSessionRecovery"), null);
  assert.equal(h.location.hash, "#GR");
  assert.equal(h.stats.redirects.length, 0);
  assert.equal(h.stats.initializations, 1);
});

test("login page uses one GIS initialization for both button and One Tap callback", async () => {
  const h = createHarness({ tokenPresent: false, page: "login.html", search: "?next=index.html%23GR" });
  h.auth.setupLogin();
  await h.flush();
  assert.equal(h.stats.initializations, 1);
  assert.equal(h.stats.buttons, 1);
  assert.equal(h.stats.prompts, 1);
  h.signInFresh();
  assert.equal(h.stats.redirects.length, 1);
  assert.equal(h.stats.redirects[0], "index.html#GR");
});

test("invalid audience cannot unlock the dashboard even when GIS callback fires", async () => {
  const h = createHarness({ expiresIn: -10 });
  h.auth.requireAuth(); await h.flush();
  h.signInFresh(3600, { aud: "other-client" });
  assert.equal(h.auth.getUser(), null);
  assert.ok(h.document.getElementById("ooeSessionRecovery"));
  assert.equal(h.stats.redirects.length, 0);
});

test("first-time visitor without a credential still redirects to login with page/hash", () => {
  const h = createHarness({ tokenPresent: false });
  h.auth.requireAuth();
  assert.equal(h.stats.redirects.length, 1);
  assert.match(h.stats.redirects[0], /^login\.html\?next=/);
  assert.ok(h.stats.redirects[0].includes("%23GR"));
});

test("explicit logout still clears credentials and disables auto-select", () => {
  const h = createHarness();
  h.auth.requireAuth();
  h.auth.logout();
  assert.equal(h.auth.getUser(), null);
  assert.equal(h.stats.disabled, 1);
  assert.equal(h.stats.redirects[0], "login.html");
});

test("all entry points use the new auth cache key and source contracts remain unchanged", () => {
  for (const file of pageFiles) {
    const html = fs.readFileSync(path.join(__dirname, "..", file), "utf8");
    assert.match(html, /src="auth\.js\?v=20261210-single-init-v2"/);
  }
  for (const [file, gid] of [["index.html", "131857057"], ["ai-tutor.html", "223035731"], ["podcast.html", "149082930"]]) {
    const html = fs.readFileSync(path.join(__dirname, "..", file), "utf8");
    assert.ok(html.includes("gid=" + gid + "&single=true&output=csv"));
    assert.match(html, /ข้อมูลอ้างอิง ณ วันที่ 01\/12\/2569/);
  }
  assert.equal((source.match(/\.initialize\(/g) || []).length, 1);
  assert.doesNotThrow(() => new Function(source));
});
