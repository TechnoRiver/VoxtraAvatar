// Lazy scripts keep file:// playback offline. The XML contains a portable WAV.
// Only bundled performances carry a separate original stereo master.
window.VoxtraSongs=Object.create(null);
window.createPlaylist=function($,bytes){
  const picker=$('songSelect'),custom=$('customSong'),strip=$('songLyrics'),toggle=$('lyricsToggle');
  let cues=[],lastLine=null,lastWord=null,current=null,loading=false;
  function readLyrics(xml){
    const mark='<!--VoxAvatarLyrics:',at=xml.lastIndexOf(mark);
    if(at<0)return [];
    const end=xml.indexOf('-->',at);
    if(end<0||end-at>2000000)return [];
    try{
      const items=JSON.parse(new TextDecoder().decode(bytes(xml.slice(at+mark.length,end))));
      if(Array.isArray(items)&&items.every(([a,b,ws],i)=>Number.isFinite(a)&&Number.isFinite(b)&&a>=0&&b>a&&
        (!i||a>=items[i-1][1])&&Array.isArray(ws)&&ws.length&&ws.every(([word,t])=>typeof word==='string'&&Number.isFinite(t))))return items;
    }catch{}
    return [];
  }
  function show(t){
    if(strip.hidden||!cues.length)return;
    const i=cues.findIndex(([a,b])=>a<=t&&t<b);
    const line=cues[i],words=line?.[2];
    if(i!==lastLine){
      lastLine=i;lastWord=-1;
      strip.replaceChildren();
      strip.classList.toggle('interlude',!line);
      if(!line)strip.textContent=t<cues[0][0]?'Instrumental intro':t>=cues.at(-1)[1]?'Outro':'Instrumental';
      else for(const [text] of words){
        const token=document.createElement('span');token.textContent=text;
        if(strip.childNodes.length)strip.append(' ');
        strip.append(token);
      }
    }else if(!line){
      const label=t<cues[0][0]?'Instrumental intro':t>=cues.at(-1)[1]?'Outro':'Instrumental';
      if(strip.textContent!==label)strip.textContent=label;
    }
    if(!line)return;
    const active=words.findLastIndex(([,start])=>start<=t);
    if(active!==lastWord){
      strip.children[lastWord]?.classList.remove('current');
      strip.children[active]?.classList.add('current');
      lastWord=active;
    }
  }
  function refresh(){
    strip.hidden=!cues.length||toggle.getAttribute('aria-pressed')!=='true';
    lastLine=null;
    show(($('audioPlayer').currentTime||0)*1000);
  }
  toggle.onclick=()=>{
    toggle.setAttribute('aria-pressed',String(toggle.getAttribute('aria-pressed')!=='true'));
    refresh();
  };
  function attach(xml,title,bundle){
    current=bundle||null;
    custom.hidden=!!bundle;
    custom.textContent=bundle?'Current project':title;
    picker.value=bundle?.key||'';
    cues=readLyrics(xml);
    strip.replaceChildren();
    toggle.disabled=!cues.length;
    toggle.title=cues.length?'Show or hide synchronized lyrics':'No synchronized lyrics in this project';
    refresh();
  }
  async function load(key,apply){
    if(loading||!['h','c','m','n','w'].includes(key))return;
    loading=true;
    const controls=[picker,$('openProject'),$('btnLoadDefault'),$('btnAudioSynth'),$('btnAudioRecord'),$('recordLoaded'),$('btnRenderEdited'),$('btnPlayPause')].filter(b=>!b.disabled);
    const script=document.createElement('script');
    try{
      controls.forEach(b=>b.disabled=true);
      picker.value=key;
      $('audioPlayer').pause();
      $('audioStatus').textContent='Loading song…';
      await new Promise((resolve,reject)=>{
        script.onload=resolve;
        script.onerror=()=>reject(Error('Missing song. Extract the complete Voxtra Avatar ZIP.'));
        script.src='songs/'+key+'.js';document.head.append(script);
      });
      const [compressed,mp3]=window.VoxtraSongs[key];
      const stream=new Blob([bytes(compressed)]).stream().pipeThrough(new DecompressionStream('gzip'));
      const xml=await new Response(stream).text();
      await apply(xml,{key,mix:new Blob([bytes(mp3)],{type:'audio/mpeg'})});
    }finally{
      delete window.VoxtraSongs[key];script.remove();
      controls.forEach(b=>b.disabled=false);
      picker.value=current?.key||'';
      loading=false;
    }
  }
  async function stereo(){
    if(!current)return null;
    const audio=await new OfflineAudioContext(2,1,48000).decodeAudioData(await current.mix.arrayBuffer());
    return {left:audio.getChannelData(0),right:audio.getChannelData(1),sr:audio.sampleRate};
  }
  return {show,load,attach,stereo,get mix(){return current?.mix},get key(){return current?.key||''},get loading(){return loading}};
};
