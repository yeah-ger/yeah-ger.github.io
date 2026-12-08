// 泡面生存模拟器 v8 · 压力测试 + 校验器单元测试
// 用法：node test.js 2000
"use strict";
var E = require("./engine.js"), R = require("./rules.js"), M = require("./mock-ai.js");

var N = parseInt(process.argv[2] || "200", 10);
var fails = [];             // 不变量失败
function fail(g, msg) { if (fails.length < 50) fails.push("局 " + g + "：" + msg); else fails.length++; }

// ================= 一、校验器单元测试 =================
var unit = { pass: 0, fail: [] };
function U(name, cond) { if (cond) unit.pass++; else unit.fail.push(name); }
function freshScene(present) {
  var st = E.newGame(42);
  st.place = "217";
  E.beginScene(st);
  st.pending.present = present.slice();
  present.forEach(function (n) { st.people[n].at = "217"; });
  return st;
}
function sc(choices, extra) {
  var s = { title: "测试", place: "217", who: ["叶哥"], blocks: [{ k: "narr", text: "泡面在 217。叶哥在打塞尔达。" }], choices: choices };
  for (var k in extra || {}) s[k] = extra[k];
  return s;
}
function oc(text, ops, mins) { return { blocks: [{ k: "narr", text: text }], ops: ops || [], minutes: mins || 30, fact: "测试事实" }; }
var FREE = { t: "发呆", outcome: oc("泡面发了会儿呆。") };
function V(st, res) { return E.validate(st, res, "scene"); }
(function unitTests() {
  var st = freshScene(["叶哥"]);
  // 合规
  U("合规场景通过", V(st, sc([FREE, { t: "吃饭", outcome: oc("泡面花了 13 块，吃了两荤一素。现在兜里 {余额}。", [["money", -13, "饭"], ["hunger", 30]]) }])).length === 0);
  U("余额占位符通过", V(st, sc([FREE, { t: "看看钱", outcome: oc("泡面看了看，兜里还有 {余额}。") }])).length === 0);
  U("「一块儿」不算钱", V(st, sc([FREE, { t: "约饭", outcome: oc("叶哥说一块儿去食堂。") }])).length === 0);
  U("别人付钱不需要泡面的 op", V(st, sc([FREE, { t: "蹭", outcome: oc("这顿叶哥付了，泡面没掏钱。", [["rel", "叶哥", 2]]) }])).length === 0);
  U("价目表里的价格可以提", V(st, sc([FREE, { t: "看菜单", outcome: oc("食堂小炒 18 块一份，泡面看了一眼就走了。") }])).length === 0);
  U("卖东西价在区间内通过", V(st, sc([FREE, { t: "卖", outcome: oc("叶哥出 280 块，成交。", [["sell", "sw", 280, "叶哥"]]) }])).length === 0);
  U("借给在场的人通过", V(st, sc([FREE, { t: "借", outcome: oc("泡面把充电宝借给了叶哥。", [["give", "bank", "叶哥", "借"]]) }])).length === 0);
  U("赌一把两边各自对账", V(st, sc([FREE, { t: "赌", gamble: { p: 0.5, win: oc("赢了 20 块，到账了。", [["money", 20, "赢"]]), lose: oc("输了 10 块。", [["money", -10, "输"]]) } }])).length === 0);
  U("「四块五」读作 4.5 能对上泡面价", V(st, sc([FREE, { t: "看价", outcome: oc("货架上泡面四块五，鸡蛋一块五。") }])).length === 0);
  U("「三块五」不是价表价被抓", V(st, sc([FREE, { t: "看价", outcome: oc("货架上泡面三块五。") }])).some(function (x) { return /三块五/.test(x); }));
  U("「四块」单独写仍被抓", V(st, sc([FREE, { t: "看价", outcome: oc("泡面摸出四块钱。") }])).some(function (x) { return /四块/.test(x); }));
  (function () {
    var r = sc([FREE, { t: "聊", outcome: { blocks: [{ k: "narr", text: "泡面和叶哥聊了会儿。" }], ops: [{ op: ["rel", "叶哥", 2] }, ["minutes", 40], ["fact", "聊天"]] } }]);
    var k = E.normalize(r);
    U("normalize 只挪格式", k === 3 && r.choices[1].outcome.minutes === 40 && r.choices[1].outcome.ops.length === 1 && V(st, r).length === 0);
    var r2 = sc([FREE, { t: "买", outcome: { blocks: [{ k: "narr", text: "泡面花了 37 块。" }], ops: [{ op: ["money", -12, "x"] }, ["minutes", 20], ["fact", "x"]] } }]);
    E.normalize(r2); U("normalize 后钱数不一致照样被抓", V(st, r2).some(function (x) { return /37/.test(x); }));
  })();
  // 不合规
  var e;
  e = V(st, sc([FREE, { t: "掏兜", outcome: oc("泡面摸了摸，兜里只有 30 块。") }]));
  U("兜里只有 30 块 被抓（余额写死）", e.some(function (x) { return /余额/.test(x); }));
  e = V(st, sc([FREE, { t: "掏兜", outcome: oc("泡面摸了摸，兜里只有 30 块。", [["money", -30, "x"]]) }]));
  U("即使 ops 有 30，写死余额也被抓", e.some(function (x) { return /余额/.test(x); }));
  e = V(st, sc([FREE, { t: "买", outcome: oc("泡面花了 37 块买零食。", [["money", -12, "零食"]]) }]));
  U("花了 37 块但 op 是 12 被抓", e.some(function (x) { return /37/.test(x); }));
  e = V(st, sc([FREE, { t: "买", outcome: oc("泡面花了三十七块买零食。", [["money", -12, "零食"]]) }]));
  U("中文数字三十七块被抓", e.some(function (x) { return /三十七块/.test(x); }));
  e = V(st, sc([FREE, { t: "买", outcome: oc("泡面花了 12 块买零食。") }]));
  U("说花了钱但没有 money op 被抓", e.some(function (x) { return /付了钱|钱数/.test(x); }));
  e = V(st, sc([FREE], { who: ["叶哥", "郭子"] }));
  U("不在场的人写进 who 被抓", e.some(function (x) { return /郭子/.test(x); }));
  e = V(st, sc([FREE, { t: "看", outcome: oc("郭子推门进来抢走了泡面的面。") }]));
  U("旁白里不在场的人直接出现被抓", e.some(function (x) { return /郭子/.test(x); }));
  U("通过消息提到不在场的人可以", V(st, sc([FREE, { t: "看", outcome: oc("郭子在群里发消息催开黑。") }])).length === 0);
  e = V(st, sc([FREE, { t: "卖", outcome: oc("泡面把口红卖了。", [["sell", "lip", 200, "叶哥"]]) }]));
  U("卖不在手里的东西被抓", e.some(function (x) { return /不在泡面手里/.test(x); }));
  e = V(st, sc([FREE, { t: "卖", outcome: oc("叶哥出 999 块，成交。", [["sell", "sw", 999, "叶哥"]]) }]));
  U("成交价超出价值区间被抓", e.some(function (x) { return /不在/.test(x) && /之间/.test(x); }));
  e = V(st, sc([FREE, { t: "吃", outcome: oc("泡面吃了一包泡面。") }]));
  U("说吃了但没有 eat 被抓", e.some(function (x) { return /吃/.test(x); }));
  e = V(st, sc([FREE, { t: "给", outcome: oc("泡面把充电宝送给了叶哥。") }]));
  U("说送给但没有 give 被抓", e.some(function (x) { return /给了或借了/.test(x); }));
  e = V(st, sc([{ t: "买A", outcome: oc("花了 5 块。", [["money", -5, "a"]]) }, { t: "买B", outcome: oc("花了 8 块。", [["money", -8, "b"]]) }]));
  U("没有不花钱的选项被抓", e.some(function (x) { return /不花钱/.test(x); }));
  e = V(st, sc([FREE, { t: "看", outcome: oc("窗外的风仿佛在笑。") }]));
  U("仿佛被抓", e.some(function (x) { return /仿佛/.test(x); }));
  e = V(st, sc([FREE, { t: "看", outcome: oc("泡面说：\"好\"。") }]));
  U("英文双引号被抓", e.some(function (x) { return /双引号/.test(x); }));
  e = V(st, sc([FREE, { t: "看", outcome: oc("他想起了北京。") }]));
  U("真实地名被抓", e.some(function (x) { return /北京/.test(x); }));
  e = V(st, sc([FREE, { t: "看", outcome: oc("泡面——愣住了。") }]));
  U("破折号被抓", e.some(function (x) { return /—/.test(x); }));
  e = V(st, sc([FREE, { t: "改", outcome: oc("大家更喜欢泡面了。", [["stat", "bro", 5]]) }]));
  U("直接改兄弟值被抓", e.some(function (x) { return /兄弟/.test(x); }));
  e = V(st, sc([FREE, { t: "花", outcome: oc("泡面花了 150 块。", [["money", -150, "x"], ["money", -150, "y"], ["money", -150, "z"]]) }]));
  U("花超过余额被抓", e.some(function (x) { return /钱不够/.test(x); }));
  e = V(st, sc([FREE, { t: "钱", outcome: oc("一共 {钱} 块。") }]));
  U("未知占位符被抓", e.some(function (x) { return /占位符/.test(x); }));
  e = V(st, sc([FREE, { t: "聊", outcome: { blocks: [{ k: "chat", with: "宿舍群", lines: [{ from: "张三", text: "在吗" }] }], ops: [], minutes: 10, fact: "x" } }]));
  U("名单外人物说话被抓", e.some(function (x) { return /张三/.test(x); }));
  e = V(st, sc([FREE]));
  U("只有一个选项被抓", e.some(function (x) { return /2 到 4/.test(x); }));
  e = V(st, sc([FREE, { t: "掏", outcome: oc("泡面掏出口红晃了晃。") }]));
  U("掏出不在手里的东西被抓", e.some(function (x) { return /口红/.test(x); }));
  e = V(st, sc([FREE, { t: "x", outcome: oc("泡面发呆。", [["fly", 1]]) }]));
  U("未知动词被抓", e.some(function (x) { return /不认识的动词/.test(x); }));
  e = V(st, sc([FREE], { place: "食堂" }));
  U("场景地点和引擎不一致被抓", e.some(function (x) { return /place/.test(x); }));
  // 插曲
  var st2 = freshScene(["叶哥"]); E.fallbackScene(st2);
  E.beginInterlude(st2, { type: "borrow", who: "叶哥", amount: 50 });
  st2.pending.tend = "拒绝";
  e = E.validate(st2, { blocks: [{ k: "narr", text: "叶哥转了 50 块。" }], ops: [["debt", "叶哥", 50, 3]], fact: "借到了" }, "interlude");
  U("倾向拒绝却借到了被抓", e.some(function (x) { return /倾向/.test(x); }));
  st2.pending.tend = "答应";
  e = E.validate(st2, { blocks: [{ k: "narr", text: "叶哥转了 100 块。" }], ops: [["debt", "叶哥", 100, 3]], fact: "借到了" }, "interlude");
  U("借到比开口多被抓", e.some(function (x) { return /还多/.test(x); }));
  U("插曲合规通过", E.validate(st2, { blocks: [{ k: "narr", text: "叶哥转了 50 块，说不急。" }], ops: [["debt", "叶哥", 50, 3]], fact: "借到了" }, "interlude").length === 0);
  e = E.validate(st2, { blocks: [{ k: "narr", text: "叶哥转了 50 块。" }], ops: [["debt", "叶哥", 50, 3], ["move", "食堂"]], fact: "x" }, "interlude");
  U("插曲换地点被抓", e.some(function (x) { return /插曲不能换地点/.test(x); }));
  // 插曲不跳场景
  var no = st2.scene.no, r = E.acceptInterlude(st2, { blocks: [{ k: "narr", text: "叶哥转了 50 块，说不急。" }], ops: [["debt", "叶哥", 50, 3]], fact: "借到了" });
  U("插曲执行后场景不变", r.errs.length === 0 && st2.scene && st2.scene.no === no && st2.money === R.START.money + 50);
})();

