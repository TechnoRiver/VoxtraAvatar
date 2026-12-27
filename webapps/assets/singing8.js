// Voxtra Avatar • Phase 8. Only new singing projects enter this path.
// Analysis grid is 10 ms. CTC score centres are 12 + 20*i ms.
window.VoxSinging8=(()=>{
  const clip=(x,a=0,b=1)=>Math.max(a,Math.min(b,x));
  const ease=x=>{x=clip(x);return x*x*(3-2*x)};
  const quant=(a,q)=>a.length?a[Math.floor((a.length-1)*q)]:0;
  const sort=a=>a.sort((a,b)=>a-b);
  function blur(x,r){
    const y=new Float32Array(x.length);
    for(let i=0;i<x.length;i++){
      let s=0,w=0;
      for(let j=Math.max(0,i-r);j<=Math.min(x.length-1,i+r);j++){
        const d=r+1-Math.abs(i-j);s+=d*x[j];w+=d;
      }
      y[i]=s/w;
    }
    return y;
  }
  // 8D. Normalize relative to the singer, with a second reference per phrase.
  // Keep the fast periodic component of pitch out of the jaw trajectory.
  function measure(A){
    const f=A.frames,n=f.length,vec=()=>new Float32Array(n);
    const raw=f.map(x=>x.voiced&&!x.silent&&x.f0>0?12*Math.log2(x.f0/220):NaN);
    const clean=raw.map((x,i)=>{
      if(!Number.isFinite(x))return x;
      const around=[];
      for(const d of [1,-1])for(let j=1;j<=6;j++){
        const z=raw[i+d*j];if(!Number.isFinite(z))break;
        around.push(z);
      }
      const m=quant(sort(around),.5);
      if(around.length>=5&&Math.abs(Math.abs(x-m)-12)<1.8)return x+12*Math.sign(m-x);
      return x;
    });
    const notes=sort(clean.filter(Number.isFinite)),center=quant(notes,.5);
    const range=Math.max(8,quant(notes,.95)-quant(notes,.05));
    const weight=clean.map(x=>Number.isFinite(x)?1:0);
    const base=blur(clean.map(x=>Number.isFinite(x)?x:0),14),support=blur(weight,14);
    const melody=base.map((x,i)=>support[i]>.08?x/support[i]:center);
    const residual=clean.map((x,i)=>clip((x-melody[i])||0,-1.6,1.6));
    const loud=f.map(x=>20*Math.log10(Math.max(1e-6,x.rms))+
      10*Math.log10(.01+.62*x.low+x.midL+1.45*x.midH+1.12*x.high));
    const levels=sort(loud.filter((_,i)=>weight[i])),ref=quant(levels,.65);
    const span=Math.max(12,quant(levels,.95)-quant(levels,.08));
    const level=vec(),power=vec(),tilt=vec(),pitch=vec(),vibrato=vec(),rate=vec(),breath=vec(),change=vec();
    for(let start=0;start<n;){
      let end=start,quiet=0;
      while(end<n&&quiet<32){quiet=f[end++].silent?quiet+1:0}
      const local=sort(loud.slice(start,end).filter((_,i)=>weight[i+start]));
      const mid=local.length>24?.7*ref+.3*quant(local,.65):ref;
      for(let i=start;i<end;i++){
        const x=f[i],period=clip(x.periodicity??Number(x.voiced));
        level[i]=x.silent?0:clip(.64+(loud[i]-mid)/span);
        pitch[i]=clip(.46+(melody[i]-center)/range)*ease(support[i]/.66);
        tilt[i]=clip(.5+.22*Math.log((.025+x.midH+x.high)/(.025+x.low+x.midL)));
        breath[i]=x.silent?0:clip((1-period)*(.3+2*x.flat+.5*x.high)*(1-.6*level[i]));
        power[i]=level[i]*(.78+.22*period);
        if(i){
          const y=f[i-1];
          change[i]=clip(.6*Math.abs(loud[i]-loud[i-1])/10+
            .85*(Math.abs(x.midL-y.midL)+Math.abs(x.midH-y.midH)+Math.abs(x.high-y.high)));
        }
      }
      start=end;
    }
    for(let i=0;i<n;i+=4){
      if(!weight[i])continue;
      let best=.40,lag=0,depth=0;
      for(let k=13;k<=25;k++){
        let ab=0,aa=0,bb=0,num=0;
        for(let j=Math.max(k,i-24);j<Math.min(n,i+25);j++){
          if(!weight[j]||!weight[j-k]||Math.abs(melody[j]-melody[j-k])>1.1)continue;
          const a=residual[j],b=residual[j-k];ab+=a*b;aa+=a*a;bb+=b*b;num++;
        }
        const score=ab/Math.sqrt(aa*bb+1e-8);
        if(num>=26&&score>best){lag=k;best=score;depth=Math.sqrt(aa/num)}
      }
      if(lag&&depth>.065)for(let j=i;j<Math.min(n,i+4);j++){
        vibrato[j]=clip(depth*1.65)*best;rate[j]=12.5/lag;
      }
    }
    const intensity=blur(power,8),color=blur(tilt,9),vib=blur(vibrato,12);
    const effort=intensity.map((v,i)=>clip(.82*v+.18*color[i]*support[i]));
    const phrase=blur(effort,36);
    return {pitch,effort,phrase,intensity,color,vib,rate:blur(rate,12),change,breath:blur(breath,5),support};
  }

  // 8A. Viterbi over blank/character states. A line boundary is hard, while
  // quiet frames, repeated letters and held vowels influence the path cost.
  function anchors(scores,words,start,end,A,hints){
    if(!scores?.length||!words.length)return null;
    const vocab="____|ETAONIHSRDLUMWCFGYPBVK'XJQZ";
    const tokens=words.map(w=>w.text.toUpperCase().replace(/[^A-Z']/g,''));
    if(tokens.some(t=>!t))return null;
    const text=tokens.join('|'),N=2*text.length+1;
    const begin=Math.max(0,Math.ceil((start-12)/20)),T=Math.min(scores.length/32,Math.ceil((end-12)/20))-begin;
    if(T<text.length||T*N>72000000)return null;
    // Optional enhanced LRC word tags constrain the first letter. They
    // prevent a late coda in a held note from swallowing the next word.
    const starts=new Float64Array(N).fill(-1);
    if(hints){
      let offset=0;
      for(let i=0;i<tokens.length;i++){
        starts[2*offset+1]=hints[i]+65;
        offset+=tokens[i].length+1;
      }
    }
    const path=new Uint8Array(T*N),ids=Int16Array.from({length:N},(_,j)=>j%2?vocab.indexOf(text[j>>1]):0);
    let prev=new Float32Array(N).fill(-Infinity),next=new Float32Array(N);prev[0]=0;
    for(let i=0;i<T;i++){
      const t=begin+i,p=t*32,f=A.frames[2*t+1];
      const quiet=f?.silent?5:0;
      for(let j=0;j<N;j++){
        let b=j;
        if(j>0&&prev[j-1]>prev[b])b=j-1;
        if(j>1&&ids[j]&&ids[j]!==ids[j-2]&&prev[j-2]>prev[b])b=j-2;
        next[j]=prev[b]+scores[p+ids[j]]-(ids[j]>4?quiet:0);
        if(starts[j]>=0&&b!==j)next[j]-=Math.min(120,Math.abs(t*20+12-starts[j])*.14);
        path[i*N+j]=j-b;
      }
      [prev,next]=[next,prev];
    }
    let j=prev[N-1]>prev[N-2]?N-1:N-2;
    if(!Number.isFinite(prev[j]))return null;
    const times=[],best=new Float32Array(text.length).fill(-Infinity);
    for(let i=T-1;i>=0;i--){
      if(j%2){
        const k=j>>1,p=32*(begin+i),conf=scores[p+ids[j]]-scores[p];
        if(conf>best[k]){best[k]=conf;times[k]=(begin+i)*20+12}
      }
      j-=path[i*N+j];
    }
    const confidence=best.filter(x=>x>=-2).length/text.length;
    if(confidence<.19)return null;
    let at=0;
    return tokens.map(t=>{
      const marks=times.slice(at,at+t.length);at+=t.length+1;
      return {first:marks[0],last:marks.at(-1),marks};
    });
  }

  // Optimize the phone boundaries together, using acoustic likelihoods,
  // pronunciation-dependent dwell times, and soft character anchors.
  function phones(w,a,b,marks,A,M,info,index){
    const ph=w.phs,n=ph.length,span=b-a;
    const target=ph.map(p=>info(p));
    if(span<n||!n)return [];
    const vowels=target.filter(p=>p.isVowel).length;
    const edges=target.reduce((s,x)=>s+(x.isVowel?0:x.dur),0);
    const scale=Math.min(1,(vowels?.51:1)*span/Math.max(1,edges));
    const lens=target.map(x=>x.isVowel?(span-scale*edges)/vowels:x.dur*scale);
    const step=Math.max(Math.ceil(span/1000),Math.min(10,Math.max(1,Math.floor(span/(n*2)))));
    const N=Math.floor(span/step),time=i=>Math.round(a+span*i/N);
    const min=Math.max(1,Math.min(Math.floor(N/n),Math.round(25/step)));
    const path=[],row=()=>new Float64Array(N+1).fill(Infinity);
    let prev=row(),pos=0;prev[0]=0;
    for(let p=0;p<n;p++){
      const x=target[p],sym=ph[p],next=row(),cost=new Float32Array(N+1);
      const back=new Int32Array(N+1);path.push(back);
      const hiss=/^(s|z|ʃ|ʒ|tʃ|dʒ|f|v|θ|ð|ɕ|ʂ)/.test(sym);
      for(let i=1;i<=N;i++){
        const f=A.frames[Math.min(A.frames.length-1,Math.floor(time(i-.5)/10))];
        const v=f.silent?0:clip(f.periodicity??+f.voiced);
        const noise=clip(2.7*f.high+.7*f.zcr);
        const loss=x.isVowel?1-v+.48*noise:hiss?1-noise+.18*v:
          x.nasal?.55*(1-v)+.7*f.midH:x.voiced?.58*(1-v):.74*v+.15*f.rmsN;
        cost[i]=cost[i-1]+.22*loss*step/10;
      }
      pos+=lens[p];
      const prior=a+pos;
      const anchor=marks?.[Math.round((marks.length-1)*(p+1)/n)]??prior;
      const goal=prior+.32*clip(anchor-prior,-145,145);
      const width=x.isVowel?Math.max(55,lens[p]*.40):Math.max(22,lens[p]*.48);
      const hi=N-min*(n-p-1);
      for(let j=p===n-1?N:(p+1)*min;j<=hi;j++){
        const t=time(j),k=Math.min(A.frames.length-1,Math.floor(t/10));
        const cut=p===n-1?0:.48*((t-goal)/Math.max(55,span*.19))**2-.95*M.change[k]-.27*(1-A.frames[k].rmsN);
        const limit=x.isVowel?0:Math.max(0,j-Math.ceil(220/step));
        for(let h=Math.max(limit,p*min);h<=j-min;h++){
          if(!Number.isFinite(prev[h]))continue;
          const duration=(j-h)*span/N;
          const score=prev[h]+cost[j]-cost[h]+cut+.62*((duration-lens[p])/width)**2;
          if(score<next[j]){next[j]=score;back[j]=h}
        }
      }
      prev=next;
    }
    const out=[];let j=N;
    for(let p=n-1;p>=0;p--){
      const h=Number.isFinite(prev[N])?path[p][j]:Math.floor(p*N/n);
      out.unshift({ipa:ph[p],startMs:time(h),endMs:time(j),word:index,weight:target[p].isVowel?.97:.92});
      j=h;
    }
    return out;
  }
  function align({input,english,scores,info,A,M,start,total,full,mandarin=false}){
    const words=[],segs=[],f=A.frames;
    let cursor=0,forced=0,estimated=0;
    function rest(t){
      if(t>cursor&&t-cursor<35&&segs.length)segs.at(-1).endMs=t;
      else if(t>cursor)segs.push({ipa:'sil',word:-1,startMs:cursor,endMs:t});
      cursor=t;
    }
    const frame=t=>f[clip(Math.floor(t/10),0,f.length-1)];
    // If letter scores are weak (or the line is Mandarin), divide *active*
    // time among nuclei. Never turn an instrumental gap into a new syllable.
    function approximate(ws,a,b){
      const points=[];
      for(let t=a;t<b;t+=10)if(!frame(t).silent)points.push(t);
      if(!points.length)return null;
      const weights=ws.map(w=>Math.max(1,w.phs.filter(x=>info(x).isVowel).length)+.09*w.phs.length);
      const sum=weights.reduce((s,x)=>s+x,0);let pos=0;
      return weights.map(x=>{
        const first=points[Math.floor(points.length*pos/sum)]+42;
        pos+=x;
        const last=points[Math.max(0,Math.round(points.length*pos/sum)-1)]-32;
        return {first,last:Math.max(first,last)};
      });
    }
    function boundary(t,lo,hi){
      const radius=Math.min(60,(hi-lo)*.4);
      let b=clip(t,lo,hi),best=Infinity;
      for(let x=Math.max(lo,t-radius);x<=Math.min(hi,t+radius);x+=10){
        const k=clip(Math.floor(x/10),0,f.length-1);
        const cost=.37*((t-x)/60)**2+.36*f[k].rmsN-.48*M.change[k];
        if(cost<best){best=cost;b=x}
      }
      return Math.round(b);
    }
    for(const row of VoxSinging.lines(input,start,total,full)){
      const a=Math.round(row.start),b=Math.round(row.end);
      const tags=Array.from(row.text.matchAll(/<(\d{1,3}):(\d\d)(?:[.:](\d{1,3}))?>/g),
        m=>(+m[1]*60 + +m[2])*1000+Number((m[3]||'').padEnd(3,'0'))-start+
        Number(input.match(/\[offset:([+-]?\d+)\]/i)?.[1]||0));
      const text=row.text.replace(/<\d{1,3}:\d\d(?:[.:]\d{1,3})?>/g,' ').replace(/[’‘]/g,"'").replace(/[—–]/g,' ');
      const all=mandarin?VoxMandarin.words(text):english(text);
      const ws=all.slice(Math.floor(all.length*row.lo),Math.ceil(all.length*row.hi)).filter(w=>w.phs?.length);
      if(!ws.length||b-a<ws.length*10)continue;
      const hints=tags.length===ws.length&&tags.every((v,i)=>v>=a-120&&v<b&&(!i||v>tags[i-1]))?tags:null;
      let times=mandarin?null:anchors(scores,ws,a,b,A,hints);
      if(times)forced++;else {times=approximate(ws,a,b);estimated++}
      if(!times)continue;
      const min=ws.map(w=>Math.max(24,w.phs.length*18));
      const sum=min.reduce((s,x)=>s+x,0);
      if(sum>b-a)for(let i=0;i<min.length;i++)min[i]=Math.floor(min[i]*(b-a)/sum);
      const starts=[];let earliest=a,remaining=min.reduce((s,x)=>s+x,0);
      for(let i=0;i<ws.length;i++){
        const w=ws[i],r=times[i],prev=times[i-1];
        const pre=info(w.phs[0]).seal?85:info(w.phs[0]).isVowel?46:65;
        let t=r.first-pre;
        if(prev&&r.first-prev.last<200)t=Math.max(t,prev.last+(r.first-prev.last)*.37);
        if(hints)t=clip(t,hints[i]-28,hints[i]+28);
        if(!i&&t-a<82)t=a;
        starts[i]=boundary(t,earliest,b-remaining);
        earliest=starts[i]+min[i];remaining-=min[i];
      }
      for(let i=0;i<ws.length;i++){
        const w=ws[i],r=times[i],l=starts[i],next=starts[i+1]??b;
        if(hints&&!r.marks)r.last=Math.max(l+min[i],Math.min(next-55,hints[i]+200));
        let end=next;
        // Protect long vowels through pitch changes. Stop at the first
        // sustained silence after the word, even if the next cue is distant.
        let quiet=0;
        for(let t=Math.max(l+min[i],r.last-30);t<next;t+=10){
          quiet=frame(t).silent?quiet+10:0;
          if(quiet>=120){end=Math.max(l+min[i],t-quiet+50);break}
        }
        if(!hints&&end-r.last>2500&&next-r.last>3500){
          // A distant next word and no silence can mean backing vocals.
          for(let t=r.last+350;t<end;t+=10){
            if(frame(t).rmsN<.12&&!frame(t).voiced){end=Math.max(l+min[i],t);break}
          }
        }
        if(!w.phs.some(p=>info(p).isVowel))end=Math.min(end,l+160*w.phs.length);
        if(end<=l||end-l<w.phs.length)continue;
        rest(l);
        const parts=phones(w,l,end,r.marks,A,M,info,words.length);
        words.push(w);
        for(const part of parts){
          // Mute prolonged internal rests. Resume the same vowel on a
          // melisma without manufacturing a consonant from room noise.
          let z=part.startMs;
          if(part.endMs-z>280){
            let silence=0;
            for(let t=z;t<part.endMs;t+=10){
              if(frame(t).silent){silence+=10;continue}
              if(silence>=140){
                const edge=t-silence;
                if(edge>z)segs.push({...part,startMs:z,endMs:edge});
                segs.push({ipa:'sil',word:-1,startMs:edge,endMs:t});z=t;
              }
              silence=0;
            }
          }
          if(z<part.endMs)segs.push({...part,startMs:z});
        }
        cursor=end;
      }
    }
    if(!words.length)return null;
    rest(total);
    return {words,segs,forced,estimated};
  }

  // 8C. Aperture, lip rounding and horizontal spread in portrait space.
  const shapes={
    'ɑ':[.277,0,.1],'ɒ':[.257,.43,.07],'æ':[.238,0,.56],'ʌ':[.214,0,.19],
    'ɛ':[.179,0,.59],'e':[.157,0,.65],'ɪ':[.114,0,.77],'i':[.090,0,.95],
    'o':[.171,.83,0],'ɔ':[.212,.67,0],'ʊ':[.119,.78,.05],'u':[.089,1,.02],
    'y':[.092,.94,.03],'ə':[.154,.08,.18],'ɝ':[.138,.27,.13],'ɚ':[.127,.24,.12]
  };
  const glides={'aɪ':'ɑɪ','aʊ':'ɑʊ','oʊ':'oʊ','əʊ':'əʊ','ɔɪ':'ɔɪ','eɪ':'eɪ','ɪə':'ɪə','ɛə':'ɛə','ʊə':'ʊə'};
  function shape(ipa){
    const v=ipa.replace(/ː/g,'');
    return shapes[v==='a'?'ɑ':v]||shapes['ə'];
  }
  function glideStart(p,M){
    const d=p.endMs-p.startMs;
    let ideal=p.endMs-Math.min(d*.63,Math.max(95,Math.min(200,.23*d)));
    let best=-Infinity,t=ideal;
    for(let j=Math.round((ideal-48)/10);j*10<ideal+48;j++){
      if(j*10<p.startMs+.43*d||j*10>p.endMs-65||!M.change[j])continue;
      const s=M.change[j]-.25*((j*10-ideal)/48)**2;
      if(s>best){best=s;t=j*10}
    }
    return t;
  }

  // 8B. One normalized vowel target per frame. Independent consonant
  // contacts are applied later. The older heads contribute bounded residuals.
  function curves(A,segs,info,motion,face7,M){
    const legacy=VoxSong.curves(A,segs,info,motion,face7);
    const n=A.frames.length,vec=()=>new Float32Array(n);
    const jaw=vec(),round=vec(),spread=vec(),mass=vec(),gate=vec(),glide=vec();
    const moving=blur(M.intensity,12);
    const tilt=blur(M.color,10);
    const onset=vec(),release=vec(),pitchSlope=vec(),formant=vec();
    const color=blur(A.frames.map(x=>x.resonance??.5),9);
    const voice=legacy.voice;
    for(const p of segs){
      if(p.ipa==='sil'||!info(p.ipa).isVowel)continue;
      const pair=glides[p.ipa],from=shape(pair?.[0]||p.ipa),to=pair?shape(pair[1]):from;
      const d=p.endMs-p.startMs,t0=pair?glideStart(p,M):0;
      const lo=Math.max(0,Math.ceil((p.startMs-112)/10)),hi=Math.min(n,Math.ceil((p.endMs+78)/10));
      for(let i=lo;i<hi;i++){
        const t=10*i,attack=ease((t-p.startMs+112)/140),tail=ease((p.endMs+78-t)/104);
        const a=attack*tail;
        const g=pair?ease((t-t0)/Math.max(28,(p.endMs-t0)*.86)):0;
        const mix=k=>from[k]+(to[k]-from[k])*g;
        const height=mix(0),purse=mix(1),wide=mix(2);
        const high=ease((M.pitch[i]-.43)/.54),power=moving[i];
        const sustain=ease((d-100)/320);
        const support=clip(.55*power+.28*high+.17*tilt[i]);
        const relax=support*(.46+.54*sustain);
        // A higher register opens narrow vowels more, but retains identity.
        const lift=(.024+.037*(1-height/.28))*high*(.45+.55*power);
        const base=height*(.74+.43*power)+lift+.013*(color[i]-.5)*M.support[i];
        jaw[i]+=a*base;round[i]+=a*purse*(1-.27*relax);
        spread[i]+=a*wide*(1-.21*relax);mass[i]+=a;
        glide[i]+=a*g;
      }
    }
    const residual=vec(),width=vec(),inhale=vec();
    for(let i=0;i<n;i++){
      const v=(k)=>2*(legacy[k]?.[i]??.5)-1;
      residual[i]=clip(.42*v('faceGap')+.22*v('faceJaw')+.13*v('faceDrop')+
        .12*v('neuralOpen')+.11*v('singerOpen'),-.5,.5);
      width[i]=clip(.6*v('faceSpan')+.24*v('neuralWide')+.16*v('singerWide'),-.6,.6);
      onset[i]=clip((M.intensity[i]-M.intensity[Math.max(0,i-8)])*2);
      release[i]=clip((M.intensity[i]-M.intensity[Math.min(n-1,i+10)])*2);
      pitchSlope[i]=clip(.5+.6*(M.pitch[Math.min(n-1,i+10)]-M.pitch[Math.max(0,i-10)]));
      formant[i]=color[i];
      inhale[i]=clip(legacy.breath[i]*(.55+.9*M.breath[i]));
    }
    const delta=blur(residual,7),span=blur(width,8);
    for(let i=0;i<n;i++){
      const m=Math.max(.25,mass[i]);
      gate[i]=clip(mass[i])*ease((voice[i]+M.support[i])/.98);
      jaw[i]=clip((jaw[i]/m+.084*delta[i]*(1-.45*M.vib[i]))/.36);
      round[i]=clip(round[i]/m);spread[i]=clip(spread[i]/m+.32*span[i]);glide[i]=clip(glide[i]/m);
    }
    return {...legacy,pitch:M.pitch,effort:M.effort,phrase:M.phrase,breath:inhale,
      vowelJaw:blur(jaw,3),vowelRound:blur(round,3),vowelSpread:blur(spread,3),vowelGate:blur(gate,2),
      glide,relativeLevel:M.intensity,vibrato:M.vib,vibratoRate:M.rate,tilt,formant,
      pitchSlope,attack:onset,release,air:M.breath};
  }
  function apply(w,s){
    const seal=clip(Math.max(w._seal||0,(w.viseme_PP||0)*1.15));
    const hard=clip(Math.max(w.viseme_FF||0,w.viseme_CH||0,w.viseme_SS||0,w.viseme_TH||0)*1.55);
    const tongue=clip(Math.max(w.viseme_nn||0,w.viseme_DD||0,w.viseme_kk||0)*1.35);
    const free=(1-seal)*(1-hard),gate=free*free*s.vowelGate;
    const width=s.vowelSpread,purse=s.vowelRound;
    const blend=(key,target,k)=>{const cur=w[key]||0;w[key]=clip(cur+k*(target-cur))};
    // A tongue consonant can interrupt the sound without fully closing the jaw.
    blend('jawOpen',.36*s.vowelJaw,gate*(.87-.51*tongue));
    w.jawOpen=clip(w.jawOpen+free*.014*s.breath);
    const lip=gate*(1-.72*tongue);
    blend('mouthPucker',.273*purse,.82*lip);
    blend('mouthFunnel',.175*purse,.78*lip);
    blend('viseme_U',.58*purse,.65*lip);
    blend('viseme_I',.41*width,.64*lip);
    blend('viseme_O',.31*purse,.46*lip);
    for(const side of ['Left','Right']){
      blend('mouthStretch'+side,.29*width,.77*lip);
      const rise=s['faceRise'+side[0]]??.5;
      w['mouthSmile'+side]=clip((w['mouthSmile'+side]||0)+.15*lip*(rise-.5));
    }
    w._sungWidth=lip*clip((width-.26)*.8-.49*purse,-1,1);
    w._faceGate=lip*.8;
    w._jaw=w.jawOpen;
  }
  return {measure,align,curves,apply,anchors};
})();
