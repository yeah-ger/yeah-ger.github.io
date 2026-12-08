// 泡面生存模拟器 v7 · 编剧调度：问模型要剧本，交给裁判审，不过就重写，再不过就用预写剧情兜底
(function (root) {
var isNode = typeof module !== "undefined";
var F = isNode ? require("./referee.js") : root.REF, R = F.R;
var V6 = isNode ? null : root.STORY; // v6 预写剧情，兜底用
var API = "https://mianshuo.paomian-lab.workers.dev";
var OLD = { sw: "i_sw", ps4: "i_ps4", pot: "i_pot", cig: "i_cig", shoes: "i_shoes", marker: "i_marker", lip: "i_lip", card: "i_card", bag: "i_bag" };
function setV6(s) { V6 = s; }

function call(body, ms) {
  var ctl = typeof AbortController !== "undefined" ? new AbortController() : null;
  var t = setTimeout(function () { if (ctl) ctl.abort(); }, ms || 15000);
  return fetch(API, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body), signal: ctl && ctl.signal })
    .then(function (r) { return r.json(); }).finally(function () { clearTimeout(t); });
}
function accept(st, beat, ctx, src) {
  st.hooks = st.hooks.filter(function (h) { return h.at > F.idx(st); });
  if (beat.mem) { st.mem.push(F.label(st) + "：" + String(beat.mem).slice(0, 40)); if (st.mem.length > 40) st.mem.shift(); }
  if (beat.title) st.titles.push(beat.title);
  beat._src = src; beat._label = F.label(st);
  return { beat: beat, ctx: ctx, src: src };
}
// 下一段
function nextBeat(st, opt) {
  opt = opt || {};
  var ctx = F.context(st);
  if (opt.offline) return Promise.resolve(accept(st, fallback(st, ctx), ctx, "fb"));
  var led = F.ledger(st, ctx), tries = 0;
  function go(fix) {
    tries++;
    return call({ mode: "sim", ledger: led, fix: fix }, tries ? 11000 : 14000).then(function (d) {
      if (!d || !d.beat) { if (tries < 2 && d && d.error === "parse") return go(fix); throw new Error(d && d.error || "no beat"); }
      var v = F.validate(st, d.beat, ctx);
      if (v.fatal) { if (tries < 2) return go(v.errs.join("；")); throw new Error("fatal: " + v.errs.join("；")); }
      v.beat._errs = v.errs;
      return accept(st, v.beat, ctx, "ai");
    });
  }
  return go(null).catch(function (e) { if (typeof console !== "undefined") console.warn("fallback", e && e.message, e && e.raw || ""); return accept(st, fallback(st, ctx), ctx, "fb"); });
}
// 掏东西 / 喊人：返回 {name, blocks, ops, src}
function act(st, ctx, item, person, opt) {
  var who = ctx.who.slice(); if (person && who.indexOf(person) < 0) who.push(person);
  var it = item ? (R.STACK[item] ? { uid: item, name: R.STACK[item].name, tags: ["食物", "硬通货"] } : st.items[item]) : null;
  var led = F.ledger(st, { who: who, places: ctx.places, tension: "玩家动作" });
  var kind = opt && opt.kind;
  var a = { 动作: kind === "sell" ? "泡面把" + it.name + "挂到二手群里卖（东西值 " + it.value[0] + " 到 " + it.value[1] + " 元" + (it.state === "broken" ? "，但坏了" : it.state === "fixed" ? "，修过" : "") + "）" : kind === "back" ? "泡面找" + person + "要回" + it.name + "（现在在" + person + "那）" : it && person ? "泡面掏出" + it.name + "给" + person + "看" : it ? "泡面自己用" + it.name : "泡面把" + person + "喊过来聊聊",
    东西: it ? { uid: it.uid, name: it.name, tags: it.tags, 现在在: it.loc ? F.where(st, it) : "泡面手里" } : null, 人: person || null };
  function check(r) {
    if (!r || !Array.isArray(r.blocks) || !Array.isArray(r.ops)) return ["格式不对"];
    var e = [];
    var txt = r.blocks.map(function (b) { return (b.text || "") + (b.lines || []).map(function (l) { return l.text; }).join(""); }).join("");
    if (/——|仿佛|宛如/.test(txt)) e.push("用了破折号或仿佛");
    if (it && !R.STACK[it.uid]) {
      var f = r.item_to;
      if (!f) e.push("缺少 item_to：" + it.name + " 最后在哪");
      else if (f !== "me" && f !== "sold" && !R.PEOPLE[f] && ["lost", "used", "confiscated", "eaten"].indexOf(f) < 0) e.push("item_to 只能是 me、人名、sold、lost、used、confiscated");
      else if (f === "sold" && (it.loc !== "me" || !(r.price >= 0))) e.push(it.loc !== "me" ? it.name + "不在泡面手里，卖不了" : "卖掉要给 price");
      else if (f === "sold" && r.price > Math.floor((it.state === "fixed" ? 1.25 : it.state === "broken" ? 0.5 : 1) * it.value[1])) e.push("卖价 " + r.price + " 超过上限 " + Math.floor((it.state === "fixed" ? 1.25 : it.state === "broken" ? 0.5 : 1) * it.value[1]) + "，price 和文字里的成交价都改成不超过上限");
      else if (f === "sold" && r.price > 0 && txt.indexOf(String(Math.round(r.price))) < 0) e.push("文字里没出现最终成交价 " + Math.round(r.price) + "，让对话里明确说出这个数");
      else { r.ops = r.ops.filter(function (o) { return !(typeof o[1] === "string" && o[1] === it.uid && ["give", "lose", "sell", "back"].indexOf(o[0]) >= 0); });
        if (f === "sold") { var cap = (it.state === "fixed" ? 1.25 : it.state === "broken" ? 0.5 : 1) * it.value[1]; r.ops = r.ops.filter(function (o) { return !(o[0] === "money" && o[1] > 0); }); r.ops.push(["sell", it.uid, Math.min(Math.round(r.price), Math.floor(cap)), String(r.buyer || "二手群网友").slice(0, 8)]); }
        else if (f !== it.loc) { if (it.loc !== "me") r.ops.push(["back", it.uid]); if (f !== "me") r.ops.push(R.PEOPLE[f] ? ["give", it.uid, f] : ["lose", it.uid, f]); } }
    }
    e = e.concat(F.fateErrs(st, txt, r.ops));
    e = e.concat(F.checkOps(st, r.ops, who.concat(r.item_to && R.PEOPLE[r.item_to] ? [r.item_to] : []), F.shadow(st)));
    return e;
  }
  if (opt && opt.offline) { var f = kind === "sell" ? sellFallback(st, it) : kind === "back" ? backFallback(st, it, person) : actFallback(st, who, it, person); f.who = who; return Promise.resolve(f); }
  var tries = 0;
  function go(fix) {
    tries++;
    return call({ mode: "sim", ledger: led, act: a, fix: fix }, tries > 1 ? 9000 : 12000).then(function (d) {
      var r = d && d.beat, e = check(r);
      if (e.length) { if (tries < 2) return go(e.join("；")); throw new Error(e.join("；")); }
      r.src = "ai"; r.who = who.concat(r.item_to && R.PEOPLE[r.item_to] && who.indexOf(r.item_to) < 0 ? [r.item_to] : []); return r;
    });
  }
  return go(null).catch(function () { var r = kind === "sell" ? sellFallback(st, it) : kind === "back" ? backFallback(st, it, person) : actFallback(st, who, it, person); r.who = who; return r; });
}

