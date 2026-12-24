// Node 20+. Test the Studio code with known signals and no browser or network.
const fs=require('node:fs'),assert=require('node:assert/strict');
process.chdir(__dirname+'/..');
global.window=global;
for(const n of ['neural/runtime','neural/pinyin','neural/mandarin','neural/dictionary','assets/singing'])
  require('../webapps/'+n+'.js');
const html=fs.readFileSync('webapps/voxtraml-studio.html','utf8');
const section=(a,b)=>html.slice(html.indexOf(a),html.indexOf(b,html.indexOf(a)));
const code=section('const NS =','const SAMPLE_XML=')+section('function analyze(pcm16k','async function buildFromSelection()');
const {generateVoxtraml,analyze,info,english,islands,buildItems,classify}=new Function(code+
  'return {generateVoxtraml,analyze,info:phInfo,english:transcriptPhonemes,islands,buildItems,classify}')();
const solve=new Function(section('const clamp = (v, a, b)','// Continuous speech targets')+
  section('const W = {};        // final','const view = VoxPortrait')+'return computeMorphs')();
const tokens=s=>VoxMandarin.words(s).map(w=>w.codes.join('')).join('');
assert.equal(tokens('你好'),'ni↗xau↓');
assert.equal(tokens('音乐'),'i→nɥe↘');
assert.equal(tokens('女儿'),tokens('nü3 er2'));
assert.equal(tokens('银行'),'i↗nxa↗ŋ');
assert.equal(tokens('我爱你'),tokens('wo3 ai4 ni3'));
assert.equal(tokens('不是'),tokens('bu2 shi4'));
for(const char of Object.keys(voxPinyin.characters)){
  if(!/\p{Script=Han}/u.test(char))continue;
  for(const code of tokens(char))assert(Number.isInteger(voxVocab[code]),char+' '+code);
}
for(const phrase of Object.keys(voxPinyin.phrases)){
  for(const code of tokens(phrase))assert(Number.isInteger(voxVocab[code]),phrase+' '+code);
}
console.log('Chinese dictionary, tone changes and neural vocabulary checked');
const singer=Float32Array.from({length:16000*4},(_,i)=>{
  const t=i/16000;
  return (t<.35 || (t>1.5&&t<2.4) || t>3.7)?0:.4*Math.sin(2*Math.PI*t*(t<2?660:220));
});
const samples=Float32Array.from({length:24000*4},(_,i)=>.2*Math.sin(2*Math.PI*i*110/24000));
const A=analyze(singer,true);
assert(Math.abs(A.frames[75].f0-660)<3);
assert(Math.abs(A.frames[300].f0-220)<2);
assert(A.frames[190].silent);
const clip=VoxSinging.sliceStem(singer,16000,48000,16000);
assert.deepEqual(clip,singer.slice(0,32000));
assert.deepEqual(VoxSinging.sliceStem(singer,0,16000,-8000),singer.slice(8000,24000));
assert.throws(()=>VoxSinging.sliceStem(singer,0,100,200));
assert(VoxSinging.acoustic(A,classify).some(p=>p.ipa==='sil'&&p.startMs<=1900&&p.endMs>=1900));
assert.equal(VoxSinging.lines('[00:04]first\n[00:05.20]yes\n[00:06.6]last',5200,1300,7000)[0].text,'yes');
for(const mandarin of [false,true]){
  const input=mandarin?'[00:00.00]妈\n[00:02.00]爱你':'[00:00.00]my\n[00:02.00]blue sky';
  const {segs,words}=VoxSinging.align({input,mandarin,A,english,info,islands,start:0,total:4000,full:4000});
  const at=t=>segs.find(s=>s.startMs<=t&&s.endMs>t);
  assert.equal(at(1950).ipa,'sil');
  assert.equal(at(360).ipa,'m');
  assert(at(360).endMs-at(360).startMs<100);
  assert(at(900).endMs-at(900).startMs>900);
  assert.equal(at(3800).ipa,'sil');
  const items=buildItems(segs,4000,words);
  const res=generateVoxtraml({singing:true,mandarin,aligned:{items,totalMs:4000,samples},
    measured:{rms:A.frames.map(f=>f.rmsN),f0:A.frames.map(f=>f.f0)},title:'Vocal timing check',mode:'hybrid',visemeSet:'arkit-52'});
  assert(res.xml.includes('role="singing" lang="'+(mandarin?'zh-CN':'en-US')+'"'));
  assert(!res.xml.includes('NaN'));
  const phones=items.flatMap(p=>p.words||[]).flatMap(w=>w.syllables).flatMap(s=>s.phonemes);
  const pose=t=>({...solve({},{},0,{singing:true,playing:true,phonemes:phones,tMs:t,energy:A.frames[Math.floor(t/10)].rmsN})});
  assert(pose(375).jawOpen<.01);
  assert(pose(900).jawOpen>.1);
  assert(pose(1950).jawOpen<.01);
  for(let t=0;t<4000;t+=20)assert(Object.values(pose(t)).every(x=>x>=0&&x<=1));
  if(process.argv[2])fs.writeFileSync(process.argv[2]+'/'+(mandarin?'zh':'en')+'.voxtraml',res.xml);
  console.log(mandarin?'Mandarin':'English',words.map(w=>w.text).join(' '),'vowels, closures and rests verified');
}
