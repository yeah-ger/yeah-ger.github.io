// 泡面生存模拟器 v8 · 世界规则（只写规则，不写剧情）
// 时间单位：分钟。一天内的时刻用「当天 00:00 起的分钟数」，过了午夜继续往上数（01:30 = 25*60+30）。
(function (root) {
var R = {};

// ---------- 基本盘 ----------
R.DAYS = 15;                 // 第 15 天睡下就结束，第 16 天早上生活费到账
R.START = { money: 250, h: 70, f: 50, love: 60 };
R.START_CLOCK = 7 * 60 + 30; // 第 1 天 07:30
R.SLEEP_ALLOWED = 22 * 60 + 30; // 22:30 以后可以睡
R.LATE_DORM = 23 * 60 + 30;     // 23:30 以后场景只能在宿舍楼
R.FORCE_SLEEP = 26 * 60;        // 次日 02:00 强制睡
R.WAKE = [7 * 60, 9 * 60];      // 醒来时间范围
R.HUNGER = { awake: 4, asleep: 1, hungry: 25 }; // 每小时掉多少饱；低于 25 算饿
R.STATS = { h: "饱", f: "面子", love: "她", bro: "兄弟" };

// ---------- 地点 ----------
R.PLACES = ["217", "218", "楼道", "阳台", "食堂", "小卖部", "快递站", "教室", "操场", "图书馆", "校门口"];
R.DORM = ["217", "218", "楼道", "阳台"];   // 宿舍楼：深夜只能待在这里
R.HOT_WATER = ["217", "218", "楼道", "阳台", "食堂"]; // 有开水的地方，能泡面
R.PLACE_NOTE = {
  "217": "泡面的宿舍，六张床，一台饮水机", "218": "隔壁宿舍，常年开黑", "楼道": "宿舍楼走廊，有开水房",
  "阳台": "217 阳台，晾衣服的地方，有人在这抽烟", "食堂": "二食堂，饭点人多", "小卖部": "宿舍楼下小卖部，7 点到 23 点",
  "快递站": "校内快递驿站", "教室": "公共教学楼", "操场": "田径场和篮球场", "图书馆": "安静，有空调", "校门口": "外卖柜和小吃摊"
};
R.WALK = 10; // 换地点走路 10 分钟
R.SCENE_MIN_FLOOR = 45; // 场景选项（不含换地点）至少推进 45 分钟：AI 常给 20 到 40，会让每天场景数和 AI 调用翻倍

// ---------- 时间段（人物日程用） ----------
// [开始, 结束) 当天分钟
R.BANDS = [
  ["am", 7 * 60, 11 * 60 + 30], ["noon", 11 * 60 + 30, 13 * 60 + 30], ["pm", 13 * 60 + 30, 17 * 60],
  ["eve", 17 * 60, 19 * 60], ["night", 19 * 60, 23 * 60], ["late", 23 * 60, 30 * 60]
];
R.BAND_LABEL = { am: "上午", noon: "中午", pm: "下午", eve: "傍晚", night: "晚上", late: "深夜" };

// 日程底板：按宿舍，再按人叠加偏好（权重）
var BASE217 = {
  am: { "教室": 5, "217": 2, "图书馆": 1, "食堂": 1 },
  noon: { "食堂": 5, "217": 3, "小卖部": 1, "快递站": 1 },
  pm: { "教室": 3, "217": 3, "图书馆": 2, "操场": 1, "快递站": 1 },
  eve: { "食堂": 4, "217": 3, "操场": 2, "校门口": 1 },
  night: { "217": 5, "218": 2, "楼道": 1, "阳台": 1, "操场": 1 },
  late: { "217": 8, "218": 1, "阳台": 1, "楼道": 1 }
};
function swapDorm(b) { // 218 的底板：217 和 218 对调
  var o = {};
  for (var k in b) { o[k] = {}; for (var p in b[k]) { var q = p === "217" ? "218" : p === "218" ? "217" : p; o[k][q] = b[k][p]; } }
  return o;
}
var BASE218 = swapDorm(BASE217);
R.BASE_SCHEDULE = { 217: BASE217, 218: BASE218 };

// ---------- 人物 ----------
// aff 初始好感；extra 是日程偏好（加权重）
R.PEOPLE = {
  "叶哥": { dorm: 217, aff: 70, traits: ["老友", "游戏", "靠谱"], d: "泡面最早的朋友，塞尔达玩家，话少靠谱，嘴损心软", voice: "短句，冷幽默", never: "不会落井下石",
    extra: { night: { "217": 3 }, am: { "图书馆": 1 } } },
  "矮哲": { dorm: 217, aff: 45, traits: ["识货", "名牌控", "烟"], d: "烟哥，个子矮，爱名牌，一眼识破假货", voice: "带点不屑，口头禅「懂？」", never: "不会穿假货",
    extra: { night: { "阳台": 3, "校门口": 1 }, late: { "阳台": 2 }, pm: { "校门口": 2 } } },
  "恋物": { dorm: 217, aff: 50, traits: ["吹牛", "收藏"], d: "不懂装懂爱吹牛，什么都说家里有", voice: "「我表哥……」开头", never: "不会承认自己不懂",
    extra: { noon: { "快递站": 3 }, pm: { "快递站": 2 } } },
  "叼毛": { dorm: 217, aff: 45, traits: ["嘴欠", "传话"], d: "嘴欠爱起哄，常往 218 跑找刚毅玩，消息传得比快递快", voice: "起哄，阴阳怪气", never: "不会保守秘密",
    extra: { night: { "218": 4 }, pm: { "218": 2 }, late: { "218": 2 } } },
  "羊驼": { dorm: 217, aff: 55, traits: ["文艺", "安静"], d: "写英文花体书法，捣鼓小众文化，泡面被冷落时爱找他", voice: "慢，偶尔冒一句英文", never: "不会大声嚷嚷",
    extra: { am: { "图书馆": 3 }, pm: { "图书馆": 3 } } },
  "郭子": { dorm: 218, aff: 40, traits: ["游戏", "急"], d: "爱打快节奏动作游戏，手速快，性子急", voice: "「快快快」", never: "不会等人",
    extra: { night: { "218": 3 }, eve: { "操场": 2 } } },
  "阿天": { dorm: 218, aff: 45, traits: ["修理", "拆", "游戏"], d: "爱策略游戏，鼓捣硬件，什么都能修也什么都敢拆，自称朕", voice: "自称朕", never: "不会承认修不好",
    extra: { pm: { "218": 2, "图书馆": 1 } } },
  "刚毅": { dorm: 218, aff: 45, traits: ["黑洞", "迷糊"], d: "个子小，床乱得像案发现场，东西进了他的床很难找回来", voice: "迷糊，「啊？」", never: "不会主动收拾",
    extra: { am: { "218": 3 }, pm: { "218": 2 } } },
  "红头": { dorm: 218, aff: 50, traits: ["正直", "土"], d: "为人方正，打扮老土，真诚讲道理", voice: "认真，讲道理", never: "不会撒谎",
    extra: { am: { "教室": 2 }, pm: { "图书馆": 3, "教室": 1 } } },
  "教主": { dorm: 218, aff: 40, traits: ["组局", "人脉"], d: "组局之王，人脉广，什么局都能攒，帮忙要好处", voice: "「懂事」「今晚开局」", never: "不会白帮忙",
    extra: { night: { "楼道": 2, "校门口": 1 }, eve: { "校门口": 2 } } }
};
R.DORM217 = ["叶哥", "矮哲", "恋物", "叼毛", "羊驼"];
R.DORM218 = ["郭子", "阿天", "刚毅", "红头", "教主"];
// 远程角色：只发消息、通知，或作为路人一闪而过，不进「在场」名单
R.REMOTE = {
  "她": { d: "泡面的对象，只发消息。有心情，会有需求（想吃东西、生日、想要礼物）", wechat: true },
  "辅导员": { d: "只发通知和消息，管查寝、考勤、补助", wechat: true },
  "宿管阿姨": { d: "管宿舍楼，查寝，偶尔心软", wechat: false },
  "快递站老板": { d: "发取件通知，认识所有人", wechat: false }
};
R.MOODS = ["开心", "一般", "烦", "差"];
// 名字之外允许在聊天里出现的「无名路人」开头
R.GENERIC_SPEAKER = /^(泡面|我|系统|群|宿舍群|班级群|二手群|路人|一个|某个|路过的|隔壁|学长|学姐|学弟|学妹|老板|阿姨|大爷|快递员|骑手|外卖员|同学|室友|班长|老师)/;

// ---------- 吃 ----------
// 自己的存货（stack）：数量只在泡面手里计
R.STACKS = {
  n: { name: "泡面", icon: "🍜", price: 4.5, h: 20, needWater: true },
  egg: { name: "鸡蛋", icon: "🥚", price: 1.5, h: 8, needWater: true },
  bread: { name: "面包", icon: "🍞", price: 5, h: 12 },
  sausage: { name: "火腿肠", icon: "🌭", price: 2, h: 6 }
};
R.START_STACKS = { n: 5, egg: 2, bread: 0, sausage: 0 };
// 食堂：三个饭点，三档套餐
R.CANTEEN = {
  open: [[7 * 60, 9 * 60], [11 * 60, 13 * 60], [17 * 60, 19 * 60]],
  tiers: [
    { id: "c1", name: "一荤一素", price: 8, h: 25, f: 0 },
    { id: "c2", name: "两荤一素", price: 13, h: 35, f: 1 },
    { id: "c3", name: "小炒套餐", price: 18, h: 45, f: 2 }
  ],
  soup: { id: "soup", name: "免费例汤", price: 0, h: 5, f: -1 }, // 饭点免费汤，兜底
  minutes: 30
};
// 小卖部：7 点到 23 点，买了进存货（也可现吃）
R.SHOP = { open: [7 * 60, 23 * 60], items: ["bread", "sausage", "n", "egg"], minutes: 10 };
// 外卖：任何时间能点，40 分钟后到；22:00 后加价
R.TAKEOUT = {
  delay: 40, lateFrom: 22 * 60, lateFee: 6, minutes: 5,
  menu: [
    { id: "t1", name: "黄焖鸡米饭", price: 22, h: 40, f: 0 },
    { id: "t2", name: "麻辣烫", price: 28, h: 45, f: 1 },
    { id: "t3", name: "炸鸡套餐", price: 35, h: 45, f: 2 },
    { id: "t4", name: "烤肉拌饭", price: 45, h: 55, f: 3 }
  ]
};
R.EAT_MIN = { own: 20, pot: 30, canteen: 30, shop: 10, trip: 20, takeoutOrder: 5, takeoutEat: 20, mooch: 30 };
R.POT_MEAL = { name: "电锅煮泡面加蛋", use: { n: 1, egg: 1 }, h: 38 }; // 电锅的用处：同样的料更顶饱

// ---------- 物品 ----------
R.TAGS = ["食物", "硬通货", "违禁", "电器", "游戏", "值钱", "厨具", "假货", "名牌", "文具", "她的", "别人的", "空", "艺术", "易坏", "工具", "纸", "衣物", "药", "杂物"];
// loc: me = 泡面手里；人名 = 在他那；world = 世界里还没人拥有
R.ITEMS = [
  { uid: "sw", name: "旧 Switch", icon: "🎮", tags: ["电器", "游戏", "值钱"], value: [200, 320], loc: "me" },
  { uid: "ps4", name: "旧 PS4", icon: "🕹", tags: ["电器", "游戏", "值钱"], value: [250, 400], loc: "me" },
  { uid: "pot", name: "小电锅", icon: "🍲", tags: ["违禁", "电器", "厨具"], value: [20, 50], loc: "me" },
  { uid: "bank", name: "充电宝", icon: "🔋", tags: ["电器", "值钱"], value: [30, 60], loc: "me" },
  { uid: "shoes", name: "莆田鞋", icon: "👟", tags: ["假货", "名牌", "衣物"], value: [30, 80], loc: "me" },
  { uid: "cig", name: "中华", icon: "🚬", tags: ["违禁", "硬通货"], value: [30, 60], loc: "矮哲" },
  { uid: "bagp", name: "名牌纸袋", icon: "🛍", tags: ["名牌", "空"], value: [5, 20], loc: "矮哲" },
  { uid: "marker", name: "马克笔", icon: "🖊", tags: ["文具", "工具"], value: [3, 8], loc: "羊驼" },
  { uid: "zelda", name: "塞尔达卡带", icon: "💾", tags: ["游戏", "值钱"], value: [150, 220], loc: "叶哥" },
  { uid: "lip", name: "萝卜丁口红", icon: "💄", tags: ["名牌", "她的"], value: [200, 300], loc: "world" },
  { uid: "card", name: "粉色饭卡", icon: "💳", tags: ["别人的"], value: [0, 0], loc: "world" },
  { uid: "umb", name: "破雨伞", icon: "☂", tags: ["工具", "杂物"], value: [5, 15], loc: "world" }
];
// 标签决定物品菜单（引擎生成，不靠 AI 想）
// eat=吃；sell_online=挂二手群；sell_to=当面卖给在场的人；lend=借给在场的人；hide=藏到在场的人那；
// use=使用；return=归还；keep=私吞；give=送给在场的人；show=给在场的人看；repair=找人修（坏了才有）
R.TAG_ACTIONS = {
  "食物": ["eat"],
  "值钱": ["sell_online", "sell_to", "lend"], "电器": ["sell_online", "sell_to", "lend"],
  "游戏": ["sell_online", "sell_to", "lend"], "名牌": ["sell_online", "sell_to", "lend"],
  "硬通货": ["sell_to", "give"],
  "违禁": ["hide"],
  "工具": ["use"], "厨具": ["use"],
  "她的": ["return", "keep"], "别人的": ["return", "keep"],
  "*": ["give", "show"]
};
R.ACTION_LABEL = {
  eat: "吃掉", sell_online: "挂二手群卖", sell_to: "卖给", lend: "借给", hide: "藏到", use: "使用",
  return: "归还", keep: "私吞", give: "送给", show: "给他看", repair: "找人修", ask_back: "要回来", ask_back_msg: "微信催还"
};
// 物品状态
R.CONDS = ["好", "坏", "修过"];
R.COND_PRICE = { "好": 1, "坏": 0.5, "修过": 0.9 }; // 卖价上限系数

// ---------- 社交 ----------
// 在场能做的、不在场能做的（找人面板）
R.PEOPLE_ACTIONS = {
  present: ["chat", "borrow", "lend_money", "ask_back", "mooch", "treat", "give_item", "repay", "dun"],
  absent: ["wechat", "goto", "ask_back_msg", "repay", "dun"],
  remote: ["wechat"]
};
R.PEOPLE_ACTION_LABEL = {
  chat: "当面聊", borrow: "借钱", lend_money: "借钱给他", dun: "催他还钱", ask_back: "要回东西", mooch: "求蹭饭", treat: "请客", give_item: "给东西",
  repay: "还钱", wechat: "发微信", goto: "去找他", ask_back_msg: "微信催还"
};
R.BORROW_AMOUNTS = [20, 50, 100];
R.TREAT = { price: 18 }; // 请客按食堂小炒算，每人 18
R.INTERLUDE_MIN = { wechat: 5, ask_back_msg: 5, face: 15, item: 15, sell_online: 10 }; // 插曲固定耗时
R.DEBT_DAYS = 3; // 默认还款期
R.DEBT_GRACE = 2; // 到期后宽限 2 天，再不还债主翻脸

// 答应概率底数（再按好感、人情、心情加减），引擎掷骰出倾向
R.ASK_BASE = { borrow: 0.25, lend_money: 0.85, dun: 0.45, ask_back: 0.55, mooch: 0.35, sell_to: 0.35, lend: 0.8, hide: 0.5, chat: 0.8, treat: 0.95, give: 0.9, show: 0.8, wechat: 0.7, return: 0.9, use: 0.8, keep: 0.7, repair: 0.6, ask_back_msg: 0.4, sell_online: 0.6 };

// ---------- 单次上限 ----------
R.CAP = {
  money: 150, summon: 2, stat: 15, rel: 12, hunger: 30, favor: 3, debt: 200, newValueMax: 80, newPerDay: 3,
  minutes: [10, 240], choices: [2, 4], blocks: [1, 5], outBlocks: [1, 3], textLen: 160, gambleP: [0.1, 0.9], stackQty: 6
};

// ---------- 随机事件种子 ----------
R.EVENT_P = 0.3;
R.EVENT_SEEDS = ["意外来钱", "意外破财", "室友找上门", "她的消息", "学校通知", "荒诞奇遇", "物品出状况", "谣言"];
// 固定硬节点：日期每局随机
R.NODES = {
  chaqin: { days: [3, 13], from: 21 * 60, text: "宿管阿姨今晚查寝。泡面手里带「违禁」标签的东西有被没收的风险，藏到别人那就安全。", risk: 0.5 },
  herBday: { days: [5, 13], from: 9 * 60, text: "今天是她的生日。她会发消息，泡面要面对钱和面子的取舍。" },
  last: { text: "这是最后一晚，明早生活费到账。给这半个月收个尾，不要开新坑。" }
};

// ---------- 结局（AI 以后写后记；这里只留一句引擎文本） ----------
// 按顺序判，第一条成立的就是。immediate=随时触发
R.ENDINGS = [
  { id: "faint", name: "饿晕了", immediate: true, text: "第 {day} 天，泡面眼前一黑，醒来是校医室的天花板。" },
  { id: "debtor", name: "负债累累", text: "生活费到账的那一刻，就已经不是他的了。" },
  { id: "rich", name: "泡面暴发户", text: "半个月后兜里比开始还多，能卖的都卖了。" },
  { id: "brother", name: "217 之光", text: "这半个月他没什么钱，但 217 没人让他饿着。" },
  { id: "lover", name: "她的人", text: "这半个月他把能给的都给了她。" },
  { id: "single", name: "单身", text: "她最后一条消息停在了某一天。" },
  { id: "face", name: "面子工程", text: "整栋楼都觉得他过得很好，只有他自己知道。" },
  { id: "shame", name: "社死", text: "他走在楼道里，每个人都在看他。" },
  { id: "hoard", name: "囤积者", text: "柜子里塞满了泡面，安全感是一箱一箱买的。" },
  { id: "broke", name: "身无分文", text: "最后几天，他连一个钢镚都没有了。" },
  { id: "survive", name: "活下来了", text: "第十六天早上，生活费到账，泡面活下来了。" }
];
R.ENDING_COND = { // 引擎用；s = { money, h, f, love, bro, n, owe }
  debtor: function (s) { return s.owe >= 200; },
  rich: function (s) { return s.money >= 600; },
  brother: function (s) { return s.bro >= 80; },
  lover: function (s) { return s.love >= 90; },
  single: function (s) { return s.love <= 15; },
  face: function (s) { return s.f >= 85; },
  shame: function (s) { return s.f <= 10; },
  hoard: function (s) { return s.n >= 12; },
  broke: function (s) { return s.money <= 5; },
  survive: function () { return true; }
};

// ---------- 文本红线 ----------
R.BANNED = ["——", "—", "仿佛", "宛如", "\""];
R.REDLINE = [
  // 真实地名（城市、省份）与学校
  "北京", "上海", "广州", "深圳", "天津", "重庆", "成都", "杭州", "南京", "武汉", "西安", "长沙", "郑州", "合肥", "济南", "青岛", "沈阳", "大连", "哈尔滨", "长春",
  "昆明", "贵阳", "南宁", "柳州", "桂林", "福州", "厦门", "南昌", "太原", "石家庄", "兰州", "银川", "西宁", "乌鲁木齐", "拉萨", "呼和浩特", "海口", "三亚", "苏州", "无锡",
  "宁波", "温州", "东莞", "佛山", "珠海", "铜陵", "枞阳", "安徽", "广西", "广东", "江苏", "浙江", "山东", "河南", "湖北", "湖南", "四川", "云南", "福建", "江西",
  "清华", "北大", "复旦", "交大", "浙大", "中科大", "哈工大",
  // 真名和叶哥家人
  "王鑫", "黄叶", "云宝", "叶哥的老婆", "叶哥老婆", "叶哥媳妇", "叶哥的儿子", "叶哥儿子", "叶哥家里人",
  // 红线话题
  "同性恋", "性取向", "基佬", "gay", "上床", "做爱", "开房", "接吻", "亲嘴", "自杀", "自残", "割腕", "跳楼",
  "共产党", "台独", "黑鬼", "娘炮", "残废", "智障"
];
R.REMOTE_WORDS = /(微信|消息|群里|群聊|电话|语音|朋友圈|说过|昨天|前天|之前|上次|想起|发来|发了|回了|回得|秒回|回复|回消息|回过来|打字|听说|据说|据|传|聊天|截图|通知)/;

if (typeof module !== "undefined" && module.exports) module.exports = R; else root.V8RULES = R;
})(typeof window !== "undefined" ? window : this);