// ================= 二、整局压力测试 =================
function invariants(st, g, prevItems) {
  if (st.money < -0.001) fail(g, "钱变负数 " + st.money);
  var sum = st.ledger.reduce(function (a, l) { return a + l.amt; }, R.START.money);
  if (Math.abs(sum - st.money) > 0.05) fail(g, "账本对不上：ledger " + sum + " vs money " + st.money);
  Object.keys(st.stacks).forEach(function (k) {
    if (st.stacks[k] < 0) fail(g, "存货变负数 " + k);
    var s = st.stackLog.filter(function (x) { return x.k === k; }).reduce(function (a, x) { return a + x.d; }, R.START_STACKS[k]);
    if (s !== st.stacks[k]) fail(g, "存货账对不上 " + k);
  });
  ["h", "f", "love"].forEach(function (k) { if (!(st[k] >= 0 && st[k] <= 100)) fail(g, k + " 越界 " + st[k]); });
  Object.keys(st.people).forEach(function (n) { var a = st.people[n].aff; if (!(a >= 0 && a <= 100)) fail(g, n + " 好感越界"); });
  // 物品：只增不减；消失必须经过 hist 里的去向
  Object.keys(prevItems).forEach(function (u) { if (!st.items[u]) fail(g, "物品凭空消失 " + u); });
  Object.keys(st.items).forEach(function (u) {
    var it = st.items[u], loc = it.loc;
    if (!(loc === "me" || loc === "world" || loc === "gone" || R.PEOPLE[loc])) fail(g, "物品位置非法 " + u + "@" + loc);
    if (loc === "gone") { var last = it.hist[it.hist.length - 1]; if (!last || last.to !== "gone" || !it.gone) fail(g, "物品没了但没有去向记录 " + u); }
    if (prevItems[u] === "gone" && loc !== "gone") fail(g, "没了的东西又回来了 " + u);
    prevItems[u] = loc;
  });
  st.debts.forEach(function (d) { if (d.left < -0.001 || d.left > d.amt + 0.001) fail(g, "欠账越界"); });
}

