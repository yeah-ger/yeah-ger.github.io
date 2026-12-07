// 泡面生存模拟器 · 引擎（浏览器与 node 共用）
(function (root) {
  var STATS = ["m", "h", "f", "n", "egg", "love", "bro"];
  var CLAMP = { h: 1, f: 1, love: 1, bro: 1 };
  var SLOTS = ["am", "noon", "aft", "pm", "late"], LABEL = { am: "早上", noon: "中午", aft: "下午", pm: "晚上", late: "深夜" }, ODD = 0.35;
  var DORM = {};

  function rnd(st) { // 可复现随机：mulberry32
    var t = (st.seed += 0x6D2B79F5);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }
  function env(st) { var e = {}; for (var k in st) if (typeof st[k] === "number") e[k] = st[k]; for (var f in st.flags) e[f] = 1; return e; }
  function test(cond, st) {
    if (!cond) return true;
    var E = env(st);
    if (cond.indexOf("||") >= 0) return cond.split("||").some(function (c) { return test(c, st); });
    return cond.split("&&").every(function (p) {
      p = p.trim();
      if (p === "true") return true;
      if (p[0] === "!") return !E[p.slice(1)];
      var mm = p.match(/^([^<>=!\s]+)(>=|<=|<|>|==)(-?\d+(?:\.\d+)?)$/);
      if (!mm) return !!E[p];
      var v = E[mm[1]] || 0, n = +mm[3];
      return mm[2] === ">=" ? v >= n : mm[2] === "<=" ? v <= n : mm[2] === ">" ? v > n : mm[2] === "<" ? v < n : v === n;
    });
  }
  function fill(t, st) { return String(t).replace(/\{(\w+)\}/g, function (_, k) { var v = st[k]; return typeof v === "number" ? Math.round(v * 100) / 100 : (v == null ? "" : v); }); }
  function textOf(ev, st) {
    if (ev.alt) for (var i = 0; i < ev.alt.length; i++) if (test(ev.alt[i].if, st)) return fill(ev.alt[i].text, st);
    return fill(ev.text, st);
  }
  function blocked(ch, st) {
    var nd = ch.need || {};
    if (nd.n && st.n < nd.n) return "泡面没了";
    if (nd.egg && st.egg < nd.egg) return "没有蛋";
    var cost = ch.e && ch.e.m < 0 ? -ch.e.m : 0;
    if (cost && st.m < cost) return "钱不够";
    return "";
  }
  function newGame(S, seed) {
    var st = { seed: seed == null ? (Math.random() * 1e9) | 0 : seed, idx: 0, day: 1, slot: 0, m: 200, h: 70, f: 50, n: 5, egg: 0, love: 60, bro: 50, chem: 0, chemSeen: {}, flags: {}, q: [], seen: {}, log: [] };
    (S.items || []).forEach(function (it) { if (it.id.indexOf("i_") === 0) st[it.id] = 0; });
    (S.people || []).forEach(function (p) { DORM[p.id] = p.dorm; });
    st.i_sw = 1; st.i_ps4 = 1; st.i_pot = 1;
    var R0 = { "叶哥": 70, "矮哲": 45, "恋物": 50, "叼毛": 45, "羊驼": 55 };
    (S.people || []).forEach(function (p) { st["r_" + p.id] = R0[p.id] || 40; });
    return st;
  }
  function idxOf(st) { return (st.day - 1) * SLOTS.length + st.slot; }
  function inQ(q) { return Math.round((q.in || 3) * SLOTS.length / 3); }
  function byId(S, id) {
    if (S.branch && S.branch[id]) return S.branch[id];
    if (S.chain[id]) return S.chain[id];
    var all = S.pool.concat(S.odd || []);
    for (var i = 0; i < all.length; i++) if (all[i].id === id) return all[i];
    return null;
  }
  function pickOdd(S, st) {
    var slot = SLOTS[st.slot];
    var cand = (S.odd || []).filter(function (ev) {
      if (st.seen[ev.id]) return false;
      if (ev.slot && ev.slot !== "any" && ev.slot !== slot && !(Array.isArray(ev.slot) && ev.slot.indexOf(slot) >= 0)) return false;
      if (ev.days && (st.day < ev.days[0] || st.day > ev.days[1])) return false;
      return test(ev.if, st);
    });
    if (!cand.length) return null;
    var tot = 0; cand.forEach(function (e) { tot += e.w || 1; });
    var r = rnd(st) * tot;
    for (var i = 0; i < cand.length; i++) { r -= cand[i].w || 1; if (r <= 0) return cand[i]; }
    return cand[cand.length - 1];
  }
  function pickPool(S, st, slot) {
    var cand = S.pool.filter(function (ev) {
      if (st.seen[ev.id]) return false;
      if (ev.slot && ev.slot !== "any" && ev.slot !== slot && !(Array.isArray(ev.slot) && ev.slot.indexOf(slot) >= 0)) return false;
      if (ev.days && (st.day < ev.days[0] || st.day > ev.days[1])) return false;
      return test(ev.if, st);
    });
    if (!cand.length) cand = S.pool.filter(function (ev) { return !st.seen[ev.id]; });
    if (!cand.length) return S.filler;
    var tot = 0; cand.forEach(function (e) { tot += e.w || 1; });
    var r = rnd(st) * tot;
    for (var i = 0; i < cand.length; i++) { r -= cand[i].w || 1; if (r <= 0) return cand[i]; }
    return cand[cand.length - 1];
  }
  function synth(S, st, d) {
    if (d.id === "__rumor") {
      var ru = (S.rumors || {})[d.k]; if (!ru) return null;
      return { id: "rumor_" + d.k, text: ru.text, choices: ru.choices };
    }
    if (d.id === "__lend") {
      var list = (S.lendBack || {})[d.k] || []; if (!list.length) return null;
      var b = list[Math.floor(rnd(st) * list.length)], nm = itemName(S, d.it), e = {}, k;
      for (k in b.e || {}) e[k] = b.e[k];
      var back = b.back || d.k !== "黑洞";
      if (back) e[d.it] = (e[d.it] || 0) + 1;
      var fl = b.set ? b.set.replace("{id}", d.it) : null;
      var txt = String(b.r).replace(/\{p\}/g, d.p).replace(/\{it\}/g, nm);
      return { id: "lend_" + d.it, who: [d.p], text: txt, choices: [{ t: back ? "收回" + nm : "算了", e: e, set: fl, r: back ? nm + "回到了你手里。东西还是那个东西，但它有了一段你不知道的经历。" : "你决定把这件事忘了。刚毅的床，从来不还东西。" }] };
    }
    return null;
  }
  // 返回当前场景 {tag, text, choices, ev}
  function scene(S, st) {
    var slot = SLOTS[st.slot], i = idxOf(st), ev = null, sub = "";
    if (st.pending) { ev = byId(S, st.pending); sub = st.pendingKind === "odd" ? " · 奇遇" : ""; st.pending = null; if (ev) st.seen[ev.id] = 1; }
    if (ev) {} else if (slot === "noon") {
      ev = { id: "meal", text: st.h < 30 ? S.mealText.low : st.h > 80 ? S.mealText.full : S.mealText.mid, choices: S.meals };
    } else {
      var fx = S.fixed[st.day + "-" + slot];
      if (fx) { fx = [].concat(fx); for (var k = 0; k < fx.length; k++) if (test(fx[k].if, st)) { ev = fx[k]; break; } }
      if (!ev) {
        // 到期的连锁剧情
        for (var j = 0; j < st.q.length; j++) {
          var it = st.q[j];
          if (it.at <= i && it.id.indexOf("__") === 0) { ev = synth(S, st, it.d || {}); st.q.splice(j, 1); if (ev) break; else { j--; continue; } }
          if (it.at <= i && S.chain[it.id] && test(S.chain[it.id].if, st)) { ev = S.chain[it.id]; st.q.splice(j, 1); break; }
        }
      }
      if (!ev) ev = pickPool(S, st, slot);
      st.seen[ev.id] = 1;
    }
    var chs = ev.choices.filter(function (c) { return test(c.if, st); });
    // 灵感：这个场景专属的化学解法，手里有东西才出现
    (S.react || []).forEach(function (r) {
      if (r.ev !== ev.id || !r.hint) return;
      if (r.item && !(st[r.item] > 0)) return;
      if (!test(r.if, st)) return;
      chs = chs.concat([{ t: "✨ " + r.hint, _act: 1, item: r.item || null, call: r.call || null, rid: r.id, hint: 1 }]);
    });
    if (chs.every(function (c) { return blocked(c, st); })) chs = chs.concat([S.lieFlat]);
    var dorm = slot === "pm" || slot === "late";
    var who = ev.who ? ev.who.slice() : dorm ? (S.people || []).filter(function (p) { return p.dorm === 217; }).map(function (p) { return p.id; }) : [];
    var en = (ev.env || []).slice(); en.push(slot === "noon" ? "饭点" : dorm ? "宿舍" : "白天"); if (slot === "late") en.push("深夜"); if (st.h < 30) en.push("饿"); if (st.m < 30) en.push("穷");
    return { tag: "第 " + st.day + " 天 · " + LABEL[slot] + sub, text: textOf(ev, st), choices: chs, ev: ev, who: who, env: en };
  }
  function apply(e, st, out) {
    if (!e) return;
    Object.keys(e).forEach(function (k) {
      if (!e[k] || (STATS.indexOf(k) < 0 && !/^(i_|r_)/.test(k))) return;
      var before = st[k] || 0;
      st[k] = before + e[k];
      if (CLAMP[k] || k.indexOf("r_") === 0) st[k] = Math.max(0, Math.min(100, st[k]));
      if (k === "n" || k === "egg" || k.indexOf("i_") === 0) st[k] = Math.max(0, st[k]);
      if (k.indexOf("r_") === 0 && DORM[k.slice(2)] === 217 && !e.bro) { var b0 = st.bro; st.bro = Math.max(0, Math.min(100, Math.round((st.bro + (st[k] - before) / 3) * 100) / 100)); }
      st[k] = Math.round(st[k] * 100) / 100;
      var d = Math.round((st[k] - before) * 100) / 100;
      if (d) out.push([k, d]);
    });
  }
  function choose(S, st, sc, ch) {
    var out = [], r = ch.r;
    if (Array.isArray(r)) r = r[Math.floor(rnd(st) * r.length)];
    apply(ch.e, st, out);
    [].concat(ch.set || []).forEach(function (f) { st.flags[f] = 1; });
    [].concat(ch.unset || []).forEach(function (f) { delete st.flags[f]; });
    if (ch.q) [].concat(ch.q).forEach(function (q) { st.q.push({ id: q.id, at: idxOf(st) + inQ(q), d: q }); });
    st._lastP = null;
    if (ch.p) {
      var w = rnd(st) < ch.p.p, o = w ? ch.p.win : ch.p.lose;
      apply(o.e, st, out); r = o.r; st._lastP = o;
      [].concat(o.set || []).forEach(function (f) { st.flags[f] = 1; });
      if (o.q) [].concat(o.q).forEach(function (q) { st.q.push({ id: q.id, at: idxOf(st) + inQ(q), d: q }); });
    }
    var go = ch.go;
    if (ch.p && st._lastP) go = st._lastP.go || go;
    if (go) { st.pending = go; st.pendingKind = "go"; }
    if (ch.key || ch.set || Math.abs((ch.e && ch.e.m) || 0) >= 30) st.log.push({ day: st.day, slot: st.slot, t: ch.log || ch.t });
    // 关系崩盘触发分手剧情
    if (st.love <= 25 && !st.flags.single && !st.flags.breakupQ) { st.flags.breakupQ = 1; st.q.unshift({ id: "breakup", at: idxOf(st) + 1 }); }
    return { text: fill(r || "……", st), out: out };
  }
  // 推进到下一段；返回 null 表示继续，或结局 id
  // 化学反应：掏东西 item、喊人 call
  function resolve(S, st, sc, item, call) {
    var pres = (sc.who || []).concat(call ? [call] : []), best = null, bs = -1;
    (S.react || []).forEach(function (r) {
      if ((r.item || null) !== (item || null)) return;
      if (r.call) { if (call ? r.call !== call : pres.indexOf(r.call) < 0) return; }
      else if (!r.item) return;
      if (r.who && !r.who.every(function (w) { return pres.indexOf(w) >= 0; })) return;
      if (r.env && !r.env.every(function (x) { return (sc.env || []).indexOf(x) >= 0; })) return;
      if (r.ev && (!sc.ev || sc.ev.id !== r.ev)) return;
      if (!test(r.if, st)) return;
      var sc0 = (r.item ? 2 : 0) + (r.call ? 3 : 0) + (r.who ? r.who.length * 2 : 0) + (r.env ? r.env.length * 2 : 0) + (r.if ? 1 : 0) + (r.ev ? 3 : 0);
      if (sc0 > bs) { bs = sc0; best = r; }
    });
    return best;
  }
  function matrix(S, st, sc, item, call) {
    if (!item || !S.matrix) return null;
    var tags = (S.tags || {})[item] || [], p = call;
    if (!p && sc.who && sc.who.length) p = sc.who[Math.floor(rnd(st) * sc.who.length)];
    var tr = p ? ((S.traits || {})[p] || []) : ["自己"];
    for (var i = 0; i < S.matrix.length; i++) {
      var m = S.matrix[i];
      if (m.tag !== "*" && tags.indexOf(m.tag) < 0) continue;
      if (m.env && (sc.env || []).indexOf(m.env) < 0) continue;
      if (m.trait === "*") { if (!m.env) continue; }
      else if (tr.indexOf(m.trait) < 0) continue;
      if (m.trait === "自己" && p) continue;
      return { m: m, p: p };
    }
    return null;
  }
  function mxCh(S, st, item, hit) {
    var m = hit.m, p = hit.p || "", nm = itemName(S, item), e = {}, k;
    for (k in m.e) e[k] = m.e[k];
    if (e.m > 0) { if (st.flags["fixed_" + item]) e.m = Math.round(e.m * 1.25); if (st.flags["broken_" + item]) e.m = Math.round(e.m * 0.5); }
    if (m.rel && p) e["r_" + p] = (e["r_" + p] || 0) + m.rel;
    if (m.take || m.lend) e[item] = (e[item] || 0) - 1;
    if (m.give) e[m.give] = (e[m.give] || 0) + 1;
    var q = [];
    if (m.lend) q.push({ id: "__lend", in: 2, p: p, it: item, k: m.lend });
    if (m.rumor) q.push({ id: "__rumor", in: 3, k: m.rumor });
    var txt = String(m.r).replace(/\{p\}/g, p).replace(/\{it\}/g, nm);
    if (st.flags["fixed_" + item] && e.m > 0) txt += "\n修过的就是不一样，价钱也不一样。";
    if (st.flags["broken_" + item] && e.m > 0) txt += "\n摁不下去的 A 键让价钱打了对折。";
    return { t: m.name, e: e, set: m.set, unset: m.unset, q: q, key: 1, log: (p ? "把" + nm + "给" + p : "掏出" + nm) + "：" + m.name, r: txt };
  }
  function itemName(S, id) { var it = (S.items || []).filter(function (x) { return x.id === id; })[0]; return it ? it.name : id; }
  function act(S, st, sc, item, call, rid) {
    var r = rid ? (S.react || []).filter(function (x) { return x.id === rid; })[0] : resolve(S, st, sc, item, call), ch, chem = null;
    if (r) {
      ch = { t: r.name, e: r.e, set: r.set, unset: r.unset, q: r.q, go: r.go, key: 1, log: r.log || ((call ? "喊" + call : "掏出" + itemName(S, item)) + "：" + r.name), r: r.r, p: r.p };
      chem = { id: r.id, name: r.name, isNew: !st.chemSeen[r.id] };
      if (chem.isNew) { st.chemSeen[r.id] = 1; st.chem = (st.chem || 0) + 1; }
    } else if (item && (r = matrix(S, st, sc, item, call))) {
      var mid = r.m.id; ch = mxCh(S, st, item, r);
      chem = { id: mid, name: r.m.name, isNew: !st.chemSeen[mid] };
      if (chem.isNew) { st.chemSeen[mid] = 1; st.chem = (st.chem || 0) + 1; }
    } else if (call && !item) {
      var d = (S.callDefault || {})[call] || { r: call + "来了，又走了。", e: {} };
      ch = { t: "喊" + call, e: d.e, r: d.r };
    } else {
      var nm = itemName(S, item), dd = S.itemDefault || { r: "没人理你。", e: {} };
      ch = { t: "掏出" + nm, e: dd.e, r: call ? "你把" + nm + "拿给" + call + "看。\n" + call + "看了看，又看了看你：「然后呢？」" : dd.r.replace("{item}", nm) };
    }
    var res = choose(S, st, sc, ch);
    res.chem = chem; res.label = ch.t;
    return res;
  }
  function inventory(S, st) { return (S.items || []).filter(function (it) { return (st[it.id] || 0) > 0; }).map(function (it) { return { id: it.id, name: it.name, icon: it.icon, n: st[it.id] }; }); }
  function callable(S, st) { return (S.people || []).slice(); }
  function advance(S, st) {
    if (st.h <= 0) return "faint";
    if (st.f <= 0) return "shesi";
    if (st.pending) return null;
    if (!st.oddDone && SLOTS[st.slot] !== "noon" && rnd(st) < ODD) {
      var o = pickOdd(S, st);
      if (o) { st.pending = o.id; st.pendingKind = "odd"; st.oddDone = 1; return null; }
    }
    st.oddDone = 0;
    st.h = Math.max(0, st.h - (S.decay || 5));
    if (st.h <= 0) return "faint";
    st.slot++;
    if (st.slot >= SLOTS.length) { st.slot = 0; st.day++; }
    if (st.day > 7) return finalEnding(S, st);
    return null;
  }
  function finalEnding(S, st) {
    for (var i = 0; i < S.endings.length; i++) { var e = S.endings[i]; if (!e.death && test(e.cond, st)) return e.id; }
    return "survive";
  }
  function epilogue(S, st) {
    var out = [];
    ["love", "bro"].forEach(function (k) {
      var list = S.epilogue[k];
      for (var i = 0; i < list.length; i++) if (test(list[i].if, st)) { out.push(fill(list[i].text, st)); break; }
    });
    return out;
  }
  function grade(st) {
    var s = Math.min(st.m, 120) / 120 * 25 + st.h / 100 * 20 + st.f / 100 * 20 + st.love / 100 * 17.5 + st.bro / 100 * 17.5;
    return s >= 80 ? "S" : s >= 65 ? "A" : s >= 50 ? "B" : s >= 35 ? "C" : "D";
  }
  var API = { act: act, resolve: resolve, inventory: inventory, callable: callable, itemName: itemName, newGame: newGame, scene: scene, choose: choose, advance: advance, epilogue: epilogue, grade: grade, blocked: blocked, test: test, fill: fill, SLOTS: SLOTS, LABEL: LABEL, byId: byId };
  if (typeof module !== "undefined") module.exports = API; else root.ENGINE = API;
})(this);
