// Shared by the speech worker and offline evaluation. Retain 12 floats per
// time step instead of retaining the two 768-channel encoder layers.
window.VoxMotion6 = (()=>{
  function projector(payload, frames){
    const bytes=Uint8Array.from(atob(payload),c=>c.charCodeAt(0));
    const weights=new Float32Array(bytes.buffer);
    if(weights.length!==3*1536*4)throw Error('Incompatible singing weights');
    const response=new Float32Array(frames*12),seen=new Uint8Array(frames);
    const mean=new Float64Array(12);
    let count=0;
    function push(t,a,b,i){
      if(t>=frames||seen[t])return;
      const out=t*12;
      // Each tap predicts opening, near-contact, width and narrowing.
      for(let j=0;j<1536;j++){
        const v=Math.tanh(3*(j<768?a[i+j]:b[i+j-768]));
        for(let h=0;h<3;h++){
          const q=out+4*h, k=j*4+h*6144;
          response[q]+=v*weights[k];
          response[q+1]+=v*weights[k+1];
          response[q+2]+=v*weights[k+2];
          response[q+3]+=v*weights[k+3];
        }
      }
      for(let c=0;c<12;c++)mean[c]+=response[out+c];
      seen[t]=1;count++;
    }
    function finish(){
      const out=new Float32Array(frames*4);
      if(!count)return null;
      for(let i=0;i<12;i++)mean[i]/=count;
      const bias=[.4,.16,.45,.18];
      for(let t=0;t<frames;t++)for(let c=0;c<4;c++){
        let y=bias[c];
        for(let h=0;h<3;h++){
          const channel=h*4+c;
          for(let d=-2;d<=2;d++){
            const f=Math.min(frames-1,Math.max(0,t-3+h*4+d));
            if(seen[f])y+=(3-Math.abs(d))/9*(response[12*f+channel]-mean[channel]);
          }
        }
        out[t*4+c]=Math.max(0,Math.min(1,y));
      }
      return out;
    }
    return {push,finish};
  }
  function curves(motion,voice){
    if(!motion?.length||motion.length%4)return {};
    const result={},keys=['neuralOpen','neuralPress','neuralWide','neuralNarrow'];
    const n=motion.length/4;
    for(let c=0;c<4;c++){
      const a=result[keys[c]]=new Float32Array(voice.length);
      for(let i=0;i<a.length;i++){
        if(!voice[i])continue;
        const t=Math.max(0,Math.min(n-1,(10*i-12)/20));
        const l=Math.floor(t),r=Math.min(n-1,l+1);
        a[i]=motion[l*4+c]*(1-t+l)+motion[r*4+c]*(t-l);
      }
    }
    return result;
  }
  return {projector,curves};
})();
