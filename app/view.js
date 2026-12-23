// The page: a template with {{ holes }}, loops and events. After each change of state only what is different is written to the page.
// Template: text and attributes with {{ a.b }}, onClick="{{ f }}", ref="{{ f }}", <sc-for list="{{ rows }}" as="r"> ... </sc-for>, <sc-if value="{{ x }}"> ... </sc-if>.
(() => {
  const HOLE = /\{\{\s*([\w.$]+)\s*\}\}/, EVENT = { ondoubleclick: 'dblclick', onblur: 'focusout' };
  const read = p => { if (p === 'true' || p === 'false') return () => p === 'true'; const k = p.split('.'); return k.length < 2 ? v => v[p] : v => { let o = v; for (const n of k) { if (o == null) return; o = o[n]; } return o; }; };
  const value = s => {                                         // "{{ a }}" gives the value itself, "x {{ a }} y" a text
    const b = s.split(/\{\{\s*([\w.$]+)\s*\}\}/); if (b.length === 3 && !b[0].trim() && !b[2].trim()) return read(b[1]);
    const f = b.map((t, i) => i & 1 ? read(t) : null); return v => { let o = ''; for (let i = 0; i < b.length; i++) o += f[i] ? f[i](v) ?? '' : b[i]; return o; };
  };
  const live = n => n.nodeType === 3 ? HOLE.test(n.data) : n.nodeType === 1 && (/^sc-/.test(n.localName) || [...n.attributes].some(a => HOLE.test(a.value)) || [...n.childNodes].some(live));

  // compile: a template node -> make(jobs, ends): a new page node; jobs are run with the values at every change, ends when it goes away
  function compile(n) {
    if (n.nodeType === 8) return null; if (!live(n)) return () => document.importNode(n, true);
    if (n.nodeType === 3) { const f = value(n.data); return jobs => { const t = document.createTextNode(''); let was = ''; jobs.push(v => { const x = f(v) ?? '', s = x === true || x === false ? '' : String(x); if (s !== was) t.data = was = s; }); return t; }; }
    if (n.localName === 'sc-for') return loop(value(n.getAttribute('list')), n.getAttribute('as'), n);
    if (n.localName === 'sc-if') { const f = value(n.getAttribute('value')); return loop(v => f(v) ? [1] : [], '$if', n); }
    const own = n.cloneNode(false), set = [], kids = [...n.childNodes].map(compile).filter(Boolean);
    for (const { name, value: s } of [...n.attributes]) if (HOLE.test(s)) { own.removeAttribute(name); set.push(attribute(n, name, s)); } const bare = document.importNode(own, false);
    return (jobs, ends) => { const e = bare.cloneNode(false); for (const k of kids) e.append(k(jobs, ends)); for (const f of set) f(e, jobs, ends); return e; };
  }
  function attribute(n, name, s) {
    if (name === 'style') {                                    // one property at a time: what the program sets by hand on the same element stays
      const fixed = [], moving = []; for (const d of s.split(/;\s*/)) { const i = d.indexOf(':'); if (i > 0) (HOLE.test(d) ? moving : fixed).push([d.slice(0, i).trim(), d.slice(i + 1).trim()]); }
      const text = fixed.map(d => d.join(': ')).join('; '), f = moving.map(([k, x]) => [k, value(x)]);
      return (e, jobs) => { e.style.cssText = text; for (const [k, g] of f) { let was; jobs.push(v => { const x = g(v) ?? ''; if (x !== was) e.style.setProperty(k, was = x); }); } };
    }
    const f = value(s);
    if (name === 'ref') return (e, jobs, ends) => { let was; jobs.push(v => { const r = f(v); if (r !== was) { was && was(null); was = r; r && r(e); } }); ends.push(() => was && was(null)); };
    if (/^on/.test(name)) {
      const typed = name === 'onchange' && n.localName === 'input' && !/^(file|checkbox|radio)$/.test(n.type), kind = typed ? 'input' : EVENT[name] || name.slice(2);
      return (e, jobs) => { let h; e.addEventListener(kind, x => { h && h(x); typed && app.forceUpdate(); }); jobs.push(v => { h = f(v); }); };      // typed: a field shows what the state says, also when the state refused the letter
    }
    if (name === 'value') return (e, jobs) => jobs.push(v => { const x = String(f(v) ?? ''); if (e.value !== x) e.value = x; });
    const say = /^(aria|data)-/.test(name); return (e, jobs) => { let was; jobs.push(v => { const x = f(v); if (x === was) return; was = x; if (x == null || (x === false && !say)) e.removeAttribute(name); else e.setAttribute(name, x === true && !say ? '' : x); }); };
  }
  function block(kids, v) { const jobs = [], ends = [], nodes = kids.map(k => k(jobs, ends)); for (const j of jobs) j(v); return { jobs, ends, nodes }; }
  function loop(list, as, n) {
    const kids = [...n.childNodes].map(compile).filter(Boolean), drop = (b, end) => { for (const f of b.ends) f(); while (b.head.nextSibling !== end) b.head.nextSibling.remove(); b.head.remove(); };
    return (jobs, ends) => {
      const end = document.createComment(''), rows = []; ends.push(() => { for (const b of rows) for (const f of b.ends) f(); });
      jobs.push(v => {
        const l = list(v) || []; while (rows.length > l.length) drop(rows.pop(), end);
        for (let i = 0; i < l.length; i++) { const s = Object.create(v); s[as] = l[i]; s.$index = i; if (rows[i]) { for (const j of rows[i].jobs) j(s); } else { const b = rows[i] = block(kids, s); b.head = document.createComment(''); end.before(b.head, ...b.nodes); } }
      });
      const f = document.createDocumentFragment(); f.append(end); return f;
    };
  }

  // The program of the page extends this: state, setState(change or function, then), forceUpdate, renderVals() and the usual three moments.
  let app = null;
  window.DCLogic = class {
    #page = null; #line = []; #after = []; #due = false;         // private: a program may use any name for its own
    constructor(props) { this.props = props || {}; this.state = {}; }
    setState(change, then) { this.#line.push(change); if (then) this.#after.push(then); this.#wake(); }
    forceUpdate(then) { if (then) this.#after.push(then); this.#wake(); }
    #wake() { if (this.#due || !this.#page) return; this.#due = true; queueMicrotask(() => this.#flush()); }
    #flush() {
      this.#due = false; const was = this.state, line = this.#line, after = this.#after; this.#line = []; this.#after = []; let s = was;
      for (const c of line) { const d = typeof c === 'function' ? c(s, this.props) : c; if (d) s = { ...s, ...d }; } this.state = s;
      const v = this.renderVals(); for (const j of this.#page.jobs) j(v); if (this.componentDidUpdate) this.componentDidUpdate(this.props, was); for (const f of after) f();
    }
    mount(template, place) { app = this; this.#page = block([...template.childNodes].map(compile).filter(Boolean), this.renderVals()); place.replaceChildren(...this.#page.nodes); if (this.componentDidMount) this.componentDidMount(); if (this.#line.length) this.#wake(); return this; }
  };
})();
