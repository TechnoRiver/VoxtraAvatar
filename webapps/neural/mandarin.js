// Tone-bearing Kokoro v1 tokens follow the Misaki Mandarin conventions.
// IPA transcription adapted from pinyin-to-ipa (see licenses).
(function(){
  const initials={b:'p',p:'pʰ',m:'m',f:'f',d:'t',t:'tʰ',n:'n',l:'l',g:'k',k:'kʰ',h:'x',
    j:'ʨ',q:'ʨʰ',x:'ɕ',zh:'ꭧ',ch:'ꭧʰ',sh:'ʂ',r:'ɻ',z:'ʦ',c:'ʦʰ',s:'s'};
  // Tone follows the nucleus, before any final nasal.
  const finals={a:'a*',ai:'ai*',an:'a* n',ang:'a* ŋ',ao:'au*',e:'ɤ*',ei:'ei*',en:'ə* n',eng:'ə* ŋ',
    i:'i*',ia:'j a*',ian:'j ɛ* n',iang:'j a* ŋ',iao:'j au*',ie:'j e*',in:'i* n',iu:'j ou*',ing:'i* ŋ',
    iong:'j ʊ* ŋ',ong:'ʊ* ŋ',ou:'ou*',u:'u*',ui:'w ei*',ua:'w a*',uai:'w ai*',uan:'w a* n',
    un:'w ə* n',uang:'w a* ŋ',ueng:'w ə* ŋ',uo:'w o*',o:'w o*',v:'y*',ve:'ɥ e*',van:'ɥ ɛ* n',
    vn:'y* n',er:'ɚ*',m:'m*',n:'n*',ng:'ŋ*',hm:'h m*',hng:'h ŋ*',yo:'j ɔ*',lo:'l w o*'};
  const zero={yi:'i',yin:'in',ying:'ing',you:'iu',wong:'ong',wu:'u',wei:'ui',wen:'un',weng:'ueng',yu:'v',yue:'ve',yuan:'van',yun:'vn'};
  const ipa={ʨ:'tɕ','ʨʰ':'tɕʰ','ꭧ':'ʈʂ','ꭧʰ':'ʈʂʰ','ʦ':'ts','ʦʰ':'tsʰ',ai:'aɪ',au:'aʊ',ou:'oʊ',ei:'eɪ'};
  const aliases={'pʰ':'p','tʰ':'t','kʰ':'k',x:'h','tɕ':'tʃ','tɕʰ':'tʃ','ʈʂ':'tʃ','ʈʂʰ':'tʃ',ʂ:'ʃ',ɕ:'ʃ',ɻ:'ɹ',ts:'s','tsʰ':'s',a:'ɑ',o:'ɔ',u:'uː',ɤ:'ʌ',ɥ:'w',y:'uː',ɨ:'ɪ'};
  const tones=['','→','↗','↓','↘',''];
  function parse(value){
    let tone=Number(value.match(/[1-5]$/)?.[0])||5;
    const py=value.toLowerCase().replace(/ü|u:/g,'v').normalize('NFD').replace(/[\u0304\u0301\u030c\u0300]/g,m=>{
      tone=' \u0304\u0301\u030c\u0300'.indexOf(m);return '';
    }).replace(/u\u0308/g,'v').replace(/[1-5]$/,'').replace('e\u0302','e');
    return {py,tone};
  }
  function transcribe({py,tone,text}){
    const head=/^(zh|ch|sh|[bpmfdtnlgkhjqxrzcs])/.exec(py)?.[0]||'';
    let tail=py.slice(head.length),initial=initials[head]||'';
    if(['m','n','ng','hm','hng'].includes(py)){initial='';tail=py;}
    if(!head)tail=zero[py]||py.replace(/^y/,'i').replace(/^w/,'u');
    if(/^[jqx]$/.test(head))tail=tail.replace(/^u/,'v');
    if(/^[ln]$/.test(head)&&tail==='ue')tail='ve';
    let final=finals[tail];
    if(/^(zh|ch|sh|r|z|c|s)i$/.test(py))final='ɨ*';
    if(py==='o')final='ɔ*';
    if(py==='yo')final='j ɔ*';
    if(!final||!py)throw Error('Unknown Mandarin syllable “'+text+'”. Use Chinese characters or spaced Pinyin such as ni3 hao3.');
    const entries=[initial,...final.split(' ')].filter(Boolean);
    const phs=entries.map(s=>s.replace('*','')).map(s=>ipa[s]||s);
    return {text,py,tone,phs,codes:entries.map(s=>s.replace('*',tones[tone])),nucleus:entries.findIndex(s=>s.includes('*'))};
  }
  const overrides={朋友:'péng you',我们:'wǒ men',你们:'nǐ men',他们:'tā men',她们:'tā men',什么:'shén me',时候:'shí hou',
    喜欢:'xǐ huan',知道:'zhī dào',音乐:'yīn yuè',音樂:'yīn yuè',重庆:'chóng qìng',重慶:'chóng qìng',
    银行:'yín háng',銀行:'yín háng',快乐:'kuài lè',快樂:'kuài lè',长大:'zhǎng dà',長大:'zhǎng dà',觉得:'jué de',
    哪里:'nǎ lǐ',漂亮:'piào liang',明白:'míng bai',孩子:'hái zi',着急:'zháo jí',看着:'kàn zhe',為了:'wèi le'};
  function numbers(text){
    const digits='零一二三四五六七八九';
    return text.replace(/\d+/g,(num,i)=>{
      if(!i||!/[a-züv:]/i.test(text[i-1])){
        if(num.length>4||text[i+num.length]==='年'||num.startsWith('0'))return [...num].map(d=>digits[d]).join('');
        let out='',zero=false;
        for(let j=0;j<num.length;j++){
          const n=+num[j],power=num.length-1-j;
          if(!n){zero=!!out;continue;}
          if(zero)out+='零';
          if(!(power===1&&!out&&n===1))out+=digits[n];
          out+=['','十','百','千'][power];zero=false;
        }
        return out;
      }
      return num;
    });
  }
  function words(input){
    const {phrases,characters}=window.voxPinyin;
    const text=numbers(input.normalize('NFC').replace(/[０-９]/g,c=>String(c.charCodeAt(0)-65296)));
    const out=[];
    for(const [chunk] of text.matchAll(/\p{Script=Han}+|[a-zA-ZüÜāáǎàēéěèīíǐìōóǒòūúǔùǖǘǚǜńňǹḿê]+(?::[a-z]*)?[1-5]?|[，,。！？!?；;、.\n]|\d+/gu)){
      if(/^[，,。！？!?；;、.\n]$/.test(chunk)){
        if(out.length)out.at(-1).boundary=chunk;
        continue;
      }
      if(!/\p{Script=Han}/u.test(chunk)){
        out.push({...parse(chunk),text:chunk,join:false});continue;
      }
      const chars=Array.from(chunk);
      for(let i=0;i<chars.length;){
        let readings=null;
        for(let n=Math.min(8,chars.length-i);n>=2;n--){
          const term=chars.slice(i,i+n).join('');
          const value=overrides[term]||phrases[term];
          if(value && value.split(' ').length===n){readings=value.split(' ');break;}
        }
        if(!readings)readings=[characters[chars[i]]];
        readings.forEach((v,k)=>{
          const c=chars[i+k];
          if(!v)throw Error('No pronunciation for '+c+'. Replace it with spaced Pinyin.');
          out.push({...parse(v),text:c,join:k>0});
        });
        i+=readings.length;
      }
    }
    if(!out.length)throw Error('Enter Mandarin text or spaced Pinyin.');
    return out.map((s,i)=>{
      const next=s.boundary?null:out[i+1];
      let tone=s.tone;
      if(next){
        if(tone===3&&next.tone===3)tone=2;
        if(s.text==='不'&&next.tone===4)tone=2;
        if(s.text==='一'&&out[i-1]?.text!=='第'&&next.tone<=4&&!/[零一二三四五六七八九十百千万年]/.test(next.text))
          tone=next.tone===4?2:4;
      }
      return {...transcribe({...s,tone}),join:s.join,boundary:s.boundary};
    });
  }
  // Reuse Studio's phrase builder. The neural duration output replaces the
  // temporary intervals after each clause is synthesized.
  function plan(text,buildItems){
    const items=[],all=words(text);
    let group=[],time=0,index=0;
    for(const word of all){
      group.push(word);
      if(!word.boundary&&group.length<48&&word!==all.at(-1))continue;
      const segs=[];
      group.forEach((w,k)=>w.phs.forEach(ipa=>{segs.push({word:k,ipa,startMs:time,endMs:time+100});time+=100;}));
      const phrase=buildItems(segs,time,group).find(x=>x.kind==='phrase');
      phrase.id='p'+(++index);
      phrase.phraseType=/[?？]/.test(word.boundary||'')?'yes-no-question':/[!！]/.test(word.boundary||'')?'exclamation':/[，,、；;]/.test(word.boundary||'')?'continuation':'statement';
      phrase.words.forEach((w,i)=>{
        w.join=group[i].join;
        w.syllables[0].phonemes.forEach((ph,j)=>ph.kokoro=group[i].codes[j]);
      });
      items.push(phrase);group=[];
    }
    return {items};
  }
  window.VoxMandarin={words,aliases,plan};
})();
