// LAME works on signed 16-bit samples. Keep only a single block of input
// per channel and yield regularly so long recordings do not freeze the UI.
window.VoxMP3=async function(buffer,progress){
  if(!window.lamejs?.Mp3Encoder)throw Error('MP3 encoder unavailable. Extract the full Studio folder.');
  const channels=Math.min(2,buffer.numberOfChannels);
  if(!channels||!buffer.length)throw Error('The recording has no audio.');
  const tracks=Array.from({length:channels},(_,i)=>buffer.getChannelData(i));
  const enc=new lamejs.Mp3Encoder(channels,buffer.sampleRate,channels===2?192:128);
  const blocks=tracks.map(()=>new Int16Array(1152));
  const chunks=[];
  let next=performance.now()+40;
  for(let off=0;off<buffer.length;off+=1152){
    const n=Math.min(1152,buffer.length-off);
    for(let ch=0;ch<channels;ch++){
      const input=tracks[ch],output=blocks[ch];
      for(let i=0;i<n;i++){
        const v=Math.min(1,Math.max(-1,input[off+i]));
        output[i]=Math.round(v*(v<0?32768:32767));
      }
    }
    const bytes=enc.encodeBuffer(...blocks.map(b=>b.subarray(0,n)));
    if(bytes.length)chunks.push(bytes);
    if(performance.now()>=next){
      progress(Math.floor(100*(off+n)/buffer.length));
      await new Promise(resolve=>setTimeout(resolve,0));
      next=performance.now()+40;
    }
  }
  chunks.push(enc.flush());
  const blob=new Blob(chunks,{type:'audio/mpeg'});
  if(!blob.size)throw Error('MP3 encoding returned no data.');
  return blob;
};
