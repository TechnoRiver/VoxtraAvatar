const fs=require('fs'),path=require('path');
const web=path.resolve(__dirname,'../../webapps');
const [dest,...sources]=process.argv.slice(2);
if(!dest||sources.length!==9)throw Error('Provide the cache directory and nine videos in the order listed in README.md');
fs.mkdirSync(dest,{recursive:true});
const temp=fs.mkdtempSync(path.join(require('os').tmpdir(),'voxtra-'));
process.on('exit',()=>fs.rmSync(temp,{recursive:true,force:true}));
global.window={};require(web+'/neural/runtime.js');
const blocks={};
window.voxBlock=(k,n,i,b)=>{if(k==='wasm'||k==='speech')(blocks[k]??=new Uint8Array(n)).set(Buffer.from(b,'base64'),i)};
window.speechBlock=(...x)=>window.voxBlock('speech',...x);
require(web+'/neural/part00.js');
for(let i=0;i<6;i++)require(web+'/speech/acoustic'+i+'.js');
fs.writeFileSync(path.join(temp,'ort.cjs'),window.voxOrt);
fs.writeFileSync(path.join(temp,'glue.mjs'),window.voxGlue);
delete global.window;
const ort=require(path.join(temp,'ort.cjs'));
(async()=>{
  ort.env.wasm.numThreads=1;ort.env.wasm.wasmBinary=blocks.wasm;
  ort.env.wasm.wasmPaths={mjs:require('url').pathToFileURL(path.join(temp,'glue.mjs')).href,wasm:'ort-wasm-simd-threaded.wasm'};
  const session=await ort.InferenceSession.create(blocks.speech,{executionProviders:['wasm']});
  console.log(session.inputNames,session.outputNames);
  for(const [idx,src] of sources.entries()){
    const id=idx+1;
    const raw=require('child_process').execFileSync('ffmpeg',['-v','error','-i',src,'-vn','-ar','16000','-ac','1','-f','f32le','-'],{maxBuffer:128*1024*1024});
    const pcm=new Float32Array(raw.buffer,raw.byteOffset,raw.length/4);
    const features=new Float32Array(Math.ceil(pcm.length/320)*1536), step=160000;
    // Match the audio worker’s 10 s blocks with one second of overlap.
    for(let i=0;i<pcm.length;i+=step){
      const start=Math.max(0,i-16000);
      let x=pcm.slice(start,i+step+16000),mean=0,energy=0;
      if(x.length<3200){const padded=new Float32Array(3200);padded.set(x);x=padded;}
      for(const v of x){mean+=v;energy+=v*v;}
      mean/=x.length;
      const sigma=Math.sqrt(Math.max(0,energy/x.length-mean*mean));
      if(sigma>.0008){
        for(let k=0;k<x.length;k++)x[k]=(x[k]-mean)/(sigma+1e-5);
        const result=await session.run({input_values:new ort.Tensor('float32',x,[1,x.length])});
        const [y,a,b]=session.outputNames.map(k=>result[k]);
        if(a.dims[2]!==768||b.dims[2]!==768)throw Error(a.dims);
        for(let k=0;k<y.dims[1];k++){
          const t=start/16+k*20+12;
          if(t<i/16||t>=Math.min(pcm.length,i+step)/16)continue;
          const j=Math.floor(t/20);
          features.set(a.data.subarray(k*768,k*768+768),j*1536);
          features.set(b.data.subarray(k*768,k*768+768),j*1536+768);
        }
      }
      console.log('clip',id,'seconds',i/16000);
    }
    fs.writeFileSync(path.join(dest,id+'.emb'),Buffer.from(features.buffer));
  }
})().catch(e=>{console.error(e);process.exit(1)});
