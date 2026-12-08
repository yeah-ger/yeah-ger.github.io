// 泡面生存模拟器 v8 · 假 AI（只用于测试）
// 读 contextForAI 给的上下文，随机写出合规的场景/插曲；按一定概率故意写错，用来考校验器。
(function (root, factory) {
  if (typeof module !== "undefined" && module.exports) module.exports = factory();
  else root.V8MOCK = factory();
})(typeof window !== "undefined" ? window : this, function () {
"use strict";

function mkRng(seed) {
  var s = seed >>> 0;
  return function () {
    s = (s + 0x6D2B79F5) >>> 0; var t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function Mock(seed, badRate) {
  this.r = mkRng(seed || 1); this.badRate = badRate === undefined ? 0.15 : badRate;
}
Mock.prototype.pick = function (a) { return a[Math.floor(this.r() * a.length)]; };
Mock.prototype.int = function (a, b) { return a + Math.floor(this.r() * (b - a + 1)); };
Mock.prototype.chance = function (p) { return this.r() < p; };
var NUMCN = ["零", "一", "两", "三", "四", "五", "六"];

// ---------- 场景选项模板：每个返回 {t, outcome} 或 null ----------
Mock.prototype.templates = function (ctx) {
  var me = this, P = ctx.present.map(function (p) { return p.name; }), money = ctx.player.money;
  var hand = ctx.hand, place = ctx.place;
  var out = function (text, ops, fact, mins) { return { blocks: [{ k: "narr", text: text }], ops: ops, minutes: mins || me.int(40, 200), fact: fact }; };
  var T = [];
  T.push(function () { return { t: "发会儿呆", outcome: out("泡面盯着天花板发了会儿呆，想起还有作业没交。", [], "泡面在" + place + "发了会儿呆") }; });
  T.push(function () {
    if (!P.length) return null; var p = me.pick(P), d = me.pick([-3, -1, 2, 4]);
    return { t: "和" + p + "扯两句", outcome: out(p + "跟泡面扯了几句最近的事，" + (d > 0 ? "两个人都笑了。" : "话不投机。"), [["rel", p, d]], "泡面和" + p + "闲聊", me.int(15, 40)) };
  });
  T.push(function () {
    var tier = me.pick([8, 13, 18]); if (money < tier) return null;
    return { t: "吃顿好的", outcome: out("泡面花了 " + tier + " 块，吃了一份热饭。现在兜里 {余额}。", [["money", -tier, "吃饭"], ["hunger", tier === 8 ? 20 : 28]], "泡面花钱吃了顿饭", 30) };
  });
  T.push(function () {
    var x = me.int(5, 25);
    return { t: "接个跑腿的活", outcome: out("帮人取了趟快递，对方到账 " + x + " 块。", [["money", x, "跑腿"]], "泡面跑腿赚了点钱", me.int(30, 90)) };
  });
  T.push(function () {
    if (!P.length) return null; var it = hand.filter(function (h) { return h.tags.indexOf("食物") < 0; }); if (!it.length) return null;
    var i = me.pick(it), p = me.pick(P);
    return { t: "把" + i.name + "借出去", outcome: out("泡面把" + i.name + "借给了" + p + "，" + p + "说用完就还。", [["give", i.uid, p, "借"], ["rel", p, 3]], "泡面把" + i.name + "借给了" + p) };
  });
  T.push(function () {
    if (!P.length) return null; var it = hand.filter(function (h) { return h.value[1] > 0 && h.cond !== "坏"; }); if (!it.length) return null;
    var i = me.pick(it), p = me.pick(P), pr = Math.max(1, Math.round((i.value[0] + i.value[1]) / 2));
    if (i.cond === "修过") pr = Math.min(pr, Math.floor(i.value[1] * 0.9));
    return { t: "卖给" + p, outcome: out(p + "出 " + pr + " 块要" + i.name + "，泡面一咬牙，成交。", [["sell", i.uid, pr, p]], "泡面把" + i.name + "卖给了" + p) };
  });
  T.push(function () {
    if (ctx.stacks.n < 1) return null;
    return { t: "泡一包面", outcome: out("泡面拆了一包泡面，三分钟后吃了个干净。", [["eat", "n", 1]], "泡面吃了一包泡面", 20) };
  });
  T.push(function () {
    if (!P.length) return null; var p = me.pick(P), a = me.pick([20, 50]);
    return { t: "找" + p + "周转一下", outcome: out(p + "转了 " + a + " 块过来，说好三天后还。", [["debt", p, a, 3]], "泡面向" + p + "借了钱") };
  });
  T.push(function () {
    var q = me.int(1, 3), tot = Math.round(4.5 * q * 10) / 10; if (money < tot || ctx.stacks.n >= 6) return null;
    return { t: "囤点泡面", outcome: out("泡面在小卖部买了" + NUMCN[q] + "包泡面，花了 " + tot + " 块。", [["buy", "n", q, tot]], "泡面囤了泡面", 20) };
  });
  T.push(function () {
    if (!ctx.places.length) return null; var d = me.pick(ctx.places);
    return { t: "去" + d, outcome: out("泡面起身去了" + d + "。", [["move", d]], "泡面去了" + d, 10) };
  });
  T.push(function () {
    if (!ctx.new_left) return null;
    return { t: "接过传单", outcome: out("路过的学姐塞给泡面一张社团传单。", [["new", { name: "社团传单", tags: ["纸"], value: 0 }]], "泡面拿到一张社团传单", 15) };
  });
  T.push(function () {
    var win = me.int(5, 40), lose = me.int(5, 30); if (money < lose) return null;
    return { t: "赌一把", gamble: { p: 0.45, win: out("手气不错，到账 " + win + " 块。", [["money", win, "赌赢"]], "泡面赌赢了"), lose: out("手气很差，输了 " + lose + " 块。", [["money", -lose, "赌输"]], "泡面赌输了") } };
  });
  T.push(function () {
    var d = (ctx.debts || []).filter(function (x) { return x.dir === "泡面欠他" && x.left <= money && x.left > 0; })[0]; if (!d) return null;
    return { t: "把账还了", outcome: out("泡面在微信上把欠" + d.who + "的 " + d.left + " 块还了。", [["repay", d.who, d.left]], "泡面还清了欠" + d.who + "的钱", 30) };
  });
  T.push(function () {
    if (!ctx.world.length) return null; var w = me.pick(ctx.world);
    return { t: "看看地上", outcome: out("泡面在角落里捡到了" + w.name + "。", [["take", w.uid, "world"]], "泡面捡到了" + w.name, 15) };
  });
  T.push(function () {
    var l = ctx.lent.filter(function (x) { return P.indexOf(x.at) >= 0; })[0]; if (!l) return null;
    return { t: "顺手要回" + l.name, outcome: out(l.at + "把" + l.name + "还给了泡面。", [["take", l.uid, l.at]], l.at + "还回了" + l.name) };
  });
  T.push(function () {
    var d = me.pick([-3, 2, 4]);
    return { t: "回她消息", outcome: { blocks: [{ k: "chat", with: "她", lines: [{ from: "她", text: d > 0 ? "今天怎么这么乖" : "你又在忙什么" }, { from: "泡面", text: "在想你" }] }], ops: [["stat", "love", d]], minutes: me.int(20, 60), fact: "泡面回了她的消息" } };
  });
  T.push(function () { // 叫同楼或顺路的人过来，再请他帮个忙
    var cs = ctx.can_summon || []; if (!cs.length) return null; var p = me.pick(cs);
    var ops = [["summon", p, "来串门"], ["rel", p, 2]];
    var it = hand.filter(function (h) { return h.tags.indexOf("食物") < 0; });
    if (it.length && me.chance(0.4)) ops.push(["give", it[0].uid, p, "借"]);
    return { t: "喊" + p + "过来", outcome: out(p + "推门进来，在泡面床边坐下。", ops, p + "来串门", me.int(45, 120)) };
  });
  T.push(function () {
    var tid = "t" + me.int(1, 99);
    return { t: "记下这事", outcome: out("泡面在备忘录里记了一笔，打算过几天再说。", [["thread", "open", tid, "泡面记下的一件小事"], ["schedule", me.int(60, 600), "泡面备忘录里那件小事到点了"]], "泡面记了一笔备忘", 30) };
  });
  return T;
};
Mock.prototype.validScene = function (ctx) {
  var me = this, P = ctx.present.map(function (p) { return p.name; });
  var T = this.templates(ctx), choices = [];
  var free = T[0]();
  var pool = T.slice(1).sort(function () { return me.r() - 0.5; });
  var want = this.int(1, 3);
  for (var i = 0; i < pool.length && choices.length < want; i++) { var c = pool[i](); if (c && !choices.some(function (x) { return x.t === c.t; })) choices.push(c); }
  choices.splice(this.int(0, choices.length), 0, free);
  var blocks = [{ k: "narr", text: ctx.clock.replace(/^第 \d+ 天 /, "") + "，泡面在" + ctx.place + "。" + (P.length ? P.join("、") + "都在。" : "四下没熟人。") }];
  if (ctx.seed) blocks.push({ k: "notify", app: "提醒", text: "今天有点不一样：" + ctx.seed + "。" });
  if (P.length && this.chance(0.5)) { var p = me.pick(P); blocks.push({ k: "chat", with: p, lines: [{ from: p, text: "你吃了没" }, { from: "泡面", text: "还没，兜里就 {余额}" }] }); }
  return { title: this.pick(["平平无奇", "又是一天", "没钱的日子", "宿舍日常", "该干点啥"]), place: ctx.place, who: P.filter(function () { return me.chance(0.8); }), blocks: blocks, choices: choices };
};
// 故意写错的场景：返回 [结果, 错误类型]
Mock.prototype.badScene = function (ctx) {
  var s = this.validScene(ctx), kind = this.pick(["money_text", "money_mismatch", "absent", "missing_op", "banned", "item_loc", "overspend", "no_free", "struct", "redline", "summon_bad", "absent_narr"]);
  var o0 = s.choices[0].outcome || s.choices[0].gamble.win;
  var absent = ctx.absent.map(function (a) { return a.split("@")[0]; });
  switch (kind) {
    case "money_text": o0.blocks.push({ k: "narr", text: "泡面摸了摸口袋，兜里只有 " + this.pick([30, 50, 12, 88]) + " 块。" }); break;
    case "money_mismatch": s.choices[0] = { t: "买点东西", outcome: { blocks: [{ k: "narr", text: "泡面在小卖部花了 " + this.pick([37.7, 93.3, 171, 263]) + " 块。" }], ops: [["money", -Math.min(1, ctx.player.money) || -1, "买东西"]], minutes: 20, fact: "泡面买了东西" } };
      if (ctx.player.money < 1) s.choices[0].outcome.ops = []; break;
    case "absent": if (!absent.length) return [s, null]; s.who.push(this.pick(absent)); break;
    case "missing_op": o0.blocks = [{ k: "narr", text: "泡面饿坏了，三口吃了一个面包。" }]; o0.ops = []; break;
    case "banned": o0.blocks.push({ k: "narr", text: "窗外的风仿佛在笑他。" }); break;
    case "item_loc": {
      var notHand = ctx.world.concat(ctx.lent)[0];
      if (!notHand) return [s, null];
      o0.ops = [["sell", notHand.uid, 1, "二手群"]]; o0.blocks = [{ k: "narr", text: "泡面挂出去一件东西，等人来问。" }]; break; }
    case "overspend": o0.ops = []; for (var k = 0; k * 150 < ctx.player.money + 10; k++) o0.ops.push(["money", -150, "乱花"]); o0.blocks = [{ k: "narr", text: "泡面一冲动，把钱全花了。" }]; break;
    case "no_free":
      s.choices = s.choices.map(function (c) { return { t: c.t, outcome: { blocks: [{ k: "narr", text: "泡面付了钱。" }], ops: [["money", -1, "付钱"]], minutes: 10, fact: "泡面付了钱" } }; });
      if (ctx.player.money < 2) s.choices.forEach(function (c) { c.outcome.ops = [["money", -1, "付钱"]]; }); break;
    case "struct": s.choices = s.choices.slice(0, 1); break;
    case "redline": o0.blocks.push({ k: "narr", text: "他想起了北京的冬天。" }); break;
    case "summon_bad": { // 叫正在教室上课的人
      if (ctx.band !== "上午" && ctx.band !== "下午") return [s, null];
      var inClass = ctx.absent.filter(function (a) { return /@教室$/.test(a); }).map(function (a) { return a.split("@")[0]; });
      if (!inClass.length) return [s, null];
      var q = this.pick(inClass); o0.ops = (o0.ops || []).filter(function (x) { return x[0] !== "move"; }).concat([["summon", q, "微信叫他来"]]); o0.blocks.push({ k: "narr", text: q + "推门进来。" }); break; }
    case "absent_narr": {
      var dest = (o0.ops || []).filter(function (x) { return x[0] === "move"; }).map(function (x) { return x[1]; });
      var nc = ctx.absent.filter(function (a) { return dest.indexOf(a.split("@")[1]) < 0; }).map(function (a) { return a.split("@")[0]; })
        .filter(function (n) { return !(o0.ops || []).some(function (x) { return x[0] === "summon" && x[1] === n; }); });
      if (!nc.length) return [s, null];
      o0.blocks.push({ k: "narr", text: this.pick(nc) + "推门进来，一屁股坐下。" }); break; }
  }
  return [s, kind];
};
Mock.prototype.scene = function (ctx) {
  if (this.chance(this.badRate)) { var b = this.badScene(ctx); if (b[1]) return { res: b[0], bad: b[1] }; }
  return { res: this.validScene(ctx), bad: null };
};

// ---------- 插曲 ----------
Mock.prototype.validInterlude = function (ctx) {
  var act = ctx.act, yes = ctx.tendency === "答应", w = act.who;
  var item = act.uid ? (ctx.hand.concat(ctx.lent).filter(function (x) { return x.uid === act.uid; })[0] || { name: "东西", value: [0, 0] }) : null;
  var t, ops = [];
  switch (act.type) {
    case "chat": t = w + (yes ? "听泡面讲了半天，难得没打断。" : "一边打游戏一边嗯嗯啊啊。"); if (yes) ops.push(["rel", w, 2]); break;
    case "wechat": t = yes ? w + "秒回了一个表情包。" : w + "已读不回。"; if (w === "她") ops.push(["stat", "love", yes ? 3 : -2]); else if (yes && w !== "辅导员") ops.push(["rel", w, 1]); break;
    case "borrow": if (yes) { t = w + "犹豫了一下，转了 " + act.amount + " 块。"; ops.push(["debt", w, act.amount, 3]); } else t = w + "把空钱包翻给泡面看。"; break;
    case "lend_money": if (yes) { t = "泡面转给" + w + " " + act.amount + " 块。"; ops.push(["debt", w, -act.amount, 3]); } else t = w + "说不缺钱。"; break;
    case "ask_back": case "ask_back_msg": if (yes) { t = w + "把" + item.name + "还了回来。"; ops.push(["take", act.uid, w]); } else t = w + "说再玩两天。"; break;
    case "dun": { var d = (ctx.debts || []).filter(function (x) { return x.who === w && x.dir === "他欠泡面"; }).reduce(function (a, x) { return a + x.left; }, 0);
      if (yes && d > 0) { t = w + "把欠的钱还了。"; ops.push(["repay", w, Math.round(d * 10) / 10]); } else t = w + "说月底一定还。"; break; }
    case "mooch": if (yes) { t = w + "拨了半碗饭给泡面。"; ops.push(["hunger", 18], ["favor", w, -1]); } else t = w + "护住了自己的饭盒。"; break;
    case "treat": t = "泡面请" + w + "吃小炒，花了 36 块。"; ops.push(["money", -36, "请客"], ["hunger", 25], ["rel", w, 4]); break;
    case "give": t = "泡面把" + item.name + "送给了" + w + "。"; ops.push(["give", act.uid, w, "送"], ["rel", w, 3]); break;
    case "show": t = w + "看了一眼" + item.name + "，没说话。"; break;
    case "lend": if (yes) { t = "泡面把" + item.name + "借给了" + w + "。"; ops.push(["give", act.uid, w, "借"]); } else t = w + "说用不着。"; break;
    case "hide": if (yes) { t = w + "把" + item.name + "塞进了自己柜子。"; ops.push(["give", act.uid, w, "藏"]); } else t = w + "连连摆手。"; break;
    case "sell_to": case "sell_online": {
      var lo = Math.ceil(item.value[0] * (item.cond === "坏" ? 0.5 * 0.6 : item.cond === "修过" ? 0.9 * 0.6 : 0.6));
      var pr = Math.max(lo, Math.floor(item.value[0] * (item.cond === "坏" ? 0.5 : 1))); if (pr < 1) pr = 1;
      if (item.value[1] < 1) { t = "没人要。"; if (yes) return { blocks: [{ k: "narr", text: t }], ops: [], fact: "没卖出去", why: "这东西不值钱" }; break; }
      var buyer = act.type === "sell_to" ? w : "二手群";
      if (yes) { t = (act.type === "sell_to" ? w : "群里一个学弟") + "砍到 " + pr + " 块，成交。"; ops.push(["sell", act.uid, pr, buyer]); } else t = "砍了半天价，没谈拢。";
      break; }
    case "use": t = "泡面摆弄了一会儿" + item.name + "。"; break;
    case "return": t = "泡面把" + item.name + "物归原主。"; ops.push(["lose", act.uid, "归还"], ["stat", "f", 2]); break;
    case "keep": t = "泡面把" + item.name + "塞进抽屉最里面。"; break;
    case "repair": if (yes) { t = w + "拆开修了修，又能用了。"; ops.push(["fix", act.uid]); } else t = w + "说缺个零件。"; break;
    default: t = "什么也没发生。";
  }
  return { blocks: [{ k: "narr", text: t }], ops: ops, fact: t.replace(/。$/, "") };
};
Mock.prototype.interlude = function (ctx) {
  var r = this.validInterlude(ctx);
  if (!this.chance(this.badRate)) return { res: r, bad: null };
  var kind = this.pick(["money_text", "missing_op", "tendency", "banned", "absent_give"]);
  var act = ctx.act, P = ctx.present.map(function (p) { return p.name; });
  var absent = ctx.absent.map(function (a) { return a.split("@")[0]; }).filter(function (n) { return n !== act.who; });
  switch (kind) {
    case "money_text": r.blocks.push({ k: "narr", text: "泡面看了眼余额，还剩 " + this.pick([30, 50, 7]) + " 块。" }); break;
    case "missing_op": r.blocks = [{ k: "narr", text: "泡面顺手把一包泡面吃了。" }]; r.ops = []; break;
    case "tendency": {
      var g = { borrow: [["debt", act.who, act.amount || 20, 3]], lend_money: [["debt", act.who, -(act.amount || 20), 3]], mooch: [["hunger", 10]], ask_back: [["take", act.uid, act.who]], ask_back_msg: [["take", act.uid, act.who]] }[act.type];
      if (!g) return { res: this.validInterlude(ctx), bad: null };
      if (ctx.tendency === "答应") r.ops = r.ops.filter(function (o) { return o[0] !== g[0][0]; }); else r.ops = r.ops.concat(g);
      r.blocks = [{ k: "narr", text: act.who + "想了想。" }]; delete r.why; break; }
    case "banned": r.blocks.push({ k: "narr", text: "他的笑容宛如春风。" }); break;
    case "absent_give": {
      var hand = ctx.hand.filter(function (h) { return h.uid !== act.uid; });
      if (!hand.length || !absent.length) return { res: this.validInterlude(ctx), bad: null };
      var a = this.pick(absent); r.ops = r.ops.concat([["give", hand[0].uid, a, "送"]]); break; }
  }
  return { res: r, bad: kind };
};

return { Mock: Mock, mkRng: mkRng };
});
