/**
 * @file member-notifications-client.mjs
 * @description Headless browser contract & DOM binder for COURT KINGZ Q-NOTIFICATIONS:
 * - Settings AI Notifications independent channels:
 *   1. Email notifications (enter email -> verify ownership before alerts -> toggle on/off -> change address or unsubscribe revokes prior consent)
 *   2. Browser Push (explicit click gesture + individual browser permission; denied/unsupported clean fallback)
 *   Users may enable either, both, or neither.
 * - Independent sources (only when actually published and eligible):
 *   Tiffany AI, followed Leaderboard members, and AI Watching.
 * - In-app notification bell & inbox list (works independently of Email/Push)
 * - Leaderboard 3-button member actions: COPY (existing Play Coins /bot review workflow), SWAP (409 fail-closed until Admin confirms standalone contract), BELL (per-member opt-in state)
 * - Hard test isolation: never sends real emails or fires real OS/browser notifications during tests.
 */

const esc = val =>
  String(val ?? '').replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));

export class CKNotificationClient {
  constructor(options = {}) {
    this.apiBase = options.apiBase || '/api/pick-notifications';
    this.fetchImpl = options.fetchImpl || (typeof fetch === 'function' ? fetch.bind(globalThis) : null);
    this.navigate = options.navigate || (url => {
      if (typeof window !== 'undefined' && window.location) window.location.assign(url);
    });
    this.isGuest = Boolean(options.isGuest);
    this.testMode = Boolean(
      options.testMode ||
        (typeof window !== 'undefined' && (window.__CK_TEST_MODE__ === true || window.__CK_NOTIFY_TEST_MODE__ === true))
    );
    this.state = {
      authenticated: false,
      entitled: false,
      prefs: {
        tiffany: { on: false, since: null },
        aiWatching: { on: false, since: null },
        members: {},
        emailChannel: { enabled: false, verified: false, maskedEmail: null, pendingVerification: false },
        pushDevice: { enabled: false, permission: this.detectBrowserPermission() },
      },
      deliveryMode: 'in_app_only',
      inbox: [],
      unreadCount: 0,
      copyState: null,
      reviewUrl: '/bot',
      swapContractConfirmed: false,
    };
    this.panelOpen = false;
    this.statusMessage = '';
    this.realNotificationsFired = 0;
    this.simulatedNotifications = [];
  }

  detectBrowserPermission() {
    if (typeof window === 'undefined' || typeof window.Notification === 'undefined') {
      return 'unsupported';
    }
    return window.Notification.permission || 'default';
  }

  async loadState() {
    if (this.isGuest || !this.fetchImpl) {
      this.state.authenticated = false;
      this.state.entitled = false;
      return this.state;
    }
    const res = await this.fetchImpl(`${this.apiBase}/state`, {
      method: 'GET',
      credentials: 'same-origin',
      cache: 'no-store',
    });
    if (res.status === 401) {
      this.isGuest = true;
      this.state.authenticated = false;
      this.state.entitled = false;
      return this.state;
    }
    if (res.status === 403) {
      this.state.authenticated = true;
      this.state.entitled = false;
      return this.state;
    }
    if (res.ok) {
      const json = await res.json();
      this.state = {
        ...this.state,
        ...json,
        authenticated: true,
        entitled: true,
      };
    }
    return this.state;
  }