var S = { games: 0, endings: {}, scenes: 0, days: 0, badMade: 0, badCaught: 0, badKinds: {}, badMissed: {}, falsePos: 0, fpSamples: [],
  eats: {}, eatDays: 0, noEatDays: 0, interludes: 0, interludeChecks: 0, fallbackScenes: 0, fallbackInterludes: 0, fallbackErrs: [], steps: 0, maxSteps: 0, reachedEnd: 0, forcedSleeps: 0, faintAwake: 0, faintAsleep: 0, faintHadFood: 0 };

function callAI(st, kind, mock, g) {
  // 真流程：AI 写 → 校验 → 不过重试一次 → 再不过用引擎兜底
  for (var attempt = 0; attempt < 2; attempt++) {
    var ctx = JSON.parse(JSON.stringify(E.contextForAI(st, kind))); // 模拟走网络
    var r = kind === "scene" ? mock.scene(ctx) : mock.interlude(ctx);
    var errs = E.validate(st, r.res, kind);
    if (r.bad) {
      S.badMade++; S.badKinds[r.bad] = (S.badKinds[r.bad] || 0) + 1;
      if (errs.length) S.badCaught++; else { S.badMissed[r.bad] = (S.badMissed[r.bad] || 0) + 1; fail(g, "校验器漏掉了故意写错的 " + kind + "：" + r.bad); }
      continue;
    }
    if (errs.length) { S.falsePos++; if (S.fpSamples.length < 30) S.fpSamples.push(kind + "：" + errs.join(" | ")); continue; }
    if (kind === "scene") { E.acceptScene(st, r.res); return; }
    var a = E.acceptInterlude(st, r.res); if (a.errs.length) fail(g, "accept 与 validate 不一致"); return;
  }
  if (kind === "scene") E.fallbackScene(st); else E.fallbackInterlude(st);
}

