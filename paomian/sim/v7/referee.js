// 泡面生存模拟器 v7 · 裁判：唯一能改账本的地方
// 模型（编剧）只提议，裁判逐条审，合规才记账。
(function (root) {
var R = root.RULES || (typeof module !== "undefined" ? require("./rules.js") : null);

function rng(st) { st.seed = (st.seed * 1664525 + 1013904223) % 4294967296; return st.seed / 4294967296; }
function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
function r2(v) { return Math.round(v * 100) / 100; }

function newGame(seed) {
  var st = { v: 8, seed: seed == null ? (Math.random() * 1e9) | 0 : seed, day: 1, slot: 0, items: {}, rel: {}, mem: [], hooks: [], flags: {}, newToday: 0, log: [], titles: [], step: 0 };
  for (var k in R.START) st[k] = R.START[k];
  st.goalLog = [];
  R.ITEMS.forEach(function (it) { st.items[it.uid] = { uid: it.uid, name: it.name, icon: it.icon, tags: it.tags.slice(), value: it.value.slice(), loc: it.loc, state: "ok", base: 1, hist: [] }; });
  for (var p in R.PEOPLE) st.rel[p] = R.REL0[p] || 40;
  newDay(st);
  return st;
}
// 每天早上：清计数，发小目标
function newDay(st) {
  st.ds = { sp: 0, ea: 0, acts: 0, backs: 0, gave: 0, ate: 0, love0: st.love };
  var lent = false, hand = false;
  for (var u in st.items) { var l = st.items[u].loc; if (R.PEOPLE[l]) lent = true; if (l === "me") hand = true; }
  var pool = R.GOALS.filter(function (g) { return (!g.need || (g.need === "lent" ? lent : g.need === "hand" ? hand : st.h >= 55)) && (!st.goal || st.goal.id !== g.id); });
  var g = pool[Math.floor(rng(st) * pool.length)];
  st.goal = { id: g.id, t: g.t, rt: g.rt };
}
function goalVal(st, g) { return g.kind === "h" ? st.h : g.kind === "love" ? st.love - st.ds.love0 : st.ds[g.kind]; }
function goalProg(st) { if (!st.goal) return null; var g = R.GOALS.filter(function (x) { return x.id === st.goal.id; })[0]; var v = goalVal(st, g); return { t: g.t, v: Math.round(v * 100) / 100, target: g.v, ok: g.cmp === ">=" ? v >= g.v : v <= g.v, cmp: g.cmp, kind: g.kind, rt: g.rt }; }
// 玩家主动用物品或找人
function noteAct(st, kind) { st.ds.acts++; }
function slotKey(st) { return st.day + "-" + R.SLOTS[st.slot]; }
function label(st) { return "第 " + st.day + " 天 · " + R.LABEL[R.SLOTS[st.slot]]; }
function idx(st) { return (st.day - 1) * R.SLOTS.length + st.slot; }
function itemName(st, uid) { if (R.STACK[uid]) return R.STACK[uid].name; var it = st.items[uid]; return it ? it.name : uid; }
var GONE = { sold: "卖了", eaten: "吃了", confiscated: "被没收", lost: "丢了", used: "用掉了", given: "送人了" };
function where(st, it) { return it.loc === "me" ? "在你手里" : it.loc === "world" ? "还不是你的" : it.loc.indexOf("gone:") === 0 ? GONE[it.loc.slice(5)] || "没了" : "在" + it.loc + "那"; }

// 每段给模型的账本
function ledger(st, ctx) {
  var hand = [], away = [], gone = [];
  for (var u in st.items) {
    var it = st.items[u], row = { uid: u, name: it.name, tags: it.tags, state: it.state, value: it.value };
    if (it.loc === "me") hand.push(row);
    else if (it.loc.indexOf("gone:") === 0) gone.push(it.name + "（" + where(st, it) + "）");
    else if (it.loc !== "world") away.push({ uid: u, name: it.name, at: it.loc, state: it.state });
  }
  var ppl = {}; for (var p in R.PEOPLE) ppl[p] = { 好感: Math.round(st.rel[p]), dorm: R.PEOPLE[p].dorm };
  var due = st.hooks.filter(function (h) { return h.at <= idx(st); });
  var worldItems = []; for (var u2 in st.items) if (st.items[u2].loc === "world") worldItems.push({ uid: u2, name: st.items[u2].name });
  return {
    玩家今日小目标: st.goal ? st.goal.t + "（可以偶尔给个机会，不必迁就）" : "",
    时间: label(st), 剩余段数: R.DAYS * R.SLOTS.length - idx(st) - 1,
    数值: { 钱: r2(st.m), 饱: Math.round(st.h), 面子: Math.round(st.f), 她: Math.round(st.love), 兄弟: Math.round(st.bro) },
    消耗品: { n: st.n, egg: st.egg },
    手里的东西: hand, 不在身边的东西: away, 没了的东西: gone, 世界里可以捡到或买到的基础物品: worldItems,
    人物好感: ppl, 本段在场: ctx.who, 本段地点候选: ctx.places,
    最近发生: st.mem.slice(-10), 到期伏笔: due.map(function (h) { return h.name + "：" + h.note; }),
    最近标题: st.titles.slice(-6), 命题: ctx.fixed || null, 张力方向: ctx.tension, 今天还能新增物品: Math.max(0, R.CAP.newPerDay - st.newToday)
  };
}
// 引擎决定本段的在场候选和命题
function context(st) {
  var s = R.SLOTS[st.slot], places = R.WHERE[s], names = Object.keys(R.PEOPLE), who = [];
  var k = 1 + Math.floor(rng(st) * 3);
  while (who.length < k) { var p = names[Math.floor(rng(st) * names.length)]; if (who.indexOf(p) < 0) who.push(p); }
  // 东西在谁手里，那个人更容易出现，方便要回来
  for (var u in st.items) { var it = st.items[u]; if (R.PEOPLE[it.loc] && who.indexOf(it.loc) < 0 && rng(st) < 0.35) who.push(it.loc); }
  if (st.day === 1 && st.slot === 0 && who.indexOf("叶哥") < 0) who.unshift("叶哥");
  var fixed = R.FIXED[slotKey(st)];
  var tension = R.TENSION[Math.floor(rng(st) * R.TENSION.length)];
  if (st.hooks.some(function (h) { return h.at <= idx(st); })) tension = "兑现到期伏笔";
  return { who: who, places: places, fixed: fixed, tension: tension };
}

// ---- 审核 ----
// op 形式：
// ["money", ±n, "原因"]  ["stat", "h|f|love|bro", ±n]  ["rel", 人, ±n]
// ["buy", "n|egg", 数量, 总价]  ["eat", "n|egg", 数量]  ["get", "n|egg", 数量, 从谁]（别人给的）  ["giveStack", "n|egg", 数量, 给谁]
// ["give", uid, 人]（送/借给在场的人）  ["back", uid]（从别人那拿回来）  ["sell", uid, 价钱, 买家]  ["lose", uid, "confiscated|lost|used|eaten"]
// ["find", uid]（世界里的基础物品到手）  ["fix", uid]  ["break", uid]
// ["new", {name, tags[], value, from}]（新物品，到手）
// ["mem", "一句话"]  ["hook", "名字", 几段后, "说明"]  ["flag", "名字"]
function checkOps(st, ops, who, sim) {
  // sim：一份可变的影子账本，用来检查同一选项内连续动作
  var errs = [];
  if (!Array.isArray(ops)) return ["ops 不是数组"];
  ops.forEach(function (o, i) {
    if (!Array.isArray(o)) { errs.push("第" + i + "条不是数组"); return; }
    var t = o[0], it;
    function needItem(u, at) { it = sim.items[u]; if (!it) { errs.push("没有这件东西：" + u); return false; } if (at && it.loc !== at) { errs.push(it.name + " " + where(st, it) + "，不能这么用"); return false; } return true; }
    switch (t) {
      case "money": if (typeof o[1] !== "number" || Math.abs(o[1]) > R.CAP.money) errs.push("钱变化超限"); else if (sim.m + o[1] < 0) errs.push("钱不够"); else sim.m += o[1]; break;
      case "stat": if (!R.STATS[o[1]] || typeof o[2] !== "number" || Math.abs(o[2]) > R.CAP.stat) errs.push("数值不合规：" + o[1]); break;
      case "rel": if (!R.PEOPLE[o[1]] || typeof o[2] !== "number" || Math.abs(o[2]) > R.CAP.rel) errs.push("好感不合规：" + o[1]); break;
      case "buy": if (!R.STACK[o[1]] || !(o[2] > 0 && o[2] <= 10) || !(o[3] >= R.STACK[o[1]].price * o[2] * 0.5)) errs.push("买东西不合规"); else if (sim.m < o[3]) errs.push("钱不够买"); else { sim.m -= o[3]; sim[o[1]] += o[2]; } break;
      case "eat": case "giveStack": if (!R.STACK[o[1]] || !(o[2] > 0)) errs.push("消耗品不合规"); else if (sim[o[1]] < o[2]) errs.push(R.STACK[o[1]].name + "不够"); else { sim[o[1]] -= o[2]; if (t === "giveStack" && who.indexOf(o[3]) < 0) errs.push(o[3] + "不在场"); } break;
      case "useStack": if (!R.STACK[o[1]] || !(o[2] > 0)) errs.push("消耗品不合规"); else if (sim[o[1]] < o[2]) errs.push(R.STACK[o[1]].name + "不够"); else sim[o[1]] -= o[2]; break;
      case "get": if (!R.STACK[o[1]] || !(o[2] > 0 && o[2] <= 5)) errs.push("别人给的消耗品不合规"); else sim[o[1]] += o[2]; break;
      case "give": if (needItem(o[1], "me")) { if (who.indexOf(o[2]) < 0 && R.REMOTE.indexOf(o[2]) < 0) errs.push(o[2] + "不在场，给不了"); else it.loc = o[2]; } break;
      case "back": if (needItem(o[1])) { if (it.loc === "me" || it.loc === "world" || it.loc.indexOf("gone:") === 0) errs.push(it.name + " 拿不回来（" + where(st, it) + "）"); else if (who.indexOf(it.loc) < 0) errs.push(it.name + "在" + it.loc + "那，他不在场"); else it.loc = "me"; } break;
      case "sell": if (needItem(o[1], "me")) { var v = it.value, cap = (it.state === "fixed" ? 1.25 : it.state === "broken" ? 0.5 : 1) * v[1]; if (!(o[2] >= 0) || o[2] > Math.max(cap, 1)) errs.push(it.name + " 卖价超出价值"); else { it.loc = "gone:sold"; sim.m += o[2]; } } break;
      case "lose": if (needItem(o[1])) { if (it.loc !== "me" && who.indexOf(it.loc) < 0) errs.push(it.name + " 不在这，丢不了"); else if (!GONE[o[2]]) errs.push("丢失方式不合规"); else it.loc = "gone:" + o[2]; } break;
      case "find": if (needItem(o[1], "world")) it.loc = "me"; break;
      case "fix": case "break": if (needItem(o[1])) { if (it.loc !== "me" && who.indexOf(it.loc) < 0) errs.push(it.name + " 不在这"); else it.state = t === "fix" ? "fixed" : "broken"; } break;
      case "new":
        var d = o[1] || {};
        if (!d.name || typeof d.name !== "string" || d.name.length > 10) errs.push("新物品名字不合规");
        else if (!Array.isArray(d.tags) || !d.tags.length || d.tags.some(function (g) { return R.TAGS.indexOf(g) < 0; })) errs.push("新物品标签只能从标签表里选");
        else if (!(d.value >= 0 && d.value <= R.CAP.newValueMax)) errs.push("新物品太值钱");
        else if (sim.newToday >= R.CAP.newPerDay) errs.push("今天不能再新增物品");
        else sim.newToday++;
        break;
      case "mem": if (typeof o[1] !== "string" || o[1].length > 40) errs.push("记忆太长"); break;
      case "hook": if (typeof o[1] !== "string" || !(o[2] >= 1 && o[2] <= 10)) errs.push("伏笔不合规"); break;
      case "flag": if (typeof o[1] !== "string") errs.push("flag 不合规"); break;
      default: errs.push("不认识的动作：" + t);
    }
  });
  return errs;
}
function shadow(st) {
  var s = { m: st.m, n: st.n, egg: st.egg, newToday: st.newToday, items: {} };
  for (var u in st.items) s.items[u] = { name: st.items[u].name, loc: st.items[u].loc, state: st.items[u].state, value: st.items[u].value };
  return s;
}
// 文本里提到的基础物品必须在场（在你手里、在场人手里、世界里），没了的可以回忆
function mentionErrs(st, text, who) {
  var e = [];
  for (var u in st.items) {
    var it = st.items[u]; if (!it.base) continue;
    var short = it.name.replace(/^旧 /, "");
    if (text.indexOf(short) < 0) continue;
    if (it.loc === "me" || it.loc === "world" || it.loc.indexOf("gone:") === 0 || who.indexOf(it.loc) >= 0) continue;
    e.push("文本提到" + it.name + "，但它在" + it.loc + "那，" + it.loc + "不在场");
  }
  return e;
}
// 文字说东西被拿走、送人、没收、弄坏了，ops 里却没记账：穿帮
var MOVEV = /拿走|抢走|收走|没收|借走|塞进|藏进|藏到|藏在|顺走|吞了|卖了|卖给|送给|递给|扔了|丢了|砸了|摔坏|拿去|抱走|揣走|收下|留下了|交给|给了/;
function fateErrs(st, text, ops) {
  var e = [];
  // 文字说卖出去、到账了，账上必须进钱
  if (/卖出去了|成交了|卖掉了|已到账|收款到账|转账到了|钱到手/.test(text) && !(ops || []).some(function (o) { return (o[0] === "money" && o[1] > 0) || o[0] === "sell"; })) e.push("文字说卖出去或到账了，但 ops 没进钱：补 sell 或 money，或者改文字");
  if (/(付了|花了|掏了|转了)\s*\d+\s*(块|元)/.test(text) && !(ops || []).some(function (o) { return (o[0] === "money" && o[1] < 0) || o[0] === "buy"; })) e.push("文字说花了钱，但 ops 没扣钱");
  if (!MOVEV.test(text)) return e;
  var touched = {}; (ops || []).forEach(function (o) { if (typeof o[1] === "string") touched[o[1]] = 1; });
  for (var u in st.items) {
    var it = st.items[u]; if (it.loc !== "me") continue;
    var short = it.name.replace(/^旧 /, "");
    if (text.indexOf(short) >= 0 && !touched[u]) {
      // 只看提到这件东西的那几句
      var hit = text.split(/[。！？\n]/).some(function (s) { return s.indexOf(short) >= 0 && MOVEV.test(s); });
      if (hit) e.push("文字里" + it.name + "换了地方或坏了，但 ops 没写 give/lose/sell/break；要么补上，要么改文字让它留在泡面手里");
    }
  }
  return e;
}
function blocksText(bs) { return (bs || []).map(function (b) { return (b.text || "") + (b.lines || []).map(function (l) { return l.text || ""; }).join(""); }).join("\n"); }
var BAD = /——|仿佛|宛如|[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u;
// 校验整段剧本，返回 {beat, errs}；不合规的选项剔除
function validate(st, beat, ctx) {
  var errs = [], who = [];
  if (!beat || typeof beat !== "object") return { beat: null, errs: ["不是对象"] };
  (beat.who || []).forEach(function (p) { if (R.PEOPLE[p]) { if (ctx.who.indexOf(p) >= 0 || ctx.called === p) who.push(p); else errs.push(p + " 不在本段在场名单"); } });
  beat.who = who;
  if (!Array.isArray(beat.blocks) || !beat.blocks.length) errs.push("没有 blocks");
  beat.blocks = (beat.blocks || []).filter(function (b) { return b && ["narr", "chat", "notify", "post"].indexOf(b.k) >= 0; });
  var me = mentionErrs(st, blocksText(beat.blocks), who); errs = errs.concat(me);
  if (BAD.test(blocksText(beat.blocks))) errs.push("用了破折号、emoji 或仿佛");
  var ok = [];
  (beat.choices || []).forEach(function (c, i) {
    if (!c || !c.t) return;
    var sides = c.gamble ? [c.gamble.win, c.gamble.lose] : [c.outcome];
    var ce = [];
    if (c.gamble && !(c.gamble.p > 0 && c.gamble.p < 1)) ce.push("赌的概率不合规");
    sides.forEach(function (o) {
      if (!o) { ce.push("没有结果"); return; }
      ce = ce.concat(checkOps(st, o.ops || [], who, shadow(st)));
      ce = ce.concat(mentionErrs(st, blocksText(o.blocks) + c.t, who));
      ce = ce.concat(fateErrs(st, blocksText(o.blocks), o.ops));
    });
    if (ce.length) errs.push("选项「" + c.t + "」：" + ce.join("；")); else ok.push(c);
  });
  beat.choices = ok.slice(0, 4);
  var free = ok.some(function (c) { var sides = c.gamble ? [c.gamble.win, c.gamble.lose] : [c.outcome]; return sides.every(function (o) { return !(o.ops || []).some(function (x) { return (x[0] === "money" && x[1] < 0) || x[0] === "buy"; }); }); });
  if (ok.length < 2) errs.push("能用的选项少于 2 个");
  if (!free) errs.push("没有不花钱的选项");
  return { beat: beat, errs: errs, fatal: ok.length < 2 || !free || me.length > 0 };
}

// ---- 记账 ----
function apply(st, ops, who) {
  var rc = [];
  (ops || []).forEach(function (o) {
    var t = o[0], it = st.items[o[1]];
    switch (t) {
      case "money": st.m = r2(st.m + o[1]); if (o[1] < 0) st.ds.sp = r2(st.ds.sp - o[1]); else st.ds.ea = r2(st.ds.ea + o[1]); rc.push({ k: "money", v: o[1], why: o[2] || "" }); break;
      case "stat": st[o[1]] = clamp(st[o[1]] + o[2], 0, 100); rc.push({ k: "stat", s: o[1], v: o[2] }); break;
      case "rel": st.rel[o[1]] = clamp(st.rel[o[1]] + o[2], 0, 100); rc.push({ k: "rel", p: o[1], v: o[2] }); if (R.PEOPLE[o[1]].dorm === 217) st.bro = clamp(st.bro + o[2] / 3, 0, 100); break;
      case "buy": st.m = r2(st.m - o[3]); st.ds.sp = r2(st.ds.sp + o[3]); st[o[1]] += o[2]; rc.push({ k: "money", v: -o[3], why: "买" + R.STACK[o[1]].name + "×" + o[2] }); rc.push({ k: "stack", id: o[1], v: o[2] }); break;
      case "eat": st[o[1]] -= o[2]; if (o[1] === "n") st.ds.ate += o[2]; st.h = clamp(st.h + (o[1] === "n" ? 22 : 8) * o[2], 0, 100); rc.push({ k: "stack", id: o[1], v: -o[2], why: "吃了" }); rc.push({ k: "stat", s: "h", v: (o[1] === "n" ? 22 : 8) * o[2] }); break;
      case "useStack": st[o[1]] -= o[2]; rc.push({ k: "stack", id: o[1], v: -o[2] }); break;
      case "get": st[o[1]] += o[2]; rc.push({ k: "stack", id: o[1], v: o[2], why: o[3] ? o[3] + "给的" : "" }); break;
      case "giveStack": st[o[1]] -= o[2]; rc.push({ k: "stack", id: o[1], v: -o[2], why: "给了" + o[3] }); break;
      case "give": st.ds.gave++; it.loc = o[2]; it.hist.push(label(st) + " 给了" + o[2]); rc.push({ k: "move", uid: o[1], from: "me", to: o[2] }); break;
      case "back": st.ds.backs++; rc.push({ k: "move", uid: o[1], from: it.loc, to: "me" }); it.hist.push(label(st) + " 从" + it.loc + "那拿回"); it.loc = "me"; break;
      case "sell": it.loc = "gone:sold"; st.m = r2(st.m + o[2]); st.ds.ea = r2(st.ds.ea + o[2]); it.hist.push(label(st) + " 卖给" + (o[3] || "别人") + " " + o[2] + " 元"); rc.push({ k: "move", uid: o[1], from: "me", to: "gone:sold", why: (o[3] || "") }); rc.push({ k: "money", v: o[2], why: "卖" + it.name }); break;
      case "lose": rc.push({ k: "move", uid: o[1], from: it.loc, to: "gone:" + o[2] }); it.hist.push(label(st) + " " + GONE[o[2]]); it.loc = "gone:" + o[2]; break;
      case "find": it.loc = "me"; it.hist.push(label(st) + " 到手"); rc.push({ k: "move", uid: o[1], from: "world", to: "me" }); break;
      case "fix": case "break": it.state = t === "fix" ? "fixed" : "broken"; rc.push({ k: "state", uid: o[1], v: it.state }); break;
      case "new":
        var d = o[1], uid = "x" + (++st.step) + "_" + Object.keys(st.items).length;
        st.items[uid] = { uid: uid, name: d.name, icon: "📦", tags: d.tags, value: [0, d.value], loc: "me", state: "ok", base: 0, hist: [label(st) + " " + (d.from || "来历不明")] };
        st.newToday++; rc.push({ k: "new", uid: uid, name: d.name, from: d.from || "" }); break;
      case "mem": st.mem.push(label(st) + "：" + o[1]); if (st.mem.length > 40) st.mem.shift(); break;
      case "hook": st.hooks.push({ name: o[1], at: idx(st) + o[2], note: o[3] || "" }); break;
      case "flag": st.flags[o[1]] = 1; break;
    }
  });
  return rc;
}
// 玩家选了某个选项
function choose(st, beat, c) {
  var o = c.outcome, won = null;
  if (c.gamble) { won = rng(st) < c.gamble.p; o = won ? c.gamble.win : c.gamble.lose; }
  var rc = apply(st, o.ops, beat.who || []);
  st.log.push({ at: label(st), t: c.t });
  // 伏笔兑现了就清掉（本段是兑现段）
  if (beat._dueCleared) st.hooks = st.hooks.filter(function (h) { return h.at > idx(st); });
  return { blocks: o.blocks || [], receipts: rc, won: won };
}
// 进入下一段，返回结局或 null
function advance(st) {
  st.h = clamp(st.h - (R.HUNGER || 4), 0, 100);
  var end = judge(st, false); if (end) return end;
  st.slot++;
  if (st.slot >= R.SLOTS.length) {
    // 睡前结算小目标
    var p = goalProg(st), res = null;
    if (p) { res = { day: st.day, t: p.t, ok: p.ok, rt: p.rt, rc: [] }; if (p.ok) { var g = R.GOALS.filter(function (x) { return x.id === st.goal.id; })[0]; res.rc = apply(st, g.reward, []); } st.goalLog.push(res); }
    st.lastGoal = res;
    st.slot = 0; st.day++; st.newToday = 0;
    if (st.day <= R.DAYS) newDay(st);
  }
  if (st.day > R.DAYS) return judge(st, true);
  return null;
}
function test(cond, st) {
  if (cond === "true") return true;
  var m = cond.match(/^(\w+)(<=|>=)(-?\d+)$/); var v = st[m[1]];
  return m[2] === "<=" ? v <= +m[3] : v >= +m[3];
}
function judge(st, final) {
  if (st.h <= 0) return R.ENDINGS[0];
  if (!final) return null;
  for (var i = 1; i < R.ENDINGS.length; i++) if (test(R.ENDINGS[i].cond, st)) return R.ENDINGS[i];
}
// 随时泡一包面（不占这一段），每段最多一次
function canEat(st, k) { return st[k] > 0 && st.ateAt !== idx(st) + k; }
function eatNow(st, k) { if (!canEat(st, k)) return null; st.ateAt = idx(st) + k; return apply(st, [["eat", k, 1]], []); }
var API = { goalProg: goalProg, noteAct: noteAct, newDay: newDay, fateErrs: fateErrs, blocksText: blocksText, canEat: canEat, eatNow: eatNow, newGame: newGame, ledger: ledger, context: context, validate: validate, choose: choose, advance: advance, label: label, idx: idx, where: where, itemName: itemName, apply: apply, checkOps: checkOps, shadow: shadow, rng: rng, R: R };
if (typeof module !== "undefined") module.exports = API; else root.REF = API;
})(this);
