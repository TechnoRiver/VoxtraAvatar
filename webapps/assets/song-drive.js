// Audio to articulation. Speech recognition provides landmarks, not a clock
// for the end of a note. All stored curves share the 10 ms project timeline.
window.VoxSong=(()=>{
  const clip=x=>Math.max(0,Math.min(1,x));
  const ease=x=>clip(x)**2*(3-2*clip(x));
  function smooth(a,r){
    // Centered triangle, so the envelope adds no playback delay.
    const out=new Float32Array(a.length);
    for(let i=0;i<a.length;i++){
      let sum=0,mass=0;
      for(let j=Math.max(0,i-r);j<=Math.min(i+r,a.length-1);j++){
        const w=r+1-Math.abs(j-i);sum+=w*a[j];mass+=w;
      }
      out[i]=sum/mass;
    }
    return out;
  }
  function fallback(A,classify){
    const raw=VoxSinging.acoustic(A,classify),out=[];
    // Reject isolated 10-30 ms spectral changes, while retaining coherent
    // fricatives, stable vowels and real pauses.
    for(let i=0;i<raw.length;i++){
      const p=raw[i],prev=out.at(-1),next=raw[i+1];
      const d=p.endMs-p.startMs;
      let ipa=p.ipa;
      if(d<50&&prev){
        if(next && (prev.ipa==='sil'||prev.ipa===next.ipa||next.endMs-next.startMs>prev.endMs-prev.startMs))ipa=next.ipa;
        else ipa=prev.ipa;
      }
      if(prev?.ipa===ipa)prev.endMs=p.endMs;
      else out.push({...p,ipa});
    }
    return out;
  }
  // Split between adjacent word landmarks at a nearby energy trough,
  // giving priority to changes in voicing or frication over equal spacing.
  function cut(A,start,end,ideal,radius){
    let best=Infinity,t=ideal;
    for(let j=Math.ceil(Math.max(start,ideal-radius)/10);j<=Math.min(end,ideal+radius)/10;j++){
      const f=A.frames[j];if(!f)continue;
      const score=.65*f.rmsN+.14*Number(f.voiced)+.65*((10*j-ideal)/radius)**2;
      if(score<best){best=score;t=10*j}
    }
    return Math.max(start,Math.min(end,t));
  }
  function englishTrack({A,letters,script,english,info,islands,classify,total}){
    const rough=fallback(A,classify),seen=VoxAlign.timedWords(letters);
    let aligned=seen,forced=false;
    if(script?.length){
      const target=VoxAlign.force(letters.scores,script);
      forced=!!target;
      aligned=target||VoxAlign.correct(seen,script);
      if(!aligned?.length)return null;
    }
    const candidates=aligned.map(w=>({...w,phs:w.phs||english(w.text)[0]?.phs})).filter(w=>w.phs?.length);
    if(!candidates.length)return null;
    const ranges=islands(A),segs=[],words=[];
    let cursor=0;
    function emit(ipa,a,b,word=-1,weight=.83){
      a=Math.max(cursor,Math.round(a));b=Math.min(total,Math.round(b));
      if(b<=a)return;
      if(a>cursor)segs.push({ipa:'sil',startMs:cursor,endMs:a,word:-1});
      const last=segs.at(-1);
      if(last && last.word===word&&last.ipa===ipa&&last.endMs===a)last.endMs=b;
      else segs.push({ipa,word,startMs:a,endMs:b,weight});
      cursor=b;
    }
    let fi=0;
    function fill(end){
      while(fi<rough.length&&rough[fi].startMs<end){
        const r=rough[fi];
        if(r.endMs>cursor)emit(r.ipa,cursor,Math.min(r.endMs,end));
        if(r.endMs>end)break;
        fi++;
      }
    }
    const groups=ranges.map(r=>({...r,tokens:[]}));
    for(const w of candidates){
      const mid=.7*w.first+.3*w.last;
      const g=groups.find(r=>mid>=r.startMs-35&&mid<r.endMs+35);
      if(g)g.tokens.push(w);
    }
    for(const g of groups){
      if(!g.tokens.length)continue;
      const tokens=g.tokens;
      let end=g.startMs;
      for(let i=0;i<tokens.length;i++){
        const w=tokens[i],next=tokens[i+1];
        const a=Math.max(end,Math.round(w.first-((w.first-end)>370?115:w.first-end)));
        const far=next?next.first-w.last>600:g.endMs-w.last>600;
        const bound=next?Math.min(g.endMs,next.first-25):g.endMs;
        const b=far?Math.min(bound,w.last+260):next?
          cut(A,Math.min(w.last+15,bound),bound,next.first-Math.min(85,(next.first-w.last)*.42),68):bound;
        if(b-a<Math.max(42,14*w.phs.length))continue;
        const units=VoxSinging.syllables([w],info);
        if(!units.length || !w.phs.some(p=>info(p).isVowel))continue;
        fill(a);
        let pos=a;
        const id=words.length;
        words.push(w);
        for(let j=0;j<units.length;j++){
          const u=units[j],ratio=(j+1)/units.length,ideal=a+(b-a)*ratio;
          const mark=w.marks[Math.min(w.marks.length-1,Math.round(ratio*w.marks.length))];
          const stop=j===units.length-1?b:cut(A,pos+24,b-(units.length-j-1)*24,
            Math.round(.68*ideal+.32*mark),Math.min(100,(b-a)*.22));
          const parts=[];
          VoxSinging.stretch(u,pos,stop,info,id,parts);
          // Anchor the nucleus at a measured voiced attack if one is nearby.
          if(u.nucleus>0){
            const vowel=parts[u.nucleus],lead=parts[u.nucleus-1];
            if(vowel&&lead){
              for(let t=Math.ceil((vowel.startMs-42)/10);t<=(vowel.startMs+42)/10;t++){
                if(t*10>lead.startMs+23&&t*10<vowel.endMs-32&&A.frames[t]?.voiced&&!A.frames[t-1]?.voiced){
                  lead.endMs=vowel.startMs=t*10;break;
                }
              }
            }
          }
          for(const p of parts)emit(p.ipa,p.startMs,p.endMs,id,p.weight);
          pos=stop;
        }
        end=b;
      }
    }
    fill(total);if(cursor<total)emit('sil',cursor,total);
    if(!words.length || (script?.length&&words.length<.85*script.length))return null;
    return {words,segs,forced};
  }
  // Small regression network. Each output is a change from the singer's
  // usual mouth shape in units of 10 mm, estimated on sustained notes.
  function note(x,y){
    const [a,b,c,d]=window.VoxSingerWeights;
    let open=d[0],wide=d[1];
    for(let k=0;k<c.length;k++){
      const h=Math.tanh(c[k]+x*a[0][k]+y*a[1][k]);
      open+=b[k][0]*h;wide+=b[k][1]*h;
    }
    return [open,wide];
  }
  function relative(values,minSpan){
    const sorted=values.slice().sort((a,b)=>a-b);
    const lo=sorted[Math.floor((sorted.length-1)*.05)],hi=sorted[Math.ceil((sorted.length-1)*.95)];
    return x=>Math.max(-1,Math.min(1,(2*x-lo-hi)/Math.max(minSpan,hi-lo)));
  }
  function learned(frames,mass){
    if(!window.VoxSingerWeights)return {};
    const valid=f=>f.voiced&&!f.silent&&f.f0>0&&(f.rms??f.rmsN)>0;
    const notes=frames.filter(valid);
    if(notes.length<12)return {};
    const pitch=f=>Math.log2(f.f0),db=f=>20*Math.log10(f.rms??f.rmsN);
    // Short octave errors in doubled vocals can drive the jaw from low
    // to high in a single frame. Use the local median in log frequency
    // only across contiguous voicing. Sustained intervals survive.
    const track=frames.map((f,i)=>{
      if(!valid(f))return NaN;
      const block=[pitch(f)];
      for(const dir of [-1,1]){
        for(let j=1;j<=6;j++){
          const g=frames[i+j*dir];
          if(!g||!valid(g))break;
          block.push(pitch(g));
        }
      }
      block.sort((a,b)=>a-b);
      return block[block.length>>1];
    });
    const x=relative(track.filter(Number.isFinite),.8),y=relative(notes.map(db),10);
    const ap=new Float32Array(frames.length),wd=ap.slice(),mask=ap.slice();
    // A symmetric window filters vibrato and octave glitches without
    // shifting the soundtrack. Never infer a new attack inside a rest.
    for(let i=0;i<frames.length;i++){
      const f=frames[i];
      if(!valid(f))continue;
      const [v,h]=note(x(track[i]),y(db(f)));
      mask[i]=1;ap[i]=v;wd[i]=h;
    }
    const support=smooth(mask,11),envelope=smooth(mass.map(clip),4);
    function channel(values){
      return smooth(values,11).map((v,i)=>{
        const gate=ease((support[i]-.25)/.6)*envelope[i];
        return clip(.5+.5*gate*v/Math.max(.25,support[i]));
      });
    }
    const singerOpen=channel(ap),singerWide=channel(wd);
    if(window.VoxSingerClip && window.VoxSingerTemporal){
      const [open,width]=VoxSingerTemporal.predict(frames,window.VoxSingerClip,smooth);
      // Training clips have mixed backing tracks. Centre on this stem’s
      // voiced median to prevent a persistently open jaw on isolated vocals.
      const active=Array.from(open).filter((v,i)=>valid(frames[i])).sort((a,b)=>a-b);
      const mid=active[active.length>>1];
      for(let i=0;i<frames.length;i++){
        const gate=ease((support[i]-.25)/.6)*envelope[i];
        const response=width?open[i]-.5:Math.max(-.5,Math.min(.5,1.85*(open[i]-mid)));
        singerOpen[i]=.4*singerOpen[i]+.6*(.5+gate*response);
        if(width)singerWide[i]=.28*singerWide[i]+.72*(.5+gate*(width[i]-.5));
      }
    }
    return {singerOpen,singerWide};
  }
  function curves(A,segs,info,motion,face7){
    const f=A.frames,n=f.length;
    const voiced=f.map(x=>!x.silent&&x.voiced?1:0);
    const pitches=f.filter((x,i)=>voiced[i]).map(x=>x.f0).sort((a,b)=>a-b);
    const ref=pitches[Math.floor(pitches.length*.35)]||180;
    const voice=smooth(voiced,7),power=smooth(f.map(x=>x.silent?0:Math.sqrt(x.rmsN)),10);
    const pitch=smooth(f.map((x,i)=>voiced[i]?clip(.34+Math.log2(x.f0/ref)*.68):0),14);
    const color=smooth(f.map((x,i)=>voiced[i]?clip(1.45*x.midL+.71*x.midH):0),10);
    const effort=power.map((p,i)=>clip(.72*p+.23*pitch[i]+.12*color[i]));
    const phrase=smooth(effort,35),breath=new Float32Array(n);
    // A rest long enough to breathe permits a preparatory inhale just before
    // the next sustained attack. A noisy intake strengthens this gesture.
    let rest=0;
    for(let i=0;i<n;i++){
      if(voice[i]<.29){rest++;continue}
      if(rest>=23&&voice[Math.min(n-1,i+9)]>.45){
        const span=Math.min(rest,54),strength=.39+.55*Math.max(...power.subarray(i-span,i));
        for(let j=0;j<span;j++)breath[i-span+j]=strength*Math.sin(Math.PI*j/span)**2;
      }
      rest=0;
    }
    const opening=new Float32Array(n),round=new Float32Array(n),spread=new Float32Array(n),mass=new Float32Array(n);
    // Overlapping vowel envelopes continue beneath short consonants. Long
    // rests remain uncovered. High/strong notes relax narrow or rounded vowels.
    for(const p of segs){
      if(p.ipa==='sil'||!info(p.ipa).isVowel)continue;
      const front=/^[ijɪeɛæ]/.test(p.ipa),back=/^[uʊɔo]/.test(p.ipa);
      const base=/^[ɑaæʌɒ]/.test(p.ipa)?.77:/^[iuɪʊ]/.test(p.ipa)?.25:back?.50:.48;
      for(let i=Math.max(0,Math.ceil((p.startMs-130)/10));i<n&&10*i<p.endMs+115;i++){
        const t=10*i,amp=ease((t-p.startMs+130)/130)*ease((p.endMs+115-t)/115);
        const relax=clip(.64*effort[i]+.33*pitch[i]+.21*color[i]);
        opening[i]+=amp*clip(base*(.57+.40*power[i])+.34*relax+.08*color[i]);
        round[i]+=amp*(back?.92-.48*relax:0);
        spread[i]+=amp*(front?.42+.27*relax:.22*color[i]);
        mass[i]+=amp;
      }
    }
    for(let i=0;i<n;i++){
      const scale=(.15+.85*voice[i])/Math.max(1,mass[i]);
      opening[i]*=scale;round[i]*=scale;spread[i]*=scale;
    }
    return {opening:smooth(opening,4),round:smooth(round,4),spread:smooth(spread,4),
      pitch,effort,phrase,breath,voice,...learned(f,mass),...window.VoxMotion6?.curves(motion,voice),
      ...window.VoxMotion7?.curves(face7,voice,breath)};
  }
  function apply(w,s){
    if(!s)return;
    const closure=clip(Math.max(w._seal||0,(w.viseme_PP||0)*1.15));
    const labial=Math.max(w.viseme_FF||0,w.viseme_CH||0,w.viseme_SS||0);
    const free=(1-closure)*(1-clip(labial*1.3));
    const vocal=free*s.voice;
    const narrow=clip((w.viseme_U||0)+(w.viseme_I||0));
    const dynamic=clip((s.effort*.7+s.pitch*.3)*1.2);
    const jaw=w.jawOpen||0;
    const open=s.opening*.37;
    w.jawOpen=clip((jaw+vocal*(open-jaw)*(.53+.25*narrow)+.025*s.breath)*(1-closure));
    // Let the jaw continue a vowel under tongue consonants while lip
    // contacts and plosives retain precedence over every melodic gesture.
    const relax=vocal*dynamic;
    w.mouthPucker=clip((w.mouthPucker||0)*(1-.52*relax)+.07*s.round*free);
    w.mouthFunnel=clip((w.mouthFunnel||0)*(1-.43*relax)+.045*s.round*free);
    w.viseme_U=clip((w.viseme_U||0)*(1-.54*relax));
    w.viseme_I=clip((w.viseme_I||0)*(1-.38*relax));
    for(const side of ['Left','Right']){
      const key='mouthStretch'+side;
      w[key]=clip((w[key]||0)+.15*s.spread*free);
    }
    if(Number.isFinite(s.singerOpen)&&Number.isFinite(s.singerWide)){
      // Keep contact gestures authoritative. Bounded deltas preserve vowel
      // identity and leave unvoiced passages and legacy tracks untouched.
      const gate=free*free*ease((s.voice-.22)/.63)*ease(s.opening/.34);
      const aperture=2*s.singerOpen-1,width=2*s.singerWide-1;
      const delta=gate*aperture*(.105+.035*narrow);
      w.jawOpen=clip(w.jawOpen+Math.max(-.42*w.jawOpen,delta));
      w._sungWidth=gate*width*(1-.65*s.round);
      for(const k of ['mouthStretchLeft','mouthStretchRight'])
        w[k]=clip(w[k]+.11*w._sungWidth);
    }
    if([s.neuralOpen,s.neuralPress,s.neuralWide,s.neuralNarrow].every(Number.isFinite)){
      // Transfer the predicted aperture most strongly inside sustained vowels.
      // Near-contact and narrowing are proxies from the two ordinal ratings.
      const gate=free*free*ease((s.voice-.17)/.61)*ease(s.opening/.29);
      if(gate>0){
        const press=ease((s.neuralPress-.18)/.5);
        const target=clip(.037+.415*s.neuralOpen)*(1-.70*press);
        w.jawOpen=clip(w.jawOpen+.72*gate*(target-w.jawOpen));
        const width=clip(2.25*(s.neuralWide-.45)+.5)*2-1;
        const purse=gate*ease((s.neuralNarrow-.18)/.52)*(1-press);
        w._sungWidth=gate*(.78*width-.18*s.round)+.26*(w._sungWidth||0);
        w.mouthPucker=clip(w.mouthPucker*(1-.36*gate*Math.max(0,width))+.09*purse);
        w.mouthFunnel=clip(w.mouthFunnel+.062*purse);
        for(const key of ['mouthStretchLeft','mouthStretchRight'])
          w[key]=clip(w[key]+.12*gate*width-.06*purse);
        w._vowelLift=gate*width*(1-press);
      }
    }
    window.VoxMotion7?.apply(w,s,free);
    w._jaw=w.jawOpen;
  }
  return {fallback,englishTrack,curves,apply};
})();
