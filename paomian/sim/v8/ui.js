(function(){
var E=window.V8,R=window.V8RULES;
if((!E||!R)&&location.search.indexOf("r=")<0){location.replace(location.pathname+"?r="+Date.now());return}
var W="https://mianshuo.paomian-lab.workers.dev";
var app=document.getElementById("app"),st=null,ui=null,KEY="pm-sim-v8",SND="pm-sim-snd",GOT="pm-sim-end8",skipAll=null,prev=null,busy=false,view=null;
window.__v8={errs:[],ai:[],get:function(){return st}};
var WEEK=["周一","周二","周三","周四","周五","周六","周日"];
var AV={"她":["#e0607e","她"],"叶哥":["#4f7fb8","叶"],"矮哲":["#2f3a2f","哲"],"阿天":["#c9a227","天"],"叼毛":["#d9822b","叼"],"恋物":["#a466c9","恋"],"羊驼":["#c8a77a","驼"],"郭子":["#5d8f6a","郭"],"刚毅":["#7a4a3a","刚"],"红头":["#d8443a","红"],"教主":["#444","教"],"辅导员":["#555","导"],"宿管阿姨":["#8a6d3b","姨"],"快递站老板":["#666","递"],"泡面":["#c0392b","泡"]};
var reduce=matchMedia("(prefers-reduced-motion: reduce)").matches,SPD=+(localStorage.getItem("pm-sim-spd")||1),SPDN={1:"正常",0.45:"快",0:"秒出"};
function buzz(ms){try{navigator.vibrate&&navigator.vibrate(ms)}catch(e){}}
function $(h){var d=document.createElement("div");d.innerHTML=h.trim();return d.firstElementChild}
function esc(s){return String(s==null?"":s).replace(/[&<>"]/g,function(c){return{"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]})}
function fm(v){v=Math.round(v*10)/10;return v%1?v.toFixed(1):String(v)}
function yuan(v){return (v<0?"-":"")+"¥"+Math.abs(v).toFixed(2)}
function pick(a){return a[Math.floor(Math.random()*a.length)]}
function got(){try{return JSON.parse(localStorage.getItem(GOT)||"[]")}catch(e){return[]}}
function save(){try{st?localStorage.setItem(KEY,JSON.stringify({st:st,ui:ui})):localStorage.removeItem(KEY)}catch(e){}}
function load(){try{var s=JSON.parse(localStorage.getItem(KEY)||"null");return s&&s.st&&s.st.v===8&&!s.st.ending?s:null}catch(e){return null}}
function clock(){return E.hm(Math.floor(E.dayMin(st)))}
function lateNow(){return E.dayMin(st)>=R.LATE_DORM}
/* ---------- 声音（沿用 v7 合成音效） ---------- */
var ac=null,sndOn=localStorage.getItem(SND)!=="0",mg=null,nb=null;
function A(){if(!sndOn)return null;try{if(!ac){ac=new(window.AudioContext||window.webkitAudioContext)();mg=ac.createGain();mg.gain.value=.9;var cp=ac.createDynamicsCompressor();mg.connect(cp);cp.connect(ac.destination);var n=ac.sampleRate,b=ac.createBuffer(1,n,n),d=b.getChannelData(0);for(var i=0;i<n;i++)d[i]=Math.random()*2-1;nb=b}if(ac.state==="suspended")ac.resume();return ac}catch(e){return null}}
["touchstart","mousedown","keydown"].forEach(function(ev){addEventListener(ev,function u(){A();removeEventListener(ev,u,true)},true)});
function tone(f,d,t,v,when,f2){var a=A();if(!a)return;var o=a.createOscillator(),g=a.createGain(),t0=a.currentTime+(when||0);o.type=t||"sine";o.frequency.setValueAtTime(f,t0);if(f2)o.frequency.exponentialRampToValueAtTime(f2,t0+d);g.gain.setValueAtTime(.0001,t0);g.gain.exponentialRampToValueAtTime(v||.06,t0+.008);g.gain.exponentialRampToValueAtTime(.0001,t0+d);o.connect(g);g.connect(mg);o.start(t0);o.stop(t0+d+.02)}
function noise(d,type,f1,f2,v,when,q){var a=A();if(!a)return;var s=a.createBufferSource(),fl=a.createBiquadFilter(),g=a.createGain(),t0=a.currentTime+(when||0);s.buffer=nb;fl.type=type||"bandpass";fl.Q.value=q||1;fl.frequency.setValueAtTime(f1,t0);if(f2)fl.frequency.exponentialRampToValueAtTime(f2,t0+d);g.gain.setValueAtTime(.0001,t0);g.gain.exponentialRampToValueAtTime(v||.05,t0+d*.2);g.gain.exponentialRampToValueAtTime(.0001,t0+d);s.connect(fl);fl.connect(g);g.connect(mg);s.start(t0,Math.random()*.5);s.stop(t0+d+.02)}
var sfx={
 tap:function(){tone(620,.05,"triangle",.05,0,420)},
 coin:function(){tone(988,.07,"square",.025);tone(1319,.22,"square",.025,.06)},
 pay:function(){tone(880,.07,"sine",.05);tone(660,.07,"sine",.045,.07);tone(440,.18,"sine",.04,.14)},
 bad:function(){tone(220,.3,"sawtooth",.035,0,110);noise(.25,"lowpass",400,120,.05)},
 good:function(){[523,659,784].forEach(function(f,i){tone(f,.14,"triangle",.045,i*.07)})},
 msg:function(){tone(1175,.08,"sine",.035);tone(1568,.12,"sine",.03,.06)},
 key:function(){noise(.018,"highpass",3000+Math.random()*2000,0,.02)},
 unlock:function(){noise(.12,"highpass",2500,6000,.04);tone(700,.06,"sine",.035,.04);tone(1050,.1,"sine",.035,.09)},
 stamp:function(){tone(90,.3,"square",.07,0,50);noise(.2,"lowpass",900,200,.12)},
 slurp:function(){noise(.42,"bandpass",500,2600,.09,0,4);noise(.3,"bandpass",700,3000,.07,.32,5)},
 crack:function(){noise(.05,"highpass",1800,0,.12);noise(.15,"lowpass",600,200,.05,.05)},
 whoosh:function(){noise(.22,"bandpass",300,1800,.025,0,.8)},
 pop:function(){tone(320,.12,"sine",.06,0,960)},
 drop:function(){tone(700,.18,"triangle",.045,0,180)},
 dice:function(){for(var i=0;i<6;i++)noise(.03,"bandpass",1200+Math.random()*1500,0,.08,i*.055+Math.random()*.02,3)},
 print:function(){for(var i=0;i<14;i++)tone(1400+(i%2)*200,.018,"square",.012,i*.035)},
 heart:function(){tone(70,.12,"sine",.14,0,45);tone(70,.12,"sine",.1,.18,45)},
 tick:function(){for(var i=0;i<3;i++)tone(1600+i*240,.03,"triangle",.02,i*.08)},
 step:function(){noise(.06,"lowpass",500,200,.06);noise(.06,"lowpass",500,200,.06,.22)}
};
/* ---------- 小部件 ---------- */
var tt;function toast(t){var el=document.getElementById("toast");el.textContent=t;el.classList.add("on");clearTimeout(tt);tt=setTimeout(function(){el.classList.remove("on")},2200)}
var bq=[],bbusy=false;
function banner(ic,title,text,amt,color){bq.push([ic,title,text,amt,color]);if(!bbusy)nextBanner()}
function nextBanner(){var b=bq.shift();if(!b){bbusy=false;return}bbusy=true;var el=document.getElementById("banner");if(hud){var hb=hud.getBoundingClientRect().bottom;el.style.top=Math.max(8,Math.round(hb+8))+"px"}el.querySelector(".ic").textContent=b[0];el.querySelector(".ic").style.background=b[4]||"#1677ff";el.querySelector("b").textContent=b[1];el.querySelector(".tx span").textContent=b[2];el.querySelector(".amt").textContent=b[3]||"";el.classList.add("on");setTimeout(function(){el.classList.remove("on");setTimeout(nextBanner,350)},1500)}
function ripple(btn,e){buzz(8);var r=btn.getBoundingClientRect(),d=Math.max(r.width,r.height),s=document.createElement("span");s.className="ripple";s.style.width=s.style.height=d+"px";s.style.left=((e&&e.clientX||r.left+r.width/2)-r.left-d/2)+"px";s.style.top=((e&&e.clientY||r.top+r.height/2)-r.top-d/2)+"px";btn.appendChild(s);setTimeout(function(){s.remove()},520)}
/* ---------- HUD：钱 饱 面子 她 兄弟 时钟 ---------- */
var hud=null,shownM=0;
function slotOf(m){return m<11*60?0:m<17*60?1:m<23*60?2:3}
function buildHud(){
  app.innerHTML="";
  hud=$('<div class="hud"><div class="hrow"><div class="day"></div><div class="money"></div><div class="inv"><span data-k="n">🍜<b class="nv"></b></span><button class="snd spd" aria-label="文字速度"></button><button class="snd sb" aria-label="声音"></button></div></div><div class="bars">'+
  ['h:饱:','f:面子:','love:她:love','bro:兄弟:bro'].map(function(x){x=x.split(":");return'<div data-k="'+x[0]+'"><em>'+x[1]+'</em><span class="bar '+x[2]+'"><s></s><i></i></span><b></b></div>'}).join("")+
  '</div><div class="hfoot"><div class="track">'+'<i></i>'.repeat(R.DAYS)+'</div><div class="chips"></div></div></div>');
  app.appendChild(hud);shownM=st.money;
  hud.querySelector('[data-k="n"]').onclick=function(){eatSheet()};
  var sp=hud.querySelector(".spd");sp.textContent=SPD===1?"▶":SPD===0?"⏭":"⏩";
  sp.onclick=function(){SPD=SPD===1?0.45:SPD===0.45?0:1;localStorage.setItem("pm-sim-spd",SPD);sp.textContent=SPD===1?"▶":SPD===0?"⏭":"⏩";toast("文字速度："+SPDN[SPD]);sfx.tap()};
  var sb=hud.querySelector(".sb");sb.textContent=sndOn?"🔊":"🔇";
  sb.onclick=function(){sndOn=!sndOn;localStorage.setItem(SND,sndOn?"1":"0");sb.textContent=sndOn?"🔊":"🔇";if(sndOn)sfx.tap()};
  updHud(true);
}
function countM(to){
  var el=hud.querySelector(".money"),from=shownM,t0=performance.now(),D=reduce?0:600;
  if(from!==to){el.classList.remove("up","dn");void el.offsetWidth;el.classList.add(to>from?"up":"dn")}
  shownM=to;el.dataset.v=to;
  (function f(t){var k=D?Math.min(1,(t-t0)/D):1,e=1-Math.pow(1-k,3);el.textContent="¥"+(from+(to-from)*e).toFixed(2);if(k<1)requestAnimationFrame(f)})(t0);
}
function floatAt(k,d){var host=hud&&hud.querySelector('[data-k="'+k+'"]');if(!host||!d)return;var s=document.createElement("span");s.className="float "+(d>0?"up":"dn");s.textContent=(d>0?"+":"")+fm(d);host.appendChild(s);setTimeout(function(){s.remove()},1150)}
var nightDay=0;
function vals(){return{money:st.money,h:st.h,f:st.f,love:st.love,bro:E.bro(st)}}
function updHud(silent){
  if(!hud)return;
  var d=nightDay||st.day;d=Math.max(1,Math.min(d,R.DAYS));
  hud.querySelector(".day").innerHTML="D"+d+"<small>"+(nightDay?"睡前":clock())+" · "+esc(st.place)+"</small>";
  countM(st.money);
  hud.querySelector(".nv").textContent=st.stacks.n;
  var v=vals();
  ["h","f","love","bro"].forEach(function(k){var x=hud.querySelector('.bars [data-k="'+k+'"]'),val=Math.round(v[k]);x.querySelector("i").style.width=val+"%";x.querySelector("s").style.width=val+"%";x.querySelector("b").textContent=val;x.querySelector(".bar").classList.toggle("low",val<25)});
  var m=E.dayMin(st);
  [].forEach.call(hud.querySelectorAll(".track i"),function(t,i){var p=i+1<d?100:i+1===d?(nightDay?100:Math.max(5,Math.min(100,Math.round((m-420)/(1140)*100)))):0;t.style.setProperty("--p",p+"%")});
  var ch=[];
  if(st.h<R.HUNGER.hungry)ch.push(["饿到眼花","bad"]);else if(st.h>85)ch.push(["吃撑了","good"]);
  if(st.f<25)ch.push(["社死边缘","bad"]);
  if(st.love<=15)ch.push(["单身","bad"]);else if(st.love>=80)ch.push(["恋爱脑","good"]);else if(st.love<35)ch.push(["冷战中","bad"]);
  if(E.owes(st)>0)ch.push(["欠 "+fm(E.owes(st)),"bad"]);
  if(st.money<20)ch.push(["赤贫","bad"]);
  if(!ch.length)ch.push(["还行",""]);
  hud.querySelector(".chips").innerHTML=ch.slice(0,2).map(function(c){return'<span class="'+c[1]+'">'+esc(c[0])+'</span>'}).join("");
  document.body.dataset.slot=String(nightDay?3:slotOf(m));
  document.body.classList.toggle("hungry",st.h<R.HUNGER.hungry);
  if(!silent&&prev){
    if(prev.h>=R.HUNGER.hungry&&st.h<R.HUNGER.hungry)toast("🍜 饿得发慌，点下面「吃东西」");
    else if(prev.f>=25&&st.f<25)toast("😎 面子快挂不住了");
    else if(prev.love>=35&&st.love<35)toast("💗 她好像不太开心");
  }
  prev=vals();
  badges();
}
/* ---------- 文本：块 → 旁白打字 + 聊天气泡 ---------- */
function blocksToSegs(bs){
  var segs=[];
  (bs||[]).forEach(function(b){
    if(!b)return;
    if(b.k==="chat"){var w=String(b.with||"");segs.push({type:"chat",grp:/群|养老院/.test(w)?w:(w&&w!=="泡面"?"和 "+w+" 的聊天":""),msgs:(b.lines||[]).filter(function(l){return l&&l.text}).map(function(l){return{who:String(l.from||"").replace(/：/g,""),t:String(l.text)}})})}
    else if(b.k==="notify"){segs.push({type:"ntf",app:b.app||"通知",t:String(b.text||"")})}
    else if(b.k==="post"){segs.push({type:"post",board:b.board||"表白墙",t:String(b.text||"")})}
    else if(b.text)segs.push({type:"p",t:String(b.text)});
  });
  return segs;
}
function bubble(m){
  if(m.who==="系统")return $('<div class="sys">'+esc(m.t)+'</div>');
  var me=m.who==="泡面"||m.who==="我",av=AV[m.who]||["#999",m.who.slice(0,1)||"?"];
  return $('<div class="msg'+(me?" me":"")+'"><div class="av" style="background:'+av[0]+'">'+esc(av[1])+'</div><div class="bd"><div class="nm">'+esc(m.who)+'</div><div class="bb">'+esc(m.t)+'</div></div></div>');
}
function segEl(s,still){
  if(s.type==="p")return $('<p>'+esc(s.t)+'</p>');
  if(s.type==="ntf")return $('<div class="ntfin"><b>'+esc(s.app)+'</b>'+esc(s.t)+'</div>');
  if(s.type==="post")return $('<div class="post"><b>'+esc(s.board)+'</b>'+esc(s.t)+'</div>');
  var c=$('<div class="chat"></div>');if(s.grp)c.appendChild($('<div class="grp">'+esc(s.grp)+'</div>'));
  if(still)s.msgs.forEach(function(m){var b=bubble(m);b.style.animation="none";c.appendChild(b)});
  return c;
}
function render(box,segs,done,instant){
  var i=0,timer=null,finished=false;
  function finish(){if(finished)return;finished=true;clearTimeout(timer);box.innerHTML="";segs.forEach(function(s){box.appendChild(segEl(s,true))});skipAll=null;done&&done()}
  skipAll=finish;
  if(instant||reduce||SPD===0)return finish();
  function next(){
    if(finished)return;
    if(i>=segs.length){finished=true;skipAll=null;done&&done();return}
    var s=segs[i++];
    if(s.type==="p"){
      var p=$('<p class="typing"></p>');box.appendChild(p);var j=0;
      (function tick(){if(finished)return;var ch=s.t.charAt(j);j++;p.textContent=s.t.slice(0,j);if(j%3===0)sfx.key();
        if(j>=s.t.length){p.classList.remove("typing");timer=setTimeout(next,160*SPD);return}
        var w=/[。！？]/.test(ch)?220:/[，、：；]/.test(ch)?110:/[…]/.test(ch)?140:22;timer=setTimeout(tick,w*SPD)})();
    }else if(s.type==="chat"){
      var c=segEl(s,false);box.appendChild(c);var k=0;
      (function nm(){if(finished)return;if(k>=s.msgs.length){timer=setTimeout(next,200);return}
        var m=s.msgs[k++],ty=bubble({who:m.who,t:"···"});ty.classList.add("typing");c.appendChild(ty);
        timer=setTimeout(function(){if(finished)return;ty.replaceWith(bubble(m));sfx.msg();timer=setTimeout(nm,380*SPD)},Math.min(900,350+m.t.length*25)*SPD)})();
    }else{box.appendChild(segEl(s));sfx.msg();timer=setTimeout(next,450*SPD)}
  }
  next();
}
/* ---------- 卡片切换 ---------- */
function swap(build){
  closeM();
  var all=app.querySelectorAll(".card,.lock,.receipt"),old=all[all.length-1],f=app.querySelector(".foot");if(f)f.remove();
  function go(){[].forEach.call(app.querySelectorAll(".card,.lock,.receipt"),function(x){x.remove()});var c=build();app.appendChild(c);if(window.scrollY>40)window.scrollTo({top:0,behavior:reduce?"auto":"smooth"});return c}
  if(old&&!reduce){old.classList.add("out");if(!old.classList.contains("lock"))sfx.whoosh();return new Promise(function(r){setTimeout(function(){r(go())},old.classList.contains("lock")?430:190)})}
  return Promise.resolve(go());
}
/* ---------- 调 AI：问 → 格式修整 → 校验 → 重试一次 → 引擎兜底 ---------- */
function post(body){
  var ctl=window.AbortController?new AbortController():null,t=setTimeout(function(){ctl&&ctl.abort()},30000);
  return fetch(W,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(body),signal:ctl&&ctl.signal})
    .then(function(r){return r.json().catch(function(){return{error:"nojson"}}).then(function(j){clearTimeout(t);if(r.status===429)j.error=j.error||"limit";return j})})
    .catch(function(){clearTimeout(t);return{error:"net"}});
}
function callAI(kind){
  var fix=null,a=0,log={kind:kind,at:"D"+st.day+" "+clock(),tries:[]};
  ui.ai.calls++;
  function attempt(){
    var ctx=E.aiPayload(st,kind);
    return post({mode:"v8",kind:kind,ctx:ctx,fix:fix}).then(function(j){
      if(!st||!st.pending||st.pending.kind!==kind)return"gone";
      var errs;
      if(!j||!j.res)errs=["worker:"+(j&&j.error||"?")];
      else{E.normalize(j.res);errs=E.validate(st,j.res,kind)}
      log.tries.push(errs.slice(0,4));
      if(!errs.length){if(kind==="scene"){E.acceptScene(st,j.res);return"ai"}var r=E.acceptInterlude(st,j.res);return r.errs.length?"bad":r.result}
      a++;if(a>=2)return"bad";
      if(j&&j.error==="limit")return new Promise(function(r){setTimeout(r,6000)}).then(attempt);
      fix=j&&j.res?errs.slice(0,12).join("\n"):"输出不是完整的 JSON，请只输出一个完整的 JSON 对象";
      ui.ai.retries++;
      return attempt();
    });
  }
  return attempt().then(function(r){
    if(r==="gone")return null;
    if(r==="bad"){ui.ai.fb++;log.fb=1;__v8.ai.push(log);if(kind==="scene"){E.fallbackScene(st);return"fallback"}return E.fallbackInterlude(st)}
    __v8.ai.push(log);return r;
  });
}
/* ---------- 主循环 ---------- */
function step(){
  save();
  if(!st)return title();
  if(st.ending)return finish();
  if(st.mustSleep){toast("两点了，眼皮自己合上了");return goSleep()}
  if(st.pending){
    if(st.pending.kind==="scene")return loadScene();
    return runInterlude(null);
  }
  if(!st.scene){
    if(!E.beginScene(st))return step();
    return loadScene();
  }
  showScene(true);
}
function loading(tag,txt){
  if(st&&st.h<R.HUNGER.hungry)sfx.heart();
  return swap(function(){return $('<div class="card"><div class="tag"><span>'+esc(tag)+'</span></div><div class="story"><div class="chat"><div class="msg typing"><div class="av" style="background:#999">…</div><div class="bd"><div class="bb">···</div></div></div></div><p class="wait">'+esc(txt||pick(["217 的灯还亮着……","有人在敲门……","手机震了一下……","楼道里有动静……","有人在喊你的外号……"]))+'</p></div></div>')});
}
function sceneTag(){return"第 "+st.day+" 天 · "+clock()+" · "+st.place}
function loadScene(){
  busy=true;dockOn(false);view=null;updHud(true);
  loading(sceneTag());
  callAI("scene").then(function(){busy=false;flushNotes();save();showScene(false)});
}
function flushNotes(){
  ui.seen=ui.seen||0;
  while(ui.seen<st.notes.length){var n=st.notes[ui.seen++];if(/外卖到了/.test(n.s)){banner("🥡","外卖",n.s.replace(/^.*外卖到了：/,"").replace(/，.*/,"")+" 送到了","", "#f5a623");sfx.msg()}else if(/到点了/.test(n.s)){banner("⏰","提醒",n.s.replace("到点了：","").slice(0,24),"","#555")}}
}
function whoChips(){
  var pres=st.scene?st.scene.present:[];if(!pres.length)return"";
  return'<div class="who">'+pres.map(function(p,i){var av=AV[p]||["#888",p.slice(0,1)],hold=Object.keys(st.items).some(function(u){return st.items[u].loc===p&&st.items[u].owner==="me"}),dt=E.netWith(st,p);
    return'<button data-p="'+esc(p)+'" style="animation-delay:'+(i*60)+'ms"'+(hold||dt?' class="hold"':'')+'><i style="background:'+av[0]+'">'+esc(av[1])+'</i>'+esc(p)+' <em>♥'+Math.round(st.people[p].aff)+'</em></button>'}).join("")+'</div>';
}
function costTags(c){
  if(c.sys)return"";
  var a=[],ops=c.gamble?(c.gamble.lose.ops||[]):(c.outcome.ops||[]),spend=0,gain=0;
  ops.forEach(function(o){if(o[0]==="money"){if(o[1]<0)spend-=o[1];else gain+=o[1]}if(o[0]==="buy")spend+=o[3];if(o[0]==="debt"&&o[2]<0)spend-=o[2];if(o[0]==="repay"&&E.netWith(st,o[1])>0)spend+=o[2];if(o[0]==="sell")gain+=o[2]});
  if(spend)a.push('<span class="c">-¥'+fm(spend)+'</span>');
  if(gain&&!c.gamble)a.push('<span class="g">+¥'+fm(gain)+'</span>');
  var all=c.gamble?(c.gamble.win.ops||[]).concat(c.gamble.lose.ops||[]):ops;
  if(all.some(function(o){return o[0]==="move"}))a.push('<span>🚶</span>');
  if(all.some(function(o){return o[0]==="give"||o[0]==="sell"||o[0]==="lose"}))a.push('<span>🎒</span>');
  if(c.gamble)a.push('<span>🎲</span>');
  return a.length?'<span class="cost">'+a.join("")+'</span>':"";
}
function showScene(instant){
  var sc=st.scene;if(!sc)return step();
  busy=false;updHud(true);
  swap(function(){
    var c=$('<div class="card scene"><div class="tag"><span>'+esc(sceneTag())+(sc.src==="fallback"?" · 信号不好":"")+'</span><span class="skip">点空白处跳过</span></div><h1>'+esc(sc.title||st.place)+'</h1>'+whoChips()+(sc.interludes?'<p class="back-note">（刚才的事办完了，接着看眼前）</p>':'')+'<div class="story"></div><div class="choices"></div></div>');
    [].forEach.call(c.querySelectorAll(".who button"),function(b){b.onclick=function(e){e.stopPropagation();if(!view){toast("先看完这一段");return}personSheet(b.dataset.p)}});
    var box=c.querySelector(".choices"),shownAt=Infinity;
    c.onclick=function(e){if(!e.target.closest("button")&&skipAll)skipAll()};
    render(c.querySelector(".story"),blocksToSegs(E.renderBlocks(st,sc.blocks)),function(){
      c.querySelector(".skip").textContent="";shownAt=Date.now();
      var list=sc.choices.map(function(ch,i){return{ch:ch,i:i}});
      var stt=E.status(st);
      if(stt.canSleep&&!sc.choices.some(function(x){return x.sys==="sleep"}))list.push({ch:{t:"睡觉",sys:"sleep"},i:-1});
      list.forEach(function(x,k){
        var ok=x.i<0||E.choiceOk(st,x.i);
        var b=$('<button data-n="'+(k+1)+'" style="animation:rise .35s '+(k*70)+'ms backwards"'+(ok?'':' disabled')+'><span class="l"></span></button>');
        b.querySelector(".l").textContent=x.ch.t+(ok?"":"（现在做不到了）");b.insertAdjacentHTML("beforeend",costTags(x.ch));
        b.onclick=function(e){if(box.dataset.done||Date.now()-shownAt<350)return;box.dataset.done=1;view=null;dockOn(false);sfx.tap();ripple(b,e);b.classList.add("picked");box.classList.add("chosen");
          setTimeout(function(){x.i<0||x.ch.sys==="sleep"?goSleep():choose(x.i)},reduce?0:260)};
        box.appendChild(b);
      });
      view="scene";dockOn(true);
    },instant);
    return c;
  });
}
function fxOf(d){
  var fx=[];
  if(d.money){fx.push(["钱 "+(d.money>0?"+":"")+fm(d.money),d.money]);if(d.money<0){banner("支","支付宝 · 支付成功","兜里还剩 ¥"+fm(st.money),yuan(d.money),"#1677ff");sfx.pay()}else{banner("¥","收款到账","兜里现在 ¥"+fm(st.money),"+"+yuan(d.money),"#07c160");sfx.coin()}}
  [["h","饱"],["f","面子"],["love","她"],["bro","兄弟"]].forEach(function(k){var v=Math.round(d[k[0]]||0);if(v){fx.push([k[1]+" "+(v>0?"+":"")+v,v]);floatAt(k[0],v);var x=hud.querySelector('.bars [data-k="'+k[0]+'"]');if(x){x.classList.remove("hit");void x.offsetWidth;x.classList.add("hit")}}});
  if((d.f||0)<=-8||(d.love||0)<=-8){buzz([30,40,30]);hud.classList.remove("shake");void hud.offsetWidth;hud.classList.add("shake");sfx.bad()}else if((d.f||0)>=8||(d.love||0)>=8)sfx.good();
  return fx;
}
function itemsSnap(){var o={};Object.keys(st.items).forEach(function(u){o[u]=st.items[u].loc});o._n=JSON.stringify(st.stacks);return o}
function itemFx(before,fx){
  Object.keys(st.items).forEach(function(u){var it=st.items[u],was=before[u];
    if(was===undefined){fx.push(["新东西："+it.name,1]);setTimeout(function(){toast("📦 新物品："+it.name);sfx.pop()},500);return}
    if(was!==it.loc){var to=it.loc==="me"?"回到手里":it.loc==="gone"?(it.gone||"没了"):"到了"+it.loc+"那";fx.push([it.name+" "+to,it.loc==="me"?1:-1]);sfx[it.loc==="me"?"pop":"drop"]()}});
  var bs=JSON.parse(before._n);Object.keys(st.stacks).forEach(function(k){var dv=st.stacks[k]-bs[k];if(dv)fx.push([R.STACKS[k].name+" "+(dv>0?"+":"")+dv,dv])});
  return fx;
}
function showResult(tag,head,segs,fx,btn,next){
  swap(function(){
    var c=$('<div class="card"><div class="tag"><span>'+esc(tag)+'</span><span class="skip">点空白处跳过</span></div>'+head+'<div class="story"></div><div class="fx"></div><div class="choices"></div></div>');
    c.onclick=function(e){if(!e.target.closest("button")&&skipAll)skipAll()};
    render(c.querySelector(".story"),segs.length?segs:[{type:"p",t:"……"}],function(){
      c.querySelector(".skip").textContent="";
      var f=c.querySelector(".fx");fx.forEach(function(x,i){f.appendChild($('<span class="'+(x[1]>0?"up":"dn")+'" style="animation-delay:'+(i*80)+'ms">'+(x[1]>0?"▲ ":"▼ ")+esc(x[0])+'</span>'))});if(fx.length)setTimeout(sfx.tick,60);
      var b=$('<button class="btn pri">'+esc(btn||"继续")+'</button>'),bt=Date.now();
      b.onclick=function(e){if(b.dataset.go||Date.now()-bt<350)return;b.dataset.go=1;sfx.tap();ripple(b,e);next()};
      c.querySelector(".choices").appendChild(b);
    });
    return c;
  });
}
function choose(i){
  var ch=st.scene.choices[i],tag=sceneTag(),snapI=itemsSnap(),res;
  try{res=E.choose(st,i)}catch(ex){toast("这个选项做不到了："+ex.message);return showScene(true)}
  if(ch.gamble)sfx.dice();
  var fx=itemFx(snapI,fxOf(res.delta));updHud();flushNotes();save();
  var head=ch.gamble?'<div class="dice"><b>🎲</b>'+(res.gamble?"运气不错":"手气一般")+'</div>':"";
  head+='<div class="picked-t">▶ '+esc(ch.t)+'</div>';
  showResult(tag+" · 结果",head,blocksToSegs(res.blocks),fx,st.ending?"看结局":"继续 · 过了 "+res.minutes+" 分钟",step);
}
/* ---------- 插曲：不占回合，结束回到原场景 ---------- */
function runInterlude(label){
  busy=true;view=null;dockOn(false);closeM();
  var act=st.pending&&st.pending.act,tag="插曲 · "+(label||(act&&(R.PEOPLE_ACTION_LABEL[act.type]||R.ACTION_LABEL[act.type]))||"");
  var b0=vals(),snapI=itemsSnap();
  loading(tag,act&&act.who?act.who+" 那边有动静……":"……");
  callAI("interlude").then(function(r){
    busy=false;if(!r)return step();
    var d={money:st.money-b0.money,h:st.h-b0.h,f:st.f-b0.f,love:st.love-b0.love,bro:E.bro(st)-b0.bro};
    var fx=itemFx(snapI,fxOf(d));updHud();flushNotes();save();
    var tend=r.tend?'<div class="dice"><b>🎲</b>'+(r.tend==="答应"?"对方松口了":"对方没答应")+'</div>':"";
    showResult(tag,tend,blocksToSegs(r.blocks),fx,backLabel(),afterSide);
  });
}
function backLabel(){return st.ending?"看结局":st.mustSleep?"睡觉":st.scene?"回到"+st.place:"继续"}
function afterSide(){if(st.ending||st.mustSleep||!st.scene)return step();showScene(true)}
function sideResult(tag,text,b0,snapI,sound){
  var d={money:st.money-b0.money,h:st.h-b0.h,f:st.f-b0.f,love:st.love-b0.love,bro:E.bro(st)-b0.bro};
  if(sound)sound();
  var fx=itemFx(snapI,fxOf(d));updHud();flushNotes();save();
  showResult(tag,"",[{type:"p",t:text}],fx,backLabel(),afterSide);
}
/* ---------- 底部四键 ---------- */
var dockEl=document.getElementById("dock");
function dockOn(on){dockEl.hidden=!st||!!st.ending;dockEl.classList.toggle("off",!on);badges()}
function badges(){if(!st||!dockEl)return;var bi=dockEl.querySelector("#dItem .bd"),bp=dockEl.querySelector("#dPpl .bd"),be=dockEl.querySelector("#dEat .bd");
  var n=Object.keys(st.items).filter(function(u){return st.items[u].loc==="me"}).length;bi.hidden=!n;bi.textContent=n;
  var pres=st.scene?st.scene.present:[];bp.hidden=!pres.length;bp.textContent=pres.length;
  be.hidden=!(st.h<R.HUNGER.hungry);be.textContent="!";be.classList.toggle("hot",st.h<R.HUNGER.hungry)}
