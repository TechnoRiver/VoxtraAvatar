// Run in Node with @napi-rs/canvas. No song or network access is needed.
const {Image,Path2D,createCanvas}=require('@napi-rs/canvas');
const assert=require('node:assert/strict');
const controls={speaker:{value:'original'},headMotion:{value:'off'},backdrop:{value:'green'}};
global.window=global;
Object.assign(global,{Image,Path2D,document:{createElement:()=>createCanvas(1,1),getElementById:id=>controls[id]}});
for(const mod of ['portrait-data','imagelip-weights','imagelip-neural','phase7-weights','phase7','song-drive','portrait'])
  require('../webapps/assets/'+mod+'.js');
const model=VoxMotion7;
const p=model.projector(VoxWeights7.weights,32);
assert.equal(p.finish(),null);
for(let i=0;i<32;i++){
  const a=Float32Array.from({length:768},(_,k)=>Math.sin(.15*k+.3*i)*.2);
  const b=Float32Array.from({length:768},(_,k)=>Math.cos(.47*k-.6*i)*.3);
  p.push(i,a,b,0);
}
const motion=p.finish();
assert.equal(motion.length,32*26);
const voice=Array(64).fill(1);
voice[0]=voice[63]=0;
const lines=model.curves(motion,voice);
assert.equal(Object.keys(lines).length,26);
for(const a of Object.values(lines)){
  assert(a.every(x=>x>=0&&x<=1));
  assert.equal(a[0],.5);assert.equal(a.at(-1),.5);
  assert(new Set(a).size>5);
}
const old={opening:.7,voice:1,pitch:.6,effort:.5,breath:0,spread:.2,round:.14,neuralOpen:.55,neuralPress:.12,neuralWide:.49,neuralNarrow:.16};
const song={...old,...Object.fromEntries(Object.entries(lines).map(([name,v])=>[name,v[27]])),
  faceLift:.64,faceDrop:.72,faceSlide:.54,faceTeethTop:.61,facePrepare:.53};
const rig=(s,extra={})=>{
  const w={jawOpen:.22,viseme_aa:.65,...extra};VoxSong.apply(w,s);return w;
};
for(const stop of [{_seal:1},{viseme_PP:1},{viseme_FF:1}])
  assert.deepEqual(rig(song,stop),rig(old,stop));
assert.deepEqual(rig({...song,voice:0}),rig({...old,voice:0}));
assert.deepEqual(rig({...song,faceSpan:NaN}),rig(old));
assert.equal(model.decode(old),null);
const w=rig(song);
assert(w._faceGate>0);
assert.equal(model.decode(song).length,18);
assert.notDeepEqual(model.decode(song),model.decode({...song,faceLift:.33}));
for(const v of [0,.5,1]){
  const synthetic=Object.fromEntries(Object.keys(lines).map(k=>[k,v]));
  const ref=model.refine(w,synthetic,{upper:.23,skew:0,roll:0,smile:0,gap:44,press:0});
  for(let i=-100;i<=100;i++){
    const [gap,mid]=model.contour(ref,i/100,1-(i/100)**2);
    assert(gap>=0&&gap<=1&&Math.abs(mid)<.1);
  }
}
(async()=>{
  const stage=createCanvas(540,960),ctx=stage.getContext('2d'),view=VoxPortrait();
  await view.init(stage);
  view.setPreset('close');view.capture(540,960);
  const render=(weights,s,neural)=>{
    view.draw(weights,{song:s,singing:true,neural,fine:true,time:1.1,playing:true,emphasis:.7});
    return Buffer.from(ctx.getImageData(0,0,540,960).data);
  };
  // Keep every other control fixed and isolate the spatial decoder.
  const hq=render(w,song,true),control=render(w,old,true);
  assert(!hq.equals(control));
  assert(hq.equals(render(w,song,true)));
  assert(render(w,song,false).equals(render(w,old,false)));
  const sealed=rig(song,{_seal:1});
  assert(render(sealed,song,true).equals(render(sealed,old,true)));
  assert.deepEqual([...hq.subarray(0,4)],[0,255,0,255]);
  console.log('26 controls, 18 contour values, contact guards, legacy fallback, HQ pixels and chroma passed');
})().catch(e=>{console.error(e);process.exitCode=1});
