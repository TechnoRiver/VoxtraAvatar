// Read raw 16 kHz mono float32 PCM on stdin. Use Studio's actual analyser.
const fs=require('node:fs'),path=require('node:path');
const web=path.resolve(__dirname,'../../webapps');
global.window=global;
for(const n of ['pinyin','mandarin','dictionary'])require(web+'/neural/'+n+'.js');
require(web+'/assets/singer-temporal.js');
const h=fs.readFileSync(web+'/voxtraml-studio.html','utf8');
const section=(a,b)=>h.slice(h.indexOf(a),h.indexOf(b,h.indexOf(a)));
const analyze=new Function(section('const NS =','const SAMPLE_XML =')+
  section('function analyze(pcm16k','async function buildFromSelection()')+'return analyze;')();
const bytes=fs.readFileSync(0);
const {frames}=analyze(new Float32Array(bytes.buffer,bytes.byteOffset,bytes.length/4),true);
const x=VoxSingerTemporal.features(frames);
process.stdout.write(JSON.stringify({x,valid:frames.map(f=>f.voiced&&!f.silent)}));