function play(g, seed, opts) {
  opts = opts || {};
  var st = E.newGame(seed), mock = new M.Mock(seed * 7 + 3, opts.badRate), rng = M.mkRng(seed * 13 + 5);
  var pick = function (a) { return a[Math.floor(rng() * a.length)]; };
  var prevItems = {}; Object.keys(st.items).forEach(function (u) { prevItems[u] = st.items[u].loc; });
  var dayEat = {}, steps = 0, perScene = 0, lastNo = -1, lastEatOk = false, lastH = 100;
  while (!st.ending && steps < 4000) {
    steps++;
    var acts = E.actions(st);
    if (!acts.length) { fail(g, "卡死：没有任何可做的动作 D" + st.day + " " + E.hm(E.dayMin(st))); break; }
    if (st.scene) {
      if (st.scene.no !== lastNo) { lastNo = st.scene.no; perScene = 0; }
      var eo = E.eatOptions(st).filter(function (o) { return o.ok && o.kind !== "buy"; });
      lastEatOk = eo.length > 0;
      if (eo.length) dayEat[st.day] = true; else if (!(st.day in dayEat)) dayEat[st.day] = false;
    }
    var a0 = acts[0]; lastH = st.h;
    if (a0.type === "need_scene") {
      if (E.beginScene(st)) {
        callAI(st, "scene", mock, g);
        if (E.dayMin(st) >= R.LATE_DORM) {
          if (R.DORM.indexOf(st.place) < 0) fail(g, "23:30 后场景不在宿舍楼：" + st.place);
          if (!st.scene.choices.some(function (c) { return c.sys === "sleep"; })) fail(g, "23:30 后场景没有睡觉选项");
        }
      }
      invariants(st, g, prevItems); continue;
    }
    if (a0.type === "sleep" && acts.length === 1) {
      if (E.dayMin(st) < R.FORCE_SLEEP) fail(g, "没到 02:00 就被强制睡");
      S.forcedSleeps++; E.sleep(st); invariants(st, g, prevItems); continue;
    }
    // 随机玩家
    var m = E.dayMin(st), want;
    var r = rng();
    var byType = function (t) { return acts.filter(function (a) { return a.type === t; }); };
    var hungry = st.h < 50;
    if (byType("sleep").length && (m >= 23 * 60 + rng() * 180) && r < 0.6) want = "sleep";
    else if (byType("eat").length && ((hungry && r < 0.6) || r < 0.04)) want = "eat";
    else if (perScene < 4 && r < 0.16) want = pick(["item", "people", "people"]);
    else if (r < 0.2) want = "move";
    else want = "choice";
    var cand = byType(want);
    if (want === "eat") { // 饿了优先选马上能吃的（不是下单、不是进货）
      var ids = {}; E.eatOptions(st).forEach(function (o) { ids[o.id] = o.kind; });
      var now = cand.filter(function (x) { return ids[x.id] === "eat"; });
      if (now.length && rng() < 0.8) cand = now;
    }
    if (!cand.length) cand = byType("choice"); if (!cand.length) cand = acts;
    var a = pick(cand);
    var noBefore = st.scene ? st.scene.no : null, isInterlude = false;
    try {
      if (a.type === "choice") E.choose(st, a.i);
      else if (a.type === "eat") { var er = E.eat(st, a.id); if (er.needAI) { isInterlude = true; callAI(st, "interlude", mock, g); } }
      else if (a.type === "item") { var ir = E.doItemAction(st, a.a); if (ir.needAI) { isInterlude = true; callAI(st, "interlude", mock, g); } }
      else if (a.type === "people") {
        var pr = E.doPeopleAction(st, a.a);
        if (pr && pr.needAI) { isInterlude = true; callAI(st, "interlude", mock, g); }
        else if (a.a.type === "repay") isInterlude = true;
      }
      else if (a.type === "move") E.moveTo(st, a.place);
      else if (a.type === "sleep") E.sleep(st);
    } catch (ex) { fail(g, "动作抛错 " + JSON.stringify(a).slice(0, 80) + "：" + ex.message); break; }
    if (isInterlude) {
      perScene++; S.interludeChecks++;
      if (!st.ending && (!st.scene || st.scene.no !== noBefore)) fail(g, "插曲跳了场景");
      if (st.pending) fail(g, "插曲结束后还有 pending");
    }
    invariants(st, g, prevItems);
  }
  if (!st.ending) fail(g, "4000 步内没结束 D" + st.day);
  S.steps += steps; S.maxSteps = Math.max(S.maxSteps, steps);
  if (st.ending) {
    S.endings[st.ending.name] = (S.endings[st.ending.name] || 0) + 1;
    if (st.ending.id !== "faint" && st.day !== R.DAYS + 1) fail(g, "非饿晕结局却没过完 15 天：D" + st.day);
    if (st.ending.id !== "faint") S.reachedEnd++;
    if (st.ending.id === "faint") { if (lastH < R.HUNGER.hungry) S.faintAwake++; else S.faintAsleep++; if (lastEatOk) S.faintHadFood++; }
  }
  S.games++; S.scenes += st.cnt.scenes; S.days += st.receipts.length; S.interludes += st.cnt.interludes;
  S.fallbackScenes += st.cnt.fallbackScenes; S.fallbackInterludes += st.cnt.fallbackInterludes;
  if (st.cnt.fallbackErrs) { fail(g, "兜底场景自己没过校验"); S.fallbackErrs = S.fallbackErrs.concat(st.cnt.fallbackErrs.slice(0, 2)); }
  Object.keys(st.cnt.eats).forEach(function (k) { S.eats[k] = (S.eats[k] || 0) + st.cnt.eats[k]; });
  Object.keys(dayEat).forEach(function (d) { if (dayEat[d]) S.eatDays++; else { S.noEatDays++; fail(g, "第 " + d + " 天没有任何吃饭机会"); } });
  return st;
}

