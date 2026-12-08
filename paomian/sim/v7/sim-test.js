// 离线压力测试：node sim-test.js 3000（禁网，只用兜底剧情）
global.fetch=()=>{throw new Error("NO NETWORK IN SIM")};
const F=require('/workspace/work/ghp/paomian/sim/v7/referee.js'),D=require('/workspace/work/ghp/paomian/sim/v7/director.js');
let S=require('/workspace/work/ghp/paomian/sim/story.js');require('/workspace/work/ghp/paomian/sim/chem.js');require('/workspace/work/ghp/paomian/sim/ext.js');D.setV6(S);
const N=+process.argv[2]||1000,ends={};let sells=0,gl=0,gok=0,backs=0,fb=0,acts=0,moves=0,bad=0,gen=0;
(async()=>{for(let g=0;g<N;g++){const st=F.newGame(g+1);let end=null,steps=0;
 while(!end&&steps<60){steps++;const r=await D.nextBeat(st,{offline:1});const b=r.beat;if(!b.choices.length)throw new Error('nochoice');
  if(b.title==='发呆')gen++;
  if(Math.random()<.3){const hand=Object.values(st.items).filter(i=>i.loc==='me').map(i=>i.uid).concat(st.n?['n']:[]);
   const it=hand.length&&Math.random()<.8?hand[Math.floor(Math.random()*hand.length)]:null;const ppl=Object.keys(F.R.PEOPLE);const p=Math.random()<.5?ppl[Math.floor(Math.random()*10)]:null;
   const lent=Object.values(st.items).filter(i=>F.R.PEOPLE[i.loc]&&i.loc!=='矮哲'&&i.loc!=='羊驼');
   const mine=Object.values(st.items).filter(i=>i.loc==='me');
   if(mine.length&&Math.random()<.15){const x=mine[0];const a=await D.act(st,r.ctx,x.uid,null,{offline:1,kind:'sell'});const e=F.checkOps(st,a.ops,a.who,F.shadow(st));if(e.length){bad++;console.log('SELLBAD',e)}F.apply(st,a.ops,a.who);F.noteAct(st);acts++;sells++}
   else if(lent.length&&Math.random()<.4){const x=lent[0];const a=await D.act(st,r.ctx,x.uid,x.loc,{offline:1,kind:'back'});const e=F.checkOps(st,a.ops,a.who.concat([x.loc]),F.shadow(st));if(e.length){bad++;console.log('BACKBAD',e)}F.apply(st,a.ops,a.who);F.noteAct(st);acts++;backs=(backs||0)+1}
   else if(it||p){const a=await D.act(st,r.ctx,it,p,{offline:1}).catch(e=>{throw e});const e=F.checkOps(st,a.ops,a.who,F.shadow(st));if(e.length){bad++;console.log('ACTBAD',e)}F.apply(st,a.ops,a.who);F.noteAct(st);acts++;}
   else{const c=b.choices[Math.floor(Math.random()*b.choices.length)];F.choose(st,b,c)}}
  else{const c=b.choices[Math.floor(Math.random()*b.choices.length)];F.choose(st,b,c)}
  if(st.h<50){F.eatNow(st,'n')||F.eatNow(st,'egg')}
  // 守恒检查
  for(const it of F.R.ITEMS){const x=st.items[it.uid];if(!x||!x.loc)throw new Error('item vanished '+it.uid)}
  if(st.n<0||st.egg<0||st.m<0){bad++;console.log('NEG',st.n,st.egg,st.m)}
  end=F.advance(st);}
 if(!end)throw new Error('noend');ends[end.id]=(ends[end.id]||0)+1;
 gl+=st.goalLog.length;gok+=st.goalLog.filter(x=>x.ok).length;
 moves+=Object.values(st.items).filter(i=>i.hist.length).length}
console.log('sells',sells,'goals',gl,'ok',gok,'backs',backs,ends,'acts',acts,'bad',bad,'idle',gen,'items-with-history/run',(moves/N).toFixed(1));})().catch(e=>{console.error('ERR',e);process.exit(1)});
