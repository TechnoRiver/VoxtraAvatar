// Run from the project root with Node and @napi-rs/canvas.
const assert=require('node:assert/strict');
const {createHash}=require('node:crypto');
const {Image,Path2D,createCanvas}=require('@napi-rs/canvas');
const controls={speaker:'original',headMotion:'normal',hairMotion:'breeze',emotion:'auto',expressionStrength:'90',backdrop:'green'};
global.window=global;
Object.assign(global,{Image,Path2D,document:{createElement:()=>createCanvas(1,1),getElementById:id=>({value:controls[id]})}});
for(const lib of ['portrait-data','imagelip-weights','imagelip-neural','performance','portrait'])
  require('../webapps/assets/'+lib+'.js');
const hash=d=>createHash('sha256').update(d).digest('hex');
(async()=>{
 const stage=createCanvas(540,960),ctx=stage.getContext('2d'),view=VoxPortrait();
 await view.init(stage);
 const {perform,settings}=ImageLipPerformance;
 const raw=(t,opts={},w={})=>perform(t,opts,w);
 assert.equal(settings().intensity,.9);
 controls.hairMotion='gentle';
 const quiet=raw(.68,{singing:true});
 for(const k of ['fringe','side','ends'])assert(quiet[k]===0);
 assert(raw(.68,{singing:false}).fringe!==0);
 controls.hairMotion='breeze';
 assert(raw(.05,{words:[{text:'happy',startMs:0,endMs:320}]}).smile>raw(.05).smile);
 assert(raw(.12,{words:[{text:'伤',startMs:0,endMs:170},{text:'心',startMs:170,endMs:440}]}).smile<0);
 assert.equal(Math.abs(raw(1,{}, {eyeBlinkLeft:1}).gazeX),0);
 const slice=(x,y,w,h)=>hash(ctx.getImageData(x,y,w,h).data);
 function frame(t,w={},fine=true){
   const p=view.draw(w,{time:t,tMs:t*1000,playing:true,accent:.45,emphasis:.48,fine,neural:fine});
   assert.equal(p.gap,0);
   return slice(0,0,540,960);
 }
 const moods=['auto','neutral','happy','excited','sad','confident','serious','romantic','thoughtful'];
 const samples=new Set();
 for(const mode of moods){
   controls.emotion=mode;
   for(let n=0;n<500;n++){
     const v=raw(n*.045,{emphasis:.9});
     assert(Object.values(v).every(Number.isFinite));
     assert(Math.abs(v.turn)<.17&&Math.abs(v.smile)<=1);
   }
   frame(1.29,{viseme_PP:1,jawOpen:.4,_seal:1});
   samples.add(slice(85,297,365,380));
 }
 assert.equal(samples.size,moods.length);
 const a=frame(.86);frame(5.34);assert.equal(frame(.86),a);
 controls.emotion='neutral';controls.headMotion='off';controls.hairMotion='off';
 assert.equal(frame(.1),frame(1.68));
 const locked=frame(.21),fringe=slice(83,231,288,122);
 controls.hairMotion='breeze';
 assert.notEqual(frame(.21),locked);
 assert.notEqual(slice(83,231,288,122),fringe);
 controls.hairMotion='off';controls.headMotion='expressive';
 frame(.24);const shirt=slice(88,730,350,143);
 frame(2.18);assert.notEqual(slice(88,730,350,143),shirt);
 controls.hairMotion='breeze';controls.emotion='happy';
 for(const [w,h] of [[540,960],[640,360]]){
   view.capture(w,h);
   for(const t of [.21,.89,1.56,2.57,3.19,4.65,5.5]){
     controls.speaker=t<3?'original':'mirror';
     frame(t,{},t<2.4);
     const d=ctx.getImageData(0,0,w,h).data;
     for(let y=0;y<h*.62;y+=3)for(let x=0;x<w;x+=3){
       if(y>h*.01&&x>w*.02&&x<w*.98)continue;
       const p=4*(y*w+x);
       assert(d[p]===0&&d[p+1]===255&&d[p+2]===0&&d[p+3]===255,[t,w,x,y,...d.slice(p,p+4)]);
     }
   }
 }
 console.log('9 moods, seals, English and Mandarin cues, replay, wind, breathing, chroma and mirror passed');
})().catch(e=>{console.error(e);process.exitCode=1});
