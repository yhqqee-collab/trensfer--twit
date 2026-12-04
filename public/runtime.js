/* 환승연애 — 독립 실행용 미니 런타임
   Claude 디자인 캔버스 형식(.dc.html)의 <x-dc> 템플릿을 브라우저에서 바로 그린다.
   지원: {{경로}} 치환, <sc-if value>, <sc-for list as>, onClick/onChange, <helmet><style> */
(function () {
  'use strict';

  class DCLogic {
    constructor(props) { this.props = props || {}; this.state = {}; }
    setState(u) {
      const patch = typeof u === 'function' ? u(this.state) : u;
      this.state = Object.assign({}, this.state, patch);
      if (this.__schedule) this.__schedule();
    }
  }
  window.DCLogic = DCLogic;

  const HOLE = /\{\{\s*([^}]*?)\s*\}\}/g;
  function parts(str) {
    const out = []; let last = 0; let m;
    HOLE.lastIndex = 0;
    while ((m = HOLE.exec(str))) {
      if (m.index > last) out.push({ s: str.slice(last, m.index) });
      out.push({ p: m[1].split('.') });
      last = m.index + m[0].length;
    }
    if (last < str.length) out.push({ s: str.slice(last) });
    return out;
  }
  function lookup(path, scope) {
    let v;
    const head = path[0];
    if (head === 'true') return true;
    if (head === 'false') return false;
    for (let s = scope; s; s = s.parent) {
      if (s.vars && Object.prototype.hasOwnProperty.call(s.vars, head)) { v = s.vars[head]; break; }
    }
    for (let i = 1; i < path.length && v != null; i++) v = v[path[i]];
    return v;
  }
  function evalParts(ps, scope) {
    if (ps.length === 1 && ps[0].p) return lookup(ps[0].p, scope);
    let s = '';
    for (const x of ps) { if (x.s != null) s += x.s; else { const v = lookup(x.p, scope); s += v == null ? '' : v; } }
    return s;
  }

  function compile(node) {
    if (node.nodeType === 3) {
      const t = node.nodeValue;
      return t.indexOf('{{') >= 0 ? { k: 'text', ps: parts(t) } : { k: 'text', ps: [{ s: t }] };
    }
    if (node.nodeType !== 1) return null;
    const tag = node.localName;
    const kids = Array.from(node.childNodes).map(compile).filter(Boolean);
    if (tag === 'sc-if') return { k: 'if', ps: parts(node.getAttribute('value') || ''), kids };
    if (tag === 'sc-for') return { k: 'for', ps: parts(node.getAttribute('list') || ''), as: node.getAttribute('as') || 'item', kids };
    const attrs = [];
    for (const a of Array.from(node.attributes)) {
      if (a.name.indexOf('hint-') === 0) continue;
      attrs.push({ n: a.name, ps: parts(a.value) });
    }
    return { k: 'el', tag, ns: node.namespaceURI, attrs, kids };
  }

  function build(tpls, scope, out) {
    for (const t of tpls) {
      if (t.k === 'text') out.push({ text: String(evalParts(t.ps, scope) ?? '') });
      else if (t.k === 'if') { if (evalParts(t.ps, scope)) build(t.kids, scope, out); }
      else if (t.k === 'for') {
        const list = evalParts(t.ps, scope) || [];
        for (let i = 0; i < list.length; i++) {
          const vars = {}; vars[t.as] = list[i];
          build(t.kids, { vars, parent: scope }, out);
        }
      } else {
        const attrs = {}, ev = {};
        for (const a of t.attrs) {
          const v = evalParts(a.ps, scope);
          if (/^on[A-Z]/.test(a.n) || /^on[a-z]+$/.test(a.n)) { if (typeof v === 'function') ev[a.n.slice(2).toLowerCase()] = v; }
          else attrs[a.n] = v;
        }
        const kids = []; build(t.kids, scope, kids);
        out.push({ tag: t.tag, ns: t.ns, attrs, ev, kids });
      }
    }
    return out;
  }

  function setAttr(el, n, v) {
    if (n === 'value' && 'value' in el) { const s = v == null ? '' : String(v); if (el.value !== s && document.activeElement !== el) el.value = s; return; }
    if (v === false || v == null) el.removeAttribute(n);
    else el.setAttribute(n, v === true ? '' : String(v));
  }
  function bindEvents(el, ev) {
    el.__ev = ev;
    if (el.__bound) return;
    el.__bound = true;
    const fire = name => e => { const h = el.__ev && el.__ev[name]; if (h) h(e); };
    el.addEventListener('click', fire('click'));
    el.addEventListener('input', fire('change'));
  }
  function create(v) {
    if (v.text != null) return document.createTextNode(v.text);
    const el = v.ns && v.ns !== 'http://www.w3.org/1999/xhtml' ? document.createElementNS(v.ns, v.tag) : document.createElement(v.tag);
    for (const n in v.attrs) setAttr(el, n, v.attrs[n]);
    bindEvents(el, v.ev);
    for (const k of v.kids) el.appendChild(create(k));
    el.__v = v;
    return el;
  }
  function patch(parent, kids) {
    const cur = Array.from(parent.childNodes);
    for (let i = 0; i < kids.length; i++) {
      const v = kids[i], el = cur[i];
      if (!el) { parent.appendChild(create(v)); continue; }
      if (v.text != null) {
        if (el.nodeType === 3) { if (el.nodeValue !== v.text) el.nodeValue = v.text; }
        else parent.replaceChild(create(v), el);
        continue;
      }
      if (el.nodeType !== 1 || el.localName !== v.tag) { parent.replaceChild(create(v), el); continue; }
      const old = el.__v ? el.__v.attrs : {};
      for (const n in old) if (!(n in v.attrs)) el.removeAttribute(n);
      for (const n in v.attrs) if (old[n] !== v.attrs[n] || n === 'value') setAttr(el, n, v.attrs[n]);
      el.__ev = v.ev; el.__v = v;
      patch(el, v.kids);
    }
    for (let i = cur.length - 1; i >= kids.length; i--) parent.removeChild(cur[i]);
  }

  window.mountDC = function (opts) {
    const doc = new DOMParser().parseFromString(opts.html, 'text/html');
    const xdc = doc.querySelector('x-dc');
    const helmet = xdc.querySelector('helmet');
    let styleTpl = null;
    if (helmet) {
      helmet.querySelectorAll('link').forEach(l => document.head.appendChild(document.importNode(l, true)));
      const st = helmet.querySelector('style');
      if (st) styleTpl = parts(st.textContent);
      helmet.remove();
    }
    const tpls = Array.from(xdc.childNodes).map(compile).filter(Boolean);
    const styleEl = document.createElement('style');
    document.head.appendChild(styleEl);

    const comp = new opts.Component(opts.props);
    let queued = false;
    const render = () => {
      queued = false;
      const vals = comp.renderVals();
      const scope = { vars: vals, parent: null };
      if (styleTpl) { const css = evalParts(styleTpl, scope); if (styleEl.textContent !== css) styleEl.textContent = css; }
      patch(opts.root, build(tpls, scope, []));
    };
    comp.__schedule = () => { if (!queued) { queued = true; requestAnimationFrame(render); } };
    render();
    if (comp.componentDidMount) comp.componentDidMount();
    return comp;
  };
})();