function guard(){if(!st||st.ending)return false;if(busy){toast("等这一段写完");return false}if(view!=="scene"){toast("先看完这一段");return false}return true}
function closeM(){var m=document.querySelector(".modal");if(m)m.remove()}
function modal(title,html,bind){
  closeM();sfx.tap();
  var m=$('<div class="modal"><div class="mbox"><div class="tag"><span>'+esc(title)+'</span><button class="x">关闭</button></div>'+html+'</div></div>');
  m.onclick=function(e){if(e.target===m||e.target.classList.contains("x"))m.remove()};
  document.body.appendChild(m);if(bind)bind(m);return m;
}
function opts(list){return'<div class="opts">'+list.map(function(x,i){return'<button data-i="'+i+'"'+(x.off?' disabled':'')+'>'+x.html+'</button>'}).join("")+'</div>'}
function wire(m,list){[].forEach.call(m.querySelectorAll(".opts button"),function(b){var x=list[+b.dataset.i];if(x)b.onclick=function(){x.go()}})}
/* 吃东西 */
var SRC={own:"自己的存货",pot:"自己的存货",item:"自己的存货",canteen:"食堂",shop:"小卖部",takeout:"外卖",mooch:"蹭饭"};
function eatSheet(){
  if(!st)return;
  var os=E.eatOptions(st),groups={},m=E.dayMin(st),canAct=!busy&&view==="scene";
  os.forEach(function(o){var g=SRC[o.src]||"其他";(groups[g]=groups[g]||[]).push(o)});
  var lists=[],html=canAct?"":'<p class="note">剧情进行中，看完这一段再吃</p>';
  ["自己的存货","食堂","小卖部","外卖","蹭饭"].forEach(function(g){
    var L=groups[g]||[];
    var head=g==="食堂"?"食堂（早 7-9 午 11-13 晚 17-19）":g==="小卖部"?"小卖部（7:00-23:00）":g==="外卖"?"外卖（"+R.TAKEOUT.delay+" 分钟送到"+(m>=R.TAKEOUT.lateFrom?"，深夜加 "+R.TAKEOUT.lateFee+" 块":"，22 点后加价")+"）":g;
    if(!L.length){
      var why=g==="食堂"?"现在没开":g==="小卖部"?"现在关门了":g==="自己的存货"?"什么都没囤":g==="蹭饭"?"身边没人":"";
      if(why)html+='<h3>'+esc(head)+'</h3><p class="note">'+why+'</p>';return}
    var list=L.map(function(o){
      var sub=(o.price?"¥"+fm(o.price):"免费")+(o.kind==="buy"?" · 进存货":" · 饱 +"+o.h)+(o.f?" · 面子 "+(o.f>0?"+":"")+o.f:"")+(o.kind==="order"?" · "+E.hm(Math.floor(m+o.minutes+o.arrive))+" 送到":" · "+o.minutes+" 分钟")+(o.why?" · "+o.why:"");
      return{html:esc(o.name)+"<small>"+esc(sub)+"</small>",off:!o.ok||!canAct,go:function(){doEat(o)}}});
    var off=lists.length;lists=lists.concat(list);
    html+='<h3>'+esc(head)+'</h3>'+opts(list).replace(/data-i="(\d+)"/g,function(_,i){return'data-i="'+(+i+off)+'"'});
  });
  modal("🍚 吃东西 · "+clock()+" · "+st.place,html,function(mm){wire(mm,lists)});
}
function doEat(o){
  if(!guard())return;closeM();
  var b0=vals(),snapI=itemsSnap(),r;
  try{r=E.eat(st,o.id)}catch(ex){toast(ex.message);return}
  if(r.needAI)return runInterlude("蹭饭");
  var snd=/泡面|锅/.test(o.name)?sfx.slurp:/蛋/.test(o.name)?sfx.crack:o.kind==="order"?sfx.msg:sfx.pop;
  sideResult("吃东西 · "+o.name,r.text+(o.kind==="order"?"（"+E.hm(Math.floor(E.dayMin(st)+R.TAKEOUT.delay))+" 左右送到，到了放进物品）":""),b0,snapI,snd);
}
/* 物品 */
function itemSheet(){
  if(!st)return;
  var canAct=!busy&&view==="scene",lists=[],html=canAct?"":'<p class="note">剧情进行中，看完这一段再用</p>';
  var mine=[],away=[],gone=[];
  Object.keys(st.items).forEach(function(u){var it=st.items[u];if(it.loc==="me")mine.push(it);else if(it.loc==="gone"&&it.owner==="me")gone.push(it);else if(it.loc!=="world"&&it.loc!=="gone"&&it.owner==="me")away.push(it)});
  var stk=Object.keys(R.STACKS).filter(function(k){return st.stacks[k]>0}).map(function(k){return R.STACKS[k].icon+" "+R.STACKS[k].name+" ×"+st.stacks[k]}).join("　");
  html+='<h3>存货</h3><p class="note">'+(stk||"什么都没囤")+'（吃在「吃东西」里）</p>';
  var off=0;
  function grp(title,arr,note){
    if(!arr.length)return;
    var list=arr.map(function(it){var acts=E.itemActions(st,it.uid);var where=it.loc==="me"?"":(" · 在"+it.loc+"那（"+(st.people[it.loc]?st.people[it.loc].at:"")+"）");
      return{html:(it.icon||"📦")+" "+esc(it.name)+(it.cond!=="好"?"<i>"+esc(it.cond)+"</i>":"")+"<small>"+esc(it.tags.join("·")+where)+"</small>",off:!canAct||!acts.length,go:function(){itemActs(it.uid)}}});
    html+='<h3>'+title+'</h3>'+(note?'<p class="note">'+note+'</p>':'')+opts(list).replace(/data-i="(\d+)"/g,function(_,i){return'data-i="'+(+i+off)+'"'});off+=list.length;lists=lists.concat(list);
  }
  grp("在身边",mine);grp("在别人那",away,"在场就能当面要，不在场可以微信催");
  if(gone.length)html+='<h3>没了</h3><ul class="il">'+gone.map(function(it){return'<li><b>'+(it.icon||"📦")+" "+esc(it.name)+'</b><small>'+esc(it.gone||"没了")+'</small></li>'}).join("")+'</ul>';
  if(!mine.length&&!away.length)html+='<p class="note">兜里比脸还干净</p>';
  modal("🎒 物品",html,function(m){wire(m,lists)});
}
function itemActs(uid){
  var it=st.items[uid],acts=E.itemActions(st,uid);
  var rg=E.sellRange(it);
  var list=acts.map(function(a){return{html:esc(a.label)+(a.type==="sell_online"||a.type==="sell_to"?"<small>大概 ¥"+rg[0]+"～"+rg[1]+"</small>":""),go:function(){doItem(a)}}});
  modal("拿"+it.name+"干嘛？",(st.scene&&st.scene.present.length?"":'<p class="note">身边没人，想给人看、借人、卖人，先「找人」或换个地方</p>')+opts(list),function(m){wire(m,list)});
}
function doItem(a){
  if(!guard())return;closeM();
  var b0=vals(),snapI=itemsSnap(),r;
  try{r=E.doItemAction(st,a)}catch(ex){toast(ex.message);return}
  if(r&&r.needAI)return runInterlude(a.label);
  if(r&&r.text)return sideResult("插曲 · "+a.label,r.text,b0,snapI,sfx.pop);
  afterSide();
}
/* 找人 */
function pplSheet(){
  if(!st)return;
  var rows=E.peopleView(st),canAct=!busy&&view==="scene";
  var list=rows.map(function(r){
    var sub=r.remote?(r.name==="她"?"只能发消息 · 心情"+(r.mood||""):"只能发消息"):((r.here?"在场":"在"+r.at)+" · "+r.mood+(r.debt>0?" · 你欠他 "+fm(r.debt):r.debt<0?" · 他欠你 "+fm(-r.debt):"")+(r.holds.length?" · 拿着你的"+r.holds.map(function(u){return st.items[u].name}).join("、"):""));
    return{html:esc(r.name)+(r.remote?"":" <i>♥"+Math.round(r.aff)+"</i>")+"<small>"+esc(sub)+"</small>",off:!canAct||!r.actions.length,go:function(){personSheet(r.name)}}});
  list.sort(function(a,b){return(/在场/.test(b.html)?1:0)-(/在场/.test(a.html)?1:0)});
  modal("👥 找人",(canAct?'<p class="note">当面聊、借钱、要东西都不占回合，办完回到眼前的事</p>':'<p class="note">剧情进行中，看完这一段再找人</p>')+opts(list),function(m){wire(m,list)});
}
function personSheet(name){
  if(!guard())return;
  var r=E.peopleView(st).filter(function(x){return x.name===name})[0];if(!r)return;
  var list=r.actions.map(function(a){return{html:esc(a.label)+(a.type==="goto"?"<small>走过去 "+R.WALK+" 分钟，换场景</small>":""),off:a.ok===false,go:function(){doPerson(a)}}});
  modal((r.here?"":"（不在场）")+"找"+name+"干嘛？"+(r.remote?"":" ♥"+Math.round(r.aff)),opts(list),function(m){wire(m,list)});
}
function doPerson(a){
  if(!guard())return;closeM();
  var b0=vals(),snapI=itemsSnap(),r;
  try{r=E.doPeopleAction(st,a)}catch(ex){toast(ex.message);return}
  if(a.type==="goto"){sfx.step();save();return step()}
  if(r&&r.needAI)return runInterlude(a.label);
  if(r&&r.text)return sideResult("插曲 · "+a.label,r.text,b0,snapI,sfx.pay);
  afterSide();
}
/* 去哪 */
function placeSheet(){
  if(!st)return;
  var canAct=!busy&&view==="scene",ps=E.movePlaces(st),pv=E.peopleView(st);
  var list=ps.map(function(p){var there=pv.filter(function(r){return!r.remote&&r.at===p}).map(function(r){return r.name});
    return{html:esc(p)+"<small>"+esc(R.PLACE_NOTE[p]||"")+(there.length?" · 大概有 "+there.join("、"):"")+"</small>",off:!canAct,go:function(){if(!guard())return;closeM();try{E.moveTo(st,p)}catch(ex){toast(ex.message);return}sfx.step();save();step()}}});
  modal("🚶 去哪 · 现在在"+st.place,(lateNow()?'<p class="note">太晚了，只能在宿舍楼里转</p>':'<p class="note">走过去 '+R.WALK+' 分钟，换一个场景</p>')+opts(list),function(m){wire(m,list)});
}
document.getElementById("dEat").onclick=eatSheet;document.getElementById("dItem").onclick=itemSheet;document.getElementById("dPpl").onclick=pplSheet;document.getElementById("dGo").onclick=placeSheet;
/* ---------- 睡觉：小票 + 锁屏 ---------- */
var FOOT=["本小票不可报销","感谢光临你的人生","此票据仅证明你今天还活着","请妥善保管，明天还要用","欢迎下次再穷"];
function goSleep(){
  busy=true;view=null;dockOn(false);
  var day=st.day,r;
  try{r=E.sleep(st)}catch(ex){busy=false;toast(ex.message);return showScene(true)}
  var L=r.receipt;nightDay=day;updHud(true);save();
  swap(function(){
    var eats=(L.eats||[]).map(function(e){return'<div class="r"><span>'+esc(e.at+" "+e.name)+'</span><span>'+(e.price?yuan(-e.price):"¥0.00")+'</span></div>'}).join("")||'<div class="r"><span>今天没吃东西</span><span></span></div>';
    var c=$('<div class="receipt"><h3>今 日 小 票</h3><div class="c">泡面生活有限公司 · 第 '+day+' 天 · '+esc(L.sleptAt)+' 睡</div><hr>'+eats+'<hr>'+
      '<div class="r"><span>支出</span><span>'+yuan(-L.spent)+'</span></div><div class="r"><span>收入</span><span>+'+yuan(L.earned)+'</span></div>'+
      '<div class="r"><span>饱腹</span><span>'+Math.round(L.hStart)+' → '+Math.round(L.hEnd)+'（睡一觉 '+fm(L.overnight)+'）</span></div>'+
      '<div class="r"><span>面子 / 她 / 兄弟</span><span>'+Math.round(L.f)+' / '+Math.round(L.love)+' / '+Math.round(L.bro)+'</span></div>'+(L.owe?'<div class="r"><span>欠别人</span><span>'+yuan(L.owe)+'</span></div>':'')+'<hr>'+
      '<div class="r tot"><span>余额</span><span>'+yuan(L.moneyEnd)+'</span></div><div class="r"><span>库存</span><span>泡面 '+st.stacks.n+' · 鸡蛋 '+st.stacks.egg+'</span></div>'+
      ((L.notes||[]).length?'<div class="c" style="margin-top:6px">'+L.notes.slice(-3).map(esc).join("<br>")+'</div>':'')+
      '<div class="ft">'+pick(FOOT)+'<br>'+(st.ending?"":"距离生活费到账还有 "+(R.DAYS+1-st.day)+" 天")+'</div><div class="choices"><button class="btn pri">'+(st.ending?"看结局":"睡觉")+'</button></div></div>');
    var b=c.querySelector("button"),t0=Date.now();sfx.print();
    b.onclick=function(e){if(Date.now()-t0<400||b.dataset.go)return;b.dataset.go=1;sfx.tap();ripple(b,e);nightDay=0;busy=false;if(st.ending)return step();updHud(true);lockScreen(step)};
    return c;
  });
}
var WEATHER=["晴 12°C · 适合出门花钱","小雨 8°C · 适合在宿舍泡面","阴 10°C · 和你的余额一样","大风 6°C · 钱包也被吹空了","多云 11°C · 心情也多云","雾 9°C · 看不清未来"];
var NTF=[["外卖","你常点的那家麻辣烫想你了，满 30 减 3"],["淘宝","你收藏的宝贝降价了 0.5 元"],["B站","你关注的 UP 主更新了：《月薪三千如何实现财富自由》"],["拼多多","恭喜！你离免费领取只差 0.01%"],["校园网","本月流量已用完，网速降至 128kbps"],["闹钟","第 3 次贪睡"],["备忘录","别买东西。别买东西。别买东西。"],["运动","昨日步数 312，超越了 2% 的好友"],["知乎","为什么有的人每天吃泡面还很快乐？"],["天气","今天紫外线弱，你的存在感也弱"]];
function lockScreen(then){
  var d=st.day,list=[["支付宝","余额 "+yuan(st.money)+"。距离生活费到账还有 "+(R.DAYS+1-d)+" 天"]];
  var due=E.netDebts(st).filter(function(x){return x.dir==="泡面欠他"&&x.due_day<=d});
  if(due.length)list.push(["微信",due[0].who+"：那 "+fm(due[0].left)+" 块今天到期了啊"]);
  if(st.love<=15)list.push(["朋友圈","你屏蔽的人更新了动态"]);else if(st.love<40)list.push(["她","在吗"]);else if(st.love>=75)list.push(["她","早呀，今天也要好好吃饭"]);
  if(st.h<30)list.push(["健康","检测到你的心率偏低，要不要吃点东西"]);
  var n0=ui.seen||0;st.notes.slice(n0).forEach(function(n){if(/外卖到了/.test(n.s))list.push(["外卖",n.s.replace(/^睡着时/,"")])});ui.seen=st.notes.length;
  var pool=NTF.slice();while(list.length<3){var x=pool.splice(Math.floor(Math.random()*pool.length),1)[0];list.push(x)}
  swap(function(){
    var c=$('<div class="lock am"><div class="dt">第 '+d+' 天 · '+WEEK[(d-1)%7]+' · '+pick(WEATHER)+'</div><div class="tm">'+clock()+'</div>'+
      list.slice(0,4).map(function(n,i){return'<div class="ntf" style="animation-delay:'+(250+i*260)+'ms"><b><span>'+esc(n[0])+'</span><span>'+(i?"刚刚":"现在")+'</span></b>'+esc(n[1])+'</div>'}).join("")+
      '<div class="hint">点一下解锁</div><div class="bar2"></div></div>');
    var t0=Date.now();list.slice(0,4).forEach(function(_,i){setTimeout(sfx.msg,250+i*260)});
    c.onclick=function(){if(Date.now()-t0<200||c.dataset.go)return;c.dataset.go=1;sfx.unlock();then()};
    return c;
  });
}
/* ---------- 标题与结局 ---------- */
function title(){
  app.innerHTML="";hud=null;st=null;ui=null;dockEl.hidden=true;document.body.dataset.slot="3";document.body.classList.remove("hungry");
  var g=got(),saved=load();
  app.appendChild($('<div class="title"><div class="bowl">🍜</div><h1>泡面生存模拟器</h1><p>'+R.START.money+' 块 · '+R.DAYS+' 天 · 10 个室友 · 剧情全是现写的</p></div>'));
  var c=$('<div class="card"><div class="tag"><span>怎么玩</span><span>v8 试玩</span></div><div class="story" style="min-height:0"><p>你是泡面，住 217，兜里 '+R.START.money+' 块，要撑到第 '+(R.DAYS+1)+' 天早上生活费到账。每一段发生什么由 AI 现场写，账由程序记，文字里的钱永远和顶上对得上。</p></div>'+
  '<div class="how"><div><b>🍚 吃东西</b>食堂、小卖部、外卖、蹭饭，随时点</div><div><b>🎒 物品</b>卖、借、藏、送，东西只搬家不消失</div><div><b>👥 找人</b>借钱、要回东西、发微信</div><div><b>🚶 去哪</b>换个地方，遇到别的人</div></div><div class="story" style="min-height:0;font-size:14px"><p>吃饭、找人、用东西都不占回合，办完回到眼前的事。22:30 以后能睡，凌晨两点会自己睡着。</p></div>'+
  '<div class="choices">'+(saved?'<button class="btn pri" id="cont">继续 · 第 '+saved.st.day+' 天 '+E.hm(Math.floor(E.dayMin(saved.st)))+'</button><button class="btn" id="go">重新开始</button>':'<button class="btn pri" id="go">开始挨饿</button>')+'</div>'+
  (g.length?'<div class="tag" style="margin-top:20px"><span>已解锁结局 '+g.length+' / '+R.ENDINGS.length+'</span></div><div class="coll">'+coll(g)+'</div>':'')+'</div>');
  app.appendChild(c);
  app.appendChild($('<div class="foot">本游戏纯属虚构，如有雷同，那就是 217。剧情由 AI 生成，可能离谱。</div>'));
  c.querySelector("#go").onclick=function(e){sfx.tap();ripple(this,e);setTimeout(start,120)};
  if(saved)c.querySelector("#cont").onclick=function(e){sfx.tap();ripple(this,e);st=saved.st;ui=saved.ui||newUi();prev=null;buildHud();dockEl.hidden=false;setTimeout(step,120)};
}
function newUi(){return{ai:{calls:0,retries:0,fb:0},seen:0}}
function coll(g,nw){return R.ENDINGS.map(function(e){var k=g.indexOf(e.id)>=0;return'<span class="'+(k?"got":"")+(e.id===nw?" new":"")+'">'+(k?esc(e.name):"？？？")+'</span>'}).join("")}
function start(){st=E.newGame();ui=newUi();ui.seen=st.notes.length;prev=null;save();buildHud();dockEl.hidden=false;lockScreen(step)}
function grade(){var s=st.money/4+E.bro(st)+st.love+st.f+st.h/2;return s>=280?"S":s>=230?"A":s>=180?"B":s>=130?"C":"D"}
function finish(){
  var e=st.ending;dockEl.hidden=true;view=null;closeM();
  var g=got(),isNew=g.indexOf(e.id)<0;if(isNew){g.push(e.id);try{localStorage.setItem(GOT,JSON.stringify(g))}catch(_){}}
  var gr=grade();try{localStorage.removeItem(KEY)}catch(_){}
  var fates=Object.keys(st.items).map(function(u){return st.items[u]}).filter(function(i){return i.owner==="me"||i.hist.length});
  swap(function(){
    var c=$('<div class="card"><div class="tag"><span>'+(e.id==="faint"?"游戏结束":"第 "+R.DAYS+" 天 · 结局")+'</span><span>'+g.length+' / '+R.ENDINGS.length+'</span></div><h1>'+esc(e.name)+'</h1><div class="story"></div><div class="rest" hidden>'+
     '<div class="final"><div><b>D'+Math.min(e.day,R.DAYS)+'</b>存活</div><div><b>¥'+Math.round(st.money)+'</b>剩余</div><div><b>'+Math.round(st.f)+'</b>面子</div><div><b>'+Math.round(st.love)+'</b>她</div><div><b>'+E.bro(st)+'</b>兄弟</div></div>'+
     '<details class="diary" open><summary>东西的下落</summary><ol>'+fates.map(function(i){return'<li><b>'+(i.icon||"📦")+" "+esc(i.name)+'</b>'+esc(i.loc==="me"?"还在手里":i.loc==="gone"?(i.gone||"没了"):i.loc==="world"?"没碰过":"在"+i.loc+"那")+'</li>'}).join("")+'</ol></details>'+
     '<details class="diary"><summary>这半个月（'+st.facts.length+' 件事）</summary><ol>'+st.facts.map(function(f){return'<li><b>D'+f.d+'</b>'+esc(f.hm+" "+f.s)+'</li>'}).join("")+'</ol></details>'+
     '<div class="coll">'+coll(g,isNew?e.id:"")+'</div><div class="row"><button class="btn pri" id="again">再活一次</button><button class="btn" id="share">复制战绩</button></div></div></div>');
    c.onclick=function(ev){if(!ev.target.closest("button,summary")&&skipAll)skipAll()};
    render(c.querySelector(".story"),[{type:"p",t:e.text}],function(){
      c.querySelector(".rest").hidden=false;
      c.appendChild($('<div class="grade">'+gr+'</div>'));setTimeout(sfx.stamp,300);
      if(isNew)setTimeout(function(){toast("🏆 解锁新结局："+e.name)},900);
      c.querySelector("#again").onclick=function(ev){sfx.tap();ripple(this,ev);setTimeout(start,150)};
      c.querySelector("#share").onclick=function(){
        var s="我在《泡面生存模拟器》打出了【"+e.name+"】，评级 "+gr+"：活了 "+Math.min(e.day,R.DAYS)+" 天，剩 "+Math.round(st.money)+" 块。剧情全是 AI 现写的。\n"+location.href.split(/[?#]/)[0];
        (navigator.clipboard?navigator.clipboard.writeText(s):Promise.reject()).then(function(){toast("已复制，去发给朋友")},function(){prompt("复制这段：",s)});
      };
    });
    return c;
  });
}
addEventListener("keydown",function(e){if(e.metaKey||e.ctrlKey||e.altKey)return;var m=document.querySelector(".modal");
  if(e.key==="Escape"&&m){closeM();return}
  if(m){var mb=m.querySelectorAll(".opts button:not([disabled])"),k=+e.key;if(k>=1&&k<=Math.min(9,mb.length)){mb[k-1].click();e.preventDefault()}return}
  var card=app.querySelector(".card:not(.out),.receipt:not(.out),.lock:not(.out)");if(!card)return;
  if(e.key===" "||e.key==="Enter"){if(skipAll){skipAll();e.preventDefault();return}var pri=card.querySelector(".choices .btn.pri");if(pri){pri.click();e.preventDefault()}else if(card.classList.contains("lock")){card.click();e.preventDefault()}return}
  var n=+e.key;if(n>=1&&n<=5){var bs=card.querySelectorAll(".choices button:not(.btn)");if(bs[n-1]){bs[n-1].click();e.preventDefault()}}});
window.addEventListener("error",function(ev){__v8.errs.push(String(ev.message||ev));if(__v8.errs.length>2)return;toast("卡了一下，已帮你回到存档");setTimeout(function(){var s=load();if(s){st=s.st;ui=s.ui||newUi();busy=false;prev=null;buildHud();dockEl.hidden=false;step()}else title()},700)});
title();
})();