  async setSubscription(targetId, on) {
    if (this.isGuest || !this.fetchImpl) {
      return { ok: false, status: 401, error: 'Sign in required' };
    }
    const res = await this.fetchImpl(`${this.apiBase}/subscriptions`, {
      method: 'PUT',
      credentials: 'same-origin',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ targetId, on: Boolean(on) }),
    });
    const json = await res.json().catch(() => ({}));
    if (res.ok && json.prefs) {
      this.state.prefs = json.prefs;
      this.state.deliveryMode = json.deliveryMode || this.state.deliveryMode;
    }
    return { ok: res.ok, status: res.status, ...json };
  }

  async requestEmailVerification(email) {
    if (this.isGuest || !this.fetchImpl) {
      return { ok: false, status: 401, error: 'Sign in required' };
    }
    const res = await this.fetchImpl(`${this.apiBase}/email/request-verify`, {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ email: String(email ?? '').trim() }),
    });
    const json = await res.json().catch(() => ({}));
    if (res.ok && json.prefs) {
      this.state.prefs = json.prefs;
      this.state.deliveryMode = json.deliveryMode || this.state.deliveryMode;
    }
    return { ok: res.ok, status: res.status, ...json };
  }

  async verifyEmailToken(token) {
    if (this.isGuest || !this.fetchImpl) {
      return { ok: false, status: 401, error: 'Sign in required' };
    }
    const res = await this.fetchImpl(`${this.apiBase}/email/verify`, {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ token: String(token ?? '').trim() }),
    });
    const json = await res.json().catch(() => ({}));
    if (res.ok && json.prefs) {
      this.state.prefs = json.prefs;
      this.state.deliveryMode = json.deliveryMode || this.state.deliveryMode;
    }
    return { ok: res.ok, status: res.status, ...json };
  }

  async setEmailEnabled(enabled) {
    if (this.isGuest || !this.fetchImpl) {
      return { ok: false, status: 401, error: 'Sign in required' };
    }
    const res = await this.fetchImpl(`${this.apiBase}/email`, {
      method: 'PUT',
      credentials: 'same-origin',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ enabled: Boolean(enabled) }),
    });
    const json = await res.json().catch(() => ({}));
    if (res.ok && json.prefs) {
      this.state.prefs = json.prefs;
      this.state.deliveryMode = json.deliveryMode || this.state.deliveryMode;
    }
    return { ok: res.ok, status: res.status, ...json };
  }

  async unsubscribeEmail(token = null) {
    if (!this.fetchImpl) return { ok: false, status: 500 };
    const res = await this.fetchImpl(`${this.apiBase}/email/unsubscribe`, {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(token ? { token } : {}),
    });
    const json = await res.json().catch(() => ({}));
    if (res.ok) {
      await this.loadState();
    }
    return { ok: res.ok, status: res.status, ...json };
  }

  async enableBrowserPushFromClick(clickEvent) {
    if (this.isGuest) {
      return { ok: false, status: 401, deliveryMode: 'none', reason: 'guest_blocked' };
    }
    if (!clickEvent || clickEvent.type !== 'click') {
      return { ok: false, status: 400, deliveryMode: 'in_app_only', reason: 'explicit_click_required' };
    }

    let perm = this.detectBrowserPermission();
    if (perm === 'default' && typeof window !== 'undefined' && window.Notification && typeof window.Notification.requestPermission === 'function') {
      perm = await window.Notification.requestPermission();
    }

    if (perm === 'granted' && !this.testMode && typeof navigator !== 'undefined' && navigator.serviceWorker?.register) {
      try {
        await navigator.serviceWorker.register('/bla-notify-sw.js', { scope: '/bla-notify/' });
      } catch {
        // Service worker failure does not block in-app/email fallback
      }
    }

    const res = await this.fetchImpl(`${this.apiBase}/push-device`, {
      method: 'PUT',
      credentials: 'same-origin',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        enabled: perm === 'granted',
        permission: perm,
        explicitGesture: true,
      }),
    });
    const json = await res.json().catch(() => ({}));
    if (res.ok && json.prefs) {
      this.state.prefs = json.prefs;
      this.state.deliveryMode = json.deliveryMode || 'in_app_only';
    }
    return {
      ok: res.ok,
      status: res.status,
      permission: perm,
      deliveryMode: json.deliveryMode || 'in_app_only',
      fallbackToInApp: perm !== 'granted',
    };
  }

  async revokeBrowserPush() {
    if (this.isGuest || !this.fetchImpl) return { ok: false, status: 401 };
    const res = await this.fetchImpl(`${this.apiBase}/push-device`, {
      method: 'PUT',
      credentials: 'same-origin',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        enabled: false,
        permission: this.detectBrowserPermission(),
        explicitGesture: true,
      }),
    });
    const json = await res.json().catch(() => ({}));
    if (res.ok && json.prefs) {
      this.state.prefs = json.prefs;
      this.state.deliveryMode = json.deliveryMode || 'in_app_only';
    }
    return { ok: res.ok, status: res.status, deliveryMode: this.state.deliveryMode };
  }

  showGenericBrowserNotification(pushPayload) {
    if (!pushPayload || !this.state.prefs?.pushDevice?.enabled) {
      return { shown: false, reason: 'push_not_enabled' };
    }
    const safeTitle = 'COURT KINGZ';
    const safeBody = String(pushPayload.body || 'New published pick ready to review.');
    const safeUrl = String(pushPayload.reviewUrl || '/bot');
    const tag = String(pushPayload.tag || pushPayload.eventId || 'ck-pick');

    if (this.testMode) {
      this.simulatedNotifications.push({ title: safeTitle, body: safeBody, reviewUrl: safeUrl, tag });
      return { shown: false, testIsolated: true, reviewUrl: safeUrl };
    }
    if (typeof window === 'undefined' || !window.Notification || window.Notification.permission !== 'granted') {
      return { shown: false, reason: 'permission_not_granted' };
    }
    const n = new window.Notification(safeTitle, { body: safeBody, tag });
    this.realNotificationsFired += 1;
    n.onclick = () => {
      n.close();
      this.navigate(safeUrl);
    };
    return { shown: true, reviewUrl: safeUrl };
  }

  async markSeen(eventId = null) {
    if (this.isGuest || !this.fetchImpl) return { ok: false, status: 401 };
    const res = await this.fetchImpl(`${this.apiBase}/seen`, {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(eventId ? { eventId } : {}),
    });
    const json = await res.json().catch(() => ({}));
    if (res.ok) {
      for (const item of this.state.inbox) {
        if (!eventId || item.eventId === eventId) item.unread = false;
      }
      this.state.unreadCount = this.state.inbox.filter(i => i.unread).length;
    }
    return { ok: res.ok, status: res.status, ...json };
  }

  async triggerLeaderboardAction({ action, rowId, demo = false, unavailable = false, on, quoteVerified }) {
    if (this.isGuest || !this.fetchImpl) {
      return { ok: false, status: 401, error: 'Sign in required' };
    }
    const res = await this.fetchImpl(`${this.apiBase}/leaderboard-action`, {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ action, rowId, demo, unavailable, on, quoteVerified }),
    });
    const json = await res.json().catch(() => ({}));
    await this.loadState();
    return { ok: res.ok, status: res.status, ...json };
  }

  paintContainer(root) {
    if (!root) return;

    // 1. Settings independent source toggles: Tiffany AI & AI Watching
    root.querySelectorAll('[data-ck-notify-tiffany]').forEach(btn => {
      const on = Boolean(this.state.prefs?.tiffany?.on);
      btn.disabled = !this.state.entitled;
      btn.setAttribute('aria-pressed', on ? 'true' : 'false');
      btn.dataset.state = on ? 'on' : 'off';
    });

    root.querySelectorAll('[data-ck-notify-ai-watching]').forEach(btn => {
      const on = Boolean(this.state.prefs?.aiWatching?.on);
      btn.disabled = !this.state.entitled;
      btn.setAttribute('aria-pressed', on ? 'true' : 'false');
      btn.dataset.state = on ? 'on' : 'off';
    });

    // 2. Settings independent Email notifications controls
    const ec = this.state.prefs?.emailChannel || {};
    root.querySelectorAll('[data-ck-notify-email-toggle]').forEach(btn => {
      const on = Boolean(ec.enabled && ec.verified);
      btn.disabled = !this.state.entitled || !ec.verified;
      btn.setAttribute('aria-pressed', on ? 'true' : 'false');
      btn.dataset.state = on ? 'on' : 'off';
    });

    root.querySelectorAll('[data-ck-notify-email-unsub]').forEach(btn => {
      btn.disabled = !this.state.entitled || (!ec.verified && !ec.pendingVerification);
    });

    root.querySelectorAll('[data-ck-notify-email-status]').forEach(el => {
      if (!this.state.entitled) {
        el.textContent = 'Sign in with an active membership to manage email alerts.';
      } else if (ec.verified && ec.enabled) {
        el.textContent = `Email notifications active (${ec.maskedEmail || 'verified'})`;
      } else if (ec.verified && !ec.enabled) {
        el.textContent = `Email verified (${ec.maskedEmail || 'verified'}) — paused`;
      } else if (ec.pendingVerification) {
        el.textContent = `Verification pending for ${ec.maskedEmail || 'entered email'} — verify ownership before alerts start`;
      } else if (ec.revokedAt) {
        el.textContent = 'Email notifications unsubscribed';
      } else {
        el.textContent = 'Email notifications off';
      }
    });

    // 3. Settings independent Browser Push controls
    root.querySelectorAll('[data-ck-notify-push-status]').forEach(el => {
      const pd = this.state.prefs?.pushDevice || {};
      if (!this.state.entitled) {
        el.textContent = 'Sign in with an active membership to manage pick notifications.';
      } else if (pd.enabled && pd.permission === 'granted') {
        el.textContent = 'Browser push + in-app bell active';
      } else if (pd.permission === 'denied') {
        el.textContent = 'Browser push blocked — using in-app notification bell only';
      } else if (pd.permission === 'unsupported') {
        el.textContent = 'Browser push unsupported — using in-app notification bell only';
      } else {
        el.textContent = 'In-app notification bell active (browser push off)';
      }
    });

    // 4. In-app notification bell & inbox list
    root.querySelectorAll('[data-ck-notify-bell]').forEach(bell => {
      bell.setAttribute('aria-expanded', this.panelOpen ? 'true' : 'false');
      const badge = bell.querySelector('[data-ck-notify-badge]');
      if (badge) {
        badge.hidden = !(this.state.unreadCount > 0);
        badge.textContent = String(this.state.unreadCount || 0);
      }
    });

    root.querySelectorAll('[data-ck-notify-panel]').forEach(panel => {
      panel.hidden = !this.panelOpen;
      const items = Array.isArray(this.state.inbox) ? this.state.inbox : [];
      panel.innerHTML = items.length
        ? items
            .map(
              item => `<div class="ck-pick-notify-item" data-ck-notify-item="${esc(item.eventId)}">
                <strong>${esc(item.title)}</strong>
                <p>${esc(item.body)}</p>
                <a href="${esc(item.reviewUrl || '/bot')}" data-ck-notify-open="${esc(item.eventId)}">Review on COURT KINGZ</a>
              </div>`
            )
            .join('')
        : '<p data-ck-notify-empty>No new pick notifications.</p>';
    });

    // 5. Leaderboard 3-button member rows: COPY, SWAP, BELL
    const copyTarget = this.state.copyState?.target || null;
    const copyLocked = Boolean(this.state.copyState?.locked);

    root.querySelectorAll('[data-ck-lb-row]').forEach(rowEl => {
      const rowId = rowEl.dataset.memberId || '';
      const isDemo =
        rowEl.dataset.demo === 'true' ||
        rowEl.dataset.demoRow === 'rocket' ||
        rowEl.dataset.demoRow === 'pro' ||
        rowId.startsWith('demo:');
      const isUnavailable = rowEl.dataset.unavailable === 'true' || !rowId;
      const isSelf = rowEl.dataset.self === 'true';
      const allowCopy = rowEl.dataset.allowCopy !== 'false';
      const blocked = !this.state.entitled || isDemo || isUnavailable || isSelf;

      const copyBtn = rowEl.querySelector('[data-ck-lb-copy]');
      const swapBtn = rowEl.querySelector('[data-ck-lb-swap]');
      const bellBtn = rowEl.querySelector('[data-ck-lb-bell]');

      if (copyBtn) {
        const isActiveCopy = !blocked && copyTarget === rowId;
        const alreadyOther = !blocked && Boolean(copyTarget && copyTarget !== rowId);
        copyBtn.disabled = blocked || copyLocked || !allowCopy || isActiveCopy || alreadyOther;
        copyBtn.textContent = isSelf ? 'You' : isActiveCopy ? 'Copying' : 'Copy';
      }

      if (swapBtn) {
        swapBtn.disabled = blocked || !this.state.swapContractConfirmed;
        swapBtn.dataset.swapPendingContract = 'true';
      }

      if (bellBtn) {
        const subOn = !blocked && Boolean(this.state.prefs?.members?.[rowId]?.on);
        bellBtn.disabled = blocked;
        bellBtn.setAttribute('aria-pressed', subOn ? 'true' : 'false');
        bellBtn.dataset.subscribed = subOn ? 'true' : 'false';
      }
    });

    const statusOut = root.querySelector('[data-ck-lb-action-status]');
    if (statusOut) statusOut.textContent = this.statusMessage;
  }

  bindContainer(root) {
    if (!root) return () => {};

    const onSubmit = async e => {
      const emailForm = e.target.closest('[data-ck-notify-email-form]');
      if (!emailForm) return;
      e.preventDefault();
      if (!this.state.entitled) return;
      const input = emailForm.querySelector('[data-ck-notify-email-input]');
      const res = await this.requestEmailVerification(input ? input.value : '');
      this.statusMessage = res.ok
        ? 'Verification sent — confirm ownership before email alerts begin.'
        : res.error || 'Could not start email verification.';
      this.paintContainer(root);
    };

    const onClick = async e => {
      const tiffanyBtn = e.target.closest('[data-ck-notify-tiffany]');
      if (tiffanyBtn) {
        e.preventDefault();
        if (tiffanyBtn.disabled) return;
        const nextOn = !Boolean(this.state.prefs?.tiffany?.on);
        const res = await this.setSubscription('tiffany_ai', nextOn);
        this.statusMessage = res.ok
          ? nextOn
            ? 'Subscribed to Tiffany AI published picks.'
            : 'Unsubscribed from Tiffany AI pick alerts.'
          : res.error || 'Could not update Tiffany AI alerts.';
        this.paintContainer(root);
        return;
      }

      const aiWatchBtn = e.target.closest('[data-ck-notify-ai-watching]');
      if (aiWatchBtn) {
        e.preventDefault();
        if (aiWatchBtn.disabled) return;
        const nextOn = !Boolean(this.state.prefs?.aiWatching?.on);
        const res = await this.setSubscription('ai_watching', nextOn);
        this.statusMessage = res.ok
          ? nextOn
            ? 'Subscribed to AI Watching published entries.'
            : 'Unsubscribed from AI Watching alerts.'
          : res.error || 'Could not update AI Watching alerts.';
        this.paintContainer(root);
        return;
      }

      const emailToggleBtn = e.target.closest('[data-ck-notify-email-toggle]');
      if (emailToggleBtn) {
        e.preventDefault();
        if (emailToggleBtn.disabled) return;
        const nextEnabled = !Boolean(this.state.prefs?.emailChannel?.enabled);
        const res = await this.setEmailEnabled(nextEnabled);
        this.statusMessage = res.ok
          ? nextEnabled
            ? 'Email notifications enabled.'
            : 'Email notifications paused.'
          : res.error || 'Verify email ownership first.';
        this.paintContainer(root);
        return;
      }

      const emailUnsubBtn = e.target.closest('[data-ck-notify-email-unsub]');
      if (emailUnsubBtn) {
        e.preventDefault();
        if (emailUnsubBtn.disabled) return;
        const res = await this.unsubscribeEmail();
        this.statusMessage = res.ok ? 'Email notifications unsubscribed.' : res.error || 'Could not unsubscribe.';
        this.paintContainer(root);
        return;
      }

      const pushOptInBtn = e.target.closest('[data-ck-notify-push-optin]');
      if (pushOptInBtn) {
        e.preventDefault();
        const res = await this.enableBrowserPushFromClick(e);
        this.statusMessage = res.fallbackToInApp
          ? 'Browser push unavailable — in-app/email choices remain active.'
          : 'Browser push notifications enabled.';
        this.paintContainer(root);
        return;
      }

      const pushRevokeBtn = e.target.closest('[data-ck-notify-push-revoke]');
      if (pushRevokeBtn) {
        e.preventDefault();
        await this.revokeBrowserPush();
        this.statusMessage = 'Browser push turned off.';
        this.paintContainer(root);
        return;
      }

      const navBell = e.target.closest('[data-ck-notify-bell]');
      if (navBell) {
        e.preventDefault();
        this.panelOpen = !this.panelOpen;
        this.paintContainer(root);
        return;
      }

      const openLink = e.target.closest('[data-ck-notify-open]');
      if (openLink) {
        e.preventDefault();
        const eventId = openLink.getAttribute('data-ck-notify-open');
        await this.markSeen(eventId);
        this.panelOpen = false;
        this.paintContainer(root);
        this.navigate(openLink.getAttribute('href') || '/bot');
        return;
      }

      const lbBtn = e.target.closest('[data-ck-lb-copy], [data-ck-lb-swap], [data-ck-lb-bell]');
      if (!lbBtn) return;
      e.preventDefault();

      const rowEl = lbBtn.closest('[data-ck-lb-row]');
      const rowId = lbBtn.dataset.memberId || rowEl?.dataset.memberId || '';
      const isDemo =
        lbBtn.dataset.demo === 'true' ||
        rowEl?.dataset.demo === 'true' ||
        rowEl?.dataset.demoRow === 'rocket' ||
        rowEl?.dataset.demoRow === 'pro';
      const isUnavailable = lbBtn.dataset.unavailable === 'true' || rowEl?.dataset.unavailable === 'true';
      const isSelf = lbBtn.dataset.self === 'true' || rowEl?.dataset.self === 'true';

      if (lbBtn.disabled || isDemo || isUnavailable || isSelf) return;

      if (lbBtn.hasAttribute('data-ck-lb-copy')) {
        const res = await this.triggerLeaderboardAction({ action: 'copy', rowId, demo: isDemo, unavailable: isUnavailable });
        this.statusMessage = res.ok
          ? res.message || 'Following shared picks for review on Bot. No Coins spent.'
          : res.error || 'Could not copy member.';
      } else if (lbBtn.hasAttribute('data-ck-lb-swap')) {
        const res = await this.triggerLeaderboardAction({ action: 'swap', rowId, demo: isDemo, unavailable: isUnavailable });
        this.statusMessage = res.error || 'Swap contract awaiting Admin confirmation.';
      } else if (lbBtn.hasAttribute('data-ck-lb-bell')) {
        const curOn = Boolean(this.state.prefs?.members?.[rowId]?.on);
        const res = await this.triggerLeaderboardAction({
          action: 'toggle-bell',
          rowId,
          demo: isDemo,
          unavailable: isUnavailable,
          on: !curOn,
        });
        this.statusMessage = res.ok
          ? res.subscribed
            ? 'Member pick notifications on.'
            : 'Member pick notifications off.'
          : res.error || 'Could not update member bell.';
      }
      this.paintContainer(root);
    };

    root.addEventListener('submit', onSubmit);
    root.addEventListener('click', onClick);
    this.paintContainer(root);
    return () => {
      root.removeEventListener('submit', onSubmit);
      root.removeEventListener('click', onClick);
    };
  }
}

export function createPickNotificationClient(options = {}) {
  return new CKNotificationClient(options);
}
