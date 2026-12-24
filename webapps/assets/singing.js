// All timestamps outside the LRC reader are relative to the selected mix.
(function(){
  function sliceStem(stem,start,end,offset){
    const out=new Float32Array(end-start);
    const from=start-offset,lo=Math.max(from,0),hi=Math.min(stem.length,end-offset);
    if(hi<=lo)throw Error('No overlap with the vocal stem. Check its start offset or clear it.');
    out.set(stem.subarray(lo,hi),lo-from);
    return out;
  }

  // Include leading and trailing silence in each analysis window. For a
  // clipped LRC line retain its approximate fraction of the written lyrics.
  function lines(input,start,total,full){
    const stamps=/\[(\d{1,3}):(\d{2})(?:[.:](\d{1,3}))?\]/g;
    if(!input.match(stamps))return [{start:0,end:total,text:input,lo:0,hi:1}];
    const all=[];
    const delta=Number(input.match(/\[offset:([+-]?\d+)\]/i)?.[1]||0);
    for(const row of input.split(/\r?\n/)){
      const text=row.replace(stamps,'').trim();
      for(const m of row.matchAll(stamps)){
        const t=(+m[1]*60 + +m[2])*1000+Number((m[3]||'').padEnd(3,'0'))-delta;
        all.push({t,text});
      }
    }
    all.sort((a,b)=>a.t-b.t);
    const result=[];
    all.forEach(({t,text},i)=>{
      const end=all[i+1]?.t??full;
      if(end<=t||end<=start||t>=start+total||!text)return;
      const a=Math.max(t,start),b=Math.min(end,start+total);
      result.push({start:a-start,end:b-start,text,lo:(a-t)/(end-t),hi:(b-t)/(end-t)});
    });
    if(!result.length)throw Error('No timed lyrics in this selection. LRC times use the full song clock.');
    return result;
  }
  function syllables(words,info){
    const units=[];
    words.forEach(({phs,nucleus},word)=>{
      let vowels=phs.map((p,i)=>info(p).isVowel?i:-1).filter(i=>i>=0);
      if(nucleus!=null)vowels=[nucleus];
      if(!vowels.length)vowels=[0];
      let start=0;
      vowels.forEach((v,i)=>{
        const end=i===vowels.length-1?phs.length:Math.max(v+1,vowels[i+1]-1);
        units.push({word,phs:phs.slice(start,end),nucleus:v-start});
        start=end;
      });
    });
    return units;
  }
  // A note sustains its vowel. Keep the attack and coda brief even if the
  // singer holds a syllable over several pitches.
  function stretch(unit,start,end,info,word,segs){
    const {phs,nucleus}=unit,span=end-start;
    const lengths=phs.map((p,i)=>i===nucleus?0:Math.min(98,info(p).dur*(i<nucleus ? .87 : .76)));
    const edges=lengths.reduce((a,b)=>a+b,0),scale=Math.min(1,.55*span/(edges||1));
    let a=start;
    for(let i=0;i<phs.length;i++){
      const b=i===phs.length-1?end:a+(i===nucleus?span-edges*scale:lengths[i]*scale);
      if(b>a)segs.push({ipa:phs[i],word,startMs:a,endMs:b,weight:i===nucleus ? .97 : .91});
      a=b;
    }
  }

  function align({input,mandarin,english,A,info,islands,start,total,full}){
    const words=[],segs=[],ranges=islands(A);
    let cursor=0;
    function rest(end){
      if(end>cursor)segs.push({ipa:'sil',startMs:cursor,endMs:end,word:-1});
      cursor=end;
    }
    for(const row of lines(input,start,total,full)){
      const list=mandarin?VoxMandarin.words(row.text):english(row.text);
      const units=syllables(list,info);
      const selected=units.slice(Math.floor(row.lo*units.length),Math.ceil(row.hi*units.length));
      if(!selected.length)continue;
      const base=words.length;
      words.push(...list);
      const spans=ranges.filter(s=>s.endMs>row.start&&s.startMs<row.end)
        .map(s=>[Math.max(row.start,s.startMs),Math.min(row.end,s.endMs)])
        .filter(([a,b])=>b-a>=25);
      const duration=spans.reduce((sum,[a,b])=>sum+b-a,0);
      if(!duration)continue;
      if(duration<selected.length*25)throw Error('Too many syllables for the vocal audio. Check lyric times and stem alignment.');
      let elapsed=0,previous=0;
      for(const [a,b] of spans){
        rest(a);
        // Map cumulative voiced time to syllable centres. A single syllable
        // may continue across a breath without repeating its consonants.
        const end=elapsed+b-a;
        const stop=Math.min(selected.length,Math.round(end/duration*selected.length));
        const count=stop-previous;
        if(count===0){
          const u=selected[Math.max(0,previous-1)];
          segs.push({ipa:u.phs[u.nucleus],word:base+u.word,startMs:a,endMs:b});
        }else{
          const len=(b-a)/count;
          let begin=a;
          for(let i=0;i<count;i++){
            const u=selected[previous+i];
            let split=b;
            if(i<count-1){
              const ideal=a+len*(i+1),radius=Math.min(220,.38*len);
              let best=-Infinity;
              split=ideal;
              for(let t=Math.ceil((ideal-radius)/A.hopMs);t<=(ideal+radius)/A.hopMs;t++){
                const f=A.frames[t],before=A.frames[t-4],after=A.frames[t+4];
                if(!f||!before||!after)continue;
                const rise=after.rmsN-f.rmsN;
                const jump=after.f0&&before.f0?Math.min(.35,Math.abs(Math.log2(after.f0/before.f0))):0;
                const score=rise+.5*jump+.25*(1-f.rmsN)-.42*((t*A.hopMs-ideal)/radius)**2;
                if(score>best){best=score;split=t*A.hopMs;}
              }
            }
            stretch(u,begin,split,info,base+u.word,segs);
            begin=split;
          }
        }
        previous=stop;elapsed=end;cursor=b;
      }
    }
    rest(total);
    if(!words.length)throw Error('No usable lyrics. Select the correct language or leave the lyrics empty.');
    return {words,segs};
  }

  function acoustic(A,classify){
    const frames=A.frames,spoken=frames.map((f,i)=>classify(f,frames[i-1]));
    const segs=[];
    for(let i=0;i<frames.length;i++){
      const f=frames[i];
      let ipa=spoken[i];
      if(f.voiced&&!f.silent){
        const score=new Map();
        for(let j=Math.max(0,i-7);j<=Math.min(frames.length-1,i+7);j++){
          const x=frames[j];
          if(!x.voiced||x.silent)continue;
          const label=['ɑ','ɛ','i','u','ɔ','ə','ʊ','uː'].includes(spoken[j])?spoken[j]:'ə';
          score.set(label,(score.get(label)||0)+8-Math.abs(i-j));
        }
        ipa=[...score].sort((a,b)=>b[1]-a[1])[0]?.[0]||ipa;
      }
      const prev=segs.at(-1);
      if(prev&&prev.ipa===ipa)prev.endMs=(i+1)*A.hopMs;
      else segs.push({ipa,startMs:i*A.hopMs,endMs:(i+1)*A.hopMs});
    }
    return segs;
  }
  window.VoxSinging={align,lines,acoustic,sliceStem,syllables,stretch};
})();
