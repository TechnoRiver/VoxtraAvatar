// Offline integrity check for the five bundled performances. No scripts from
// the song folder are executed. Read only the expected data wrapper.
const fs=require('node:fs'),assert=require('node:assert/strict'),zlib=require('node:zlib'),crypto=require('node:crypto');
process.chdir(__dirname+'/..');
const report=fs.readFileSync('docs/PLAYBACK.md','utf8');
for (const id of 'hcmnw'){
  const data=fs.readFileSync('webapps/songs/'+id+'.js','utf8').trim();
  const prefix='window.VoxtraSongs["'+id+'"]=';
  assert(data.startsWith(prefix)&&data.endsWith(';'));
  const [project,mix]=JSON.parse(data.slice(prefix.length,-1));
  const xml=zlib.gunzipSync(Buffer.from(project,'base64')).toString();
  const name=xml.match(/<title>(.*?)<\/title>/)[1];
  const hash=crypto.createHash('sha256').update(Buffer.from(mix,'base64')).digest('hex');
  assert(report.includes(name+'  '+hash));
  assert.equal((xml.match(/custom-name="song:/g)||[]).length,40);
  const enc=xml.match(/<!--VoxAvatarLyrics:([A-Za-z0-9+/=]+)-->/)[1];
  const lines=JSON.parse(Buffer.from(enc,'base64').toString());
  let end=0;
  for(const [a,b,ws] of lines){
    assert(a>=end&&b>a&&ws.length);
    assert(ws.every(([w,t],i)=>typeof w==='string'&&w.length&&t<b&&(!i||t>=ws[i-1][1])));
    end=b;
  }
  console.log(name,lines.length,'lines, stereo mix and project verified');
}
