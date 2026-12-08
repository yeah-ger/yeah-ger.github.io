// 泡面生存模拟器 v8 · 引擎（状态唯一真相；AI 只提申请，引擎校验后执行）
// UMD：浏览器里是 window.V8，node 里 require("./engine.js")
(function (root, factory) {
  if (typeof module !== "undefined" && module.exports) module.exports = factory(require("./rules.js"));
  else root.V8 = factory(root.V8RULES);
})(typeof window !== "undefined" ? window : this, function (R) {
"use strict";
var E = { R: R };

// ================= 小工具 =================
function r1(x) { return Math.round(x * 10) / 10; }
function clamp(x, a, b) { return Math.max(a, Math.min(b, x)); }
function has(arr, x) { return arr.indexOf(x) >= 0; }
function isNum(x) { return typeof x === "number" && isFinite(x); }
function isStr(x) { return typeof x === "string" && x.length > 0; }
function pad(n) { return (n < 10 ? "0" : "") + n; }
function fmtMoney(m) { return (Math.round(m * 10) % 10 === 0 ? String(Math.round(m)) : r1(m).toFixed(1)); }
function clone(o) { return JSON.parse(JSON.stringify(o)); }

// 可复现随机数：mulberry32，状态存在 st.rng 里
function rand(st) {
  var a = (st.rng = (st.rng + 0x6D2B79F5) >>> 0);
  var t = a;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
function rint(st, a, b) { return a + Math.floor(rand(st) * (b - a + 1)); }
function pick(st, arr) { return arr[Math.floor(rand(st) * arr.length)]; }
function wpick(st, w) { // {key: weight}
  var tot = 0, k; for (k in w) tot += w[k];
  var x = rand(st) * tot; for (k in w) { x -= w[k]; if (x < 0) return k; }
  return k;
}
E.rand = rand;

// ================= 时间 =================
function dayStart(st) { return (st.day - 1) * 1440; }
function dayMin(st) { return st.t - dayStart(st); }
function hm(m) { return pad(Math.floor(m / 60) % 24) + ":" + pad(m % 60); }
function clockText(st) { return "第 " + st.day + " 天 " + hm(Math.floor(dayMin(st))); }
function bandOf(m) { for (var i = 0; i < R.BANDS.length; i++) if (m >= R.BANDS[i][1] && m < R.BANDS[i][2]) return R.BANDS[i][0]; return "late"; }
function inWin(m, w) { return m >= w[0] && m < w[1]; }
function canteenOpen(m) { return R.CANTEEN.open.some(function (w) { return inWin(m, w); }); }
function shopOpen(m) { return inWin(m, R.SHOP.open); }
function isDorm(p) { return has(R.DORM, p); }
function sleepAllowed(st) { return dayMin(st) >= R.SLEEP_ALLOWED || st.mustSleep; }
E.hm = hm; E.clockText = clockText; E.dayMin = dayMin;

// ================= 新局 =================
E.newGame = function (seed) {
  seed = (seed === undefined ? Math.floor(Math.random() * 1e9) : seed) >>> 0;
  var st = {
    v: 8, seed: seed, rng: seed, day: 1, t: R.START_CLOCK, place: "217",
    money: R.START.money, h: R.START.h, f: R.START.f, love: R.START.love,
    stacks: clone(R.START_STACKS), items: {}, newToday: 0, nextUid: 1,
    people: {}, her: { mood: "一般" },
    debts: [], nextDebt: 1,
    facts: [], threads: [], sched: [], dueEvents: [], notes: [],
    ledger: [], stackLog: [],
    cal: {}, nodesDone: {},
    scene: null, sceneNo: 0, pending: null, mustSleep: false,
    day0: null, receipts: [], ending: null,
    cnt: { scenes: 0, interludes: 0, fallbackScenes: 0, fallbackInterludes: 0, eats: {} }
  };
  R.ITEMS.forEach(function (d) {
    st.items[d.uid] = { uid: d.uid, name: d.name, icon: d.icon, tags: d.tags.slice(), value: d.value.slice(), cond: "好", loc: d.loc, gone: null, owner: d.loc === "me" ? "me" : d.loc, hist: [] };
  });
  Object.keys(R.PEOPLE).forEach(function (n) { st.people[n] = { aff: R.PEOPLE[n].aff, mood: "一般", favor: 0, at: R.PEOPLE[n].dorm + "", mem: [] }; });
  st.cal.chaqin = rint(st, R.NODES.chaqin.days[0], R.NODES.chaqin.days[1]);
  st.cal.herBday = rint(st, R.NODES.herBday.days[0], R.NODES.herBday.days[1]);
  newDayLog(st);
  addFact(st, "泡面醒来，生活费还剩 " + fmtMoney(R.START.money) + " 块，要撑到第 " + (R.DAYS + 1) + " 天早上到账");
  return st;
};

function newDayLog(st) {
  st.day0 = { day: st.day, moneyStart: st.money, hStart: r1(st.h), spent: 0, earned: 0, eats: [], scenes: 0, interludes: 0, overnight: 0, notes: [] };
}

// ================= 记账原语（只有这里能改状态） =================
function addMoney(st, amt, why) {
  amt = r1(amt); if (!amt) return;
  var nm = r1(st.money + amt);
  if (nm < -0.001) throw new Error("引擎拒绝：钱会变负数 " + why);
  st.money = nm; st.ledger.push({ d: st.day, t: st.t, amt: amt, why: why });
  if (amt < 0) st.day0.spent = r1(st.day0.spent - amt); else st.day0.earned = r1(st.day0.earned + amt);
}
function addStack(st, k, d, why) {
  if (!R.STACKS[k]) throw new Error("没有这种存货 " + k);
  var nv = st.stacks[k] + d;
  if (nv < 0) throw new Error("引擎拒绝：存货会变负数 " + k);
  st.stacks[k] = nv; st.stackLog.push({ k: k, d: d, why: why });
}
function setStat(st, k, d) { st[k] = clamp(r1(st[k] + d), 0, 100); }
function addHunger(st, d) { st.h = clamp(r1(st.h + d), 0, 100); }
function moveItem(st, uid, loc, why, gone) {
  var it = st.items[uid];
  if (!it) throw new Error("没有这件东西 " + uid);
  if (it.loc === "gone") throw new Error("引擎拒绝：东西已经没了 " + uid);
  it.hist.push({ d: st.day, hm: hm(Math.floor(dayMin(st))), from: it.loc, to: loc, why: why });
  it.loc = loc; if (loc === "gone") it.gone = gone || why;
}
function addFact(st, s) {
  if (!isStr(s)) return;
  st.facts.push({ d: st.day, hm: hm(Math.floor(dayMin(st))), s: s.slice(0, 80) });
}
function memPerson(st, name, s) {
  var p = st.people[name]; if (!p || !isStr(s)) return;
  p.mem.push("D" + st.day + " " + hm(Math.floor(dayMin(st))) + " " + s.slice(0, 60));
  if (p.mem.length > 6) p.mem.shift();
}
function bro(st) {
  var s = 0; R.DORM217.forEach(function (n) { s += st.people[n].aff; });
  return Math.round(s / R.DORM217.length);
}
E.bro = bro;
function owes(st) { // 泡面欠别人的总数（按人轧差后）
  return r1(Object.keys(R.PEOPLE).reduce(function (a, n) { var x = netWith(st, n); return a + (x > 0 ? x : 0); }, 0));
}
// 按人轧差后的欠账表：给 AI 和界面看的都是这个
function netDebts(st) {
  return Object.keys(R.PEOPLE).map(function (n) {
    var x = netWith(st, n); if (!x) return null;
    var dir = x > 0 ? "in" : "out";
    var due = st.debts.filter(function (d) { return d.who === n && d.dir === dir && d.left > 0; }).reduce(function (a, d) { return Math.min(a, d.due); }, 999);
    return { who: n, dir: x > 0 ? "泡面欠他" : "他欠泡面", left: Math.abs(x), due_day: due };
  }).filter(Boolean);
}
E.netDebts = netDebts;
function netWith(st, who) { // >0 泡面欠他；<0 他欠泡面
  var s = 0; st.debts.forEach(function (d) { if (d.who === who && d.left > 0) s += d.dir === "in" ? d.left : -d.left; });
  return r1(s);
}
E.netWith = netWith; E.owes = owes;

// 时间推进：按顺序触发排程事件，饱腹按清醒/睡觉掉
function advance(st, mins, asleep) {
  mins = Math.max(0, Math.round(mins));
  var target = st.t + mins;
  st.sched.sort(function (a, b) { return a.at - b.at; });
  while (st.sched.length && st.sched[0].at <= target) {
    var ev = st.sched.shift();
    decay(st, ev.at - st.t, asleep); st.t = ev.at;
    fireEvent(st, ev, asleep);
  }
  decay(st, target - st.t, asleep); st.t = target;
  if (st.h <= 0 && !st.ending) endGame(st, "faint");
  if (!asleep && dayMin(st) >= R.FORCE_SLEEP) st.mustSleep = true;
}
function decay(st, mins, asleep) {
  if (mins <= 0) return;
  var before = st.h;
  addHunger(st, -(asleep ? R.HUNGER.asleep : R.HUNGER.awake) * mins / 60);
  // 睡着不会饿晕：最多饿到 1，醒来第一件事得吃东西
  if (asleep && st.h < 1) { st.h = Math.min(before, 1); st.starvedInSleep = true; }
}
function fireEvent(st, ev, asleep) {
  if (ev.kind === "takeout") {
    var uid = newUid(st, "to");
    st.items[uid] = { uid: uid, name: "外卖·" + ev.data.name, icon: "🥡", tags: ["食物", "易坏"], value: [ev.data.price, ev.data.price], cond: "好", loc: "me", gone: null, owner: "me", hist: [{ d: st.day, hm: hm(Math.floor(dayMin(st))), from: "外卖", to: "me", why: "外卖送到" }], food: { h: ev.data.h, f: ev.data.f } };
    note(st, (asleep ? "睡着时" : "") + "外卖到了：" + ev.data.name + "，放在物品里，随时能吃");
    addFact(st, "外卖" + ev.data.name + "送到了，在泡面手里");
  } else if (ev.kind === "ai") {
    st.dueEvents.push(ev.data.desc);
    note(st, "到点了：" + ev.data.desc);
  }
}
function note(st, s) { st.notes.push({ d: st.day, hm: hm(Math.floor(dayMin(st))), s: s }); st.day0.notes.push(s); }
function newUid(st, pre) { var u; do { u = pre + (st.nextUid++); } while (st.items[u]); return u; }

// ================= 人物位置 =================
function schedWeights(n, m) { // 某人此刻的日程权重 {地点: 权重}
  var band = bandOf(m), P = R.PEOPLE[n], w = Object.assign({}, R.BASE_SCHEDULE[P.dorm][band]);
  var ex = (P.extra || {})[band] || {};
  for (var k in ex) w[k] = (w[k] || 0) + ex[k];
  if (m >= R.LATE_DORM) for (var q in w) if (!isDorm(q)) delete w[q];
  return w;
}
function rollPeople(st) {
  var m = dayMin(st);
  Object.keys(R.PEOPLE).forEach(function (n) {
    var s = st.people[n], w = schedWeights(n, m);
    // 被叫来的人（summon）在约定时间内留在原地；深夜不在宿舍楼的作废
    if (s.pin && s.pin.until > st.t && !(m >= R.LATE_DORM && !isDorm(s.pin.place))) { s.at = s.pin.place; return; }
    delete s.pin;
    s.at = wpick(st, w);
  });
}
// 「叫人过来」是否合理：返回 null = 合理；否则返回给 AI 看的具体原因
var CALL_RE = /(微信|消息|电话|语音|群里|叫|喊|约|招呼|拉)/;
function judgeSummon(st, n, why, present) {
  if (!R.PEOPLE[n]) return R.REMOTE[n] ? "「" + n + "」是远程角色，只能发消息，不能叫到现场" : (isStr(n) && R.GENERIC_SPEAKER.test(n) && !/^(泡面|我|系统|群)/.test(n)) ? null : "「" + n + "」不是室友，不能叫来";
  if (present && has(present, n)) return null;
  var m = dayMin(st), place = st.place, at = st.people[n].at, band = bandOf(m);
  if (m >= R.LATE_DORM && !isDorm(place)) return "太晚了，泡面不在宿舍楼，叫不来「" + n + "」";
  if (isDorm(place) && isDorm(at)) return null; // 同一栋楼：217、218、楼道、阳台随时串门
  if (at === "教室" && (band === "am" || band === "pm") && !(isStr(why) && /下课|没课|逃课|翘课/.test(why))) return "「" + n + "」此刻在教室上课（" + R.BAND_LABEL[band] + "），叫不来，除非理由写明下课了";
  if ((schedWeights(n, m)[place] || 0) > 0) return null; // 按日程他这个点本来就可能来这里
  if (isStr(why) && CALL_RE.test(why)) return null;      // 微信或电话叫来的
  return "「" + n + "」此刻在" + at + "，按日程" + R.BAND_LABEL[band] + "不会来" + place + "，理由「" + (why || "") + "」也不像是被叫来的。要么删掉他的出场，要么理由写明是微信或电话叫他过来的，文字里写出叫他的那条消息";
}
E.judgeSummon = judgeSummon;
function doSummon(st, n, why, pinMin) {
  var s = st.people[n]; if (!s) return;
  s.at = st.place; s.pin = { place: st.place, until: st.t + (pinMin || 180) };
  if (st.scene && !has(st.scene.present, n)) st.scene.present.push(n);
  addFact(st, n + "来了" + st.place + (isStr(why) ? "（" + why.slice(0, 20) + "）" : ""));
}
function presentAt(st, place) {
  return Object.keys(R.PEOPLE).filter(function (n) { return st.people[n].at === place; });
}
function scenePresent(st) { return st.scene ? st.scene.present.slice() : presentAt(st, st.place); }
E.presentNow = scenePresent;

// ================= 场景：开始 =================
// 返回 true 表示需要 AI 写场景（st.pending 已就绪）
E.needsScene = function (st) { return !st.ending && !st.scene && !st.mustSleep; };
E.beginScene = function (st) {
  if (!E.needsScene(st)) return false;
  var m = dayMin(st);
  if (m >= R.LATE_DORM && !isDorm(st.place)) { // 深夜只能回宿舍
    advance(st, R.WALK, false); st.place = "217"; note(st, "太晚了，泡面回了 217");
    if (st.ending || st.mustSleep) return false;
    m = dayMin(st);
  }
  rollPeople(st);
  // 到期的债：债主当天会找上门（每人每天最多一次，60%），这样 AI 写「债主来要钱」时他真的在场
  st.dunned = st.dunned || {};
  netDebts(st).forEach(function (d) {
    if (d.dir !== "泡面欠他" || d.due_day > st.day || st.dunned[d.who] === st.day) return;
    if (st.people[d.who].at === st.place) { st.dunned[d.who] = st.day; return; }
    if (m >= R.LATE_DORM && !isDorm(st.place)) return;
    if (rand(st) < 0.6) { st.people[d.who].at = st.place; st.dunned[d.who] = st.day; }
  });
  var nodes = [];
  if (st.day === st.cal.chaqin && m >= R.NODES.chaqin.from && !st.nodesDone.chaqin && isDorm(st.place)) {
    st.nodesDone.chaqin = true; nodes.push(doChaqin(st));
  }
  if (st.day === st.cal.herBday && m >= R.NODES.herBday.from && !st.nodesDone.herBday) {
    st.nodesDone.herBday = true; nodes.push(R.NODES.herBday.text);
  }
  if (st.day === R.DAYS && m >= 20 * 60 && !st.nodesDone.last) { st.nodesDone.last = true; nodes.push(R.NODES.last.text); }
  var seed = rand(st) < R.EVENT_P ? pick(st, R.EVENT_SEEDS) : null;
  st.pending = { kind: "scene", present: presentAt(st, st.place), seed: seed, nodes: nodes, due: st.dueEvents.slice(), sceneNo: st.sceneNo + 1, at: st.t };
  return true;
};
// 查寝：引擎自己掷骰决定没收，AI 只负责写
function doChaqin(st) {
  var lost = [];
  Object.keys(st.items).forEach(function (u) {
    var it = st.items[u];
    if (it.loc === "me" && has(it.tags, "违禁") && rand(st) < R.NODES.chaqin.risk) { moveItem(st, u, "gone", "查寝没收", "没收"); lost.push(it.name); }
  });
  var s = R.NODES.chaqin.text + (lost.length ? " 结果（引擎已记账，照写即可）：" + lost.join("、") + " 被宿管阿姨没收了。" : " 结果（引擎已记账）：这次没被查出东西。");
  addFact(st, lost.length ? "查寝，" + lost.join("、") + "被没收" : "查寝，泡面没被查出东西");
  return s;
}

// ================= 给 AI 的上下文 =================
var OPS_DOC = [
  "[\"money\",正负金额,\"原因\"] 单次绝对值≤150，不能让钱变负",
  "[\"stat\",\"f|love\",正负] f 面子 love 她，单次≤15（兄弟值由 217 好感算出，不能直接改）",
  "[\"rel\",\"人名\",正负] 单人好感，单次≤12",
  "[\"hunger\",正负] 吃东西以外的饱腹变化，单次≤30",
  "[\"eat\",\"存货键或食物uid\",数量] 吃泡面手里的存货或带食物标签的东西",
  "[\"buy\",\"n|egg|bread|sausage\",数量,总价] 买进存货",
  "[\"give\",\"物品uid\",\"在场的人\",\"借|送|藏\"] 物品交到在场的人手里（送=归他，借和藏=还是泡面的）；存货写 [\"give\",\"n\",\"人\",数量]",
  "[\"take\",\"物品uid或存货键\",\"在场的人或world\",数量?] 从在场的人那拿回/拿到，或捡到世界里的东西",
  "[\"sell\",\"物品uid\",成交价,\"在场的人或二手群\"] 价格必须在该物品价值区间内",
  "[\"lose\",\"物品uid\",\"原因\"] 东西没了",
  "[\"break\",\"物品uid\"] [\"fix\",\"物品uid\"]",
  "[\"new\",{\"name\":\"名字\",\"tags\":[标签],\"value\":0到80,\"h\":食物才填}] 新物品到泡面手里，每天≤3件",
  "[\"debt\",\"人名\",金额,几天后到期] 正数=泡面向他借（钱自动到账），负数=泡面借给他（钱自动扣）",
  "[\"repay\",\"人名\",金额] 结清已有欠款，方向由账本决定",
  "[\"favor\",\"人名\",正负] 人情，单次≤3",
  "[\"mood\",\"人名或她\",\"开心|一般|烦|差\"]",
  "[\"move\",\"地点\"] 只能在场景选项里，换到别的地点",
  "[\"schedule\",几分钟后,\"到时要发生的事\"]",
  "[\"thread\",\"open|close\",\"线索id\",\"描述\"]",
  "[\"summon\",\"人名\",\"他为什么来\"] 不在场的室友来到现场。旁白要写他进门、走过来，必须先有这条。同楼（217/218/楼道/阳台）随时可来；在外面的人要么按日程这个点本来会来，要么理由写明是微信或电话叫来的；在教室上课的叫不来。场景开头就有人进来，写在场景顶层 ops 里；某个选项里才来，写在那个结果的 ops 里。每次最多 2 人"
];
E.OPS_DOC = OPS_DOC;
// 发给 worker 的精简上下文：OPS_DOC 和 CAP 已写进系统提示词，不再随请求发送
E.aiPayload = function (st, kind) {
  var c = E.contextForAI(st, kind); delete c.ops; delete c.caps; return c;
};
function itemBrief(st, it) {
  var o = { uid: it.uid, name: it.name, tags: it.tags, cond: it.cond, value: it.value };
  if (it.food) o.h = it.food.h;
  return o;
}
function priceList(st) {
  var p = {};
  Object.keys(R.STACKS).forEach(function (k) { p[R.STACKS[k].name] = R.STACKS[k].price; });
  R.CANTEEN.tiers.forEach(function (t) { p["食堂" + t.name] = t.price; });
  R.TAKEOUT.menu.forEach(function (t) { p["外卖" + t.name] = t.price; });
  p["外卖深夜加价"] = R.TAKEOUT.lateFee;
  p["生活费"] = R.START.money;
  return p;
}
E.contextForAI = function (st, kind) {
  var pend = st.pending;
  if (kind === "ending") {
    return { kind: "ending", ending: st.ending, day: st.day, money: st.money, stats: statBlock(st), facts: st.facts.slice(-40).map(factStr), threads: openThreads(st) };
  }
  if (!pend || pend.kind !== kind) throw new Error("没有待处理的 " + kind + " 请求");
  var present = pend.present;
  var ctx = {
    kind: kind,
    clock: clockText(st), band: R.BAND_LABEL[bandOf(dayMin(st))], day: st.day, days_left: R.DAYS + 1 - st.day,
    days_text: daysText(st),
    place: st.place, place_note: R.PLACE_NOTE[st.place],
    present: present.map(function (n) {
      var P = R.PEOPLE[n], s = st.people[n];
      return { name: n, dorm: P.dorm, traits: P.traits, d: P.d, voice: P.voice, never: P.never, aff: s.aff, mood: s.mood, favor: s.favor, debt: netWith(st, n), mem: s.mem.slice(-3),
        holds: Object.keys(st.items).filter(function (u) { return st.items[u].loc === n; }) };
    }),
    absent: Object.keys(R.PEOPLE).filter(function (n) { return !has(present, n); }).map(function (n) { return n + "@" + st.people[n].at; }),
    can_summon: Object.keys(R.PEOPLE).filter(function (n) { return !has(present, n) && !judgeSummon(st, n, "", present); }),
    remote: Object.keys(R.REMOTE),
    her: { mood: st.her.mood, love: st.love },
    player: { money: st.money, money_rule: "文字里不要写余额数字，要提余额只写 {余额}，引擎会替换成真实数", h: Math.round(st.h), hungry: st.h < R.HUNGER.hungry, f: st.f, love: st.love, bro: bro(st) },
    hand: Object.keys(st.items).filter(function (u) { return st.items[u].loc === "me"; }).map(function (u) { return itemBrief(st, st.items[u]); }),
    lent: Object.keys(st.items).filter(function (u) { var it = st.items[u]; return it.loc !== "me" && it.loc !== "gone" && it.loc !== "world" && it.owner === "me"; })
      .map(function (u) { var it = st.items[u]; return { uid: u, name: it.name, at: it.loc, where: st.people[it.loc] ? st.people[it.loc].at : "?" }; }),
    world: Object.keys(st.items).filter(function (u) { return st.items[u].loc === "world"; }).map(function (u) { return itemBrief(st, st.items[u]); }),
    stacks: st.stacks, new_left: Math.max(0, R.CAP.newPerDay - st.newToday),
    prices: priceList(st),
    canteen_open: canteenOpen(dayMin(st)), shop_open: shopOpen(dayMin(st)),
    debts: netDebts(st),
    debts_due: netDebts(st).filter(function (d) { return d.due_day <= st.day; }),
    facts: st.facts.slice(-40).map(factStr),
    threads: openThreads(st),
    seed: pend.seed || null, nodes: pend.nodes || [], due_events: pend.due || [],
    late: dayMin(st) >= R.LATE_DORM - 60,
    places: R.PLACES.filter(function (p) { return p !== st.place && (dayMin(st) < R.LATE_DORM - 60 || isDorm(p)); }),
    ops: OPS_DOC,
    caps: R.CAP
  };
  if (kind === "scene") {
    ctx.rules = "2到4个选项，至少一个不花钱；每个结果给 minutes(10到240) 和一句 fact；who 只能从 present 里挑；不在场的人只能在聊天或消息里出现，要让他走进现场必须写 summon op（can_summon 里的人随时能叫来，其他人要写明是微信叫来的）；文字里写到的每个钱数必须等于本结果 ops 里的金额或 prices 里的价格；说给了、卖了、借了、吃了、花了、垫钱、回头给必须有对应 op；提剩几天只照抄 days_left。";
  } else {
    ctx.act = pend.act; ctx.tendency = pend.tend; ctx.act_text = actText(st, pend.act, pend.tend);
    ctx.rules = "插曲：写这次动作的经过，返回 blocks、ops、fact。tendency 是引擎掷骰的结果，ops 要和它一致（答应就给出对应 op，拒绝就别给），不一致要写 why。插曲不能换地点。act_text 是这次动作的中文说明和必须写的 op，照办。";
  }
  return ctx;
};
function daysText(st) {
  var n = R.DAYS + 1 - st.day;
  return "今天第 " + st.day + " 天，距离第 " + (R.DAYS + 1) + " 天早上生活费到账还有 " + n + " 天。文字里要提剩几天只能写「还有 " + n + " 天」，不要自己算";
}
// 插曲动作的中文说明 + 答应时必须写的 op，免得 AI 把方向弄反
function actText(st, act, tend) {
  var w = act.who, it = act.uid ? st.items[act.uid] : null, nm = it ? it.name + "（uid " + it.uid + "）" : "", yes = tend === "答应", d = "", op = "";
  switch (act.type) {
    case "borrow": d = "泡面开口向" + w + "借 " + act.amount + " 块（" + w + "出钱给泡面）"; op = '["debt","' + w + '",' + act.amount + ',3]'; break;
    case "lend_money": d = "泡面借 " + act.amount + " 块给" + w + "（泡面出钱，" + w + "欠泡面）"; op = '["debt","' + w + '",-' + act.amount + ',3]'; break;
    case "ask_back": d = "泡面当面找" + w + "要回" + nm; op = '["take","' + act.uid + '","' + w + '"]'; break;
    case "ask_back_msg": d = "泡面发微信催" + w + "还" + nm + "（" + w + "不在场，答应就是他托人送回或者自己送回来）"; op = '["take","' + act.uid + '","' + w + '"]'; break;
    case "dun": d = "泡面催" + w + "还他欠泡面的 " + fmtMoney(-netWith(st, w)) + " 块"; op = '["repay","' + w + '",金额]'; break;
    case "mooch": d = "泡面求" + w + "分他一口饭"; op = '["hunger",10到25]'; break;
    case "treat": d = "泡面请" + w + "吃饭（两人份最多 36 块）"; op = '["money",-36,"请客"] 加 ["hunger",正数]'; break;
    case "sell_to": d = "泡面想把" + nm + "当面卖给" + w; op = '["sell","' + act.uid + '",价格,"' + w + '"]'; break;
    case "sell_online": d = "泡面把" + nm + "挂到二手群卖"; op = '["sell","' + act.uid + '",价格,"二手群"]'; break;
    case "lend": d = "泡面想把" + nm + "借给" + w; op = '["give","' + act.uid + '","' + w + '","借"]'; break;
    case "hide": d = "泡面想把" + nm + "藏到" + w + "那"; op = '["give","' + act.uid + '","' + w + '","藏"]'; break;
    case "give": d = "泡面把" + nm + "送给" + w; op = '["give","' + act.uid + '","' + w + '","送"]'; break;
    case "repair": d = "泡面找" + w + "修" + nm; op = '["fix","' + act.uid + '"]'; break;
    case "chat": d = "泡面和" + w + "当面聊几句"; break;
    case "wechat": d = "泡面给" + w + "发微信（用 chat 块写聊天记录）"; break;
    case "show": d = "泡面把" + nm + "拿给" + w + "看"; break;
    case "use": d = "泡面用一下" + nm; break;
    case "return": d = "泡面把" + nm + "还给原主"; op = '["lose","' + act.uid + '","归还"]'; break;
    case "keep": d = "泡面把" + nm + "偷偷留下"; break;
    default: d = act.type;
  }
  var gated = !!grantOf(act);
  return d + "。引擎掷骰结果：" + tend + "。" + (gated ? (yes ? "ops 里必须有 " + op + "，文字写对方答应并办成。" : "ops 里不能有 " + op + "，文字写对方怎么推掉的。") : (op ? "ops 写 " + op + "。" : ""));
}
function factStr(f) { return "D" + f.d + " " + f.hm + " " + f.s; }
function openThreads(st) { return st.threads.filter(function (t) { return t.open; }).map(function (t) { return t.id + "：" + t.s; }); }
function statBlock(st) { return { money: st.money, h: Math.round(st.h), f: st.f, love: st.love, bro: bro(st), owe: owes(st) }; }

// ================= 校验器 =================
var NUM_RE = /(¥|￥)\s*([0-9]+(?:\.[0-9]+)?|[零一二两三四五六七八九十百千]+)|([0-9]+(?:\.[0-9]+)?|[零一二两三四五六七八九十百千]+(?:点[零一二三四五六七八九])?)\s*(块钱|块|元|毛)(?!(蛋糕|面包|肉|石|砖|表|地|布|板|糖|屏|骨|饼|玻璃|巧克力|奶酪|西瓜|腹肌|胸|田))/g;
var CN = { 零: 0, 一: 1, 二: 2, 两: 2, 三: 3, 四: 4, 五: 5, 六: 6, 七: 7, 八: 8, 九: 9 };
function cnNum(s) {
  if (/^[0-9.]+$/.test(s)) return parseFloat(s);
  var dec = 0, i = s.indexOf("点");
  if (i >= 0) { dec = (CN[s[i + 1]] || 0) / 10; s = s.slice(0, i); }
  var total = 0, cur = 0, units = { 十: 10, 百: 100, 千: 1000 };
  for (var k = 0; k < s.length; k++) {
    var c = s[k];
    if (c in CN) cur = CN[c];
    else if (c in units) { total += (cur || 1) * units[c]; cur = 0; }
  }
  return total + cur + dec;
}
function moneyNums(text) {
  var out = [], m; NUM_RE.lastIndex = 0;
  while ((m = NUM_RE.exec(text))) {
    var raw = m[2] || m[3], unit = m[4] || "块";
    if (!raw) continue;
    var nxt = text.charAt(m.index + m[0].length), prev = text.charAt(m.index - 1);
    if (raw === "一" && /[儿去走玩吃坐上回来住]/.test(nxt)) continue; // 「一块儿」「一块去」是一起
    if (!m[2] && /[几多来]/.test(prev)) continue;                      // 「几百块」「十多块」这种约数不算
    if (!m[2] && /[张个枚]/.test(prev)) continue;                       // 「十张十块的」「三个一块的」：面额，不是金额
    var dmTail = !!decTail(text.slice(m.index + m[0].length, m.index + m[0].length + 3));
    if (!m[2] && unit === "块" && !/^[0-9]/.test(raw) && !dmTail && !moneyCtx(text, m.index, m[0].length)) continue; // 中文数字+块：要有金额语境才算钱
    var v = cnNum(raw); if (unit === "毛") v = v / 10;
    // 「四块五」「一块5」= 4.5、1.5：块后面紧跟一位数字就是角
    if ((unit === "块" || unit === "块钱") && !m[2]) {
      var tail = text.slice(m.index + m[0].length, m.index + m[0].length + 3);
      var dm = decTail(tail);
      if (unit === "块" && dm) { v = v + (CN[dm[1]] !== undefined ? CN[dm[1]] : parseInt(dm[1], 10)) / 10; m[0] += dm[1]; NUM_RE.lastIndex += 1; }
    }
    out.push({ v: r1(v), raw: m[0] });
  }
  return out;
}
E.moneyNums = moneyNums;
// 「四块五」「一块五一包」：块后面那一位是角；「18 块一份」的「一」是量词，不是角
function decTail(tail) {
  var dm = /^([一二两三四五六七八九1-9])(?=$|[，。！？、；：,.!?\s」）)]|毛|角|一[包个份瓶根袋盒杯碗张]|[^零一二两三四五六七八九十百千万0-9块元])/.exec(tail);
  if (dm && dm[1] === "一" && /[包个份瓶根袋盒杯碗张件次天斤块]/.test(tail.charAt(1))) return null;
  return dm;
}
// 「一块」「两块」是不是钱：后面紧跟名词（一块地、一块蛋糕）就是量词；
// 句末或后面是虚词时，要看同一句里有没有金额语境（钱、花、付、给、卖、买、欠、借……）
var MONEY_NEXT = /[钱的多左上下呢吧啊了买卖给付花换拿到够整零半都也就还又]/;
var MONEY_WORDS = /(钱|元|花|付|给|卖|买|欠|借|还钱|还他|还你|还给|还了|转账|转了|转给|收到|收了|收他|收你|收款|价|赚|亏|掏|值|贵|便宜|省|扣|押|订金|定金|余额|兜里|口袋|钱包|红包|工资|小时|一天|一份|一包|一个|成交|砍|凑|请客|补贴|退|罚|赔|找零|一共|总共|只要|才要|多少|AA|垫)/;
function moneyCtx(text, idx, len) {
  var nxt = text.charAt(idx + len);
  if (nxt && /[\u4e00-\u9fa5]/.test(nxt) && !MONEY_NEXT.test(nxt)) return false;
  var a = idx, b = idx + len;
  while (a > 0 && !/[。！？；\n]/.test(text.charAt(a - 1))) a--;
  while (b < text.length && !/[。！？；\n]/.test(text.charAt(b))) b++;
  var sent = text.slice(a, idx) + text.slice(idx + len, b);
  return MONEY_WORDS.test(sent);
}
var BALANCE_RE = /(兜里|口袋里|余额|钱包里|账上|卡里|身上)[^。！？，,\n{}]{0,6}?(只有|只剩|还剩|剩下|剩|就|还有|有|是)\s*(?:(¥|￥)\s*([0-9]+(?:\.[0-9]+)?)|([0-9]+(?:\.[0-9]+)?|[零一二两三四五六七八九十百千]+)\s*(块|元))/;
var BALANCE_RE2 = /(只剩|还剩|就剩|只有)\s*(¥|￥)?\s*([0-9]+(?:\.[0-9]+)?|[零一二两三四五六七八九十百千]+)\s*(块|元)/;

// 文字里提到动作，必须有对应 op
var TEXT_RULES = [
  { re: /(给了|送给|递给|塞给|交给|送了|借给|借出|转给)/, need: ["give", "take", "new", "sell", "money", "debt", "repay", "eat", "buy", "lose"], msg: "文字说给了或借了东西，但 ops 里没有对应的 give/take/debt", otherSubj: true },
  { re: /(卖了|卖掉|卖出|成交|出手了)/, need: ["sell", "money+"], msg: "文字说卖出了，但 ops 里没有 sell 或进账", pastOk: true, otherSubj: true, soldOk: true },
  { re: /(吃了|吃掉|吃完|吃光|扒完|嗦完|啃完|下肚|喝完)/, need: ["eat", "hunger+"], msg: "文字说吃了东西，但 ops 里没有 eat 或饱腹变化", otherSubj: true },
  { re: /(付了|花了|掏了|扫码付|转账|买了|结了账|结账)/, need: ["money-", "buy", "repay", "debt-", "debt+", "money+", "sell"], msg: "文字说付了钱，但 ops 里钱没动", skipIfOther: true, otherSubj: true },
  { re: /(没收|弄丢|丢了|被偷|摔坏|弄坏|摔碎)/, need: ["lose", "break"], msg: "文字说东西丢了或坏了，但 ops 里没有 lose/break", otherSubj: true, pastOk: true },
  { re: /(到账|进账|收到[^。]{0,6}(块|元))/, need: ["money+", "sell", "debt+", "repay"], msg: "文字说钱到账了，但 ops 里没有进账" },
  { re: /(垫付|垫了|先垫|帮[^，。！？]{0,3}垫|回头给你(?=钱|转|[0-9一二两三四五六七八九十百]|[，。！？」]|$)|回头还你钱|回头再给(?=钱|[，。！？」]|$)|回头转你|改天还|先欠着|赊账|记我账上|记你账上|记账上)/, need: ["debt+", "debt-", "repay", "money-", "money+"], msg: "文字写了口头约定（垫钱、回头给），但 ops 里没有 debt 落账" }
];
var TEXT_HINT = [
  "补上 [\"give\",uid,\"在场的人\",\"送|借|藏\"]（钱就用 debt），或者把这个词改掉",
  "补上 [\"sell\",uid,价,\"买家\"]，或者改成「想卖」「问了价」这种还没成交的说法",
  "补上 [\"eat\",存货键或uid,1] 或 [\"hunger\",正数]，是别人吃的就把人名紧挨动词写（叶哥吃了），或者改说法",
  "补上 [\"money\",负数,\"原因\"] 或 buy，是别人付的就把人名紧挨动词写（叶哥付了），或者改说法",
  "补上 [\"lose\",uid,\"原因\"] 或 [\"break\",uid]，或者改说法",
  "补上 [\"money\",正数,\"原因\"]、sell、debt 或 repay，或者改说法",
  "泡面借钱或替人垫钱要写 [\"debt\",\"人名\",正数=泡面借入|负数=泡面借出,天数]；做不到就别写成约定"
];
function opsTags(ops) {
  var t = {};
  (ops || []).forEach(function (o) {
    if (!Array.isArray(o)) return;
    t[o[0]] = true;
    if (o[0] === "money") t[o[1] > 0 ? "money+" : "money-"] = true;
    if (o[0] === "hunger" && o[1] > 0) t["hunger+"] = true;
    if (o[0] === "debt") t[o[2] > 0 ? "debt+" : "debt-"] = true;
  });
  return t;
}
function blocksText(blocks, onlyNarr, selfChat) { // selfChat：聊天只取泡面自己说的（别人说「刚吃完」不是泡面吃了）
  var parts = [];
  (blocks || []).forEach(function (b) {
    if (!b || typeof b !== "object") return;
    if (b.k === "chat") { if (!onlyNarr) (b.lines || []).forEach(function (l) { if (l && isStr(l.text) && (!selfChat || l.from === "泡面")) parts.push(l.text); }); }
    else if (onlyNarr && b.k !== "narr") return; // notify/post 本身就是消息，不算现场
    else if (isStr(b.text)) parts.push(b.text);
  });
  return parts.join("\n");
}
function checkBlocks(blocks, range, label, errs) {
  if (!Array.isArray(blocks)) { errs.push(label + "：blocks 必须是数组"); return; }
  if (blocks.length < range[0] || blocks.length > range[1]) errs.push(label + "：blocks 数量应在 " + range[0] + " 到 " + range[1] + " 之间");
  blocks.forEach(function (b, i) {
    if (!b || typeof b !== "object") { errs.push(label + "：第 " + (i + 1) + " 块格式不对"); return; }
    if (!has(["narr", "chat", "notify", "post"], b.k)) { errs.push(label + "：第 " + (i + 1) + " 块类型 " + b.k + " 不认识"); return; }
    if (b.k === "chat") {
      if (!isStr(b.with) || !Array.isArray(b.lines) || !b.lines.length) { errs.push(label + "：聊天块要有 with 和 lines"); return; }
      b.lines.forEach(function (l) {
        if (!l || !isStr(l.from) || !isStr(l.text)) { errs.push(label + "：聊天行要有 from 和 text"); return; }
        if (!R.PEOPLE[l.from] && !R.REMOTE[l.from] && !R.GENERIC_SPEAKER.test(l.from)) errs.push(label + "：聊天里出现了名单外的人物「" + l.from + "」");
        if (l.text.length > R.CAP.textLen) errs.push(label + "：一句对白太长");
      });
    } else {
      if (!isStr(b.text)) errs.push(label + "：第 " + (i + 1) + " 块没有 text");
      else if (b.text.length > R.CAP.textLen) errs.push(label + "：第 " + (i + 1) + " 块超过 " + R.CAP.textLen + " 字");
    }
  });
}
var REDLINE_RE = new RegExp(R.REDLINE.map(function (w) { return w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"); }).join("|"), "i");
var BANNED_RE = new RegExp(R.BANNED.map(function (w) { return w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"); }).join("|"));
// 文本通用检查：禁词、红线、占位符、余额、不在场的人
function checkText(text, label, ctx, errs) {
  if (BANNED_RE.test(text)) R.BANNED.forEach(function (w) { if (text.indexOf(w) >= 0) errs.push(label + "：出现禁用写法「" + (w === "\"" ? "英文双引号" : w) + "」"); });
  if (/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}\u{1F000}-\u{1F2FF}]/u.test(text)) errs.push(label + "：叙事文本里不能有 emoji");
  var m, re = new RegExp(REDLINE_RE.source, "gi");
  while ((m = re.exec(text))) errs.push(label + "：碰到红线词「" + m[0] + "」");
  var br = text.match(/\{[^}]*\}/g) || [];
  br.forEach(function (b) { if (b !== "{余额}") errs.push(label + "：不认识的占位符 " + b + "，只能用 {余额}"); });
  if (BALANCE_RE.test(text) || BALANCE_RE2.test(text)) errs.push(label + "：文字里直接写了余额数字，余额只能写 {余额}");
}
// 只是「提到」他而不是他在现场：名字后面紧跟「那」「的」（郭子那二十块、刚毅的床），
// 或者前面是在场的人在说他（叼毛说郭子……），且名字后面不是动作
var ACT_AFTER = /^(推|进|走|来|跑|冲|探|坐|站|躺|蹲|靠|说|问|笑|喊|叫|骂|递|接|拿|抢|看|瞪|拍|点|摇|抬|凑|回|叹|嘀|打|玩|掏|伸|扔|塞|把|正|刚|在|从|已|又|就|一|也|突然|忽然)/;
function onlyMention(s, n) {
  var i = s.indexOf(n);
  while (i >= 0) {
    var after = s.slice(i + n.length), before = s.slice(Math.max(0, i - 8), i);
    var ok = /^[那的]/.test(after) || (/(说|提到|提起|念叨|吐槽|骂|问起|想到|惦记|数落|夸)/.test(before) && !ACT_AFTER.test(after));
    if (!ok) return false;
    i = s.indexOf(n, i + n.length);
  }
  return true;
}
function checkAbsent(narrText, label, ctx, errs) {
  if (!narrText) return;
  narrText = narrText.replace(/「[^」]*」/g, "「」"); // 旁白里夹的对白是在场的人说的话，提到谁都行；说话人在引号外照样查
  var sentences = narrText.split(/[。！？；\n]/);
  Object.keys(R.PEOPLE).forEach(function (n) {
    if (has(ctx.allowedPeople, n)) return;
    sentences.forEach(function (s) {
      if (s.indexOf(n) < 0 || R.REMOTE_WORDS.test(s) || onlyMention(s, n)) return;
      var why = ctx.st ? judgeSummon(ctx.st, n, "", ctx.present) : "x";
      var why2 = ctx.st ? judgeSummon(ctx.st, n, "微信叫他过来", ctx.present) : "x";
      var fix = why && !why2 ? "他在" + ctx.st.people[n].at + "，不会自己过来：要写他出现，就加 [\"summon\",\"" + n + "\",\"泡面微信叫他过来……\"]，并在文字里写出叫他的那条消息；不然删掉这句或改成他发来的微信"
        : !why ? "他现在能来（" + ctx.st.people[n].at + "离这里不远）：要写他出现，就在这个结果的 ops 里加 [\"summon\",\"" + n + "\",\"他为什么来\"]（场景开头就在的写进场景顶层 ops）；只是提起他，就写成「" + n + "之前微信说过……」或放进 chat 块"
        : "他现在来不了（" + why.replace(/。.*$/, "") + "）：删掉这句，或改成他发来的微信";
      errs.push(label + "：「" + n + "」此刻不在" + ctx.place + "，旁白写到了他（出错的句子：「" + s.trim().slice(0, 40) + "」）。" + fix);
    });
  });
}
function checkNumbers(text, allowed, label, errs) {
  moneyNums(text).forEach(function (n) {
    if (!allowed.some(function (a) { return Math.abs(a - n.v) < 0.05; })) errs.push(label + "：文字里的钱数「" + n.raw + "」对不上账（不是本结果 ops 里的金额，也不是价目表里的价格）。改法：删掉这个数或改成「十几块」这种约数；真有这笔钱就在 ops 里记上");
  });
}
// 剩几天：只能照抄上下文 days_left
var DAYS_RE = /(?:(撑|熬|挺|生活费|到账)[^。！？，]{0,8}?([0-9]+|[一二两三四五六七八九十]+)\s*天)|(?:([0-9]+|[一二两三四五六七八九十]+)\s*天[^。！？，]{0,6}(生活费|到账))/g;
function checkDays(st, text, label, errs) {
  var n = R.DAYS + 1 - st.day, m; DAYS_RE.lastIndex = 0;
  while ((m = DAYS_RE.exec(text))) {
    var raw = m[2] || m[3], v = cnNum(raw);
    if (v !== n && !(v === R.DAYS && /第/.test(text.charAt(m.index + m[0].indexOf(raw) - 1)))) errs.push(label + "：文字说「" + m[0] + "」，但距离生活费到账还有 " + n + " 天。照抄上下文 days_left，不要自己算");
  }
}
function checkTextOps(text, ops, label, errs, st) {
  var tags = opsTags(ops);
  TEXT_RULES.forEach(function (rule) {
    var re = new RegExp(rule.re.source, "g"), m, hit = false;
    while ((m = re.exec(text))) {
      var before = text.slice(Math.max(0, m.index - 3), m.index);
      if (/[没不别未]/.test(before.slice(-1)) || /没有|不想|不能|没能|差点/.test(before)) continue;
      // 对白里的叮嘱、假设、请求（「别给我弄丢了」「帮我带个包子，回头给你」）不是已经发生的事
      var qs = text.lastIndexOf("「", m.index), qe = text.lastIndexOf("」", m.index);
      if (qs > qe && /(别|不要|要是|如果|万一|帮我|能不能|小心|千万|回头|改天|等会|待会|一会儿|明天|下次)/.test(text.slice(qs, m.index))) continue;
      var aft = text.slice(m.index + m[0].length);
      // 条件句、先后句：「丢了别赖我」「丢了就补」「卖了的话」「吃完饭顺路带回来」
      if (/^饭?(就|别|的话|也|再|怎么办|算谁|找谁|回去|回来|顺路|以后|之后|后)/.test(aft)) continue;
      if (m[0] === "丢了" && /^[一二两三四五六几半]?[包个根块颗把张]?[^，。！？]{0,4}(进|到|给|在)/.test(aft)) continue; // 丢了两包面进去
      if (m[0] === "下肚" && (text.charAt(m.index - 1) === "眼" || /^[里子]/.test(aft))) continue;     // 眼下肚里还是空的
      var ss = m.index; while (ss > 0 && !/[。！？；\n]/.test(text.charAt(ss - 1))) ss--;
      var head = text.slice(ss, m.index);
      // 主语是别人（这句从头到动词出现了室友名字或「谁、有人」，没出现泡面）
      var seg = head.slice(Math.max(head.lastIndexOf("："), head.lastIndexOf("「"), head.lastIndexOf("，")) + 1);
      // 打算、假设：「等中午卖了旧机就还」
      if (/(等|要是|如果|打算|准备|想|万一|能不能)/.test(head.slice(-8))) continue;
      // 早就卖掉的东西再被提起：账本里真有卖掉的东西，这句又没点名泡面手里还在的东西
      if (rule.soldOk && st && Object.keys(st.items).some(function (u) { return st.items[u].gone === "卖了"; }) &&
        !Object.keys(st.items).some(function (u) { var it = st.items[u]; return it.loc === "me" && text.slice(ss, m.index + 12).indexOf(it.name.replace(/^旧\s*/, "")) >= 0; })) continue;
      if (rule.otherSubj && (/^(谁|有人|别人|人家|他|她)/.test(seg) || (R.GENERIC_SPEAKER.test(seg) && !/^(泡面|我)/.test(seg)) || (head.indexOf("泡面") < 0 && Object.keys(R.PEOPLE).some(function (n) { return head.indexOf(n) >= 0; })))) continue;
      // 提起以前已经记过账的事：「机子昨天已经出手了」——只有账本里真有卖掉或丢掉的东西才放行
      if (rule.pastOk && st && /(已经|早就|昨天|前天|之前|上次|早上|上午|中午)/.test(head.slice(-8)) &&
        Object.keys(st.items).some(function (u) { return st.items[u].loc === "gone"; })) continue;
      if (rule.skipIfOther) { // 别人付钱不算泡面花钱
        var b4 = text.slice(Math.max(0, m.index - 4), m.index);
        if (Object.keys(R.PEOPLE).some(function (n) { return b4.indexOf(n) >= 0; }) || /她|他/.test(b4.slice(-1))) continue;
      }
      hit = m; break;
    }
    if (hit && !rule.need.some(function (k) { return tags[k]; })) {
      var a = hit.index, b = hit.index + hit[0].length;
      while (a > 0 && !/[。！？；\n]/.test(text.charAt(a - 1))) a--;
      while (b < text.length && !/[。！？；\n]/.test(text.charAt(b))) b++;
      errs.push(label + "：" + rule.msg + "（「" + hit[0] + "」出现在「" + text.slice(a, b).trim().slice(0, 40) + "」）。改法：" + TEXT_HINT[TEXT_RULES.indexOf(rule)]);
    }
  });
}
// 全局允许的钱数（价目表、已有欠账、相关物品价值）
function globalAmounts(st) {
  var a = [R.START.money, R.TAKEOUT.lateFee, R.TREAT.price];
  Object.keys(R.STACKS).forEach(function (k) { a.push(R.STACKS[k].price); });
  R.CANTEEN.tiers.forEach(function (t) { a.push(t.price); });
  R.TAKEOUT.menu.forEach(function (t) { a.push(t.price, t.price + R.TAKEOUT.lateFee); });
  R.BORROW_AMOUNTS.forEach(function (x) { a.push(x); });
  st.debts.forEach(function (d) { if (d.left > 0) { a.push(d.left, d.amt); } });
  netDebts(st).forEach(function (d) { a.push(d.left); });
  Object.keys(st.items).forEach(function (u) { var it = st.items[u]; if (it.loc !== "gone") a.push(it.value[0], it.value[1]); });
  return a;
}
function opAmounts(ops) {
  var a = [];
  (ops || []).forEach(function (o) {
    if (!Array.isArray(o)) return;
    if (o[0] === "money" && isNum(o[1])) a.push(Math.abs(o[1]));
    if (o[0] === "buy" && isNum(o[3])) { a.push(o[3]); if (isNum(o[2]) && o[2] > 0) a.push(r1(o[3] / o[2])); }
    if (o[0] === "sell" && isNum(o[2])) a.push(o[2]);
    if (o[0] === "debt" && isNum(o[2])) a.push(Math.abs(o[2]));
    if (o[0] === "repay" && isNum(o[2])) a.push(o[2]);
  });
  return a;
}
function spends(ops) {
  return (ops || []).some(function (o) { return Array.isArray(o) && ((o[0] === "money" && o[1] < 0) || o[0] === "buy" || (o[0] === "debt" && o[2] < 0) || o[0] === "repay"); });
}
function sellRange(it) {
  var k = R.COND_PRICE[it.cond] || 1;
  return [Math.floor(it.value[0] * k * 0.6), Math.ceil(it.value[1] * k)];
}
E.sellRange = sellRange;

// 模拟执行 ops，查每一条是否合法（不改真状态）
function simOps(st, ops, ctx, label, errs) {
  if (!Array.isArray(ops)) { errs.push(label + "：ops 必须是数组"); return; }
  var sim = { money: st.money, stacks: Object.assign({}, st.stacks), loc: {}, cond: {}, newToday: st.newToday, threads: {}, net: {} };
  Object.keys(st.items).forEach(function (u) { sim.loc[u] = st.items[u].loc; sim.cond[u] = st.items[u].cond; });
  st.threads.forEach(function (t) { if (t.open) sim.threads[t.id] = true; });
  Object.keys(R.PEOPLE).forEach(function (n) { sim.net[n] = netWith(st, n); });
  var physical = ctx.present.slice(); // 能当面交接的人
  var person = function (p) { return !!R.PEOPLE[p]; };
  ops.forEach(function (o, i) {
    var L = label + " 第 " + (i + 1) + " 条 op";
    if (!Array.isArray(o) || !isStr(o[0])) { errs.push(L + " 格式不对"); return; }
    var v = o[0], a = o[1], b = o[2], c = o[3];
    var isStack = function (k) { return !!R.STACKS[k]; };
    var item = function (u) { return st.items[u] && sim.loc[u] !== undefined; };
    switch (v) {
      case "money":
        if (!isNum(a) || a === 0) { errs.push(L + " money 金额不对"); break; }
        if (Math.abs(a) > R.CAP.money) errs.push(L + " money 单次超过 " + R.CAP.money);
        if (sim.money + a < -0.001) errs.push(L + " 钱不够：泡面只有 " + fmtMoney(sim.money) + "，要花 " + Math.abs(a));
        sim.money = r1(sim.money + a); break;
      case "stat":
        if (a === "bro") { errs.push(L + " 兄弟值由 217 好感算出，不能直接改，用 rel"); break; }
        if (a === "h") { errs.push(L + " 饱腹用 hunger 或 eat"); break; }
        if (!has(["f", "love"], a) || !isNum(b)) { errs.push(L + " stat 只能改 f 或 love"); break; }
        if (Math.abs(b) > R.CAP.stat) errs.push(L + " stat 单次超过 " + R.CAP.stat); break;
      case "rel":
        if (!person(a) || !isNum(b)) { errs.push(L + " rel 人名「" + a + "」不对" + (a === "她" ? "，她的好感用 [\"stat\",\"love\",正负]" : "，rel 只能对 10 个室友")); break; }
        if (Math.abs(b) > R.CAP.rel) errs.push(L + " rel 单次超过 " + R.CAP.rel); break;
      case "favor":
        if (!person(a) || !isNum(b)) { errs.push(L + " favor 人名不对"); break; }
        if (Math.abs(b) > R.CAP.favor) errs.push(L + " favor 单次超过 " + R.CAP.favor); break;
      case "mood":
        if (!(person(a) || a === "她") || !has(R.MOODS, b)) errs.push(L + " mood 写法不对"); break;
      case "hunger":
        if (!isNum(a) || a === 0) { errs.push(L + " hunger 数值不对"); break; }
        if (Math.abs(a) > R.CAP.hunger) errs.push(L + " hunger 单次超过 " + R.CAP.hunger); break;
      case "eat": {
        var q = b === undefined ? 1 : b;
        if (isStack(a)) {
          if (!isNum(q) || q < 1 || q > R.CAP.stackQty) { errs.push(L + " eat 数量不对"); break; }
          if (sim.stacks[a] < q) errs.push(L + " 泡面手里没有足够的" + R.STACKS[a].name);
          sim.stacks[a] -= q;
        } else if (item(a)) {
          if (sim.loc[a] !== "me") errs.push(L + " 「" + st.items[a].name + "」不在泡面手里，不能吃");
          else if (!has(st.items[a].tags, "食物")) errs.push(L + " 「" + st.items[a].name + "」不是食物");
          sim.loc[a] = "gone";
        } else errs.push(L + " eat 引用了不存在的东西「" + a + "」");
        break; }
      case "buy":
        if (!isStack(a) || !isNum(b) || b < 1 || b > R.CAP.stackQty || !isNum(c)) { errs.push(L + " buy 写法不对"); break; }
        var base = R.STACKS[a].price * b;
        if (c < base * 0.8 - 0.01 || c > base * 1.6 + 0.01) errs.push(L + " buy 总价 " + c + " 和价目表差太多（应约 " + r1(base) + "）");
        if (sim.money - c < -0.001) errs.push(L + " 钱不够买");
        sim.money = r1(sim.money - c); sim.stacks[a] += b; break;
      case "give": {
        if (!isStack(a) && !item(a)) { errs.push(L + " give 引用了不存在的东西「" + a + "」"); break; }
        if (!has(physical, b)) { errs.push(L + " give 的对象「" + b + "」不在场" + (R.PEOPLE[b] ? "" : "。路人和远程角色不能 give：东西送给路人用 [\"lose\",uid,\"送人\"]，卖给路人用 sell，给她的东西只能等见面或用 lose 记寄出")); break; }
        if (isStack(a)) {
          var gq = isNum(c) ? c : 1;
          if (gq < 1 || gq > R.CAP.stackQty) errs.push(L + " give 数量不对");
          if (sim.stacks[a] < gq) errs.push(L + " 泡面手里没有足够的" + R.STACKS[a].name);
          sim.stacks[a] -= gq;
        } else if (item(a)) {
          if (sim.loc[a] !== "me") errs.push(L + " 「" + st.items[a].name + "」不在泡面手里（在 " + sim.loc[a] + "）");
          if (c !== undefined && !has(["借", "送", "藏"], c)) errs.push(L + " give 第四项只能是 借、送、藏");
          sim.loc[a] = b;
        } else errs.push(L + " give 引用了不存在的东西");
        break; }
      case "take": {
        if (isStack(a)) {
          if (!has(physical, b)) errs.push(L + " take 的来源「" + b + "」不在场");
          var tq = isNum(c) ? c : 1; if (tq < 1 || tq > R.CAP.stackQty) errs.push(L + " take 数量不对");
          sim.stacks[a] += tq;
        } else if (item(a)) {
          if (b === "world") { if (sim.loc[a] !== "world") errs.push(L + " 「" + st.items[a].name + "」不在世界里，捡不到"); }
          else {
            if (!has(physical, b) && !(ctx.act && ctx.act.type === "ask_back_msg" && ctx.act.who === b)) errs.push(L + " take 的来源「" + b + "」不在场");
            if (sim.loc[a] !== b) errs.push(L + " 「" + st.items[a].name + "」不在「" + b + "」那（在 " + sim.loc[a] + "）");
          }
          sim.loc[a] = "me";
        } else errs.push(L + " take 引用了不存在的东西「" + a + "」");
        break; }
      case "sell": {
        if (!item(a)) { errs.push(L + " sell 引用了不存在的东西「" + a + "」"); break; }
        if (sim.loc[a] !== "me") errs.push(L + " 「" + st.items[a].name + "」不在泡面手里，卖不了");
        if (!(b > 0) || !isNum(b)) { errs.push(L + " sell 成交价不对"); break; }
        var rg = sellRange({ value: st.items[a].value, cond: sim.cond[a] });
        if (b < rg[0] || b > rg[1]) errs.push(L + " 「" + st.items[a].name + "」成交价 " + b + " 不在 " + rg[0] + " 到 " + rg[1] + " 之间");
        if (c !== "二手群" && !has(physical, c) && !(isStr(c) && !R.PEOPLE[c] && !R.REMOTE[c] && R.GENERIC_SPEAKER.test(c) && !/^(泡面|我|系统)/.test(c))) errs.push(L + " 买家「" + c + "」不在场" + (R.PEOPLE[c] ? "" : "（路人买家写「路人」「一个学长」这种无名称呼，或者写「二手群」）"));
        sim.loc[a] = "gone"; sim.money = r1(sim.money + b); break; }
      case "lose":
        if (!item(a)) { errs.push(L + " lose 引用了不存在的东西「" + a + "」"); break; }
        if (sim.loc[a] !== "me") errs.push(L + " 「" + st.items[a].name + "」不在泡面手里");
        sim.loc[a] = "gone"; break;
      case "break": case "fix":
        if (!item(a)) { errs.push(L + " " + v + " 引用了不存在的东西「" + a + "」"); break; }
        if (sim.loc[a] !== "me" && !has(physical, sim.loc[a])) errs.push(L + " 「" + st.items[a].name + "」不在眼前");
        if (v === "break" && sim.cond[a] === "坏") errs.push(L + " 「" + st.items[a].name + "」已经是坏的");
        if (v === "fix" && sim.cond[a] !== "坏") errs.push(L + " 「" + st.items[a].name + "」没坏，不用修");
        sim.cond[a] = v === "break" ? "坏" : "修过"; break;
      case "new":
        if (!a || typeof a !== "object" || !isStr(a.name) || !Array.isArray(a.tags) || !a.tags.length) { errs.push(L + " new 要有 name 和 tags"); break; }
        if (a.name.length > 12) errs.push(L + " new 名字太长");
        a.tags.forEach(function (t) { if (!has(R.TAGS, t)) errs.push(L + " new 标签「" + t + "」不在标签表里"); });
        if (!isNum(a.value) || a.value < 0 || a.value > R.CAP.newValueMax) errs.push(L + " new 价值要在 0 到 " + R.CAP.newValueMax);
        if (a.h !== undefined && (!isNum(a.h) || a.h < 0 || a.h > 50)) errs.push(L + " new 食物饱腹 h 要在 0 到 50");
        if (sim.newToday >= R.CAP.newPerDay) errs.push(L + " 今天新物品已经够多了（每天最多 " + R.CAP.newPerDay + " 件）");
        sim.newToday++; break;
      case "debt":
        if (!person(a) || !isNum(b) || b === 0 || !isNum(c)) { errs.push(L + " debt 写法不对"); break; }
        if (Math.abs(b) > R.CAP.debt) errs.push(L + " debt 单次超过 " + R.CAP.debt);
        if (c < 1 || c > 10) errs.push(L + " debt 还款期要在 1 到 10 天");
        if (b < 0 && sim.money + b < -0.001) errs.push(L + " 钱不够借给别人");
        sim.money = r1(sim.money + b); sim.net[a] = r1(sim.net[a] + b); break;
      case "repay":
        if (!person(a) || !isNum(b) || b <= 0) { errs.push(L + " repay 写法不对"); break; }
        if (sim.net[a] > 0) { // 泡面还他
          if (b > sim.net[a] + 0.01) errs.push(L + " 泡面只欠「" + a + "」" + sim.net[a] + "，还多了");
          if (sim.money - b < -0.001) errs.push(L + " 钱不够还");
          sim.money = r1(sim.money - b); sim.net[a] = r1(sim.net[a] - b);
        } else if (sim.net[a] < 0) {
          if (b > -sim.net[a] + 0.01) errs.push(L + " 「" + a + "」只欠泡面 " + (-sim.net[a]));
          sim.money = r1(sim.money + b); sim.net[a] = r1(sim.net[a] + b);
        } else errs.push(L + " 泡面和「" + a + "」之间没有欠账");
        break;
      case "move":
        if (ctx.kind !== "scene") { errs.push(L + " 插曲不能换地点"); break; }
        if (!has(R.PLACES, a) || a === st.place) { errs.push(L + " move 地点「" + a + "」不对"); break; }
        if (ctx.late && !isDorm(a)) errs.push(L + " 太晚了，只能在宿舍楼里走动"); break;
      case "schedule":
        if (!isNum(a) || a < 10 || a > 4320 || !isStr(b)) errs.push(L + " schedule 写法不对（10 分钟到 3 天，带描述）"); break;
      case "thread":
        if (a === "open") { if (!isStr(b) || !isStr(c)) errs.push(L + " thread open 要有 id 和描述"); else sim.threads[b] = true; }
        else if (a === "close") { if (!sim.threads[b]) errs.push(L + " 没有开着的线索「" + b + "」"); else sim.threads[b] = false; }
        else errs.push(L + " thread 只能 open 或 close");
        break;
      case "summon":
        if (!R.PEOPLE[a]) { if (!(isStr(a) && R.GENERIC_SPEAKER.test(a))) errs.push(L + " summon 只能叫 10 个室友（路人直接写，不用 summon）"); }
        else if (!has(physical, a)) physical.push(a);
        break;
      default: errs.push(L + " 不认识的动词「" + v + "」");
    }
  });
}
// 结果里的 summon 先判：合理的人从这条结果开始算在场
function summonPrepass(st, ops, label, ctx, errs) {
  var c2 = Object.assign({}, ctx, { present: ctx.present.slice(), allowedPeople: ctx.allowedPeople.slice() }), k = 0;
  (Array.isArray(ops) ? ops : []).forEach(function (o, i) {
    if (!Array.isArray(o) || o[0] !== "summon") return;
    var L = label + " 第 " + (i + 1) + " 条 op";
    if (!isStr(o[1])) { errs.push(L + " summon 要写人名"); return; }
    if (ops.some(function (x) { return Array.isArray(x) && x[0] === "move"; })) { errs.push(L + " 换地点的结果里不能叫人过来，到了新地点是下一个场景的事"); return; }
    if (++k > R.CAP.summon) { errs.push(L + " 一次最多叫 " + R.CAP.summon + " 个人过来"); return; }
    var why = judgeSummon(st, o[1], o[2], ctx.present);
    if (why) { errs.push(L + " 叫不来：" + why); return; }
    if (!R.PEOPLE[o[1]]) return; // 路人：不进在场名单，不能当面交接
    if (!has(c2.present, o[1])) c2.present.push(o[1]);
    if (!has(c2.allowedPeople, o[1])) c2.allowedPeople.push(o[1]);
  });
  return c2;
}
function checkOutcome(st, o, label, ctx, errs, extraAllowed) {
  if (!o || typeof o !== "object") { errs.push(label + "：结果格式不对（要有 blocks、ops、minutes、fact）"); return; }
  ctx = summonPrepass(st, o.ops, label, ctx, errs);
  // 这个结果换了地点：目的地本来就在的人可以写进旁白（引擎会让他们在那多待一会儿）
  (Array.isArray(o.ops) ? o.ops : []).forEach(function (x) {
    if (Array.isArray(x) && x[0] === "move" && has(R.PLACES, x[1])) Object.keys(R.PEOPLE).forEach(function (n) { if (st.people[n].at === x[1] && !has(ctx.allowedPeople, n)) ctx.allowedPeople.push(n); });
  });
  checkBlocks(o.blocks, ctx.kind === "scene" ? R.CAP.outBlocks : [1, 4], label, errs);
  if (!isStr(o.fact)) errs.push(label + "：缺少一句 fact");
  if (ctx.kind === "scene" && !isNum(o.minutes)) errs.push(label + "：缺少 minutes");
  simOps(st, o.ops, ctx, label, errs);
  var text = blocksText(o.blocks);
  checkText(text + "\n" + (o.fact || ""), label, ctx, errs);
  checkAbsent(blocksText(o.blocks, true), label, ctx, errs);
  var allowed = globalAmounts(st).concat(opAmounts(o.ops)).concat(extraAllowed || []);
  checkNumbers(text, allowed, label, errs);
  checkTextOps(blocksText(o.blocks, false, true), o.ops, label, errs, st);
  checkDays(st, text, label, errs);
  itemMentions(st, text, o.ops, label, errs);
}
// 文字里掏出了不在手里的东西
function itemMentions(st, text, ops, label, errs) {
  if (!/(掏出|拿出|摸出|亮出)/.test(text)) return;
  Object.keys(st.items).forEach(function (u) {
    var it = st.items[u]; if (it.loc === "me") return;
    var core = it.name.replace(/^旧\s*/, "");
    var names = [core]; var cn = core.replace(/[^\u4e00-\u9fa5]/g, ""); if (cn.length >= 3) names.push(cn.slice(-2));
    var esc = function (x) { return x.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"); };
    var re = new RegExp("(掏出|拿出|摸出|亮出)[^。，]{0,4}(" + names.map(esc).join("|") + ")");
    if (re.test(text)) {
      var got = (ops || []).some(function (o) { return Array.isArray(o) && o[0] === "take" && o[1] === u; });
      if (!got) errs.push(label + "：文字里掏出了「" + it.name + "」，可它不在泡面手里");
    }
  });
}

// 只修格式、不碰内容：{"op":[...]} 拆成数组；误写进 ops 的 ["minutes",n] / ["fact","..."] 挪回 outcome 字段。
// 金额、人物、物品、文字一律不改，照样交给 validate 逐条查。返回修了几处。
E.normalize = function (res) {
  var n = 0;
  function fixOut(o) {
    if (!o || typeof o !== "object" || !Array.isArray(o.ops)) return;
    var ops = [];
    o.ops.forEach(function (x) {
      if (x && !Array.isArray(x) && typeof x === "object" && Array.isArray(x.op)) { x = x.op; n++; }
      if (Array.isArray(x) && x[0] === "minutes" && isNum(x[1])) { if (!isNum(o.minutes)) o.minutes = x[1]; n++; return; }
      if (Array.isArray(x) && x[0] === "fact" && isStr(x[1])) { if (!isStr(o.fact)) o.fact = x[1]; n++; return; }
      if (Array.isArray(x) && x[0] === "rel" && x[1] === "她") { x = ["stat", "love", x[2]]; n++; }                       // 她的好感本来就是 stat love
      if (Array.isArray(x) && (x[0] === "rel" || x[0] === "favor") && isStr(x[1]) && !R.PEOPLE[x[1]] && !R.REMOTE[x[1]] && R.GENERIC_SPEAKER.test(x[1])) { n++; return; } // 路人没有好感账
      ops.push(x);
    });
    o.ops = ops;
  }
  if (!res || typeof res !== "object") return 0;
  if (Array.isArray(res.summon) && res.ops === undefined) { res.ops = res.summon.map(function (x) { return Array.isArray(x) ? (x[0] === "summon" ? x : ["summon"].concat(x)) : ["summon", x]; }); delete res.summon; n++; }
  if (Array.isArray(res.choices)) res.choices.forEach(function (c) {
    if (!c) return; fixOut(c.outcome); if (c.gamble) { fixOut(c.gamble.win); fixOut(c.gamble.lose); }
  });
  else fixOut(res);
  return n;
};
E.validate = function (st, res, kind) {
  var errs = [];
  var pend = st.pending;
  if (!pend || pend.kind !== kind) return ["引擎此刻没有在等 " + kind + " 的结果"];
  if (!res || typeof res !== "object" || Array.isArray(res)) return ["返回的不是 JSON 对象"];
  var ctx = { kind: kind, present: pend.present.slice(), place: st.place, late: dayMin(st) >= R.LATE_DORM - 60, act: pend.act || null, allowedPeople: pend.present.slice(), st: st };
  if (kind === "interlude" && pend.act && pend.act.who && !has(ctx.allowedPeople, pend.act.who) && R.PEOPLE[pend.act.who]) ctx.allowedPeople.push(pend.act.who);
  if (kind === "scene") {
    if (!isStr(res.title) || res.title.length > 16) errs.push("title 要有，16 字以内");
    if (res.place !== st.place) errs.push("place 应该是「" + st.place + "」，场景里换地点要用 move op");
    if (res.ops !== undefined) { // 场景顶层 ops 只放 summon：开场就有人进来
      if (!Array.isArray(res.ops)) errs.push("场景顶层 ops 必须是数组");
      else {
        res.ops.forEach(function (o, i) { if (!Array.isArray(o) || o[0] !== "summon") errs.push("场景顶层 ops 第 " + (i + 1) + " 条：这里只能放 summon，别的 op 写进选项结果"); });
        ctx = summonPrepass(st, res.ops, "场景", ctx, errs);
      }
    }
    if (!Array.isArray(res.who)) errs.push("who 必须是数组");
    else res.who.forEach(function (n) {
      if (!R.PEOPLE[n]) errs.push("who 里的「" + n + "」不是能在场的人物");
      else if (!has(ctx.present, n)) errs.push("「" + n + "」此刻不在" + st.place + "（在 " + st.people[n].at + "），不能写进 who；" + (judgeSummon(st, n, "微信叫他过来", ctx.present) ? "他现在来不了，删掉" : "要他出场就在场景顶层 ops 加 [\"summon\",\"" + n + "\",\"理由\"]"));
    });
    checkBlocks(res.blocks, R.CAP.blocks, "场景", errs);
    if (!Array.isArray(res.choices)) { errs.push("choices 必须是数组"); return errs; }
    if (res.choices.length < R.CAP.choices[0] || res.choices.length > R.CAP.choices[1]) errs.push("选项要 2 到 4 个");
    var allOps = [], anyFree = false;
    res.choices.forEach(function (c, i) {
      var L = "选项" + (i + 1);
      if (!c || !isStr(c.t)) { errs.push(L + "：缺选项文字 t"); return; }
      if (c.t.length > 20) errs.push(L + "：选项文字超过 20 字");
      var outs = [];
      if (c.outcome && !c.gamble) outs.push([c.outcome, L]);
      else if (c.gamble && !c.outcome) {
        var g = c.gamble;
        if (!isNum(g.p) || g.p < R.CAP.gambleP[0] || g.p > R.CAP.gambleP[1]) errs.push(L + "：赌一把的概率 p 要在 0.1 到 0.9");
        outs.push([g.win, L + "（赢）"], [g.lose, L + "（输）"]);
      } else { errs.push(L + "：要有 outcome 或 gamble 其中一个"); return; }
      var free = true;
      outs.forEach(function (x) { if (x[0] && Array.isArray(x[0].ops)) { allOps = allOps.concat(x[0].ops); if (spends(x[0].ops)) free = false; } });
      if (free) anyFree = true;
      outs.forEach(function (x) { checkOutcome(st, x[0], x[1], ctx, errs, opAmounts((c.outcome || {}).ops).concat(c.gamble ? opAmounts((c.gamble.win || {}).ops).concat(opAmounts((c.gamble.lose || {}).ops)) : [])); });
      checkText(c.t, L, ctx, errs);
      checkNumbers(c.t, globalAmounts(st).concat(outs.reduce(function (a, x) { return a.concat(opAmounts((x[0] || {}).ops)); }, [])), L, errs);
    });
    if (!anyFree) errs.push("至少要有一个不花钱的选项");
    var stext = blocksText(res.blocks) + "\n" + (res.title || "");
    checkText(stext, "场景", ctx, errs);
    checkAbsent(blocksText(res.blocks, true), "场景", ctx, errs);
    checkNumbers(stext, globalAmounts(st).concat(opAmounts(allOps)), "场景", errs);
    itemMentions(st, stext, [], "场景", errs);
  } else if (kind === "interlude") {
    checkOutcome(st, res, "插曲", ctx, errs, actAmounts(pend.act));
    checkTendency(st, pend, res, errs);
  } else if (kind === "ending") {
    checkBlocks(res.blocks, [1, 6], "结局", errs);
    checkText(blocksText(res.blocks), "结局", ctx, errs);
  } else errs.push("未知的 kind");
  // 去重
  return errs.filter(function (e, i) { return errs.indexOf(e) === i; });
};
function actAmounts(act) { var a = []; if (act && isNum(act.amount)) a.push(act.amount); if (act && isNum(act.price)) a.push(act.price); return a; }

// 倾向一致：答应必须给出对应 op，拒绝不能给
function grantOf(act) {
  switch (act.type) {
    case "borrow": return function (o) { return o[0] === "debt" && o[1] === act.who && o[2] > 0; };
    case "lend_money": return function (o) { return o[0] === "debt" && o[1] === act.who && o[2] < 0; };
    case "ask_back": case "ask_back_msg": return function (o) { return o[0] === "take" && o[1] === act.uid; };
    case "dun": return function (o) { return o[0] === "repay" && o[1] === act.who; };
    case "mooch": return function (o) { return (o[0] === "hunger" && o[1] > 0) || o[0] === "eat"; };
    case "sell_to": case "sell_online": return function (o) { return o[0] === "sell" && o[1] === act.uid; };
    case "lend": case "hide": return function (o) { return o[0] === "give" && o[1] === act.uid; };
    case "repair": return function (o) { return o[0] === "fix" && o[1] === act.uid; };
  }
  return null;
}
function checkTendency(st, pend, res, errs) {
  var act = pend.act, g = grantOf(act); if (!g) return;
  var ops = Array.isArray(res.ops) ? res.ops : [];
  var granted = ops.some(function (o) { return Array.isArray(o) && g(o); });
  if (pend.tend === "答应" && !granted && !isStr(res.why)) errs.push("插曲：倾向是答应，但 ops 里没有兑现（要么给出 op，要么写 why）");
  if (pend.tend === "拒绝" && granted && !isStr(res.why)) errs.push("插曲：倾向是拒绝，但 ops 却兑现了（要么去掉，要么写 why）");
  if (act.type === "borrow") ops.forEach(function (o) { if (Array.isArray(o) && o[0] === "debt" && o[1] === act.who && o[2] > act.amount) errs.push("插曲：借到的钱比泡面开口的 " + act.amount + " 还多"); });
  if (act.type === "lend_money") ops.forEach(function (o) { if (Array.isArray(o) && o[0] === "debt" && -o[2] > act.amount) errs.push("插曲：借出去的钱比泡面说好的 " + act.amount + " 还多"); });
  if (act.type === "sell_to") ops.forEach(function (o) { if (Array.isArray(o) && o[0] === "sell" && o[3] !== act.who) errs.push("插曲：买家应是「" + act.who + "」"); });
  if (act.type === "sell_online") ops.forEach(function (o) { if (Array.isArray(o) && o[0] === "sell" && o[3] !== "二手群") errs.push("插曲：挂二手群卖，买家应写「二手群」"); });
  if (act.type === "treat") ops.forEach(function (o) { if (Array.isArray(o) && o[0] === "money" && o[1] < -R.TREAT.price * 2) errs.push("插曲：请客花得比说好的多"); });
}

// ================= 执行 ops（只在校验通过后调用） =================
function applyOps(st, ops, why, ctxPresent) {
  var touched = {};
  (ops || []).forEach(function (o) {
    var v = o[0], a = o[1], b = o[2], c = o[3];
    switch (v) {
      case "money": addMoney(st, a, isStr(b) ? b : why); break;
      case "stat": setStat(st, a, b); break;
      case "rel": st.people[a].aff = clamp(st.people[a].aff + b, 0, 100); touched[a] = 1; break;
      case "favor": st.people[a].favor = clamp(st.people[a].favor + b, -10, 10); touched[a] = 1; break;
      case "mood": if (a === "她") st.her.mood = b; else { st.people[a].mood = b; touched[a] = 1; } break;
      case "hunger": addHunger(st, a); break;
      case "eat": eatThing(st, a, b === undefined ? 1 : b, "ai"); break;
      case "buy": addMoney(st, -c, "买" + R.STACKS[a].name); addStack(st, a, b, "买"); break;
      case "give":
        if (R.STACKS[a]) addStack(st, a, -(isNum(c) ? c : 1), "给" + b);
        else { moveItem(st, a, b, (c || "给") + b); st.items[a].owner = c === "送" ? b : (st.items[a].owner === b ? b : "me"); }
        touched[b] = 1; break;
      case "take":
        if (R.STACKS[a]) { addStack(st, a, isNum(c) ? c : 1, b + "给的"); touched[b] = 1; }
        else { moveItem(st, a, "me", b === "world" ? "捡到" : "从" + b + "拿回"); st.items[a].owner = "me"; if (R.PEOPLE[b]) touched[b] = 1; }
        break;
      case "sell": moveItem(st, a, "gone", "卖给" + c, "卖了"); addMoney(st, b, "卖" + st.items[a].name); if (R.PEOPLE[c]) touched[c] = 1; break;
      case "lose": moveItem(st, a, "gone", isStr(b) ? b : "没了", isStr(b) ? b : "没了"); break;
      case "break": st.items[a].cond = "坏"; st.items[a].hist.push({ d: st.day, why: "坏了" }); break;
      case "fix": st.items[a].cond = "修过"; st.items[a].hist.push({ d: st.day, why: "修好了" }); break;
      case "new": {
        var uid = newUid(st, "n");
        st.items[uid] = { uid: uid, name: a.name, icon: "", tags: a.tags.slice(), value: [Math.floor(a.value * 0.6), a.value], cond: "好", loc: "me", gone: null, owner: "me", hist: [{ d: st.day, why: a.from || "新得到" }] };
        if (has(a.tags, "食物")) st.items[uid].food = { h: isNum(a.h) ? a.h : 12, f: 0 };
        st.newToday++; break; }
      case "debt":
        st.debts.push({ id: st.nextDebt++, who: a, dir: b > 0 ? "in" : "out", amt: Math.abs(b), left: Math.abs(b), made: st.day, due: st.day + c });
        addMoney(st, b, b > 0 ? "向" + a + "借钱" : "借给" + a); touched[a] = 1; break;
      case "repay": repayRaw(st, a, b); touched[a] = 1; break;
      case "move": st.place = a; break;
      case "summon": if (R.PEOPLE[a]) { if (!has(ctxPresent || [], a)) doSummon(st, a, b, 210); touched[a] = 1; } break;
      case "schedule": st.sched.push({ at: st.t + a, kind: "ai", data: { desc: b } }); break;
      case "thread":
        if (a === "open") { st.threads = st.threads.filter(function (t) { return t.id !== b; }); st.threads.push({ id: b, s: c, open: true, d: st.day }); }
        else st.threads.forEach(function (t) { if (t.id === b) t.open = false; });
        break;
    }
  });
  return Object.keys(touched);
}
function repayRaw(st, who, amt) {
  var net = netWith(st, who), dir = net > 0 ? "in" : "out", left = amt;
  st.debts.forEach(function (d) {
    if (left <= 0 || d.who !== who || d.dir !== dir || d.left <= 0) return;
    var x = Math.min(d.left, left); d.left = r1(d.left - x); left = r1(left - x);
  });
  addMoney(st, dir === "in" ? -amt : amt, dir === "in" ? "还" + who + "钱" : who + "还钱");
}
function eatThing(st, key, qty, src) {
  if (R.STACKS[key]) { addStack(st, key, -qty, "吃"); addHunger(st, R.STACKS[key].h * qty); logEat(st, src, R.STACKS[key].name + (qty > 1 ? "×" + qty : ""), 0, R.STACKS[key].h * qty); }
  else { var it = st.items[key]; var fh = (it.food && it.food.h) || 12; moveItem(st, key, "gone", "吃了", "吃了"); addHunger(st, fh); if (it.food && it.food.f) setStat(st, "f", it.food.f); logEat(st, /^外卖·/.test(it.name) ? "takeout" : src, it.name, 0, fh); }
}
function logEat(st, src, name, price, h) {
  st.day0.eats.push({ src: src, name: name, price: price, h: h, at: hm(Math.floor(dayMin(st))) });
  st.cnt.eats[src] = (st.cnt.eats[src] || 0) + 1;
}

// ================= 场景：接收、兜底、选择 =================
E.acceptScene = function (st, res) {
  var errs = E.validate(st, res, "scene");
  if (errs.length) return errs;
  installScene(st, res, "ai");
  return [];
};
function installScene(st, res, src) {
  var pend = st.pending;
  var sc = clone(res);
  sc.src = src; sc.no = pend.sceneNo; sc.present = pend.present.slice(); sc.seed = pend.seed; sc.nodes = pend.nodes; sc.at = st.t; sc.interludes = 0;
  if (dayMin(st) >= R.LATE_DORM) sc.choices.push({ t: "睡觉", sys: "sleep" });
  st.scene = sc; st.sceneNo = pend.sceneNo; st.pending = null; st.dueEvents = [];
  (Array.isArray(sc.ops) ? sc.ops : []).forEach(function (o) { if (Array.isArray(o) && o[0] === "summon" && R.PEOPLE[o[1]] && !has(sc.present, o[1])) doSummon(st, o[1], o[2], 180); });
  st.cnt.scenes++; st.day0.scenes++;
  if (src === "fallback") st.cnt.fallbackScenes++;
}
// 中性兜底场景：只由状态拼出来，没有预设剧情
E.fallbackScene = function (st) {
  var pend = st.pending, present = pend.present, m = dayMin(st);
  var who = present.length ? present.join("、") + "也在。" : "这里没有熟人。";
  var blocks = [{ k: "narr", text: clockText(st).replace(/^第 \d+ 天 /, "") + "，泡面在" + st.place + "。" + who + (st.h < R.HUNGER.hungry ? "肚子在叫。" : "") }];
  (pend.nodes || []).forEach(function (n) { blocks.push({ k: "notify", app: "提醒", text: n.replace(/（引擎已记账[^）]*）/g, "").replace(/结果：/, "") }); });
  (pend.due || []).forEach(function (d) { blocks.push({ k: "notify", app: "提醒", text: d }); });
  blocks = blocks.slice(0, R.CAP.blocks[1]);
  var choices = [{ t: "待一会儿", outcome: { blocks: [{ k: "narr", text: "泡面在" + st.place + "待了一会儿，什么也没发生。" }], ops: [], minutes: 60, fact: "泡面在" + st.place + "待了一会儿" } }];
  var dest = st.place === "217" ? (canteenOpen(m) ? "食堂" : (m >= R.LATE_DORM - 60 ? "阳台" : "图书馆")) : "217";
  choices.push({ t: "去" + dest, outcome: { blocks: [{ k: "narr", text: "泡面起身去了" + dest + "。" }], ops: [["move", dest]], minutes: 10, fact: "泡面去了" + dest } });
  if (present.length) {
    var p = present[0];
    choices.push({ t: "和" + p + "说两句", outcome: { blocks: [{ k: "narr", text: "泡面和" + p + "随便聊了几句。" }], ops: [["rel", p, 1]], minutes: 20, fact: "泡面和" + p + "聊了几句" } });
  }
  var res = { title: st.place + "·" + hm(Math.floor(m)), place: st.place, who: present.slice(), blocks: blocks, choices: choices };
  var fe = E.validate(st, res, "scene"); if (fe.length) st.cnt.fallbackErrs = (st.cnt.fallbackErrs || []).concat(fe);
  installScene(st, res, "fallback");
  return st.scene;
};
// 选项当前还能不能选（插曲之后状态可能变了）
E.choiceOk = function (st, i) {
  var c = st.scene && st.scene.choices[i]; if (!c) return false;
  if (c.sys) return true;
  var outs = c.outcome ? [c.outcome] : [c.gamble.win, c.gamble.lose];
  var ctx = { kind: "scene", present: st.scene.present, place: st.place, late: dayMin(st) >= R.LATE_DORM - 60, allowedPeople: st.scene.present };
  return outs.every(function (o) { var e = []; simOps(st, o.ops, ctx, "", e); return e.length === 0; });
};
E.choose = function (st, i) {
  var sc = st.scene, c = sc && sc.choices[i];
  if (!c) throw new Error("没有这个选项");
  if (c.sys === "sleep") return E.sleep(st);
  if (!E.choiceOk(st, i)) throw new Error("这个选项现在做不到了");
  var o = c.outcome, gres = null;
  if (c.gamble) { gres = rand(st) < c.gamble.p; o = gres ? c.gamble.win : c.gamble.lose; }
  var before = { money: st.money, h: st.h, f: st.f, love: st.love, bro: bro(st) };
  var touched = applyOps(st, o.ops, c.t, sc.present);
  addFact(st, o.fact);
  touched.forEach(function (n) { memPerson(st, n, o.fact); });
  var mins = clamp(Math.round(o.minutes || 30), R.CAP.minutes[0], R.CAP.minutes[1]);
  var walks = (o.ops || []).some(function (x) { return x[0] === "move"; });
  if (!walks && mins < R.SCENE_MIN_FLOOR) mins = R.SCENE_MIN_FLOOR;
  var room = dayStart(st) + R.FORCE_SLEEP - st.t; if (mins > room) mins = Math.max(0, room);
  if (walks) Object.keys(R.PEOPLE).forEach(function (n) { // 到了新地点，那里的人留到下个场景，和结果文字对得上
    var s = st.people[n]; if (s.at === st.place && !(s.pin && s.pin.until > st.t + mins + 30)) s.pin = { place: st.place, until: st.t + mins + 30 };
  });
  advance(st, mins, false);
  st.scene = null;
  return { blocks: E.renderBlocks(st, o.blocks), gamble: gres, delta: diff(before, st), minutes: mins };
};
function diff(b, st) { return { money: r1(st.money - b.money), h: r1(st.h - b.h), f: r1(st.f - b.f), love: r1(st.love - b.love), bro: bro(st) - b.bro }; }

// 渲染：只替换 {余额}
E.render = function (st, text) { return String(text).replace(/\{余额\}/g, fmtMoney(st.money) + " 块"); };
E.renderBlocks = function (st, blocks) {
  return clone(blocks || []).map(function (b) {
    if (b.text) b.text = E.render(st, b.text);
    if (b.lines) b.lines.forEach(function (l) { l.text = E.render(st, l.text); });
    return b;
  });
};

// ================= 插曲（不跳场景） =================
function tendency(st, type, who) {
  var p = R.ASK_BASE[type] === undefined ? 0.6 : R.ASK_BASE[type];
  if (who && st.people[who]) {
    var s = st.people[who];
    p += (s.aff - 50) / 100 + s.favor * 0.04 + ({ 开心: 0.1, 一般: 0, 烦: -0.1, 差: -0.2 }[s.mood] || 0);
    if (netWith(st, who) > 0 && type === "borrow") p -= 0.2; // 还欠着他，再借难
  }
  if (who === "她") p += (st.love - 50) / 100;
  p = clamp(p, 0.05, 0.95);
  return rand(st) < p ? "答应" : "拒绝";
}
// act: {type, who?, uid?, amount?}
E.beginInterlude = function (st, act) {
  if (!st.scene) throw new Error("没有当前场景，不能插曲");
  var err = actError(st, act); if (err) throw new Error(err);
  st.pending = { kind: "interlude", act: clone(act), tend: tendency(st, act.type, act.who), present: st.scene.present.slice(), sceneNo: st.sceneNo, at: st.t };
  return st.pending;
};
function actError(st, act) {
  var present = st.scene.present, it = act.uid && st.items[act.uid];
  var needPresent = ["chat", "borrow", "lend_money", "ask_back", "mooch", "treat", "give", "show", "lend", "hide", "sell_to", "repair"];
  if (has(needPresent, act.type) && !has(present, act.who)) return act.who + " 不在场";
  if (act.uid && !it) return "没有这件东西";
  if (has(["give", "show", "lend", "hide", "sell_to", "sell_online", "use", "return", "keep"], act.type) && it.loc !== "me") return it.name + " 不在手里";
  if (has(["ask_back", "ask_back_msg"], act.type) && it.loc !== act.who) return it.name + " 不在 " + act.who + " 那";
  if (act.type === "repair" && it.cond !== "坏") return "没坏";
  if ((act.type === "borrow" || act.type === "lend_money") && !(act.amount > 0)) return "借多少";
  if (act.type === "lend_money" && st.money < act.amount) return "钱不够借给别人";
  if (act.type === "treat" && st.money < R.TREAT.price * 2) return "钱不够请客";
  if (act.type === "dun" && !(netWith(st, act.who) < 0)) return act.who + " 不欠泡面钱";
  if (act.type === "wechat" && !(R.PEOPLE[act.who] || (R.REMOTE[act.who] && R.REMOTE[act.who].wechat))) return "加不上微信";
  return null;
}
E.acceptInterlude = function (st, res) {
  var errs = E.validate(st, res, "interlude");
  if (errs.length) return { errs: errs };
  return { errs: [], result: finishInterlude(st, res, "ai") };
};
function finishInterlude(st, res, src) {
  var pend = st.pending, act = pend.act;
  var before = { money: st.money, h: st.h, f: st.f, love: st.love, bro: bro(st) };
  var touched = applyOps(st, res.ops, act.type, pend.present);
  if (act.who && R.PEOPLE[act.who] && !has(touched, act.who)) touched.push(act.who);
  addFact(st, res.fact);
  touched.forEach(function (n) { memPerson(st, n, res.fact); });
  if (act.type === "mooch") (res.ops || []).forEach(function (o) { if (o[0] === "hunger" && o[1] > 0) logEat(st, "mooch", "蹭" + act.who + "的饭", 0, o[1]); });
  st.pending = null;
  st.scene.interludes++; st.cnt.interludes++; st.day0.interludes++;
  if (src === "fallback") st.cnt.fallbackInterludes++;
  var mins = interludeMinutes(act);
  advance(st, mins, false);
  return { blocks: E.renderBlocks(st, res.blocks), delta: diff(before, st), minutes: mins, tend: pend.tend };
}
function interludeMinutes(act) {
  if (act.type === "mooch") return R.EAT_MIN.mooch;
  if (has(["wechat", "ask_back_msg"], act.type)) return R.INTERLUDE_MIN.wechat;
  if (act.type === "sell_online") return R.INTERLUDE_MIN.sell_online;
  if (act.uid) return R.INTERLUDE_MIN.item;
  return R.INTERLUDE_MIN.face;
}
// 插曲兜底：按倾向由引擎拼一个中性结果
E.fallbackInterlude = function (st) {
  var pend = st.pending, act = pend.act, yes = pend.tend === "答应", w = act.who, it = act.uid ? st.items[act.uid] : null;
  var t = "", ops = [];
  switch (act.type) {
    case "chat": t = "泡面和" + w + "聊了一会儿。"; if (yes) ops.push(["rel", w, 2]); break;
    case "wechat":
      t = yes ? w + "回了泡面的消息。" : "消息发出去了，" + w + "已读，没回。";
      if (w === "她") ops.push(["stat", "love", yes ? 2 : -2]); else if (yes) ops.push(["rel", w, 1]);
      break;
    case "borrow":
      if (yes) { t = w + "答应借泡面 " + act.amount + " 块，说好三天后还。"; ops.push(["debt", w, act.amount, R.DEBT_DAYS], ["favor", w, -1]); }
      else t = w + "说自己最近也紧，这次没借。";
      break;
    case "lend_money":
      if (yes) { t = "泡面给" + w + "转了 " + act.amount + " 块，" + w + "说三天后还。"; ops.push(["debt", w, -act.amount, R.DEBT_DAYS], ["favor", w, 1], ["rel", w, 2]); }
      else t = w + "摆摆手，说不用了。";
      break;
    case "ask_back": case "ask_back_msg":
      if (yes) { t = w + "把" + it.name + "还给了泡面。"; ops.push(["take", it.uid, w]); }
      else t = w + "说过两天再还。";
      break;
    case "dun": {
      var due = -netWith(st, w);
      if (yes) { t = w + "把欠的 " + fmtMoney(due) + " 块还了。"; ops.push(["repay", w, due]); }
      else t = w + "说手头紧，再缓缓。";
      break; }
    case "mooch":
      if (yes) { t = w + "分了泡面半份饭。"; ops.push(["hunger", 20], ["favor", w, -1]); }
      else t = w + "说自己也就这一份，没分。";
      break;
    case "treat": t = "泡面请" + w + "吃了顿小炒，一人 " + R.TREAT.price + " 块。"; ops.push(["money", -R.TREAT.price * 2, "请" + w + "吃饭"], ["hunger", 25], ["rel", w, 4], ["favor", w, 1]); break;
    case "give": t = "泡面把" + it.name + "送给了" + w + "。"; ops.push(["give", it.uid, w, "送"], ["rel", w, 3]); break;
    case "show": t = "泡面让" + w + "看了看" + it.name + "。"; if (yes) ops.push(["rel", w, 1]); break;
    case "lend": if (yes) { t = "泡面把" + it.name + "借给了" + w + "。"; ops.push(["give", it.uid, w, "借"], ["rel", w, 2]); } else t = w + "摆摆手，说用不上。"; break;
    case "hide": if (yes) { t = w + "答应先帮泡面收着" + it.name + "。"; ops.push(["give", it.uid, w, "藏"]); } else t = w + "不想担这个风险。"; break;
    case "sell_to": {
      var pr = Math.round((it.value[0] + it.value[1]) / 2 * (R.COND_PRICE[it.cond] || 1));
      var rg = sellRange(it); pr = clamp(pr, rg[0], rg[1]);
      if (yes) { t = w + "以 " + pr + " 块收了" + it.name + "。"; ops.push(["sell", it.uid, pr, w]); } else t = w + "看了看，说不要。";
      break; }
    case "sell_online": {
      var rg2 = sellRange(it), pr2 = clamp(Math.round(it.value[0] * (R.COND_PRICE[it.cond] || 1)), rg2[0], rg2[1]);
      if (yes) { t = "二手群里有人以 " + pr2 + " 块收了" + it.name + "。"; ops.push(["sell", it.uid, pr2, "二手群"]); } else t = "挂了一会儿，没人问" + it.name + "。";
      break; }
    case "use": t = "泡面用了一下" + it.name + "。"; break;
    case "return":
      t = "泡面把" + it.name + "物归原主。"; ops.push(["lose", it.uid, "归还"], has(it.tags, "她的") ? ["stat", "love", 3] : ["stat", "f", 2]); break;
    case "keep": t = "泡面把" + it.name + "留了下来，没跟任何人说。"; ops.push(["thread", "open", "keep_" + it.uid, "泡面私吞了" + it.name]); break;
    case "repair": if (yes) { t = w + "拆开" + it.name + "鼓捣了一阵，修好了。"; ops.push(["fix", it.uid], ["favor", w, -1]); } else t = w + "研究了半天，说零件不够。"; break;
    default: t = "什么也没发生。";
  }
  var res = { blocks: [{ k: "narr", text: t }], ops: ops, fact: t.replace(/。$/, "") };
  var errs = E.validate(st, res, "interlude");
  if (errs.length) res = { blocks: [{ k: "narr", text: "这事没成。" }], ops: [], fact: "泡面想" + (R.ACTION_LABEL[act.type] || R.PEOPLE_ACTION_LABEL[act.type] || act.type) + "，没成", why: "兜底" };
  return finishInterlude(st, res, "fallback");
};

// ================= 吃东西（引擎全权结算） =================
E.eatOptions = function (st) {
  var m = dayMin(st), out = [], place = st.place, money = st.money;
  var water = has(R.HOT_WATER, place);
  var add = function (o) { o.ok = o.ok !== false && !o.why; out.push(o); };
  // 自己的存货
  Object.keys(R.STACKS).forEach(function (k) {
    if (st.stacks[k] <= 0) return;
    var S = R.STACKS[k];
    add({ id: "own:" + k, kind: "eat", src: "own", name: S.name + (S.needWater ? "（开水泡）" : ""), price: 0, h: S.h, minutes: R.EAT_MIN.own, why: S.needWater && !water ? "这里没开水" : null });
  });
  var pot = st.items.pot;
  if (pot && pot.loc === "me" && st.stacks.n >= 1 && st.stacks.egg >= 1)
    add({ id: "pot", kind: "eat", src: "pot", name: R.POT_MEAL.name, price: 0, h: R.POT_MEAL.h, minutes: R.EAT_MIN.pot, why: pot.cond === "坏" ? "电锅坏了" : (!isDorm(place) ? "电锅只能在宿舍用" : null) });
  Object.keys(st.items).forEach(function (u) {
    var it = st.items[u];
    if (it.loc === "me" && has(it.tags, "食物")) add({ id: "item:" + u, kind: "eat", src: "item", name: it.name, price: 0, h: (it.food && it.food.h) || 12, minutes: R.EAT_MIN.own });
  });
  // 食堂
  if (canteenOpen(m)) {
    var trip = place === "食堂" ? 0 : R.EAT_MIN.trip;
    R.CANTEEN.tiers.concat([R.CANTEEN.soup]).forEach(function (t) {
      add({ id: "canteen:" + t.id, kind: "eat", src: "canteen", name: "食堂" + t.name, price: t.price, h: t.h, f: t.f, minutes: R.CANTEEN.minutes + trip, trip: trip, why: money < t.price ? "钱不够" : null });
    });
  }
  // 小卖部
  if (shopOpen(m)) {
    var trip2 = place === "小卖部" ? 0 : R.EAT_MIN.trip;
    R.SHOP.items.forEach(function (k) {
      var S = R.STACKS[k];
      if (!S.needWater) add({ id: "shopeat:" + k, kind: "eat", src: "shop", name: "小卖部" + S.name + "（现吃）", price: S.price, h: S.h, minutes: R.SHOP.minutes + trip2, trip: trip2, why: money < S.price ? "钱不够" : null });
      add({ id: "shopbuy:" + k, kind: "buy", src: "shop", name: "小卖部买" + S.name + "进存货", price: S.price, h: 0, minutes: R.SHOP.minutes + trip2, trip: trip2, why: money < S.price ? "钱不够" : null });
    });
  }
  // 外卖
  var late = m >= R.TAKEOUT.lateFrom;
  R.TAKEOUT.menu.forEach(function (t) {
    var pr = t.price + (late ? R.TAKEOUT.lateFee : 0);
    add({ id: "takeout:" + t.id, kind: "order", src: "takeout", name: "外卖" + t.name + (late ? "（深夜加价）" : ""), price: pr, h: t.h, minutes: R.TAKEOUT.minutes, arrive: R.TAKEOUT.delay, why: money < pr ? "钱不够" : null });
  });
  // 蹭饭（走 AI 插曲）
  if (st.scene) st.scene.present.forEach(function (n) {
    add({ id: "mooch:" + n, kind: "mooch", src: "mooch", name: "蹭" + n + "的饭", price: 0, h: 20, minutes: R.EAT_MIN.mooch, who: n, why: st.people[n].aff < 30 ? "关系不够" : null });
  });
  return out;
};
E.eat = function (st, id) {
  if (!st.scene) throw new Error("现在不能吃（没有当前场景）");
  var opt = E.eatOptions(st).filter(function (o) { return o.id === id; })[0];
  if (!opt || !opt.ok) throw new Error("现在吃不了：" + id);
  if (opt.kind === "mooch") return { needAI: true, pending: E.beginInterlude(st, { type: "mooch", who: opt.who }) };
  var parts = id.split(":"), text, h0 = st.h;
  if (opt.src === "own") { eatThing(st, parts[1], 1, "own"); text = "泡面吃了一份" + R.STACKS[parts[1]].name + "，{饱}。"; }
  else if (opt.src === "pot") { addStack(st, "n", -1, "电锅"); addStack(st, "egg", -1, "电锅"); addHunger(st, R.POT_MEAL.h); logEat(st, "pot", R.POT_MEAL.name, 0, R.POT_MEAL.h); text = "电锅咕嘟了一会儿，一锅泡面加蛋，{饱}。"; }
  else if (opt.src === "item") { eatThing(st, parts[1], 1, "item"); text = "泡面把" + opt.name + "吃了，{饱}。"; }
  else if (opt.src === "canteen" || (opt.src === "shop" && opt.kind === "eat")) {
    if (opt.price) addMoney(st, -opt.price, opt.name); addHunger(st, opt.h); if (opt.f) setStat(st, "f", opt.f);
    logEat(st, opt.src, opt.name, opt.price, opt.h);
    text = (opt.trip ? "泡面跑了一趟，" : "") + "吃了" + opt.name + (opt.price ? "，花了 " + fmtMoney(opt.price) + " 块" : "") + "，{饱}。";
  } else if (opt.kind === "buy") {
    addMoney(st, -opt.price, opt.name); addStack(st, parts[1], 1, "小卖部"); text = (opt.trip ? "泡面跑了一趟，" : "") + "在小卖部买了一个" + R.STACKS[parts[1]].name + "，花了 " + fmtMoney(opt.price) + " 块。";
  } else if (opt.src === "takeout") {
    var t = R.TAKEOUT.menu.filter(function (x) { return "takeout:" + x.id === id; })[0];
    addMoney(st, -opt.price, opt.name);
    st.sched.push({ at: st.t + opt.minutes + R.TAKEOUT.delay, kind: "takeout", data: { name: t.name, price: opt.price, h: t.h, f: t.f } });
    st.cnt.eats.takeoutOrder = (st.cnt.eats.takeoutOrder || 0) + 1;
    text = "泡面下单了" + t.name + "，花了 " + fmtMoney(opt.price) + " 块，大概 " + R.TAKEOUT.delay + " 分钟后到。";
  }
  addFact(st, text.replace(/，\{饱\}。$/, "").replace(/。$/, ""));
  advance(st, opt.minutes, false);
  // 饱腹写净值：吃的过程中又饿掉的那点已经扣了，和 HUD 的变化一致
  var net = Math.round(st.h) - Math.round(h0);
  text = text.replace("{饱}", net > 0 ? "饱 +" + net : "饱没怎么涨（本来就不饿）");
  return { text: E.render(st, text), opt: opt, present: st.scene ? st.scene.present.slice() : [], reactWanted: !!(st.scene && st.scene.present.length) };
};

// ================= 物品菜单 =================
E.itemActions = function (st, uid) {
  var it = st.items[uid]; if (!it || it.loc === "gone" || it.loc === "world") return [];
  var present = st.scene ? st.scene.present : [], out = [];
  if (it.loc !== "me") {
    if (has(present, it.loc)) out.push({ type: "ask_back", who: it.loc, uid: uid, label: "找" + it.loc + "要回来" });
    else if (R.PEOPLE[it.loc]) out.push({ type: "ask_back_msg", who: it.loc, uid: uid, label: "微信催" + it.loc + "还" });
    return out;
  }
  var acts = [];
  it.tags.forEach(function (t) { (R.TAG_ACTIONS[t] || []).forEach(function (a) { if (!has(acts, a)) acts.push(a); }); });
  R.TAG_ACTIONS["*"].forEach(function (a) { if (!has(acts, a)) acts.push(a); });
  if (it.cond === "坏") acts.push("repair");
  acts.forEach(function (a) {
    var L = R.ACTION_LABEL[a];
    if (a === "eat") out.push({ type: "eat", uid: uid, eatId: "item:" + uid, label: L });
    else if (a === "sell_online" || a === "use" || a === "return" || a === "keep") out.push({ type: a, uid: uid, label: L });
    else if (a === "repair") present.forEach(function (p) { if (has(R.PEOPLE[p].traits, "修理")) out.push({ type: a, uid: uid, who: p, label: "找" + p + "修" }); });
    else present.forEach(function (p) { out.push({ type: a, uid: uid, who: p, label: L + (a === "show" ? "" : p) + (a === "show" ? "（" + p + "）" : (a === "hide" ? "那" : "")) }); });
  });
  return out;
};
E.doItemAction = function (st, a) {
  if (a.type === "eat") return E.eat(st, a.eatId);
  return { needAI: true, pending: E.beginInterlude(st, { type: a.type, uid: a.uid, who: a.who }) };
};

// ================= 找人面板 =================
E.peopleView = function (st) {
  var present = st.scene ? st.scene.present : [];
  var rows = Object.keys(R.PEOPLE).map(function (n) {
    var s = st.people[n], here = has(present, n), net = netWith(st, n);
    var holds = Object.keys(st.items).filter(function (u) { return st.items[u].loc === n && st.items[u].owner === "me"; });
    var acts = [];
    if (here) {
      acts.push({ type: "chat", who: n, label: "当面聊" });
      R.BORROW_AMOUNTS.forEach(function (x) { acts.push({ type: "borrow", who: n, amount: x, label: "找他借 " + x + " 块" }); });
      R.BORROW_AMOUNTS.forEach(function (x) { acts.push({ type: "lend_money", who: n, amount: x, label: "借给他 " + x + " 块", ok: st.money >= x }); });
      holds.forEach(function (u) { acts.push({ type: "ask_back", who: n, uid: u, label: "要回" + st.items[u].name }); });
      acts.push({ type: "mooch", who: n, label: "求蹭饭", eatId: "mooch:" + n, ok: s.aff >= 30 });
      acts.push({ type: "treat", who: n, label: "请客（" + R.TREAT.price * 2 + " 块）", ok: st.money >= R.TREAT.price * 2 });
      Object.keys(st.items).forEach(function (u) { if (st.items[u].loc === "me") acts.push({ type: "give", who: n, uid: u, label: "送" + st.items[u].name }); });
    } else {
      acts.push({ type: "wechat", who: n, label: "发微信" });
      acts.push({ type: "goto", who: n, place: s.at, label: "去" + s.at + "找他", ok: s.at !== st.place && (dayMin(st) < R.LATE_DORM || isDorm(s.at)) });
      holds.forEach(function (u) { acts.push({ type: "ask_back_msg", who: n, uid: u, label: "微信催还" + st.items[u].name }); });
    }
    if (net > 0) acts.push({ type: "repay", who: n, amount: Math.min(net, st.money), label: "还钱（欠 " + fmtMoney(net) + "）", ok: st.money > 0 });
    if (net < 0) acts.push({ type: "dun", who: n, label: "催他还 " + fmtMoney(-net) + " 块" });
    acts.forEach(function (a) { if (a.ok === undefined) a.ok = true; });
    return { name: n, dorm: R.PEOPLE[n].dorm, at: s.at, here: here, aff: s.aff, mood: s.mood, favor: s.favor, debt: net, holds: holds, actions: acts };
  });
  Object.keys(R.REMOTE).forEach(function (n) {
    rows.push({ name: n, remote: true, here: false, at: null, mood: n === "她" ? st.her.mood : null, actions: R.REMOTE[n].wechat ? [{ type: "wechat", who: n, label: "发微信", ok: true }] : [] });
  });
  return rows;
};
E.doPeopleAction = function (st, a) {
  if (a.type === "goto") return E.moveTo(st, a.place);
  if (a.type === "repay") return E.repay(st, a.who, a.amount);
  if (a.type === "mooch") return E.eat(st, "mooch:" + a.who);
  return { needAI: true, pending: E.beginInterlude(st, { type: a.type, who: a.who, uid: a.uid, amount: a.amount }) };
};
// 还钱：引擎直接记账（微信转账），算插曲
E.repay = function (st, who, amt) {
  var net = netWith(st, who); amt = r1(Math.min(amt, net, st.money));
  if (!(amt > 0)) throw new Error("还不了");
  repayRaw(st, who, amt);
  var t = "泡面给" + who + "转了 " + fmtMoney(amt) + " 块还钱。";
  addFact(st, t.replace(/。$/, "")); memPerson(st, who, "泡面还了 " + fmtMoney(amt) + " 块");
  st.people[who].favor = clamp(st.people[who].favor + 1, -10, 10);
  advance(st, R.INTERLUDE_MIN.wechat, false);
  if (st.scene) st.scene.interludes++;
  st.cnt.interludes++;
  return { text: t };
};

// ================= 去哪 =================
E.movePlaces = function (st) {
  var late = dayMin(st) >= R.LATE_DORM;
  return R.PLACES.filter(function (p) { return p !== st.place && (!late || isDorm(p)); });
};
E.moveTo = function (st, place) {
  if (!has(E.movePlaces(st), place)) throw new Error("去不了 " + place);
  st.place = place; st.scene = null; st.pending = null;
  addFact(st, "泡面去了" + place);
  advance(st, R.WALK, false);
  return { text: "泡面走到了" + place + "。" };
};

// ================= 睡觉与日结 =================
E.sleep = function (st) {
  if (!sleepAllowed(st)) throw new Error("还不到睡觉的时候");
  var sleptAt = dayMin(st);
  var wake = R.WAKE[0] + rint(st, 0, 60);
  if (sleptAt >= 25 * 60) wake += 60;                       // 熬夜起得晚
  if (st.h < R.HUNGER.hungry) wake = R.WAKE[0];               // 饿醒
  wake = clamp(wake, R.WAKE[0], R.WAKE[1]);
  var hBefore = st.h;
  var target = st.day * 1440 + wake;
  // 收当天小票
  var log = st.day0;
  st.scene = null; st.pending = null; st.mustSleep = false;
  if (!isDorm(st.place)) st.place = "217";
  addFact(st, "泡面睡下了");
  advance(st, target - st.t, true);
  log.overnight = r1(st.h - hBefore); log.moneyEnd = st.money; log.hEnd = r1(hBefore); log.sleptAt = hm(sleptAt); log.wake = hm(wake);
  log.f = st.f; log.love = st.love; log.bro = bro(st); log.owe = owes(st);
  st.receipts.push(log);
  if (st.ending) return { receipt: log, ending: st.ending };
  if (st.starvedInSleep) { st.starvedInSleep = false; log.notes.push("半夜饿醒了好几次"); }
  st.day++; st.place = "217"; st.newToday = 0;
  newDayLog(st);
  morning(st);
  if (st.day > R.DAYS) { endGame(st, finalEnding(st)); }
  return { receipt: log, ending: st.ending };
};
function morning(st) {
  // 心情漂移
  Object.keys(st.people).forEach(function (n) { if (rand(st) < 0.3) st.people[n].mood = pick(st, R.MOODS); });
  if (rand(st) < 0.3) st.her.mood = pick(st, R.MOODS);
  // 逾期的债：债主翻脸，宽限再延
  st.debts.forEach(function (d) {
    if (d.left > 0 && d.dir === "in" && netWith(st, d.who) > 0 && st.day > d.due + R.DEBT_GRACE) {
      st.people[d.who].aff = clamp(st.people[d.who].aff - 8, 0, 100); setStat(st, "f", -3);
      d.due = st.day + R.DEBT_GRACE;
      addFact(st, "欠" + d.who + "的钱逾期了，" + d.who + "很不高兴");
      memPerson(st, d.who, "泡面欠钱逾期不还");
    }
  });
}
function finalEnding(st) {
  var s = { money: st.money, h: st.h, f: st.f, love: st.love, bro: bro(st), n: st.stacks.n, owe: owes(st) };
  for (var i = 0; i < R.ENDINGS.length; i++) { var e = R.ENDINGS[i]; if (!e.immediate && R.ENDING_COND[e.id](s)) return e.id; }
  return "survive";
}
function endGame(st, id) {
  var e = R.ENDINGS.filter(function (x) { return x.id === id; })[0];
  st.ending = { id: id, name: e.name, text: e.text.replace("{day}", st.day), day: st.day };
  st.scene = null; st.pending = null;
}
E.finalEnding = finalEnding;

// ================= 当前能做什么（防卡死） =================
E.actions = function (st) {
  if (st.ending) return [];
  if (st.mustSleep) return [{ type: "sleep" }];
  if (st.pending) return [{ type: "resolve_pending", kind: st.pending.kind }];
  if (!st.scene) return [{ type: "need_scene" }];
  var out = [];
  st.scene.choices.forEach(function (c, i) { if (E.choiceOk(st, i)) out.push({ type: "choice", i: i, t: c.t }); });
  E.eatOptions(st).forEach(function (o) { if (o.ok) out.push({ type: "eat", id: o.id }); });
  Object.keys(st.items).forEach(function (u) { E.itemActions(st, u).forEach(function (a) { out.push({ type: "item", a: a }); }); });
  E.peopleView(st).forEach(function (r) { r.actions.forEach(function (a) { if (a.ok) out.push({ type: "people", a: a }); }); });
  E.movePlaces(st).forEach(function (p) { out.push({ type: "move", place: p }); });
  if (sleepAllowed(st)) out.push({ type: "sleep" });
  return out;
};
E.status = function (st) {
  return { day: st.day, clock: hm(Math.floor(dayMin(st))), place: st.place, money: st.money, h: Math.round(st.h), hungry: st.h < R.HUNGER.hungry, f: st.f, love: st.love, bro: bro(st), owe: owes(st), stacks: st.stacks, canSleep: sleepAllowed(st), mustSleep: st.mustSleep };
};

return E;
});
