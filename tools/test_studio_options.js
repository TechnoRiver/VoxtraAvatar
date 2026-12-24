// Node 20+ and FFmpeg. Verify local portrait assets, pose selection and MP3
// bitstream without a GPU. Browser capture is covered by test_recording.py.
const fs=require('node:fs'), assert=require('node:assert/strict');
const {execFileSync}=require('node:child_process');
process.chdir(__dirname+'/..');
global.window=global.self=global;
require('../webapps/assets/recording-options.js');
global.lamejs=new Function(fs.readFileSync('webapps/vendor/lame.all.js','utf8')+';return lamejs')();

async function checkAudio(channels){
  const length=48037, sampleRate=48000;
  const wave=Array.from({length:channels},(_,ch)=>Float32Array.from({length},
    (_,i)=>.5*Math.sin(2*Math.PI*(ch+1)*440*i/sampleRate)));
  const blob=await VoxMP3({length,sampleRate,numberOfChannels:channels,getChannelData:i=>wave[i]},()=>{});
  const input=Buffer.from(await blob.arrayBuffer());
  const data=JSON.parse(execFileSync('ffprobe',['-v','error','-show_streams','-of','json','pipe:0'],{input}));
  const track=data.streams[0];
  assert.equal(track.codec_name,'mp3');
  assert.equal(track.channels,channels);
  assert.equal(+track.sample_rate,sampleRate);
  assert.equal(+track.bit_rate,channels===2?192000:128000);
  const raw=execFileSync('ffmpeg',['-v','error','-i','pipe:0','-f','f32le','pipe:1'],{input});
  const samples=new Float32Array(raw.buffer,raw.byteOffset,raw.length/4);
  assert(samples.length/channels>=length && samples.length/channels<=length+2304);
  for(let ch=0;ch<channels;ch++){
    let crossings=0;
    for(let i=4000+ch;i<44000*channels;i+=channels){
      if(samples[i]<0&&samples[i+channels]>=0)crossings++;
    }
    const hz=crossings*sampleRate/(44000-4000/channels);
    assert(Math.abs(hz-440*(ch+1))<3,hz);
  }
  console.log('Verified MP3',channels,'channel(s)',track.bit_rate,'bps');
}

require('../webapps/assets/portrait-data.js');
require('../webapps/assets/portrait.js');
assert.equal(VoxPortraitData.length,3);
for(const src of VoxPortraitData){
  const data=Buffer.from(src.split(',')[1],'base64');
  assert.equal(data.toString('ascii',8,12),'WEBP');
}
const view=VoxPortrait();
const sealed=view.pose({viseme_PP:.9,jawOpen:.36});
assert.equal(sealed.gap,0);
assert.equal(sealed.weights[0],1);
assert(view.pose({jawOpen:.28}).gap>.6);
assert(view.pose({viseme_FF:1}).weights[12]>.9);
assert(view.pose({mouthPucker:.35,viseme_U:.8,jawOpen:.08}).weights[9]>.5);
(async()=>{await checkAudio(1);await checkAudio(2)})().catch(e=>{console.error(e);process.exitCode=1});
