const assert=require('node:assert/strict');
global.window=global;
for(const s of ['phase6-weights','phase6','song-drive'])require('../webapps/assets/'+s+'.js');
const p=VoxMotion6.projector(VoxMotionWeights,25);
assert.equal(p.finish(),null);
const a=new Float32Array(768*25),b=a.slice();
for(let i=0;i<a.length;i++){
  a[i]=Math.cos(i*.271)*.24;
  b[i]=Math.sin(i*.67)*.28;
}
for(let i=0;i<25;i++)p.push(i,a,b,i*768);
const out=p.finish();
assert.equal(out.length,100);
assert(out.every(x=>x>=0&&x<=1));
assert(new Set(out).size>80);
const voice=Array(50).fill(1);
voice[0]=voice[49]=0;
const channels=VoxMotion6.curves(out,voice);
assert.deepEqual(VoxMotion6.curves(null,voice),{});
assert.equal(Object.keys(channels).length,4);
for(const values of Object.values(channels)){
  assert.equal(values[0],0);
  assert.equal(values[49],0);
}
const base={opening:.75,voice:1,pitch:.6,effort:.6,breath:0,spread:.25,round:.1,singerOpen:.55,singerWide:.5};
const narrow={neuralOpen:.25,neuralPress:.24,neuralWide:.24,neuralNarrow:.48};
const wide={neuralOpen:.70,neuralPress:.04,neuralWide:.64,neuralNarrow:.08};
const rig=(song,extra={})=>{
  const w={jawOpen:.21,...extra};VoxSong.apply(w,{...base,...song});
  return w;
};
const big=rig(wide),small=rig(narrow);
assert(big.jawOpen>small.jawOpen);
assert(big._sungWidth>small._sungWidth);
assert(big.mouthPucker<small.mouthPucker);
assert.deepEqual(rig({neuralOpen:.7}),rig({}));
for(const guard of [{_seal:1},{viseme_PP:1},{viseme_FF:1}]){
  assert.deepEqual(rig(wide,guard),rig({},guard));
}
assert.equal(rig(wide,{_seal:1}).jawOpen,0);
for(const pause of [{voice:0},{opening:0}])assert.deepEqual(rig({...wide,...pause}),rig(pause));
console.log('Phase 6 projection, four curves, stops, rests and older projects passed');
