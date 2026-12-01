// Tiny DOM helpers (no framework).
export function h(tag, props = {}, ...children) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props || {})) {
    if (v === undefined || v === null || v === false) continue;
    if (k === 'class') el.className = v;
    else if (k === 'style' && typeof v === 'object') for (const [sk, sv] of Object.entries(v)) el.style.setProperty(sk.startsWith('--') ? sk : sk.replace(/[A-Z]/g, (m) => `-${m.toLowerCase()}`), sv);
    else if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2), v);
    else if (k === 'dataset') Object.assign(el.dataset, v);
    else if (k === 'value' && (tag === 'textarea' || tag === 'input')) el.value = v;
    else if (k in el && k !== 'list' && typeof v !== 'string') el[k] = v;
    else el.setAttribute(k, v === true ? '' : v);
  }
  for (const c of children.flat(Infinity)) {
    if (c === null || c === undefined || c === false) continue;
    el.append(c instanceof Node ? c : document.createTextNode(String(c)));
  }
  return el;
}

export function options(values, selected) {
  return values.map((v) => {
    const [value, label] = Array.isArray(v) ? v : [v, v];
    return h('option', { value, selected: value === selected }, label);
  });
}

/** Re-render a container while keeping focus on the element with the same id. */
export function replaceKeepFocus(container, nodes) {
  const id = document.activeElement?.id;
  const inside = id && container.contains(document.activeElement);
  const expanded = new Set([...container.querySelectorAll('details[open]')].map((el) => el.id || el.querySelector('summary')?.textContent));
  container.replaceChildren(...[nodes].flat(Infinity).filter((n) => n !== null && n !== undefined && n !== false));
  for (const el of container.querySelectorAll('details')) if (expanded.has(el.id || el.querySelector('summary')?.textContent)) el.open = true;
  if (inside) document.getElementById(id)?.focus();
}

export const fmt = (n, d = 2) => Number(n || 0).toFixed(d);

/** replaceChildren that skips null/false and flattens arrays. */
export function fill(el, ...kids) {
  el.replaceChildren(...kids.flat(Infinity).filter((k) => k !== null && k !== undefined && k !== false));
  return el;
}
