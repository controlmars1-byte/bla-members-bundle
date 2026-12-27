import assert from 'node:assert/strict';
import { test } from 'node:test';

test('phone theme and active key ignore delayed remote replies', async () => {
  class El {
    constructor(tag) {
      this.tagName = tag.toUpperCase();
      this.children = [];
      this.attrs = {};
      this.dataset = {};
      this.hidden = false;
      this.textContent = '';
      this.classList = { toggle() {}, remove() {}, add() {} };
    }
    append(...elements) { this.children.push(...elements); }
    appendChild(el) { this.append(el); return el; }
    get firstChild() { return this.children[0]; }
    replaceChildren(...elements) { this.children = elements; }
    setAttribute(key, value) { this.attrs[key] = String(value); }
    getAttribute(key) { return this.attrs[key] ?? null; }
    addEventListener() {}
    querySelectorAll(selector) {
      return this.children.flatMap(el => el?.tagName
        ? [selector === '*' || (selector === 'button' && el.tagName === 'BUTTON') ? el : null, ...el.querySelectorAll(selector)].filter(Boolean)
        : []);
    }
  }
  const root = new El('main'), html = new El('html'), body = new El('body');
  const polls = [], commands = [], sockets = [];
  const storage = { getItem: () => 'synthetic-pairing', setItem() {}, removeItem() {} };
  const mock = {
    document: { documentElement: html, body, createElement: tag => new El(tag), addEventListener() {} },
    window: { addEventListener() {} },
    localStorage: storage, sessionStorage: storage,
    location: { hash: '', protocol: 'http:', host: 'local.example' },
    fetch: async url => {
      if (url.endsWith('phone-state')) return new Promise(resolve => polls.push(resolve));
      if (url.endsWith('/list')) return reply({ rows: [] });
      if (url.endsWith('/remote')) return new Promise(resolve => commands.push(resolve));
      throw Error(String(url));
    },
    WebSocket: class {
      constructor() { this.readyState = 0; sockets.push(this); }
      send() {}
      close() { this.readyState = 3; }
    },
    setTimeout: () => 0,
  };
  const old = Object.fromEntries(Object.keys(mock).map(key => [key, Object.getOwnPropertyDescriptor(globalThis, key)]));
  const reply = data => ({ ok: true, status: 200, json: async () => data });
  const state = (style, revision) => ({ stage: 'paired', tvOnline: true, remote: { style, revision } });
  const flush = async () => { for (let i = 0; i < 8; i++) await Promise.resolve(); };
  try {
    for (const [key, value] of Object.entries(mock)) Object.defineProperty(globalThis, key, { value, configurable: true, writable: true });
    const { mountPhone } = await import('../site/tv-pairing/client.mjs');
    mountPhone(root);
    assert.equal(polls.length, 1);
    sockets[0].readyState = 1;
    const push = (style, revision) => sockets[0].onmessage({ data: JSON.stringify(state(style, revision)) });
    push('d', 2);
    assert.equal(html.getAttribute('data-remote-style'), 'd');
    polls[0](reply(state('c', 1)));
    await flush();
    assert.equal(html.getAttribute('data-remote-style'), 'd', 'older poll cannot undo a newer theme');
    push('f', 3);
    assert.equal(html.getAttribute('data-remote-style'), 'f');
    const styleKey = style => root.querySelectorAll('button').find(el => el.dataset.style === style);
    styleKey('d').onclick();
    assert.equal(commands.length, 1);
    push('c', 5);
    commands[0](reply({ remote: { style: 'd', revision: 4 } }));
    await flush();
    assert.equal(html.getAttribute('data-remote-style'), 'c', 'older command cannot undo a newer theme');
    assert.equal(styleKey('c').getAttribute('aria-pressed'), 'true');
  } finally {
    for (const [key, descriptor] of Object.entries(old)) {
      if (descriptor) Object.defineProperty(globalThis, key, descriptor);
      else delete globalThis[key];
    }
  }
});