// ---------- 兜底：v6 预写剧情改写成 v7 剧本 ----------
function capv(v, c) { return Math.max(-c, Math.min(c, Math.round(v))); }
function toOps(e, st) {
  var ops = []; e = e || {};
  for (var k in e) {
    var v = e[k]; if (typeof v !== "number" || !v) continue;
    if (k === "m") ops.push(["money", Math.max(-R.CAP.money, Math.min(R.CAP.money, v)), ""]);
    else if (R.STATS[k]) ops.push(["stat", k, capv(v, R.CAP.stat)]);
    else if (k === "n" || k === "egg") ops.push(v < 0 ? ["useStack", k, -v] : ["get", k, Math.min(v, 5), ""]);
    else if (k.indexOf("r_") === 0 && R.PEOPLE[k.slice(2)]) ops.push(["rel", k.slice(2), capv(v, R.CAP.rel)]);
    else return null; // 涉及物品的剧情不拿来兜底
  }
  return ops;
}
function fillT(t, st) { return String(t || "").replace(/\{(\w+)\}/g, function (_, k) { return typeof st[k] === "number" ? Math.round(st[k] * 100) / 100 : ""; }); }
function toBlocks(text, st) {
  var out = [], chat = null;
  fillT(text, st).split("\n").forEach(function (line) {
    var m = line.match(/^@([^：]+)：(.*)$/);
    if (m) { if (!chat) { chat = { k: "chat", with: "", lines: [] }; out.push(chat); } chat.lines.push({ from: m[1], text: m[2] }); return; }
    if (/^(宿舍群|班级群|兼职群)/.test(line)) { chat = { k: "chat", with: line, lines: [] }; out.push(chat); return; }
    chat = null; if (!line) return;
    var last = out[out.length - 1];
    if (last && last.k === "narr") last.text += "\n" + line; else out.push({ k: "narr", text: line });
  });
  return out;
}
function convert(ev, st) {
  if (ev.if) return null;
  var who = (ev.who || []).filter(function (p) { return R.PEOPLE[p]; });
  var beat = { title: ev.title || "", who: who, blocks: toBlocks(ev.text, st), choices: [], mem: "" };
  for (var i = 0; i < (ev.choices || []).length; i++) {
    var c = ev.choices[i]; if (c.if || c.need && (c.need.i_sw || c.need.i_pot)) continue;
    if (c.p && c.p.win) {
      var w = toOps(c.p.win.e, st), l = toOps(c.p.lose.e, st); if (!w || !l) return null;
      beat.choices.push({ t: c.t, gamble: { p: c.p.p, win: { blocks: toBlocks(c.p.win.r, st), ops: w }, lose: { blocks: toBlocks(c.p.lose.r, st), ops: l } } });
    } else {
      var ops = toOps(c.e, st); if (!ops) return null;
      if (c.need && c.need.n) ops.push(["useStack", "n", c.need.n]);
      var r = Array.isArray(c.r) ? c.r[0] : c.r;
      beat.choices.push({ t: c.t, outcome: { blocks: toBlocks(r || "……", st), ops: ops } });
    }
  }
  return beat;
}
function fallback(st, ctx) {
  st.fbSeen = st.fbSeen || {};
  var slot = R.SLOTS[st.slot];
  var pool = V6 ? (V6.pool || []).concat(V6.odd || []) : [];
  var cand = pool.filter(function (e) { return !st.fbSeen[e.id] && (!e.slot || e.slot === slot || e.slot === "any" || (slot === "noon" && (e.slot === "am" || e.slot === "aft")) || (slot === "pm" && e.slot === "aft") || (slot === "late" && e.slot === "pm")); });
  for (var n = 0; n < 40 && cand.length; n++) {
    var ev = cand.splice(Math.floor(F.rng(st) * cand.length), 1)[0];
    var b = convert(ev, st); if (!b) continue;
    var c2 = { who: b.who, places: ctx.places };
    var v = F.validate(st, b, c2);
    if (!v.fatal) { st.fbSeen[ev.id] = 1; ctx.who = b.who; return v.beat; }
  }
  return { title: "发呆", who: [], blocks: [{ k: "narr", text: "什么也没发生。你躺在床上，看着天花板上那块水渍，它越看越像一碗面。" }],
    choices: [{ t: "睡一会儿", outcome: { blocks: [{ k: "narr", text: "你睡着了。梦里也在算钱。" }], ops: [["stat", "h", 2]] } },
      { t: "刷手机", outcome: { blocks: [{ k: "narr", text: "你刷到一个视频：《大学生如何月入过万》。你点了收藏，然后又刷了一个小时。" }], ops: [["stat", "f", -1]] } }] };
}
function sellFallback(st, it) {
  var cap = (it.state === "fixed" ? 1.25 : it.state === "broken" ? 0.5 : 1), lo = it.value[0] * cap, hi = it.value[1] * cap;
  if (hi < 1 || F.rng(st) < 0.3) return { name: "无人问津", blocks: [{ k: "chat", with: "二手群", lines: [{ from: "泡面", text: it.name + "，诚心出，价格好说" }, { from: "网友", text: "图呢" }, { from: "网友", text: "这玩意也能卖？" }] }], ops: [["stat", "f", -2]], src: "fb" };
  var p = Math.max(1, Math.min(Math.floor(hi), Math.round(lo + (hi - lo) * (0.3 + F.rng(st) * 0.5))));
  return { name: "砍价大战", blocks: [{ k: "chat", with: "二手群", lines: [{ from: "泡面", text: it.name + "，" + Math.round(hi) + " 出" }, { from: "网友", text: p + "，行就来，不行拉倒" }, { from: "泡面", text: "行" }] }], ops: [["sell", it.uid, p, "二手群网友"]], src: "fb" };
}
function backFallback(st, it, p) {
  var ok = F.rng(st) < (st.rel[p] >= 50 ? 0.8 : 0.5);
  if (ok) return { name: "物归原主", blocks: [{ k: "narr", text: p + "愣了一下，从身后摸出" + it.name + "递给你：「差点忘了。」" }], ops: [["back", it.uid], ["rel", p, 1]], src: "fb" };
  return { name: "下次一定", blocks: [{ k: "narr", text: p + "挠挠头：「在呢在呢，明天给你。」" + it.name + "还在他那。" }], ops: [["rel", p, -2], ["hook", "要" + it.name, 3, p + "得把" + it.name + "还给泡面"]], src: "fb" };
}
function actFallback(st, who, it, person) {
  var M = V6 && V6.matrix, TR = V6 && V6.traits;
  if (it && M) {
    var p = person || (who.length ? who[Math.floor(F.rng(st) * who.length)] : null);
    var tr = p ? (TR[p] || []) : ["自己"];
    for (var i = 0; i < M.length; i++) {
      var m = M[i];
      if (m.env) continue;
      if (m.tag !== "*" && it.tags.indexOf(m.tag) < 0) continue;
      if (m.trait !== "自己" && tr.indexOf(m.trait) < 0) continue;
      if (m.trait === "自己" && p) continue;
      var ops = [], e = m.e || {};
      for (var k in e) { if (k === "m") ops.push(["money", e.m, ""]); else if (R.STATS[k]) ops.push(["stat", k, capv(e[k], R.CAP.stat)]); else if (k === "n") ops.push(["get", "n", e.n, p]); }
      if (m.rel && p) ops.push(["rel", p, m.rel]);
      if (m.take || m.lend) {
        if (R.STACK[it.uid]) ops.push(p ? ["giveStack", it.uid, 1, p] : ["eat", it.uid, 1]);
        else ops.push(p ? ["give", it.uid, p] : ["lose", it.uid, "used"]);
      }
      if (m.lend && p) ops.push(["hook", it.name + "在" + p + "那", 3, p + "带着" + it.name + "回来了，" + (m.lend === "修理" ? "修好了" : m.lend === "急" ? "按坏了一个键" : "可能找不到了")]);
      if (m.give === "i_art") ops.push(["new", { name: "书法泡面", tags: ["艺术", "食物"], value: 20, from: p + "写的" }]);
      if (m.rumor) ops.push(["hook", "谣言", 3, "关于泡面" + it.name + "的谣言传开了"]);
      var txt = String(m.r).replace(/\{p\}/g, p || "").replace(/\{it\}/g, it.name);
      var errs = F.checkOps(st, ops, who, F.shadow(st));
      if (!errs.length) return { name: m.name, blocks: toBlocks(txt, st), ops: ops, src: "fb" };
    }
  }
  if (person) return { name: "路过", blocks: [{ k: "narr", text: person + "过来看了一眼，" + (it ? "又看了看" + it.name + "，" : "") + "没说话，拍了拍你的肩膀走了。" }], ops: [["rel", person, 2]], src: "fb" };
  return { name: "无事发生", blocks: [{ k: "narr", text: "你把" + (it ? it.name : "手") + "掏出来，在手里转了转。没人理你。" }], ops: [], src: "fb" };
}
var D = { nextBeat: nextBeat, act: act, fallback: fallback, convert: convert, setV6: setV6, API: API };
if (isNode) module.exports = D; else root.DIRECTOR = D;
})(this);
