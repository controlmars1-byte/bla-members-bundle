// Re-renders an area from an HTML string without rebuilding what did not change, so an open panel keeps its
// nodes, pictures, scroll and focus, and its opening animation does not replay on every tap.
// A private copy of the last HTML is compared with the next one, and only the differences reach the page. Changes made
// to the page by other scripts (painted labels, a failed photo being removed, a drag in progress) are left alone.
const KEYS = ['type', 'data-prop', 'data-id', 'data-player-key', 'data-zone', 'data-idx', 'data-act'];
const keyOf = n => (n.nodeType !== 1 ? String(n.nodeType) : `${n.namespaceURI}|${n.localName}|${n.classList[0] || ''}|${KEYS.map(k => n.getAttribute(k) || '').join('|')}`);

export function createStableRenderer(host) {
  const doc = host.ownerDocument;
  let model = null, live = new WeakMap();

  // Pairs every node of the private copy with its twin on the page.
  const pair = (copy, real) => {
    live.set(copy, real);
    for (let c = copy.firstChild, r = real.firstChild; c && r; c = c.nextSibling, r = r.nextSibling) pair(c, r);
  };
  const make = node => { const real = doc.importNode(node, true); pair(node, real); return real; };

  function patchAttributes(old, next, real) {
    for (const { name } of [...old.attributes]) if (!next.hasAttribute(name)) { old.removeAttribute(name); real.removeAttribute(name); }
    for (const { name, value } of [...next.attributes]) if (old.getAttribute(name) !== value) { old.setAttribute(name, value); real.setAttribute(name, value); }
  }
  // A fresh render always showed form fields at their rendered value, so typed or ticked state follows the HTML.
  function syncField(copy, real) {
    if (real.localName === 'input') {
      const value = copy.getAttribute('value') ?? '';
      if (/^(checkbox|radio)$/.test(real.type)) { if (real.checked !== copy.hasAttribute('checked')) real.checked = copy.hasAttribute('checked'); }
      else if (real.type !== 'range' || copy.hasAttribute('value')) { if (real.value !== value) real.value = value; }
    } else if (real.localName === 'select') {
      const i = copy.selectedIndex; if (real.selectedIndex !== i) real.selectedIndex = i;
    } else if (real.localName === 'textarea' && real.value !== copy.textContent) real.value = copy.textContent;
  }
  function patchChildren(old, next, real) {
    const a = [...old.childNodes], b = [...next.childNodes];
    // Another script replaced or removed one of these: rebuild this one spot, so it can never show old text.
    if (a.some(n => live.get(n)?.parentNode !== real)) {
      old.replaceChildren(...b);
      real.replaceChildren(...b.map(make));
      return;
    }
    let start = 0, end = 0;
    while (start < a.length && start < b.length && keyOf(a[start]) === keyOf(b[start])) start++;
    while (end < a.length - start && end < b.length - start && keyOf(a[a.length - 1 - end]) === keyOf(b[b.length - 1 - end])) end++;
    for (let i = 0; i < start; i++) patch(a[i], b[i]);
    for (let i = 1; i <= end; i++) patch(a[a.length - i], b[b.length - i]);
    const after = end ? a[a.length - end] : null;
    const anchor = after ? live.get(after) : null;
    for (const n of a.slice(start, a.length - end)) { live.get(n).remove(); n.remove(); }
    for (const n of b.slice(start, b.length - end)) { old.insertBefore(n, after); real.insertBefore(make(n), anchor); }
  }
  function patch(old, next) {
    if (old.isEqualNode(next)) return;
    const real = live.get(old);
    if (old.nodeType !== 1) { old.data = next.data; real.data = next.data; return; }
    patchAttributes(old, next, real);
    patchChildren(old, next, real);
  }

  return {
    render(html, { keep = true } = {}) {
      const box = doc.createElement('template');
      box.innerHTML = html;
      const next = box.content;
      if (!keep || !model) {
        live = new WeakMap();
        model = next;
        const fresh = doc.createDocumentFragment();
        for (const n of model.childNodes) fresh.append(make(n));
        host.replaceChildren(fresh);
        live.set(model, host);
        return;
      }
      patchChildren(model, next, host);
      for (const f of model.querySelectorAll('input,select,textarea')) { const r = live.get(f); if (r) syncField(f, r); }
    },
    reset() { model = null; },
  };
}
