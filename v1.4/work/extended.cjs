'use strict';
const fs=require('node:fs'),assert=require('node:assert/strict'),R=require('./engine');
const {parseBatch,asRating,ratingLabel}=Function('R',fs.readFileSync('ratings.js','utf8')+';return {parseBatch,asRating,ratingLabel}')(R);
const now=1800000000000,info=[],totals={rounds:0,teams:0,draws:0};
const stat=(k,v)=>{info.push({test:k,result:v});console.log('PASS',k,v)};
const seedState=(desc,n,seed,single=false)=>{
 const v=R.create(desc,R.defaults(),now);v.seed=seed;
 for(let i=0;i<n;i++)R.add(v,{name:'球友'+String(i+1),sex:i<(n===6?4:2)?'M':'F'},now);
 if(single)v.cfg.courts[0].mode='s';return v;
};
const assign=(state,vals)=>state.players.forEach((q,i)=>Object.assign(q,asRating(String(vals[i]))));
const templateCycle=(state,steps,mins,one=false)=>{
 let at=now;
 for(let i=0;i<steps;i++){
   R.tick(state,at);
   const games=R.draw(state,at);
   assert.equal(games.length,1);
   assert.equal(games[0].teams[0].length,one?1:2);
   assert.equal(R.validate(state,games),'');
   assert.equal(R.begin(state,games,at),'');
   at+=mins*R.MIN;
   R.finish(state,0,at);
   const counts=state.players.map(x=>x.games);
   assert.ok(Math.max(...counts)-Math.min(...counts)<=1);
   totals.rounds++;totals.teams+=2;
 }
 totals.draws++;
};
function gradeTests(){
 const steps=['0.5','1','1.5','2','2.5','3','3.5','4','4.5','5','5.5','6','6.5','7','8','9'];
 const labels='零基础 入门水平 初学水平 进阶初学 基础成型 中下水平 中等水平 中上水平 中高水平 业余进阶 业余高手 业余精英 业余准顶尖 业余顶尖 省队退役 国手级'.split(' ');
 assert.deepEqual(R.flashGrades.map(g=>g.slice(0,2)),steps.map((x,i)=>['L'+x,labels[i]]));
 for(let i=0;i<16;i++){
   const x=steps[i],expect={rating:{type:'sd',value:'L'+x},skill:0};
   for(const t of ['L'+x,'l'+x,'闪动'+x,'闪动L'+x,'闪动评级：'+x,labels[i]]){
     const p=asRating(t);
     assert.deepEqual(p,expect);assert.ok(R.validRating(p));assert.ok(ratingLabel(p,true).includes(labels[i]));
   }
   assert.deepEqual(asRating('L'+x+'@3.3'),{...expect,skill:3.3});
   const p=parseBatch('甲 女 L'+x)[0];assert.deepEqual(p.rating,expect.rating);
   assert.equal(parseBatch('姓名,性别,评级体系,等级\n小王,女,闪动,'+x)[0].rating.value,'L'+x)
 }
 for(const t of ['L0','L-1','L3.7','L7.5','L8.5','L10','闪动2.3','闪动A','闪动0','L9@10.1','L3@5.55'])assert.throws(()=>asRating(t));
 for(const t of ['0.5','10.2','3.55','-1','三点五','中羽10.1'])assert.throws(()=>asRating(t));
 for(let i=10;i<=100;i++)assert.equal(asRating(String(i/10)).skill,i/10);
 assert.equal(asRating('3.5').rating,null);assert.equal(asRating('L3.5').rating.value,'L3.5');
 for(const [i,n] of ['国三','国二','国一','健将','国际健将'].entries())assert.equal(asRating(n).rating.value,R.proGrades[i]);
 assert.deepEqual(parseBatch('1、2、3、4').map(p=>p.name),['1','2','3','4']);
 assert.deepEqual(parseBatch('1 2 3 4').map(p=>p.name),['1','2','3','4']);
 assert.deepEqual(parseBatch('甲 乙 丙 丁').map(p=>p.name),['甲','乙','丙','丁']);
 assert.deepEqual(parseBatch('1、甲 男 3.5\n2、乙 女 Ｌ３．５\n3、丙 男 运动健将\n4、丁').map(p=>ratingLabel(p)),['中羽 3.5','闪动 L3.5','运动健将','未评级']);
 const v=seedState('同一体系',4,42);
 assign(v,['L0.5','L2','L6.5','L8']);assert.equal(R.assessed(v).mode,'sd');
 assert.deepEqual(Object.values(R.assessed(v).scores),[0.5,2,6.5,8]);v.cfg.pref='skill';v.cfg.balance=100;
 const teamScores=R.draw(v,now)[0].teams.map(group=>group.reduce((n,id)=>n+R.assessed(v).scores[id],0));
 assert.deepEqual(teamScores,[8.5,8.5]);
 assign(v,['国三','国一','运动健将','国际健将']);assert.equal(R.assessed(v).mode,'pro');
 assert.deepEqual(Object.values(R.assessed(v).scores),[1,3,4,5]);
 assign(v,['L3.5','3.5','国一@8.5','']);const a=R.assessed(v);
 assert.deepEqual(a.uncalibrated,[1]);assert.deepEqual(Object.values(a.scores),[6,3.5,8.5,6]);
 const old={rating:{type:'sd',value:'旧标签'},skill:0};assert.equal(R.validRating(old),false);assert.equal(R.validRating(old,true),true);
 stat('三套评级及交叉匹配','闪动 16 档逐一核对，91 个中羽数值，5 种专业等级，异常值拦截及跨体系参考分');
}
gradeTests();
let random=9461;
const rand=k=>{random=(Math.imul(1664525,random)+1013904223)>>>0;return Math.floor((random/4294967296)*k)};
for(const [type,sd,expect] of [['自由双打',false,15],['混双＋男双',false,14],['自由双打',true,15],['混双＋男双',true,14]]){
 let exceptions=[];
 for(let i=0;i<500;i++){
   const v=seedState(type,6,i);
   if(expect===14)v.cfg.courts[0].d=['MM','XX'];
   assign(v,v.players.map(()=>sd?R.flashGrades[rand(16)][0]:(10+rand(91))/10));
   templateCycle(v,9,[0.01,5,8,15,22][i%5]);
   const covered=Object.keys(R.relations(v).pairs).length;
   assert.ok(v.players.every(p=>p.games===6&&p.skips===3&&p.peak<=2));
   if(covered!==expect)exceptions.push([i,covered]);
 }
 assert.equal(exceptions.length,0);
 stat(type+' · '+(sd?'闪动':'中羽'),{seeds:500,full:500-exceptions.length,first:exceptions.slice(0,3)});
}
for(const mins of [0.01,4,10,15,21]){
 for(let i=0;i<100;i++){
   const v=seedState('单打',4,i,true);
   assign(v,v.players.map(()=>R.flashGrades[rand(16)][0]));
   templateCycle(v,6,mins,true);
   assert.ok(v.players.every(x=>x.games===3&&x.skips===3));
   assert.equal(Object.keys(R.relations(v).opps).length,6);
 }
}
stat('4人单打','5 种时长，500 组，6 轮每人 3 场，覆盖全部 6 对');
console.log(totals);
fs.writeFileSync('extended.json',JSON.stringify({totals,info},null,2))
