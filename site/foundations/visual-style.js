/* Private dashboard visual preference: one explicit write at a known revision. */
(() => {
  const endpoint = "/api/account/visual-style";
  const receiptKey = "ck.accounts.visual-style-write.v1";
  const isStyle = (value) => typeof value === "string" && /^[gfdcn]$/.test(value);
  const revisionOK = (value) => Number.isSafeInteger(value) && value >= 0;
  const operationOK = (value) => typeof value === "string" && /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(value);
  const isRecord = (value) => value && isStyle(value.style) && revisionOK(value.revision) &&
    (value.revision === 0 ? value.operation === null : operationOK(value.operation));
  let owner = null, current = null, writable = false, intent = null, inFlight = null, generation = 0;
  let observation = 0;

  function readReceipt() {
    try {
      const value = JSON.parse(sessionStorage.getItem(receiptKey) || "null");
      if (value && typeof value.owner === "string" && isStyle(value.style) && operationOK(value.operation) &&
          Number.isFinite(value.at) && value.at <= Date.now() && Date.now() - value.at < 120000 &&
          (!value.sent || revisionOK(value.revision))) return value;
    } catch {}
    return null;
  }

  function retain(value) {
    try {
      if (value) sessionStorage.setItem(receiptKey, JSON.stringify(value));
      else sessionStorage.removeItem(receiptKey);
    } catch {}
  }

  function publish(style, message) {
    if (isStyle(style)) {
      try { if (localStorage.getItem("npb.mb.style") !== style) localStorage.setItem("npb.mb.style",style); } catch {}
    }
    window.__ckDashboardStyleView = { style, message, authoritative: !!current };
    window.dispatchEvent(new Event("ck:dashboard-visual-style"));
  }

  const matches = (record, write) => isRecord(record) && write.sent &&
    record.revision === write.revision + 1 && record.style === write.style && record.operation === write.operation;

  function clear(message, style = current?.style) {
    ++observation;
    intent = null;
    retain(null);
    publish(style,message);
  }

  // A reloaded document only observes a sent operation. It never writes or
  // resends from sessionStorage, even if the old request was interrupted.
  function observe(write) {
    const watching = ++observation;
    const member = owner;
    const unchanged = () => owner === member && watching === observation && intent?.operation === write.operation;
    (async () => {
      for (const delay of [80, 220, 550, 900]) {
        await new Promise(resolve => setTimeout(resolve,delay));
        if (!unchanged()) return;
        try {
          const res = await fetch(endpoint, {credentials:"same-origin", cache:"no-store"});
          if (!unchanged()) return;
          if (res.status === 401) { signOut(); publish(null,"Sign in again to save a style."); return; }
          if (!res.ok) continue;
          const json = await res.json();
          if (!unchanged() || !isRecord(json.current) || json.current.revision < (current?.revision ?? 0)) continue;
          current = json.current;
          if (matches(current,write)) { clear("Saved to your account."); return; }
          if (current.revision > write.revision) { clear("The saved style changed elsewhere. Choose again to save."); return; }
        } catch {}
      }
      if (unchanged()) clear("Not confirmed by the account. Choose again to save.");
    })();
  }

  function hydrate(member, record, canWrite) {
    if (!member) return;
    ++generation;
    ++observation;
    owner = member;
    writable = canWrite && isRecord(record);
    current = isRecord(record) ? record : null;
    inFlight = null;
    const last = readReceipt();
    intent = last?.owner === owner ? last : null;
    if (!intent) { clear(""); return; }
    if (!intent.sent) {
      clear("The newer selection was not saved. Choose again to save.");
      return;
    }
    if (matches(current,intent)) { clear("Saved to your account."); return; }
    if (current && current.revision > intent.revision) { clear("The saved style changed elsewhere. Choose again to save."); return; }
    publish(intent.style,"Waiting for account confirmation…");
    observe(intent);
  }

  function signOut() {
    ++generation;
    ++observation;
    const last = readReceipt();
    if (last) {
      try { if (localStorage.getItem("npb.mb.style") === last.style) localStorage.removeItem("npb.mb.style"); } catch {}
    }
    retain(null);
    owner = current = intent = inFlight = null;
    writable = false;
    publish(null,"");
  }

  async function drain() {
    if (!owner || !current || !writable || inFlight || !intent || intent.sent) return;
    const documentGeneration = generation;
    const member = owner;
    const write = { ...intent, revision:current.revision, sent:true };
    intent = inFlight = write;
    retain(write);
    publish(write.style,"Saving style…");
    const active = () => generation === documentGeneration && owner === member && inFlight === write;
    try {
      // The tiny request is conditional, not a general-state or unload replay.
      const res = await fetch(endpoint, {
        method:"PUT", credentials:"same-origin", keepalive:true,
        headers:{"content-type":"application/json"},
        body:JSON.stringify({style:write.style, revision:write.revision, operation:write.operation}),
      });
      if (!active()) return;
      if (res.status === 401) { signOut(); publish(null,"Sign in again to save a style."); return; }
      const json = await res.json();
      if (!active()) return;
      if (res.ok && matches(json.current,write)) {
        current = json.current;
        inFlight = null;
        if (intent?.operation === write.operation) clear("Saved to your account.");
        else void drain(); // latest explicit choice in this still-open document only
        return;
      }
      inFlight = null;
      if (res.status === 409 && isRecord(json.current)) {
        current = json.current;
        clear("The saved style changed elsewhere. Choose again to save.");
      } else if (intent?.operation === write.operation) {
        publish(intent.style,"Account save not confirmed.");
        observe(intent);
      } else {
        publish(intent?.style,"The newer selection was not saved. Choose again to save.");
      }
    } catch {
      if (!active()) return;
      inFlight = null;
      publish(intent?.style,"Account save not confirmed.");
      if (intent?.operation === write.operation) observe(intent);
    }
  }

  function choose(style) {
    if (!isStyle(style)) return;
    ++observation;
    if (!owner || !current || !writable || !globalThis.crypto?.randomUUID) {
      publish(style,"This tab only. Account saving is not ready.");
      return;
    }
    intent = {owner,style,operation:crypto.randomUUID(),at:Date.now(),sent:false,revision:current.revision};
    retain(intent);
    publish(style,"Saving style…");
    void drain();
  }

  window.CKDashboardStyle = Object.freeze({ choose, hydrate, signOut });
})();
