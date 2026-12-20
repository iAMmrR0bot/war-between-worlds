/*! HASFREE1 — keeps every ":has()" style rule's look while taking ":has()" out of the page's style rules.
 * Why: with ":has()" in page-wide style rules, the browser restyles the whole page on almost every text or "hidden" change
 * (bot round on a 4x-slowed phone: style work 13.7 s -> 1.4 s without them).
 * How: each ":has(ARG)" in a rule becomes ":is(:where([data-hz~=hN]), NEVER)", where NEVER never matches but has ARG's exact specificity,
 * so the cascade is unchanged. Token hN (in a data-hz attribute) is kept on exactly the elements that match "BASE:has(ARG)" (BASE = the compound it sits on),
 * re-checked once per batch of DOM changes (MutationObserver, attributes the conditions read only) and on focus changes.
 * Before any style or layout read, pending changes are applied first, so code that measures right after a change sees the same styles as before.
 * Off switch: localStorage wbw_hasfree = "0" (then the original rules stay). No timers. */
(function (W, D) {
  "use strict";
  try { if (W.localStorage && localStorage.getItem("wbw_hasfree") === "0") return; } catch (e) {}
  if (W.__HASFREE1) return;
  var CONDS = [], BYKEY = {}, ATTRS = { "class": 1 }, FOCUS = false, pending = false, busy = false, mo = null, seen = new WeakSet();
  var CLS2C = {}, OPTS = null, offOn = false, DONE = [], stats = { rules: 0, skipped: 0, evals: 0, ms: 0 };

  /* ---------- selector text helpers ---------- */
  function close(s, i) { /* s[i] is "(" or "[": index of its match */
    var open = s[i], shut = open === "(" ? ")" : "]", d = 0, q = null;
    for (var k = i; k < s.length; k++) {
      var ch = s[k];
      if (q) { if (ch === "\\") k++; else if (ch === q) q = null; continue; }
      if (ch === '"' || ch === "'") { q = ch; continue; }
      if (ch === "\\") { k++; continue; }
      if (ch === "(" || ch === "[") d++;
      else if (ch === ")" || ch === "]") { d--; if (d === 0) return ch === shut ? k : -1; }
    }
    return -1;
  }
  function splitTop(s, sep) { /* split on sep at depth 0 */
    var out = [], st = 0;
    for (var k = 0; k < s.length; k++) {
      var ch = s[k];
      if (ch === "\\") { k++; continue; }
      if (ch === '"' || ch === "'") { var e = s.indexOf(ch, k + 1); k = e < 0 ? s.length : e; continue; }
      if (ch === "(" || ch === "[") { k = close(s, k); if (k < 0) return null; continue; }
      if (ch === sep) { out.push(s.slice(st, k)); st = k + 1; }
    }
    out.push(s.slice(st));
    return out;
  }
  /* specificity of one complex selector (no top-level commas); relative selectors allowed */
  function specOne(s) {
    var a = 0, b = 0, c = 0, k = 0;
    s = s.trim();
    while (k < s.length) {
      var ch = s[k];
      if (ch === "\\") { k += 2; continue; }
      if (ch === "#") { a++; k++; while (k < s.length && /[\w\-\u00a0-\uffff\\]/.test(s[k])) k += s[k] === "\\" ? 2 : 1; continue; }
      if (ch === ".") { b++; k++; while (k < s.length && /[\w\-\u00a0-\uffff\\]/.test(s[k])) k += s[k] === "\\" ? 2 : 1; continue; }
      if (ch === "[") { b++; k = close(s, k) + 1; continue; }
      if (ch === ":") {
        var pe = s[k + 1] === ":"; var m = /^::?([\w-]+)/.exec(s.slice(k)); var name = m ? m[1].toLowerCase() : ""; k += m ? m[0].length : 1;
        if (s[k] === "(") {
          var e = close(s, k), inner = s.slice(k + 1, e); k = e + 1;
          if (name === "where") continue;
          if (name === "is" || name === "not" || name === "has" || name === "matches") { var sp = specList(inner); a += sp[0]; b += sp[1]; c += sp[2]; continue; }
          if (name === "nth-child" || name === "nth-last-child") { b++; var of = / of /i.exec(inner); if (of) { var s2 = specList(inner.slice(of.index + 4)); a += s2[0]; b += s2[1]; c += s2[2]; } continue; }
          if (pe) c++; else b++; continue;
        }
        if (pe || /^(before|after|first-line|first-letter)$/.test(name)) c++; else b++;
        continue;
      }
      if (/[a-zA-Z\-_\u00a0-\uffff]/.test(ch)) { c++; while (k < s.length && /[\w\-\u00a0-\uffff\\]/.test(s[k])) k++; continue; }
      if (ch === "*") { k++; continue; }
      if (ch === "|") { k++; continue; }
      k++;
    }
    return [a, b, c];
  }
  function specList(s) {
    var parts = splitTop(s, ","), best = [0, 0, 0];
    for (var i = 0; i < parts.length; i++) { var p = specOne(parts[i]); if (p[0] > best[0] || (p[0] === best[0] && (p[1] > best[1] || (p[1] === best[1] && p[2] > best[2])))) best = p; }
    return best;
  }
  function never(sp) { /* matches nothing; specificity exactly sp */
    var t = ":not(*)", i;
    for (i = 0; i < sp[0]; i++) t += "#hzn";
    for (i = 0; i < sp[1]; i++) t += ".hzn";
    for (i = 0; i < sp[2]; i++) t += ":not(hzq)";
    return t.replace(":not(*)", "") + ":not(*)";
  }
  var PSEUDO_EL = /::?(before|after|first-line|first-letter|placeholder|marker|selection|backdrop|file-selector-button|-webkit-[\w-]+)\b/g;
  function isCombinator(ch) { return ch === " " || ch === ">" || ch === "+" || ch === "~" || ch === "\n" || ch === "\t"; }
  /* index range of the compound around position p (at depth 0 of string s) */
  function compoundAt(s, p) {
    var st = p, en = p, k;
    for (k = p - 1; k >= 0; k--) {
      var ch = s[k];
      if (ch === ")" || ch === "]") { var d = 0; for (; k >= 0; k--) { if (s[k] === ")" || s[k] === "]") d++; else if (s[k] === "(" || s[k] === "[") { d--; if (d === 0) break; } } continue; }
      if (isCombinator(ch) && s[k - 1] !== "\\") break;
    }
    st = k + 1;
    for (k = p; k < s.length; k++) {
      var c2 = s[k];
      if (c2 === "(" || c2 === "[") { k = close(s, k); continue; }
      if (isCombinator(c2) || c2 === ",") break;
    }
    en = k;
    return [st, en];
  }
  function toks(t, re) { var o = [], m; re.lastIndex = 0; while ((m = re.exec(t))) if (o.indexOf(m[1]) < 0) o.push(m[1]); return o; }
  /* a selector list that matches any element ARG could be about: its classes, ids, attributes and leading tags */
  function tokSel(arg) {
    var parts = [];
    toks(arg, /\.([\w-]+)/g).forEach(function (k) { parts.push("." + CSS.escape(k)); });
    toks(arg, /#([\w-]+)/g).forEach(function (k) { parts.push("#" + CSS.escape(k)); });
    toks(arg, /\[\s*([\w-]+)/g).forEach(function (k) { parts.push("[" + k + "]"); });
    toks(arg, /(?:^|[\s>+~(,])([a-zA-Z][\w-]*)/g).forEach(function (k) { parts.push(k); });
    return parts.length ? parts.join(",") : "*";
  }
  function oneCompound(t) { /* no combinator at depth 0 */
    for (var k = 0; k < t.length; k++) {
      var ch = t[k];
      if (ch === "\\") { k++; continue; }
      if (ch === "(" || ch === "[") { k = close(t, k); if (k < 0) return false; continue; }
      if (isCombinator(ch)) return false;
    }
    return t.length > 0;
  }
  function cond(base, arg) {
    base = (base || "").replace(PSEUDO_EL, "").trim() || "*";
    var key = base + "\u0001" + arg;
    if (BYKEY[key]) return BYKEY[key];
    var c = { id: CONDS.length, base: base, arg: arg, q: base + ":has(" + arg + ")", cls: "hz" + CONDS.length, tok: "h" + CONDS.length, els: [] };
    try { D.querySelector(c.q); } catch (e) { return null; }
    ((arg + " " + base).match(/\[\s*([\w-]+)/g) || []).forEach(function (x) { ATTRS[x.replace(/[\[\s]/g, "").toLowerCase()] = 1; });
    if (/#/.test(arg + base)) ATTRS.id = 1;
    if (/:(disabled|enabled)/.test(base)) ATTRS.disabled = 1;
    if (/:disabled|:enabled/.test(arg)) ATTRS.disabled = 1;
    if (/:checked/.test(arg)) ATTRS.checked = 1;
    if (/:focus/.test(arg)) FOCUS = true;
    if (/:(hover|active|target|checked|indeterminate|valid|invalid|placeholder-shown|open|popover-open|modal|fullscreen|playing|paused|user-)/.test(arg)) return null;
    /* how to find matches cheaply: from the ARG side when ARG is one compound with an id/class/attribute, else from the BASE side */
    var rel = "", body = arg;
    if (/^[>+~]/.test(arg)) { rel = arg[0]; body = arg.slice(1).trim(); }
    var simple = oneCompound(body), flat = simple ? body.replace(/\((?:[^()]|\([^()]*\))*\)/g, "()") : "";
    var strong = simple && /[#.\[]/.test(flat);
    c.mode = simple && strong ? "arg" : "base"; c.rel = rel; c.body = body;
    c.cls_ = toks(arg, /\.([\w-]+)/g).concat(toks(base, /\.([\w-]+)/g));
    c.attr_ = toks(arg + " " + base, /\[\s*([\w-]+)/g).map(function (x) { return x.toLowerCase(); }).concat(/:(disabled|enabled)/.test(arg + base) ? ["disabled"] : []);
    c.argSel = tokSel(arg); c.baseSel = base;
    c.structural = !!rel && rel !== ">" || /:(empty|nth-|first-|last-|only-)|[+~]/.test(arg);
    c.text = /:empty/.test(arg);
    c.focus = /:focus/.test(arg);
    c.cls_.forEach(function (k) { (CLS2C[k] || (CLS2C[k] = [])).push(c); });
    BYKEY[key] = c; CONDS.push(c); BYTOK[c.tok] = c; SB = null;
    return c;
  }
  /* rewrite one selector string at one nesting level; returns null when it can't be done safely */
  function rewrite(s) {
    var out = "", k = 0;
    while (true) {
      var p = s.indexOf(":has(", k);
      if (p < 0) { out += s.slice(k); break; }
      /* is this :has inside a parenthesised pseudo of this level? then rewrite that argument recursively */
      var d = 0, q, j;
      for (j = k; j < p; j++) { q = s[j]; if (q === "(" || q === "[") { var e0 = close(s, j); if (e0 > p) { d = 1; break; } j = e0; } }
      if (d) { /* s[j] opens a group that contains the :has: rewrite its inside with this compound as outer base */
        var e1 = close(s, j), m = /:([\w-]+)$/.exec(s.slice(0, j)), name = m ? m[1].toLowerCase() : "";
        if (name !== "not" && name !== "is" && name !== "where" && name !== "matches") return null;
        var inner = s.slice(j + 1, e1), cr = compoundAt(s, j), outerBase = s.slice(cr[0], j - name.length - 1) + s.slice(e1 + 1, cr[1]);
        var parts = splitTop(inner, ","); if (!parts) return null;
        var newParts = [];
        for (var i = 0; i < parts.length; i++) {
          if (parts[i].indexOf(":has(") < 0) { newParts.push(parts[i]); continue; }
          var r = rewriteNested(parts[i], outerBase); if (r == null) return null; newParts.push(r);
        }
        out += s.slice(k, j + 1) + newParts.join(",") + ")";
        k = e1 + 1; continue;
      }
      var e = close(s, p + 4); if (e < 0) return null;
      var arg = s.slice(p + 5, e).trim();
      if (arg.indexOf(":has(") >= 0) return null;
      var cr2 = compoundAt(s, p), base = s.slice(cr2[0], p) + s.slice(e + 1, cr2[1]);
      if (/:has\(/.test(base)) base = base.replace(/:has\(/g, ":has("); /* other :has on same compound stay in BASE as a narrower candidate set */
      var c = cond(base, arg); if (!c) return null;
      out += s.slice(k, p) + ":is(:where([data-hz~=\"" + c.tok + "\"])," + never(specList(arg)) + ")";
      k = e + 1;
    }
    return out;
  }
  /* a complex selector that sits inside :not()/:is() of compound outerBase */
  function rewriteNested(part, outerBase) {
    var t = part.trim();
    var bare = /^:has\(/.test(t) && close(t, 4) === t.length - 1; /* the whole argument is one :has(...) */
    if (bare) {
      var arg = t.slice(5, -1).trim(); if (arg.indexOf(":has(") >= 0) return null;
      var c = cond(outerBase.replace(/:has\([^)]*\)/g, ""), arg); if (!c) return null;
      return ":is(:where([data-hz~=\"" + c.tok + "\"])," + never(specList(arg)) + ")";
    }
    return rewrite(part);
  }

  /* ---------- rules ---------- */
  function sheetRules(sh) { try { return sh.cssRules; } catch (e) { return null; } }
  function processList(list) {
    if (!list) return;
    for (var i = 0; i < list.length; i++) {
      var r = list[i];
      if (r.cssRules && r.selectorText === undefined) { processList(r.cssRules); continue; }
      var sel = r.selectorText;
      if (!sel || sel.indexOf(":has(") < 0 || r.__hz) continue;
      var n = rewrite(sel);
      if (n == null || n === sel) { stats.skipped++; continue; }
      try { r.selectorText = n; } catch (e) {}
      if (r.selectorText === sel) { stats.skipped++; continue; }
      r.__hz = 1; stats.rules++; DONE.push([r, sel, n]);
    }
  }
  function processSheet(sh) {
    if (!sh || seen.has(sh)) return;
    var on = sh.ownerNode; if (on && on.nodeName === "STYLE" && (on.textContent || "").indexOf(":has(") < 0) { seen.add(sh); return; } /* nothing to do: skip the rule walk */
    var l = sheetRules(sh); if (!l) return; seen.add(sh);
    var na = Object.keys(ATTRS).length; processList(l);
    ANYSEL = ""; SB = null;
    if (mo && OPTS && Object.keys(ATTRS).length !== na) { OPTS.attributeFilter = Object.keys(ATTRS); mo.disconnect(); if (!offOn) mo.observe(D.documentElement, OPTS); }
  }
  function processAll() { for (var i = 0; i < D.styleSheets.length; i++) processSheet(D.styleSheets[i]); }

  /* ---------- conditions ---------- */
  /* matches are kept in one data-hz attribute (not in class, so the page's own class watchers never see these writes) */
  function mark(el, tok, on) {
    var v = el.getAttribute("data-hz") || "", list = v ? v.split(" ") : [], i = list.indexOf(tok);
    if (on) { if (i >= 0) return; list.push(tok); } else { if (i < 0) return; list.splice(i, 1); }
    if (list.length) el.setAttribute("data-hz", list.join(" ")); else el.removeAttribute("data-hz");
  }
  /* elements matching BASE:has(ARG), in document order */
  function find(c) {
    if (c.mode !== "arg") {
      var cand = D.querySelectorAll(c.base), out = [], hq = ":has(" + c.arg + ")";
      for (var i = 0; i < cand.length; i++) if (cand[i].matches(hq)) out.push(cand[i]);
      return out;
    }
    var hits = D.querySelectorAll(c.body), set = new Set(), res = [];
    for (var j = 0; j < hits.length; j++) {
      var h = hits[j], e;
      if (c.rel === ">") { e = h.parentElement; if (e && !set.has(e) && e.matches(c.base)) set.add(e); }
      else if (c.rel === "+") { e = h.previousElementSibling; if (e && !set.has(e) && e.matches(c.base)) set.add(e); }
      else if (c.rel === "~") { for (e = h.previousElementSibling; e; e = e.previousElementSibling) if (!set.has(e) && e.matches(c.base)) set.add(e); }
      else { for (e = h.parentElement; e; e = e.parentElement) { if (set.has(e)) break; if (e.matches(c.base)) set.add(e); } }
    }
    if (!set.size) return res;
    if (set.size === 1) { set.forEach(function (x) { res.push(x); }); return res; }
    set.forEach(function (x) { res.push(x); });
    res.sort(function (a, b) { return a === b ? 0 : (a.compareDocumentPosition(b) & 4 ? -1 : 1); });
    return res;
  }

  function evalAll(only) {
    var t = (W.performance && performance.now()) || 0;
    pending = false; busy = true;
    try {
      var list = only || CONDS;
      for (var i = 0; i < list.length; i++) {
        var c = list[i], now, t1 = W.performance ? performance.now() : 0;
        try { now = find(c); } catch (e) { try { now = D.querySelectorAll(c.q); } catch (e2) { continue; } }
        c.ms = (c.ms || 0) + ((W.performance ? performance.now() : 0) - t1);
        var next = Array.isArray(now) ? now : Array.prototype.slice.call(now), old = c.els;
        if (next.length === old.length) { var same = true; for (var j = 0; j < next.length; j++) if (next[j] !== old[j]) { same = false; break; } if (same && !STRAY) continue; }
        var keep = new Set(next), stale = STRAY ? D.querySelectorAll('[data-hz~="' + c.tok + '"]') : [];
        for (j = 0; j < old.length; j++) if (!keep.has(old[j])) mark(old[j], c.tok, false);
        for (j = 0; j < stale.length; j++) if (!keep.has(stale[j])) mark(stale[j], c.tok, false); /* copies made with cloneNode/innerHTML */
        for (j = 0; j < next.length; j++) mark(next[j], c.tok, true);
        c.els = next;
      }
    } finally { busy = false; STRAY = false; }
    stats.evals++; stats.ms += ((W.performance && performance.now()) || 0) - t;
    if (mo) mo.takeRecords(); /* our own class writes */
  }
  /* which conditions a batch of DOM changes can affect (null = none) */
  var ANYSEL = "", STRUCT = [], SB = null, SEENT = null, STRAY = false, BYTOK = {};
  function structSel() {
    STRUCT = CONDS.filter(function (c) { return c.structural || c.argSel === "*"; });
    var uniq = function (a) { return a.filter(function (x, i) { return a.indexOf(x) === i; }).join(","); };
    SB = { base: uniq(STRUCT.map(function (c) { return c.baseSel; })) || "hz-none",
           text: uniq(STRUCT.filter(function (c) { return c.text; }).map(function (c) { return c.argSel; })),
           sib: uniq(STRUCT.filter(function (c) { return c.rel === "+" || c.rel === "~"; }).map(function (c) { return c.baseSel; })) };
  }
  function anySel() {
    if (ANYSEL) return ANYSEL;
    var p = {}; CONDS.forEach(function (c) { if (c.argSel !== "*") c.argSel.split(",").forEach(function (x) { p[x] = 1; }); });
    return (ANYSEL = Object.keys(p).join(",") || "hz-none");
  }
  function relevant(recs) {
    var hit = null, all = false; SEENT = new Set(); if (!SB) structSel();
    function add(c) { if (!hit) hit = new Set(); hit.add(c); }
    function touches(n, sel) { return n.nodeType === 1 && (n.matches(sel) || !!n.querySelector(sel)); }
    for (var i = 0; i < recs.length; i++) {
      var r = recs[i], tg = r.target;
      if (all) { /* full re-check already due: only pick up style sheets added later in this batch */
        if (r.type === "childList") { if (tg.nodeName === "STYLE") hookSheet(tg); for (var q = 0; q < r.addedNodes.length; q++) if (r.addedNodes[q].nodeName === "STYLE" || r.addedNodes[q].nodeName === "LINK") hookSheet(r.addedNodes[q]); }
        else if (r.type === "characterData" && tg.parentNode && tg.parentNode.nodeName === "STYLE") hookSheet(tg.parentNode);
        continue;
      }
      if (r.type === "attributes") {
        if (r.attributeName === "class") {
          var a = (r.oldValue || "").split(/\s+/), b2 = (tg.getAttribute("class") || "").split(/\s+/), ch = {};
          a.forEach(function (x) { if (x && b2.indexOf(x) < 0) ch[x] = 1; }); b2.forEach(function (x) { if (x && a.indexOf(x) < 0) ch[x] = 1; });
          for (var k in ch) { if (/^hz\d+$/.test(k)) continue; (CLS2C[k] || []).forEach(add); }
        } else if (r.attributeName === "id") all = true;
        else CONDS.forEach(function (c) { if (c.attr_.indexOf(r.attributeName) >= 0) add(c); });
        continue;
      }
      if (r.type === "characterData") {
        var pe = tg.parentNode;
        if (pe && pe.nodeName === "STYLE") { hookSheet(pe); all = true; continue; }
        if (pe && pe.nodeType === 1) CONDS.forEach(function (c) { if (c.text && pe.matches(c.argSel)) add(c); });
        continue;
      }
      /* childList */
      if (tg.nodeName === "STYLE") { hookSheet(tg); all = true; continue; }
      var nodes = [], j;
      for (j = 0; j < r.addedNodes.length; j++) { var x = r.addedNodes[j]; if (x.nodeName === "STYLE" || x.nodeName === "LINK") { hookSheet(x); all = true; } if (x.nodeType === 1) nodes.push(x); }
      for (j = 0; j < r.removedNodes.length; j++) if (r.removedNodes[j].nodeType === 1) nodes.push(r.removedNodes[j]);
      if (all) continue; /* BELTFIX: new rules arrived (SB rebuilt lazily); everything is re-checked below */
      var sel = anySel();
      if (nodes.length && ( nodes.some(function (n) { return touches(n, sel); })))
        CONDS.forEach(function (c) { if (c.argSel !== "*" && nodes.some(function (n) { return touches(n, c.argSel); })) add(c); });
      /* copies of marked elements (cloneNode / innerHTML) carry stale tokens: re-check those conditions */
      for (j = 0; j < r.addedNodes.length; j++) if (r.addedNodes[j].nodeType === 1 && touches(r.addedNodes[j], "[data-hz]")) [r.addedNodes[j]].concat(Array.prototype.slice.call(r.addedNodes[j].querySelectorAll("[data-hz]"))).forEach(function (e) { (e.getAttribute("data-hz") || "").split(" ").forEach(function (t) { var c = BYTOK[t]; if (c) { add(c); STRAY = true; } }); });
      if (!SB) structSel();
      if (tg.nodeType === 1 && STRUCT.length) {
        var sk = SEENT.has(tg); SEENT.add(tg);
        var inBase = !sk && !!tg.closest(SB.base), isText = !sk && !!SB.text && tg.matches(SB.text);
        var withBase = nodes.length && nodes.some(function (n) { return touches(n, SB.base); });
        var sibs = !sk && !!SB.sib && !!tg.querySelector(":scope > :is(" + SB.sib + ")");
        if (inBase || isText || withBase || sibs) STRUCT.forEach(function (c) {
          if ((inBase && tg.closest(c.baseSel)) || (isText && c.text && tg.matches(c.argSel))) { add(c); return; }
          if (withBase && nodes.some(function (n) { return touches(n, c.baseSel); })) { add(c); return; } /* a base element arrived or left with the change */
          if (sibs && (c.rel === "+" || c.rel === "~") && Array.prototype.some.call(tg.children, function (ch) { return ch.matches(c.baseSel); })) add(c); /* siblings changed under a parent holding a base */
        });
      }
    }
    if (all) return CONDS;
    if (!hit) return null;
    var out = []; hit.forEach(function (c) { out.push(c); }); return out;
  }
  function hookSheet(el) {
    if (el.nodeName === "LINK") { if (el.sheet) processSheet(el.sheet); else el.addEventListener("load", function () { processSheet(el.sheet); flush(true); }, { once: true }); return; }
    if (el.sheet) { seen.delete(el.sheet); processSheet(el.sheet); }
  }
  /* BELTFIX: an engine fault must never throw into page code (flush runs inside page reads); fall back to a full re-check */
  function apply(recs) {
    try { var r = relevant(recs); if (r) evalAll(r); }
    catch (e) { stats.faults = (stats.faults || 0) + 1; busy = false; SB = null; ANYSEL = ""; try { evalAll(); } catch (e2) { busy = false; } }
  }
  function onMut(recs) { if (busy) return; apply(recs); }
  /* apply pending DOM changes before any style/layout read, so synchronous measurements see the same styles as the old rules gave */
  function flush(force) {
    if (busy || !mo || offOn) return;
    var recs = mo.takeRecords();
    if (force) { try { evalAll(); } catch (e) { stats.faults = (stats.faults || 0) + 1; busy = false; } return; }
    if (!recs.length) return;
    apply(recs);
  }
  function guard(proto, name, isGetter) {
    if (!proto) return;
    var d = Object.getOwnPropertyDescriptor(proto, name); if (!d) return;
    if (isGetter) { if (!d.get) return; var g = d.get; Object.defineProperty(proto, name, { configurable: true, enumerable: d.enumerable, get: function () { flush(); return g.call(this); }, set: d.set }); }
    else { if (typeof d.value !== "function") return; var f = d.value; proto[name] = function () { flush(); return f.apply(this, arguments); }; }
  }
  function start() {
    processAll();
    if (!CONDS.length) return;
    OPTS = { subtree: true, childList: true, characterData: true, attributes: true, attributeOldValue: true, attributeFilter: Object.keys(ATTRS) };
    mo = new MutationObserver(onMut);
    mo.observe(D.documentElement, OPTS);
    evalAll();
    if (FOCUS) { var fc = function () { flush(); evalAll(CONDS.filter(function (c) { return c.focus; })); }; D.addEventListener("focusin", fc, true); D.addEventListener("focusout", fc, true); }
    var gcs = W.getComputedStyle; W.getComputedStyle = function () { flush(); return gcs.apply(this, arguments); };
    var E = W.Element && Element.prototype, H = W.HTMLElement && HTMLElement.prototype;
    ["getBoundingClientRect", "getClientRects", "checkVisibility", "scrollIntoView", "computedStyleMap"].forEach(function (n) { guard(E, n, false); });
    ["clientWidth", "clientHeight", "clientTop", "clientLeft", "scrollWidth", "scrollHeight", "scrollTop", "scrollLeft"].forEach(function (n) { guard(E, n, true); });
    ["offsetWidth", "offsetHeight", "offsetTop", "offsetLeft", "offsetParent", "innerText"].forEach(function (n) { guard(H, n, true); });
    if (W.SVGGraphicsElement) guard(SVGGraphicsElement.prototype, "getBBox", false);
  }
  function off() { if (mo) mo.disconnect(); for (var i = 0; i < DONE.length; i++) DONE[i][0].selectorText = DONE[i][1]; CONDS.forEach(function (c) { c.els.forEach(function (e) { mark(e, c.tok, false); }); c.els = []; }); offOn = true; }
  function on() { for (var i = 0; i < DONE.length; i++) DONE[i][0].selectorText = DONE[i][2]; offOn = false; mo.observe(D.documentElement, OPTS); evalAll(); }
  W.__HASFREE1 = { off: off, on: on, stats: stats, conds: function () { return CONDS.map(function (c) { return [c.tok, c.q, c.els.length, +(c.ms || 0).toFixed(1)]; }); }, flush: function () { flush(true); }, rescan: function () { processAll(); flush(true); } };
  /* start once the page has loaded and is idle, so first paint is not delayed (until then the original rules apply) */
  function later() { if (W.requestIdleCallback) W.requestIdleCallback(start, { timeout: 1500 }); else setTimeout(start, 0); }
  if (D.readyState === "complete") later(); else W.addEventListener("load", later, { once: true });
})(window, document);
