// Quick wins 1-8: deterministic, media-time lip-sync refinements.
// Every function here is a pure function of the project timeline, so preview,
// seeks and out-of-order frame export all produce identical results.
window.VoxQuickWins=(()=>{
  const STEP=10;
  const clamp=(x,a=0,b=1)=>Math.max(a,Math.min(b,x));
  const ease=x=>{x=clamp(x);return x*x*(3-2*x)};
  const bell=x=>{x=clamp(x);return .5+.5*Math.cos(Math.PI*x)};

  // ---------------------------------------------------------------- item 1
  // Asymmetric attack/release follower, evaluated causally on the 10 ms grid.
  const TAU={close:.030,open:.075,sealRise:.028,sealFall:.055};
  const MOUTH=k=>k==='jawOpen'||k.startsWith('mouth')||k.startsWith('viseme_')||k==='_lipLift'||k==='_lipDrop';
  const SIGNED=new Set(['_lipLift','_lipDrop']);
  const SEAL_KEYS=new Set(['viseme_PP','mouthPressLeft','mouthPressRight','mouthRollUpper','mouthRollLower']);
  function follow(track,n){
    const keys=new Set();
    // Only mouth/jaw articulation is followed. Upper-face controls (brows, cheeks,
    // blinks) and signed auxiliary controls (_sungWidth, _vowelLift, ...) keep
    // their original per-frame values.
    for(const w of track)for(const k in w)if(MOUTH(k))keys.add(k);
    const list=[...keys],out=track.map(()=>({}));
    const dt=STEP/1000;
    for(const k of list){
      let y=track[0]?.[k]||0;
      for(let i=0;i<n;i++){
        const src=track[i],x=src?.[k]||0;
        if(i>0&&!src){y=0;out[i][k]=0;continue}
      if(i>0&&src){
          const rising=x>y;
          let tau;
          if(SEAL_KEYS.has(k))tau=rising?TAU.sealRise:TAU.sealFall;
          else if(!rising){
            const closing=(src._seal||0)>.3||(src.viseme_PP||0)>.3||(src._rest||0)>.5;
            tau=closing?TAU.close:Math.min(.045,TAU.close*1.4);
          }else tau=TAU.open;
          y+=(x-y)*(1-Math.exp(-dt/tau));
        }else if(i>0){/* keep */}
        out[i][k]=y;
      }
    }
    return {keys:list,frames:out};
  }
  // Read the precomputed follower at an arbitrary time. Full seals stay exact.
  function applyFollow(W,F,tMs){
    if(!F||!F.frames.length)return W;
    if((W._seal||0)>=.999)return W;
    const x=clamp(tMs/STEP,0,F.frames.length-1),i=Math.floor(x),j=Math.min(F.frames.length-1,i+1),u=x-i;
    const a=F.frames[i],b=F.frames[j];
    const seal=clamp(W._seal||0);
    for(const k of F.keys){
      const v=(a[k]||0)*(1-u)+(b[k]||0)*u;
      // Blend toward the followed value, but keep deliberate seals crisp.
      const mix=SEAL_KEYS.has(k)?0:1-seal;
      const y=(W[k]||0)+(v-(W[k]||0))*mix;
      W[k]=SIGNED.has(k)?clamp(y,-1,1):clamp(y);
    }
    return W;
  }

  // ---------------------------------------------------------------- item 3
  // Vibrato: band-pass log2(F0) around 4-7 Hz on sustained voiced notes.
  function vibratoTrack(f0,n,hints){
    const L=new Float64Array(n),voiced=new Uint8Array(n);
    for(let i=0;i<n;i++){const f=f0(i*STEP);if(f>45){L[i]=Math.log2(f);voiced[i]=1}}
    // Fill short unvoiced gaps inside a note by holding neighbours.
    const sm=new Float64Array(n);
    for(let i=0;i<n;i++){let s=0,c=0;for(let d=-2;d<=2;d++){const j=i+d;if(j>=0&&j<n&&voiced[j]){s+=L[j];c++}}sm[i]=c?s/c:NaN}
    // Sustained runs: contiguous voiced spans longer than 400 ms.
    const sustain=new Float64Array(n);
    for(let i=0;i<n;){
      if(!voiced[i]){i++;continue}
      let j=i;while(j<n&&(voiced[j]||voiced[j+1]&&j+1<n))j++;
      const len=(j-i)*STEP;
      if(len>=400)for(let k=i;k<j;k++){
        const t=(k-i)*STEP,u=(j-1-k)*STEP;
        sustain[k]=ease(t/120)*ease(u/120);
      }
      i=j;
    }
    // Zero-phase band-pass: centred moving averages (low ~3.2 Hz removed, high >8 Hz removed).
    const avg=(a,r)=>{const o=new Float64Array(n);for(let i=0;i<n;i++){let s=0,c=0;for(let d=-r;d<=r;d++){const k=i+d;if(k>=0&&k<n&&Number.isFinite(a[k])){s+=a[k];c++}}o[i]=c?s/c:NaN}return o};
    const slow=avg(sm,15),fast=avg(sm,2);
    const osc=new Float64Array(n),depth=new Float64Array(n);
    for(let i=0;i<n;i++)osc[i]=Number.isFinite(fast[i])&&Number.isFinite(slow[i])?fast[i]-slow[i]:0;
    for(let i=0;i<n;i++){let s=0,c=0;for(let d=-9;d<=9;d++){const k=i+d;if(k>=0&&k<n){s+=osc[k]*osc[k];c++}}depth[i]=Math.sqrt(2*s/Math.max(1,c))}
    const out=new Float32Array(n),dep=new Float32Array(n);
    let peak=0;
    for(let i=0;i<n;i++){
      // Only genuine vibrato (roughly >= 12 cents RMS) drives visible motion.
      const d=sustain[i]*ease((depth[i]-.007)/.02);
      dep[i]=d;
      // Normalise the oscillation to about [-1, 1] by its local depth.
      out[i]=d?clamp(osc[i]/Math.max(.004,depth[i]),-1,1)*d:0;
      peak=Math.max(peak,Math.abs(out[i]));
    }
    // Authored VoxtraML vibrato hints (vibrato-hz / vibrato-cents) override estimates.
    if(hints?.length)for(const h of hints){
      const hz=clamp(h.hz||5.5,3,9),amp=clamp((h.cents||0)/100,0,1);
      if(amp<=0)continue;
      for(let i=Math.max(0,Math.floor(h.startMs/STEP));i<n&&i*STEP<=h.endMs;i++){
        const t=i*STEP,env=ease((t-h.startMs)/150)*ease((h.endMs-t)/150);
        out[i]=amp*env*Math.sin(2*Math.PI*hz*(t-h.startMs)/1000);
        dep[i]=Math.max(dep[i],amp*env);
      }
    }
    return {osc:out,depth:dep,peak};
  }
  function vibratoAt(V,tMs){
    if(!V)return 0;
    const x=clamp(tMs/STEP,0,V.osc.length-1),i=Math.floor(x),j=Math.min(V.osc.length-1,i+1);
    return V.osc[i]*(1-(x-i))+V.osc[j]*(x-i);
  }

  // ---------------------------------------------------------------- item 4
  const BLINK_MS=205;
  function blinkShape(dt){
    if(dt<0||dt>=BLINK_MS)return 0;
    const p=dt/BLINK_MS;
    return Math.sin(Math.PI*.5*Math.min(p/.37,(1-p)/.63))**2;
  }
  function periodicBlink(t){
    const cycle=Math.floor((t+1.6)/4.25);
    const phase=t-(cycle*4.25+1.7+.57*Math.sin(cycle*5.23));
    return phase>=0&&phase<.205?Math.sin(Math.PI*.5*Math.min(phase/.075,(.205-phase)/.13))**2:0;
  }
  // breath/voice sampled at 10 ms. Returns sorted blink start times (ms).
  function blinkSchedule(breath,voice,totalMs){
    const n=Math.floor(totalMs/STEP)+1,cand=[];
    if(breath)for(let i=2;i<n-2;i++){
      const b=breath(i*STEP);
      if(b>.3&&b>=breath((i-1)*STEP)&&b>breath((i+1)*STEP)&&b>=breath((i-2)*STEP)&&b>=breath((i+2)*STEP))
        cand.push({t:i*STEP-BLINK_MS*.37,kind:'breath',score:2+b});
    }
    if(voice)for(let i=1;i<n;i++){
      if(voice((i-1)*STEP)>=.35&&voice(i*STEP)<.35){
        // Confirm the drop lasts, so vibrato or consonants do not trigger blinks.
        let low=true;for(let k=1;k<=15&&i+k<n;k++)if(voice((i+k)*STEP)>=.35){low=false;break}
        if(low)cand.push({t:i*STEP+60,kind:'phrase',score:1});
      }
    }
    cand.sort((a,b)=>a.t-b.t||b.score-a.score);
    const chosen=[];
    for(const c of cand){
      const last=chosen.at(-1);
      if(last&&c.t-last.t<1500){if(c.score>last.score&&(!chosen.at(-2)||c.t-chosen.at(-2).t>=1500))chosen[chosen.length-1]=c;continue}
      chosen.push(c);
    }
    // Periodic fallback in long gaps (instrumental breaks) keeps idle blinking.
    const out=chosen.map(c=>({...c}));
    const anchors=[{t:-1500},...chosen,{t:totalMs+1500}];
    for(let a=0;a<anchors.length-1;a++){
      const from=anchors[a].t,to=anchors[a+1].t;
      if(to-from>6000)for(let t=from+4250;t<to-1500;t+=4250)out.push({t,kind:'fallback'});
    }
    out.sort((a,b)=>a.t-b.t);
    return out;
  }
  function blinkAt(schedule,tMs){
    if(!schedule)return 0;
    let v=0;
    for(const b of schedule){if(b.t>tMs)break;v=Math.max(v,blinkShape(tMs-b.t))}
    return v;
  }

  // ---------------------------------------------------------------- item 5
  // Rest mask: 1 deep inside silences longer than 300 ms, eased at both edges.
  const SIL=new Set(['sil','pau','sp','']);
  function restMask(phonemes,totalMs){
    const n=Math.floor(totalMs/STEP)+1,mask=new Float32Array(n);
    const phs=(phonemes||[]).filter(p=>p.endMs>p.startMs).slice().sort((a,b)=>a.startMs-b.startMs);
    const gaps=[];
    let cursor=0;
    for(const p of phs){
      if(SIL.has(String(p.ipa||'').replace(/[ˈˌ]/g,'')))continue;
      if(p.startMs>cursor)gaps.push([cursor,p.startMs]);
      cursor=Math.max(cursor,p.endMs);
    }
    if(totalMs>cursor)gaps.push([cursor,totalMs]);
    for(const p of phs)if(SIL.has(String(p.ipa||'').replace(/[ˈˌ]/g,'')))gaps.push([p.startMs,p.endMs]);
    for(const [a,b] of gaps){
      const len=b-a;
      if(len<300)continue;
      const ramp=Math.min(160,len*.3);
      for(let i=Math.max(0,Math.floor(a/STEP));i<n&&i*STEP<=b;i++){
        const t=i*STEP;
        mask[i]=Math.max(mask[i],ease((t-a)/ramp)*ease((b-t)/ramp));
      }
    }
    return mask;
  }
  function restAt(mask,tMs){
    if(!mask||!mask.length)return 0;
    const x=clamp(tMs/STEP,0,mask.length-1),i=Math.floor(x),j=Math.min(mask.length-1,i+1);
    return mask[i]*(1-(x-i))+mask[j]*(x-i);
  }
  const REST_JAW=.03;

  // ---------------------------------------------------------------- item 7
  function nodAccents(effort,voice,pitch,totalMs){
    const n=Math.floor(totalMs/STEP)+1,cand=[];
    const E=i=>effort?effort(clamp(i,0,n-1)*STEP):0,Vc=i=>voice?voice(clamp(i,0,n-1)*STEP):0,P=i=>pitch?pitch(clamp(i,0,n-1)*STEP):0;
    for(let i=3;i<n-3;i++){
      const rise=E(i+3)-E(i-3);
      const attack=Vc(i)>.45&&Vc(i-6)<.25;
      if((rise>.18&&E(i)>=E(i-1)&&E(i+1)>=E(i))||attack){
        const strength=clamp(.45+rise*1.2+(attack?.2:0));
        if(!cand.length||i*STEP-cand.at(-1).t>=280)cand.push({t:i*STEP,strength,kind:attack?'attack':'effort'});
        else if(strength>cand.at(-1).strength)cand[cand.length-1]={t:i*STEP,strength,kind:attack?'attack':'effort'};
      }
    }
    for(let i=5;i<n-5;i++){
      const p=P(i);
      if(p<=.05||Vc(i)<.45)continue;
      let top=true;for(let d=-5;d<=5;d++)if(P(i+d)>p){top=false;break}
      if(!top||p<Math.max(P(i-12),P(i+12))+.04)continue;
      if(cand.some(c=>Math.abs(c.t-i*STEP)<220))continue;
      cand.push({t:i*STEP,strength:clamp(.35+.5*p),kind:'pitch'});
    }
    cand.sort((a,b)=>a.t-b.t);
    return cand;
  }
  // Smooth nod displacement: dip down after each accent, small rebound.
  function nodAt(accents,tMs,ambient){
    let y=0;
    if(accents)for(const a of accents){
      const d=(tMs-a.t)/1000;
      if(d<-.3)break;
      if(d>.6)continue;
      y+=a.strength*(5.3*Math.exp(-(((d-.06)/.17)**2))-.44*5.3*.5*Math.exp(-(((d+.2)/.19)**2)));
    }
    return y+(ambient||0);
  }

  // ---------------------------------------------------------------- item 8
  // Positive lag: the jaw follows the audio later, so a positive visual lead compensates.
  function estimateLead(jaw,rms,totalMs,lo=-40,hi=140){
    const n=Math.floor(totalMs/STEP);
    if(n<50)return null;
    let best=null;
    const res=[];
    for(let lag=lo;lag<=hi;lag+=5){
      let sx=0,sy=0,sxx=0,syy=0,sxy=0,c=0;
      for(let i=0;i<n;i++){
        const t=i*STEP,x=jaw(t),y=rms(t-lag);
        if(!Number.isFinite(x)||!Number.isFinite(y))continue;
        sx+=x;sy+=y;sxx+=x*x;syy+=y*y;sxy+=x*y;c++;
      }
      const cov=sxy/c-sx/c*sy/c,vx=sxx/c-(sx/c)**2,vy=syy/c-(sy/c)**2;
      const r=cov/Math.sqrt(Math.max(1e-12,vx*vy));
      res.push({lag,r});
      if(!best||r>best.r)best={lag,r};
    }
    return best?{...best,curve:res}:null;
  }

  // ------------------------------------------------- item 8 jaw curve
  // Jaw opening after quick wins 1, 5 and 3, evaluated straight from the
  // precomputed follower track (no portrait redraws needed).
  function jawCurve(F,proj,n){
    const out=new Float64Array(n);
    if(!F||!F.track)return out;
    for(let i=0;i<n;i++){
      const t=i*STEP,src=F.track[i]||{};
      const W={...src};
      applyFollow(W,F,t);
      const seal=clamp(Math.max(W._seal||0,(W.viseme_PP||0)*1.15));
      const free=1-seal;
      const rest=proj?.rest?restAt(proj.rest,t):0;
      if(rest>0&&seal<.5){const target=REST_JAW+.012*(src._breath||0);W.jawOpen=clamp((W.jawOpen||0)+rest*free*Math.max(0,target-(W.jawOpen||0)))}
      const vib=proj?.vibrato?vibratoAt(proj.vibrato,t):0;
      if(vib){const voiced=clamp(src._voice??1);W.jawOpen=clamp((W.jawOpen||0)+.022*vib*free*voiced*(1-rest))}
      out[i]=W.jawOpen||0;
    }
    return out;
  }

  return {STEP,TAU,jawCurve,follow,applyFollow,vibratoTrack,vibratoAt,blinkSchedule,blinkAt,blinkShape,periodicBlink,
    restMask,restAt,REST_JAW,nodAccents,nodAt,estimateLead};
})();
