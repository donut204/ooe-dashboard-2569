(() => {
  "use strict";
  const cfg = window.OOE_AUTH_CONFIG || {};
  const loginPage = "login.html";
  const tokenKey = cfg.storageKey || "ooe_google_credential";
  const loginSkipKey = "ooe_skip_auto_login_once";
  const maxWaitMs = 12000;
  const refreshLeewaySeconds = 600;
  const retryDelayMs = 120000;
  let refreshJob = null;
  let refreshTimer = null;
  let loginStarted = false;
  let recoveryJob = null;
  let overlayPending = false;
  let signedOut = false;

  function decodeJwt(token) {
    try {
      const part = token.split(".")[1];
      if (!part) return null;
      const normalized = part.replace(/-/g, "+").replace(/_/g, "/");
      const padded = normalized + "=".repeat((4 - normalized.length % 4) % 4);
      const json = decodeURIComponent(
        atob(padded).split("").map(c => "%" + ("00" + c.charCodeAt(0).toString(16)).slice(-2)).join("")
      );
      return JSON.parse(json);
    } catch (_) { return null; }
  }
  function isConfigured() {
    return Boolean(cfg.googleClientId && !cfg.googleClientId.includes("PASTE_GOOGLE_OAUTH_CLIENT_ID_HERE"));
  }
  function validateCredential(token) {
    if (!token || !isConfigured()) return null;
    const p = decodeJwt(token);
    if (!p) return null;
    const now = Math.floor(Date.now() / 1000);
    const email = String(p.email || "").toLowerCase();
    const domain = String(cfg.allowedDomain || "").toLowerCase();
    const valid =
      p.aud === cfg.googleClientId &&
      Number(p.exp || 0) > now &&
      p.email_verified === true &&
      Boolean(domain) &&
      email.endsWith("@" + domain) &&
      (!p.hd || String(p.hd).toLowerCase() === domain);
    return valid ? p : null;
  }
  function getCredential() {
    try { return localStorage.getItem(tokenKey) || ""; } catch (_) { return ""; }
  }
  function getUser() { return validateCredential(getCredential()); }
  function saveCredential(token) {
    try { localStorage.setItem(tokenKey, token); } catch (_) {}
  }
  function clearCredential() {
    try { localStorage.removeItem(tokenKey); } catch (_) {}
  }
  function currentPageUrl() {
    const path = location.pathname.split("/").pop() || "index.html";
    return path + location.search + location.hash;
  }
  function dashboardUrl() {
    const raw = new URLSearchParams(location.search).get("next");
    if (!raw) return "index.html";
    // Disallow absolute, protocol-relative, path traversal and unrecognized destinations.
    const m = raw.match(/^(index\.html|ai-tutor\.html|podcast\.html)(\?[^#]*)?(#.*)?$/);
    return m ? raw : "index.html";
  }
  function loginUrl() {
    return loginPage + "?next=" + encodeURIComponent(currentPageUrl());
  }
  function redirectLogin() {
    clearCredential();
    location.replace(loginUrl());
  }
  function renderUser(user) {
    const el = document.getElementById("authUserEmail");
    if (el) el.textContent = user.email || "";
  }
  function enterDashboard(user) {
    if (signedOut) return;
    const overlay = document.getElementById("ooeSessionRecovery");
    if (overlay) overlay.remove();
    document.documentElement.classList.remove("auth-check");
    if (document.readyState === "loading") {
      document.addEventListener("DOMContentLoaded", () => renderUser(user), { once: true });
    } else renderUser(user);
    scheduleRenewal(user);
  }
  function loadGIS() {
    return new Promise((resolve, reject) => {
      if (window.google?.accounts?.id) return resolve(window.google.accounts.id);
      let tag = document.querySelector('script[data-ooe-gis="1"]');
      if (!tag) {
        tag = document.createElement("script");
        tag.src = "https://accounts.google.com/gsi/client";
        tag.async = true;
        tag.dataset.ooeGis = "1";
        document.head.appendChild(tag);
      }
      let done = false;
      const finish = ok => {
        if (done) return;
        done = true;
        clearTimeout(timer);
        ok ? resolve(window.google.accounts.id) : reject(new Error("Google Identity Services unavailable"));
      };
      const timer = setTimeout(() => finish(false), maxWaitMs);
      tag.addEventListener("load", () => finish(Boolean(window.google?.accounts?.id)), { once: true });
      tag.addEventListener("error", () => finish(false), { once: true });
      if (window.google?.accounts?.id) finish(true);
    });
  }
  function renewCredential() {
    // Google One Tap/FedCM does not reliably renew credentials in hidden tabs.
    if (signedOut || document.visibilityState === "hidden") return Promise.resolve(null);
    if (refreshJob) return refreshJob;
    refreshJob = (async () => {
      if (!isConfigured()) return null;
      let id;
      try { id = await loadGIS(); } catch (_) { return null; }
      return await new Promise(resolve => {
        let finished = false;
        const finish = user => {
          if (finished) return;
          finished = true;
          clearTimeout(timer);
          resolve(user);
        };
        const timer = setTimeout(() => finish(null), maxWaitMs);
        try {
          id.initialize({
            client_id: cfg.googleClientId,
            hd: cfg.allowedDomain,
            auto_select: true,
            cancel_on_tap_outside: true,
            callback: response => {
              const user = validateCredential(response?.credential);
              if (user) saveCredential(response.credential);
              finish(user);
            }
          });
          // GIS prompt may fail or require user interaction depending on browser/FedCM.
          id.prompt(notification => {
            if (notification?.isNotDisplayed?.() || notification?.isSkippedMoment?.() || notification?.isDismissedMoment?.()) {
              finish(null);
            }
          });
        } catch (_) { finish(null); }
      });
    })().finally(() => { refreshJob = null; });
    return refreshJob;
  }
  // An expired Google ID token is never accepted. This dialog preserves the open
  // Dashboard URL and filters while the user obtains a fresh Google credential.
  function showRecoveryOverlay(message) {
    if (getUser() || signedOut) return null;
    if (!document.body) {
      if (!overlayPending) {
        overlayPending = true;
        document.addEventListener("DOMContentLoaded", () => {
          overlayPending = false;
          showRecoveryOverlay(message);
        }, { once: true });
      }
      return null;
    }
    let overlay = document.getElementById("ooeSessionRecovery");
    if (!overlay) {
      overlay = document.createElement("div");
      overlay.id = "ooeSessionRecovery";
      overlay.setAttribute("role", "dialog");
      overlay.setAttribute("aria-modal", "true");
      overlay.setAttribute("aria-label", "ยืนยันการเข้าสู่ระบบ");
      overlay.style.cssText = "position:fixed;inset:0;z-index:2147483647;display:grid;place-items:center;padding:20px;background:#f3f6fb;color:#102a43;font:15px 'Noto Sans Thai',Tahoma,Arial,sans-serif;";
      const panel = document.createElement("div");
      panel.style.cssText = "width:min(420px,100%);padding:32px 24px;text-align:center;background:#fff;border:1px solid #d9e2ec;border-radius:18px;box-shadow:0 20px 50px rgba(16,42,67,.16);";
      const heading = document.createElement("h2");
      heading.textContent = "OOE Dashboard 2569";
      heading.style.cssText = "margin:0 0 12px;font-size:22px;";
      const info = document.createElement("p");
      info.id = "ooeSessionRecoveryMessage";
      info.style.cssText = "margin:0 0 20px;line-height:1.65;color:#526b85;";
      const googleButton = document.createElement("div");
      googleButton.id = "ooeSessionRecoveryGoogle";
      googleButton.style.cssText = "display:flex;justify-content:center;min-height:44px;";
      const fallback = document.createElement("a");
      fallback.href = loginUrl();
      fallback.textContent = "เปิดหน้าเข้าสู่ระบบ";
      fallback.style.cssText = "display:inline-block;margin-top:16px;color:#245dcc;font-size:13px;";
      panel.appendChild(heading);
      panel.appendChild(info);
      panel.appendChild(googleButton);
      panel.appendChild(fallback);
      overlay.appendChild(panel);
      document.body.appendChild(overlay);
    }
    overlay.querySelector("#ooeSessionRecoveryMessage").textContent = message;
    // Fully opaque blocking UI is removed only after validating a fresh token.
    document.documentElement.classList.remove("auth-check");
    return overlay;
  }

  async function offerInteractiveSignIn() {
    const overlay = showRecoveryOverlay("Google ต้องการยืนยันตัวตนอีกครั้ง กรุณาเข้าสู่ระบบเพื่อใช้งานต่อในหน้าเดิม");
    if (!overlay) {
      if (!getUser() && !signedOut) {
        document.addEventListener("DOMContentLoaded", offerInteractiveSignIn, { once: true });
      }
      return;
    }
    const host = overlay.querySelector("#ooeSessionRecoveryGoogle");
    if (!host || host.dataset.ready) return;
    host.dataset.ready = "loading";
    try {
      const id = await loadGIS();
      const current = getUser();
      if (current) { enterDashboard(current); return; }
      if (signedOut) return;
      id.initialize({
        client_id: cfg.googleClientId,
        hd: cfg.allowedDomain,
        auto_select: false,
        cancel_on_tap_outside: true,
        callback: response => {
          const user = validateCredential(response?.credential);
          if (!user || signedOut) {
            overlay.querySelector("#ooeSessionRecoveryMessage").textContent =
              "กรุณาใช้บัญชี Google Workspace @" + cfg.allowedDomain;
            return;
          }
          saveCredential(response.credential);
          enterDashboard(user);
        }
      });
      id.renderButton(host, {
        type: "standard", theme: "outline", size: "large",
        text: "signin_with", shape: "pill", width: 280
      });
      host.dataset.ready = "ready";
    } catch (_) {
      host.dataset.ready = "";
      overlay.querySelector("#ooeSessionRecoveryMessage").textContent =
        "ไม่สามารถเชื่อมต่อ Google Sign-In ได้ กรุณาใช้ลิงก์เข้าสู่ระบบด้านล่าง";
    }
  }

  function recoverInPlace() {
    if (signedOut || document.visibilityState === "hidden") return Promise.resolve(null);
    if (recoveryJob) return recoveryJob;
    showRecoveryOverlay("กำลังต่ออายุการเข้าสู่ระบบด้วย Google...");
    recoveryJob = (async () => {
      const renewed = await renewCredential();
      if (signedOut) return null;
      const active = renewed || getUser();
      if (active) { enterDashboard(active); return active; }
      await offerInteractiveSignIn();
      return null;
    })().finally(() => { recoveryJob = null; });
    return recoveryJob;
  }

  function scheduleRetry(user) {
    if (refreshTimer) clearTimeout(refreshTimer);
    const remainingMs = Math.max(1000, Number(user.exp) * 1000 - Date.now());
    refreshTimer = setTimeout(checkRenewal, Math.min(retryDelayMs, remainingMs));
  }

  async function checkRenewal() {
    refreshTimer = null;
    if (signedOut || document.visibilityState === "hidden") return;
    const current = getUser();
    if (!current) { await recoverInPlace(); return; }
    const renewed = await renewCredential();
    if (signedOut) return;
    if (renewed) { enterDashboard(renewed); return; }
    const stillValid = getUser();
    // FedCM/One Tap may skip prompts; retry while the token is genuinely valid.
    if (stillValid) scheduleRetry(stillValid);
    else await recoverInPlace();
  }

  function scheduleRenewal(user) {
    if (refreshTimer) clearTimeout(refreshTimer);
    if (!user || signedOut) return;
    const ms = Math.max(1000, (Number(user.exp) - Math.floor(Date.now() / 1000) - refreshLeewaySeconds) * 1000);
    refreshTimer = setTimeout(checkRenewal, Math.min(ms, 2147483647));
  }

  function requireAuth() {
    const user = getUser();
    if (user) {
      enterDashboard(user);
    } else if (getCredential()) {
      recoverInPlace();
    } else {
      redirectLogin();
    }
    const checkOnResume = () => {
      if (document.visibilityState === "hidden") {
        // A background FedCM attempt is often blocked: never redirect in this state.
        if (refreshTimer) clearTimeout(refreshTimer);
        refreshTimer = null;
        return;
      }
      const active = getUser();
      if (!active) {
        if (getCredential()) recoverInPlace();
        else redirectLogin();
      } else if (Number(active.exp) - Math.floor(Date.now() / 1000) <= refreshLeewaySeconds) {
        if (!refreshJob) checkRenewal();
      } else {
        scheduleRenewal(active);
      }
    };
    window.addEventListener("pageshow", checkOnResume);
    document.addEventListener("visibilitychange", checkOnResume);
    return user;
  }
  function handleGoogleCredential(response) {
    const user = validateCredential(response?.credential);
    const msg = document.getElementById("loginMessage");
    if (!user) {
      clearCredential();
      if (msg) {
        msg.textContent = "บัญชีนี้ไม่ได้รับอนุญาต กรุณาใช้บัญชี @" + (cfg.allowedDomain || "spu.ac.th");
        msg.className = "message error";
      }
      return;
    }
    saveCredential(response.credential);
    location.replace(dashboardUrl());
  }
  function logout() {
    signedOut = true;
    clearCredential();
    if (refreshTimer) clearTimeout(refreshTimer);
    try { sessionStorage.setItem(loginSkipKey, "1"); } catch (_) {}
    try { window.google?.accounts?.id?.disableAutoSelect(); } catch (_) {}
    location.replace(loginPage);
  }
  function setupLogin() {
    if (loginStarted) return;
    const msg = document.getElementById("loginMessage");
    const box = document.getElementById("googleSignIn");
    if (!isConfigured()) {
      if (msg) { msg.textContent = "ยังไม่ได้ตั้งค่า Google OAuth Client ID"; msg.className = "message setup"; }
      if (box) box.innerHTML = '<div class="setup-box">ตั้งค่า <code>auth-config.js</code> ก่อนเปิดใช้งานจริง</div>';
      return;
    }
    if (getUser()) { location.replace(dashboardUrl()); return; }
    if (!window.google?.accounts?.id) {
      // GIS is already included on login.html; wait for it, but never loop indefinitely.
      loadGIS().then(setupLogin).catch(() => {
        if (msg) { msg.textContent = "ไม่สามารถโหลด Google Sign-In ได้ กรุณาตรวจสอบการเชื่อมต่อแล้วรีเฟรชหน้า"; msg.className = "message error"; }
      });
      return;
    }
    loginStarted = true;
    google.accounts.id.initialize({
      client_id: cfg.googleClientId, callback: handleGoogleCredential,
      hd: cfg.allowedDomain, auto_select: false, cancel_on_tap_outside: true
    });
    google.accounts.id.renderButton(box, {
      type: "standard", theme: "outline", size: "large", text: "signin_with",
      shape: "pill", logo_alignment: "left", width: 300
    });
    // Only try silent re-auth for a genuine expired session returning from a dashboard.
    let loggedOut = false;
    try { loggedOut = sessionStorage.getItem(loginSkipKey) === "1"; sessionStorage.removeItem(loginSkipKey); } catch (_) {}
    if (!loggedOut && new URLSearchParams(location.search).has("next")) {
      try { google.accounts.id.prompt(); } catch (_) {}
    }
  }
  window.OOEAuth = { requireAuth, setupLogin, logout, getUser, handleGoogleCredential };
})();