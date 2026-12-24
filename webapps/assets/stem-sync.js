// Offset is the song sample occupied by stem sample zero. Positive = trimmed intro.
// Coarse PHAT correlation, then independent full-rate checks across the song.
window.VoxStemSync=(()=>{
  function estimate(main,voice,sr,fftFactory){
    const fail=reason=>({ok:false,reason});
    const len=Math.min(main.length,voice.length);
    if(len<sr*.32)return fail('The overlap is too short');
    const stride=Math.max(1,Math.round(sr/2400),Math.ceil((main.length+voice.length)/4194304));
    function down(a){
      const v=new Float32Array(Math.floor(a.length/stride));
      for(let i=0;i<v.length;i++){
        let sum=0;
        for(let j=i*stride;j<(i+1)*stride;j++)sum+=a[j];
        v[i]=sum/stride;
      }
      return v;
    }
    const song=down(main),stem=down(voice);
    const plans=new Map();
    function correlate(x,y,min,max){
      const N=2**Math.ceil(Math.log2(x.length+y.length));
      let fft=plans.get(N);
      if(!fft){fft=fftFactory(N);plans.set(N,fft)}
      const a=new Float32Array(N),b=new Float32Array(N),c=new Float32Array(N),d=new Float32Array(N);
      a.set(x);c.set(y);fft(a,b,false);fft(c,d,false);
      for(let i=0;i<N;i++){
        const r=a[i]*c[i]+b[i]*d[i],q=b[i]*c[i]-a[i]*d[i];
        const inv=1/Math.sqrt(1e-9+r*r+q*q);
        a[i]=r*inv;b[i]=q*inv;
      }
      fft(a,b,true);
      let lag=0,peak=0,energy=0,next=0;
      for(let k=min;k<=max;k++){
        const u=Math.abs(a[(k+N)%N]);
        energy+=u*u;if(u>peak){peak=u;lag=k}
      }
      for(let k=min;k<=max;k++)if(Math.abs(k-lag)>4)next=Math.max(next,Math.abs(a[(k+N)%N]));
      return {lag,ratio:peak/(next+1e-10),snr:peak/Math.sqrt(energy/(max-min+1)+1e-15)};
    }
    const overlap=Math.floor(Math.min(2*sr,.45*len)/stride);
    const rough=correlate(song,stem,overlap-stem.length,song.length-overlap);
    const base=rough.snr>6?rough.lag:0;
    const lo=Math.max(0,-base),hi=Math.min(stem.length,song.length-base);
    const win=Math.min(Math.round(.76*sr/stride),Math.floor((hi-lo)/3));
    if(win<48)return fail('Insufficient overlap');
    const blocks=[];
    for(let start=lo;start+win<=hi;start+=win){
      let power=0;
      for(let j=start;j<start+win;j++)power+=stem[j]**2;
      blocks.push({start,power});
    }
    const peak=Math.max(...blocks.map(b=>b.power));
    if(!(peak>1e-9))return fail('No audible vocal found');
    const anchors=[];
    const count=Math.min(blocks.length,18);
    for(let j=0;j<count;j++){
      const group=blocks.slice(Math.floor(j*blocks.length/count),Math.floor((j+1)*blocks.length/count));
      const {start,power}=group.sort((a,b)=>b.power-a.power)[0];
      if(power<peak*.003)continue;
      const margin=Math.min(Math.floor(sr*.55/stride),Math.floor(win*.75));
      const a=Math.max(0,start+base-margin),b=Math.min(song.length,start+base+win+margin);
      const local=correlate(song.subarray(a,b),stem.subarray(start,start+win),0,b-a-win);
      if(local.snr<4.6||local.ratio<1.07)continue;
      const center=(start+win*.5)*stride|0,offset=(a+local.lag-start)*stride;
      const half=Math.floor(win*stride*.45);
      let best=0,lag=0;
      // Compare the local peak with the full-track peak to reject harmonic aliases.
      const hints=rough.snr>12&&rough.ratio>1.4?[offset,base*stride]:[offset];
      for(const hint of new Set(hints))for(let k=hint-stride;k<=hint+stride;k++){
        if(center-half+k<0||center+half+k>=main.length)continue;
        let x=0,y=0,xy=0;
        for(let i=center-half;i<center+half;i+=3){
          const u=main[i+k],v=voice[i];x+=u*u;y+=v*v;xy+=u*v;
        }
        const q=Math.abs(xy)/Math.sqrt(x*y+1e-18);
        if(q>best){best=q;lag=k}
      }
      if(best>.14)anchors.push({center,lag,best});
    }
    const median=x=>x.sort((a,b)=>a-b)[x.length>>1];
    if(!anchors.length)return fail('No matching waveform found');
    const med=median(anchors.map(a=>a.lag));
    const fixed=anchors.filter(a=>Math.abs(a.lag-med)<sr*.00035);
    if(rough.snr>7&&rough.ratio>1.14&&Math.abs(base*stride-med)<sr*.002&&
       fixed.length>=Math.max(1,Math.ceil(.75*anchors.length))&&(fixed.length>1||fixed[0].best>.55)){
      return {ok:true,offset:median(fixed.map(a=>a.lag)),slope:0,checks:fixed.length};
    }
    // Fit a small uniform clock mismatch only if independent anchors span
    // most of the overlap. Discontinuous edits must not be silently stretched.
    if(anchors.length>=5){
      const slopes=[];
      for(const a of anchors)for(const b of anchors)if(b.center-a.center>sr*2)slopes.push((b.lag-a.lag)/(b.center-a.center));
      const slope=median(slopes);
      const offset=median(anchors.map(a=>a.lag-slope*a.center));
      const fit=anchors.filter(a=>Math.abs(a.lag-slope*a.center-offset)<sr*.002);
      if(fit.length>=.8*anchors.length && fit.at(-1).center-fit[0].center>.55*(hi-lo)*stride&&
          Math.abs(slope)<=.002 && (Math.abs(slope)*len>sr*.001||rough.ratio>1.15))
        return {ok:true,offset:Math.round(offset),slope,checks:fit.length};
    }
    return fail('Ambiguous match or inconsistent timing');
  }
  function slice(stem,start,end,offset,slope=0){
    if(!slope)return window.VoxSinging.sliceStem(stem,start,end,offset);
    const out=new Float32Array(end-start);
    let overlap=false;
    for(let i=0;i<out.length;i++){
      const p=(start+i-offset)/(1+slope),k=Math.floor(p),f=p-k;
      if(k>=0&&k<stem.length){
        overlap=true;out[i]=stem[k]+f*((stem[k+1]??stem[k])-stem[k]);
      }
    }
    if(!overlap)throw Error('Selection does not overlap the vocal stem.');
    return out;
  }
  async function match(main,stem,sr,fft){
    const code='const estimate='+estimate.toString()+';onmessage=({data})=>postMessage(estimate(data.a,data.b,data.sr,'+fft.toString()+'));';
    const url=URL.createObjectURL(new Blob([code],{type:'text/javascript'}));
    let worker;
    try{
      worker=new Worker(url);
      return await new Promise((resolve,reject)=>{
        worker.onmessage=e=>resolve(e.data);
        worker.onerror=e=>reject(Error(e.message||'Alignment worker failed'));
        worker.postMessage({a:main,b:stem,sr});
      });
    }finally{worker?.terminate();URL.revokeObjectURL(url)}
  }
  return {estimate,slice,match};
})();