// 可复现：同一个种子跑两遍，结果一模一样
(function replay() {
  var a = play(-1, 777), b = play(-2, 777);
  var ja = JSON.stringify(a), jb = JSON.stringify(b);
  U("同种子重放完全一致", ja === jb);
  S = Object.assign(S, { games: 0, endings: {}, scenes: 0, days: 0, badMade: 0, badCaught: 0, badKinds: {}, badMissed: {}, falsePos: 0, fpSamples: [], fallbackErrs: [], eats: {}, eatDays: 0, noEatDays: 0, interludes: 0, interludeChecks: 0, fallbackScenes: 0, fallbackInterludes: 0, steps: 0, maxSteps: 0, reachedEnd: 0, forcedSleeps: 0, faintAwake: 0, faintAsleep: 0, faintHadFood: 0 });
})();

// 多核并行：父进程按核数切片，子进程各跑一段，最后合并
var CHILD = process.env.V8_PART;
var t0 = Date.now();
if (CHILD) {
  var part = CHILD.split("/").map(Number);
  for (var g = 1; g <= N; g++) if (g % part[1] === part[0]) play(g, g * 101 + 9);
  process.stdout.write(JSON.stringify({ S: S, fails: fails }));
  process.exit(0);
}
var cores = Math.max(1, Math.min(require("os").cpus().length, 8));
if (N >= 100 && cores > 1) {
  var cp = require("child_process"), outs = [];
  for (var i = 0; i < cores; i++) outs.push(cp.spawn(process.execPath, [__filename, String(N)], { env: Object.assign({}, process.env, { V8_PART: i + "/" + cores }) }));
  var done = 0, bufs = outs.map(function () { return ""; });
  outs.forEach(function (c, i) {
    c.stdout.on("data", function (d) { bufs[i] += d; });
    c.stderr.on("data", function (d) { process.stderr.write(d); });
    c.on("close", function () { if (++done === outs.length) { bufs.forEach(function (b) { merge(JSON.parse(b)); }); report(); } });
  });
} else { for (var g2 = 1; g2 <= N; g2++) play(g2, g2 * 101 + 9); report(); }
function merge(o) {
  var x = o.S;
  ["games", "scenes", "days", "badMade", "badCaught", "falsePos", "eatDays", "noEatDays", "interludes", "interludeChecks", "fallbackScenes", "fallbackInterludes", "steps", "reachedEnd", "forcedSleeps", "faintAwake", "faintAsleep", "faintHadFood"].forEach(function (k) { S[k] += x[k]; });
  S.maxSteps = Math.max(S.maxSteps, x.maxSteps);
  ["endings", "badKinds", "badMissed", "eats"].forEach(function (k) { for (var j in x[k]) S[k][j] = (S[k][j] || 0) + x[k][j]; });
  S.fpSamples = S.fpSamples.concat(x.fpSamples || []); S.fallbackErrs = S.fallbackErrs.concat(x.fallbackErrs || []);
  fails = fails.concat(o.fails);
}
function report() {
var dt = ((Date.now() - t0) / 1000).toFixed(1);

// ================= 三、汇总 =================
var L = [];
L.push("== 校验器单元测试：通过 " + unit.pass + "，失败 " + unit.fail.length + (unit.fail.length ? "（" + unit.fail.join("；") + "）" : ""));
L.push("== 整局：" + S.games + " 局，用时 " + dt + " 秒，平均 " + (S.steps / S.games).toFixed(0) + " 步，最长 " + S.maxSteps + " 步");
L.push("结局分布：" + Object.keys(S.endings).sort(function (a, b) { return S.endings[b] - S.endings[a]; }).map(function (k) { return k + " " + (100 * S.endings[k] / S.games).toFixed(1) + "%"; }).join("，"));
L.push("过完 15 天（非饿晕）：" + S.reachedEnd + " 局");
L.push("平均每局场景 " + (S.scenes / S.games).toFixed(1) + "，平均每天场景 " + (S.scenes / Math.max(1, S.days)).toFixed(2) + "，平均每天插曲 " + (S.interludes / Math.max(1, S.days)).toFixed(2));
L.push("兜底：场景 " + S.fallbackScenes + "（" + (100 * S.fallbackScenes / Math.max(1, S.scenes)).toFixed(1) + "%），插曲 " + S.fallbackInterludes);
L.push("故意写错：" + S.badMade + " 次，被抓 " + S.badCaught + " 次，抓获率 " + (100 * S.badCaught / Math.max(1, S.badMade)).toFixed(2) + "%；分类 " + JSON.stringify(S.badKinds) + (Object.keys(S.badMissed).length ? "；漏掉 " + JSON.stringify(S.badMissed) : ""));
L.push("合规输出被误判：" + S.falsePos + " 次" + (S.fpSamples.length ? "，例：" + S.fpSamples.slice(0, 12).join(" || ") : ""));
var perDay = {}; Object.keys(S.eats).forEach(function (k) { perDay[k] = (S.eats[k] / Math.max(1, S.days)).toFixed(2); });
L.push("每天吃饭次数（按来源）：" + JSON.stringify(perDay) + "；外卖下单/天 " + ((S.eats.takeoutOrder || 0) / Math.max(1, S.days)).toFixed(2));
L.push("有吃饭机会的天：" + S.eatDays + "，没有的天：" + S.noEatDays);
L.push("02:00 强制睡：" + S.forcedSleeps + " 次；饿晕前已是「饿」状态 " + S.faintAwake + " 局，饱腹 25 以上直接饿晕 " + S.faintAsleep + " 局；饿晕前手边有饭可吃 " + S.faintHadFood + " 局（随机玩家没去吃）");
L.push("插曲不跳场景检查：" + S.interludeChecks + " 次");
L.push("== 不变量失败：" + fails.length);
fails.slice(0, 30).forEach(function (f) { L.push("  " + f); });
console.log(L.join("\n"));
process.exit(fails.length || unit.fail.length || S.falsePos ? 1 : 0);
}
