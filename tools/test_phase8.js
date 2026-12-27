// Run with Node 20+. Optional argument: path to a Phase 7 app folder.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
global.window=global;
global.VoxPortrait=()=>({draw(){}});
for(const n of ['neural/pinyin','neural/mandarin','neural/dictionary','assets/singing','assets/song-drive','assets/singing8','assets/imagelip-weights','assets/imagelip-neural'])
 require('../webapps/'+n+'.js');
function read(dir){
 const html=fs.readFileSync(path.resolve(dir,'webapps/voxtraml-studio.html'),'utf8');
 const part=(a,b)=>html.slice(html.indexOf(a),html.indexOf(b,html.indexOf(a)));
 return new Function(part('const NS =','const SAMPLE_XML=')+part('const Portrait =','const FORMANT_TABLE =')+
   part('function analyze(pcm16k','async function buildFromSelection()')+
   'return {analyze,info:phInfo,english:transcriptPhonemes,Portrait,acousticSegments,buildItems}')();
}
const app=read(path.resolve(__dirname,'..'));
const {info,english}=app;
const frames=Array.from({length:300},(_,i)=>({
  f0:280*2**(.045*Math.sin(2*Math.PI*5*i/100)),rms:.3,rmsN:.8,voiced:true,silent:false,
  zcr:.1,periodicity:.96,flat:.01,low:.48,midL:.33,midH:.13,high:.06,resonance:.42
}));
for(const i of [151,152])frames[i].f0*=2;
const A={frames,hopMs:10},M=VoxSinging8.measure(A);
assert(Math.max(...M.vib)>.25);
assert(Math.max(...M.pitch.slice(50,250))-Math.min(...M.pitch.slice(50,250))<.2);
const scaled=VoxSinging8.measure({frames:frames.map(f=>({...f,rms:f.rms*.45}))});
for(let i=0;i<frames.length;i++)assert(Math.abs(M.intensity[i]-scaled.intensity[i])<1e-5);
const lines={A,M,english,info,total:3000,start:0,full:3000};
const song=VoxSinging8.align({...lines,input:'[00:00.10]<00:00.100>my <00:01.000>time\n[00:02.90]'});
assert.equal(song.words.length,2);
const times=song.segs.filter(p=>p.word===1);
assert.deepEqual(times.map(t=>t.ipa),['t','aɪ','m']);
assert(Math.abs(times[0].startMs-1000)<85&&times[1].endMs-times[1].startMs>1350);
const controls=VoxSinging8.curves(A,song.segs,info,null,null,M);
for(const x of Object.values(controls))assert(x.every(y=>Number.isFinite(y)&&y>=0&&y<=1));
assert(controls.glide[180]<.01&&Math.max(...controls.glide.slice(240))>.65);
const seal={_seal:1,viseme_PP:1,jawOpen:0};
VoxSinging8.apply(seal,Object.fromEntries(Object.entries(controls).map(([k,a])=>[k,a[180]])));
assert.equal(seal.jawOpen,0);
const zh=VoxSinging8.align({...lines,input:'[00:00.00]我爱你\n[00:02.00]',mandarin:true});
assert.equal(zh.words.length,3);
assert(zh.segs.at(-1).ipa==='sil'&&zh.segs.at(-1).startMs===2000);
const scores=new Float32Array(150*32),vocab="____|ETAONIHSRDLUMWCFGYPBVK'XJQZ";
for(let i=0;i<150;i++)scores[32*i]=8;
Array.from('MY|TIME').forEach((c,i)=>scores[32*[5,10,46,50,54,122,125][i]+vocab.indexOf(c)]=15);
const plain=VoxSinging8.align({...lines,input:'my time',scores});
assert(plain.forced===1&&plain.segs.find(p=>p.word===1).startMs>820);
console.log('Phase 8: pitch, vibrato, gain, English CTC, Mandarin, word hints, sustained glide and seal passed.');
if(process.argv[2]){
 const old=read(process.argv[2]);
 const pcm=Float32Array.from({length:48000},(_,i)=>i%7100<1200?0:.3*Math.sin(i*.088)+.1*Math.sin(i*.26));
 const prev=old.analyze(pcm,false),now=app.analyze(pcm,false);
 assert.deepEqual(prev,now);
 assert.deepEqual(old.acousticSegments(prev),app.acousticSegments(now));
 let count=0;
 for(const [txt,mandarin] of [['Please bring my blue folder over when you leave.',false],['明天我们一起去看电影。',true]]){
   const w=mandarin?VoxMandarin.words(txt):english(txt);
   let end=0;
   const phonemes=w.flatMap((q,word)=>q.phs.map(ipa=>{
     const startMs=end;end+=info(ipa).dur;
     return {ipa,word,startMs,endMs:end,seal:info(ipa).seal};
   }));
   assert.deepEqual(old.buildItems(phonemes,end,w),app.buildItems(phonemes,end,w));
   for(const fine of [false,true])for(let t=0;t<=end;t+=1000/60){
     const opts={singing:false,song:null,phonemes,tMs:t,time:t/1000,energy:.45+.4*Math.sin(t/100),playing:true,
        style:'conversational',fps:60,snap:true,fine,neural:fine};
     for(const api of [old,app])api.Portrait.update({},{AU12:.13,AU06:.09},opts);
     assert.deepEqual(old.Portrait.getParams().morphs,app.Portrait.getParams().morphs);count++;
   }
 }
 console.log(count,'speech frames identical across English and Mandarin fixtures, preview and HQ. Speech analysis and segments identical.');
}
