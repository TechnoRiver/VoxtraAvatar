// Singing motion and the lip contour network. No camera, reference video
// or external runtime is needed once the weights have been fitted.
window.VoxMotion7=(()=>{
  const clip=(x,lo=0,hi=1)=>Math.max(lo,Math.min(hi,x));
  const ease=x=>{x=clip(x);return x*x*(3-2*x)};
  // Serialized into the analysis worker. Project one frame at a time so
  // neither the full audio embedding nor a second encoder is retained.
  function projector(payload,n){
    const W=new Float32Array(Uint8Array.from(atob(payload),c=>c.charCodeAt(0)).buffer);
    const C=26,H=3*C;
    if(W.length!==H*768)throw Error('Incompatible Phase 7 motion weights');
    const y=new Float32Array(n*H),mu=new Float64Array(H),seen=new Uint8Array(n);
    let count=0;
    function push(t,a,b,k){
      if(t>=n||seen[t])return;
      const row=t*H;
      for(let j=0;j<768;j++){
        const v=.63*Math.tanh(3*a[k+j])+.37*Math.tanh(3*b[k+j]);
        for(let h=0;h<3;h++){
          const u=row+h*C,p=(h*768+j)*C;
          for(let c=0;c<C;c++)y[u+c]+=v*W[p+c];
        }
      }
      for(let j=0;j<H;j++)mu[j]+=y[row+j];
      seen[t]=1;count++;
    }
    function finish(){
      if(!count)return null;
      for(let j=0;j<H;j++)mu[j]/=count;
      const out=new Float32Array(n*C);
      for(let i=0;i<n;i++)for(let c=0;c<C;c++){
        let value=0;
        if(seen[i])for(let h=0;h<3;h++)for(let d=-2;d<=2;d++){
          const t=Math.min(n-1,Math.max(0,i+5*h-4+d)),q=h*C+c;
          if(seen[t])value+=(3-Math.abs(d))/9*(y[t*H+q]-mu[q]);
        }
        out[i*C+c]=Math.min(1,Math.max(0,.5+.5*value));
      }
      return out;
    }
    return {push,finish};
  }
  const spec=window.VoxWeights7;
  const keys=spec?.names.map(name=>'face'+name)||[];
  function curves(motion,voice,breath){
    if(!motion?.length||keys.length!==26||motion.length%26)return {};
    const result={},last=motion.length/26-1;
    // Slope-limited Hermite interpolation retains short contacts at 100 Hz.
    const slope=(a,b)=>a*b<=0?0:2*a*b/(a+b);
    keys.forEach((name,c)=>{
      const line=result[name]=new Float32Array(voice.length);
      const at=i=>motion[clip(i,0,last)*26+c];
      for(let i=0;i<line.length;i++){
        const gate=c>=24?clip(voice[i]+(breath?.[i]||0)):clip(voice[i]*3);
        if(!gate){line[i]=.5;continue}
        const t=clip((10*i-12)/20,0,last),l=Math.floor(t),u=t-l;
        const a=at(l),b=at(l+1),d=b-a;
        const m=slope(a-at(l-1),d),n=slope(d,at(l+2)-b);
        const v=a+u*(m+u*(3*d-2*m-n+u*(m+n-2*d)));
        line[i]=clip(.5+(v-.5)*gate);
      }
    });
    return result;
  }
  function valid(s){
    return keys.length===26&&Number.isFinite(s?.faceJaw)&&keys.every(k=>Number.isFinite(s[k]));
  }
  function apply(w,s,free){
    if(!valid(s))return;
    const gate=free*free*ease((s.voice-.10)/.63)*ease(s.opening/.24);
    if(gate<=0)return;
    const v=k=>clip(2*s['face'+k]-1,-1,1);
    // Blend changes into the Phase 6 anchor. Absolute consonant closures
    // and silence remain governed by the phoneme and vocal support masks.
    const open=.5*v('Gap')+.27*v('Jaw')+.15*v('Drop')+.08*v('Pivot');
    const contact=ease((v('Contact')-.05)/.44);
    const hold=ease(v('Sustain')*2);
    const onset=clip(v('Release')-v('Prepare'),-.35,.35);
    const target=clip(.145+.32*open+.044*onset+.025*hold,.012,.353)*(1-.64*contact);
    const change=clip(target-w.jawOpen,-.16,.15);
    w.jawOpen=clip(w.jawOpen+gate*(.32+.26*contact)*change);
    const span=clip(2.8*v('Span'),-1,1);
    const purse=clip(.60*(v('UpperOut')+v('LowerOut'))-.42*span+.35*v('Round'),-.65,.65);
    w.mouthPucker=clip(w.mouthPucker+.085*gate*purse);
    w.mouthFunnel=clip(w.mouthFunnel+.05*gate*purse);
    w._sungWidth=clip((w._sungWidth||0)+.6*gate*span,-1,1);
    for(const [side,k] of [['Left','L'],['Right','R']]){
      const stretch='mouthStretch'+side,smile='mouthSmile'+side,cheek='cheekSquint'+side;
      w[stretch]=clip(w[stretch]+gate*(.12*v('Reach'+k)+.045*span));
      w[smile]=clip((w[smile]||0)+gate*.15*v('Rise'+k));
      w[cheek]=clip((w[cheek]||0)+gate*.055*v('Cheek'+k));
    }
    w._faceGate=gate;
    // Quick win 6: keep upper-lip lift and lower-lip drop as independent controls
    // so preview and High renders (which skip refine()) can use them too.
    w._lipLift=gate*v('Lift');
    w._lipDrop=gate*v('Drop');
  }
  // A second learned model predicts the upper and lower inner boundaries
  // at nine lateral positions. Run once per pose, never once per pixel.
  function decode(s){
    if(!valid(s))return null;
    let x=keys.map(k=>clip(2*s[k]-1,-1,1));
    for(const layer of spec.layers){
      const y=layer.b.slice();
      for(let i=0;i<x.length;i++){
        const row=layer.w[i];
        for(let j=0;j<y.length;j++)y[j]+=row[j]*x[i];
      }
      if(layer!==spec.layers.at(-1))for(let i=0;i<y.length;i++)y[i]=Math.tanh(y[i]);
      x=y;
    }
    return x;
  }
  function refine(w,s,q){
    const g=w._faceGate||0;
    if(!g||q.press>=.999||!valid(s))return null;
    const v=k=>clip(2*s['face'+k]-1,-1,1);
    const profile=decode(s);
    const lift=g*v('Lift'),drop=g*v('Drop');
    q.upper=clip(q.upper+.19*lift-.09*drop,.13,.45);
    q.roll+=g*(1.3*v('Pivot')-.85*v('UpperOut'))-1.7*lift;
    q.smile+=g*4.8*(v('RiseL')+v('RiseR'));
    q.skew=clip(q.skew+g*2.3*(v('RiseL')-v('RiseR')),-2,2);
    q.gap=clip(q.gap+4.6*(drop+lift),0,66);
    return {profile,g,shift:g*clip(6*v('Slide')+2.2*(v('ReachR')-v('ReachL')),-2.6,2.6),
      upperScale:g*clip(.22*v('UpperRoll')+.045*v('UpperOut'),-.12,.12),
      lowerScale:g*clip(.19*v('LowerRoll')+.04*v('LowerOut'),-.12,.12),
      top:g*clip(.55*v('TeethTop'),-.12,.12),base:g*clip(.5*v('TeethBase'),-.11,.11)};
  }
  function edge(a,k,u){
    const x=clip((u+1)*5,0,10),i=Math.floor(x),t=x-i;
    const at=j=>j<=0||j>=10?0:a[k+j-1];
    const p=at(i-1),q=at(i),r=at(i+1),s=at(i+2);
    return q+.5*t*((r-p)+t*((2*p-5*q+4*r-s)+t*(3*(q-r)+s-p)));
  }
  // Retain the source portrait's fitted width. Project only bounded changes
  // in the contour, fading at the corners and during any closing gesture.
  function contour(m,u,base){
    const a=m.profile,top=edge(a,0,u),bottom=edge(a,9,u);
    const scale=Math.max(.4,a[13]-a[4]),fall=ease((1-Math.abs(u))/.27);
    const gap=clip((bottom-top)/scale,0,1.15);
    const mid=(bottom+top-(a[4]+a[13])*(1-u*u))*.5/scale;
    const gain=m.g*fall;
    return [clip(base+.62*gain*clip(gap-base,-.24,.24)),gain*clip(mid,-.11,.11)*.72];
  }
  return {projector,curves,valid,apply,decode,refine,contour};
})();
