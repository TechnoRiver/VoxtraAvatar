// Optional rendering test. Run with Node 20+ and @napi-rs/canvas.
const {Image,Path2D,createCanvas,loadImage}=require('@napi-rs/canvas');
const assert=require('node:assert/strict');
const {createHash}=require('node:crypto');
const controls={speaker:{value:'original'},headMotion:{value:'natural'},backdrop:{value:'studio'}};
global.window=global;
Object.assign(global,{Image,Path2D,document:{createElement:()=>createCanvas(1,1),getElementById:s=>controls[s]}});
require('../webapps/assets/portrait-data.js');
require('../webapps/assets/imagelip-weights.js');
require('../webapps/assets/imagelip-neural.js');
require('../webapps/assets/portrait.js');
function hash(pixels){return createHash('sha256').update(pixels).digest('hex')}
(async()=>{
 const [photo,mouth,eyes]=await Promise.all(VoxPortraitData.map(s=>loadImage(s)));
 assert.equal(VoxApertures.length,80);
 for(const [sheet,w,h,num] of [[mouth,288,224,80],[eyes,520,128,20]]){
   const g=createCanvas(sheet.width,sheet.height).getContext('2d');
   g.drawImage(sheet,0,0);
   const seen=new Set();
   for(let y=0;y<sheet.height;y+=h)for(let x=0;x<sheet.width;x+=w){
     const d=g.getImageData(x,y,w,h).data;
     assert(d.some((v,i)=>i%4===3&&v>245));
     seen.add(hash(d));
   }
   assert.equal(seen.size,num);
 }
 const src=createCanvas(1080,1920).getContext('2d');
 src.drawImage(photo,0,0);
 const g=createCanvas(1440,3584).getContext('2d');
 g.drawImage(mouth,0,0);
 assert.equal(hash(g.getImageData(40,60,208,80).data),hash(src.getImageData(331,992,208,80).data));
 const view=VoxPortrait(),stage=createCanvas(540,960),ctx=stage.getContext('2d');
 await view.init(stage);
 const frame=(t,w={})=>{view.draw(w,{time:t,playing:true,emphasis:.58});return ctx.getImageData(0,0,540,960).data};
 const a=frame(.35),b=frame(1.16);
 assert.notEqual(hash(a),hash(b));
 assert.equal(hash(a.slice(-100*540*4)),hash(b.slice(-100*540*4)));
 assert.equal(hash(frame(.35)),hash(a));
 controls.headMotion.value='off';
 assert.equal(hash(frame(.35)),hash(frame(1.44)));
 assert.notEqual(hash(frame(1.44)),hash(frame(1.44,{eyeBlinkLeft:1})));
 assert.notEqual(hash(frame(1.44)),hash(frame(1.44,{jawOpen:.31})));
 controls.headMotion.value='natural';controls.backdrop.value='green';
 for(const [w,h] of [[540,960],[1280,720]]){
   view.capture(w,h);
   for(const t of [0,.7,1.32,2.81,5.14]){
     view.draw({jawOpen:.25},{time:t});
     assert.deepEqual([...ctx.getImageData(0,0,1,1).data],[0,255,0,255]);
   }
 }
 // Continuously varying jaw drive must create many distinct contours rather
 // than quantizing to a fixed set of premade sprites.
 const outlines=new Set();
 const mouthAt=(w,o={})=>view.shape(w,view.pose(w),o);
 const m=mouthAt({viseme_PP:.9,jawOpen:.3,_seal:1});
 assert.equal(m.gap,0);
 for(let n=1;n<=480;n++){
   const s=mouthAt({jawOpen:.344*n/480,viseme_aa:.4*n/480},{emphasis:.45});
   assert(s.half<=105 && s.half>=76 && s.gap>=0 && s.gap<=66);
   outlines.add(s.gap.toFixed(4));
 }
 assert(outlines.size>460,'Contour interpolation stalled');
 const tex=mouthAt({jawOpen:.28}).textures;
 assert(Math.abs(tex.reduce((a,t)=>a+t[1],0)-1)<1e-6);
 for(const background of ['studio','green']){
   const color=background==='studio'?[221,220,217,255]:[0,255,0,255];
   controls.backdrop.value=background;
   for(const [width,height] of [[360,640],[640,360]]){
     view.capture(width,height);
     for(const time of [.94,2.24,3.19,6.41]){
       controls.speaker.value=time<3?'original':'mirror';
       view.draw({jawOpen:.25,viseme_aa:.5},{time,emphasis:.85,fine:true,neural:time>.95});
       const data=ctx.getImageData(0,0,width,height).data;
       // Top margin and both sides include the former rotated image boundary.
       for(let y=0;y<height*.66;y+=2){
         for(let x=0;x<width;x+=2){
           if(y>=height*.014 && x>=width*.03 && x<width*.97)continue;
           const i=(y*width+x)*4;
           for(let c=0;c<4;c++)assert(data[i+c]===color[c],background+' at '+[width,height,time,x,y,data[i+c]]);
         }
       }
     }
   }
 }
 const net=ImageLipNeural;
 for(const [key,n] of [['motion',1],['skin',57*43*3],['oral',193*65*3]]){
   const spec=ImageLipWeights[key];
   assert(spec.rmse<spec.baseline*.48);
   for(const val of [0,.36,1]){
     const values=net.predict(key,spec.mean.map(()=>val));
     assert.equal(values.length,n);
     assert(values.every(Number.isFinite));
   }
 }
 assert.equal(net.temporal(.52,.52,.52,.52,.52),.52);
 const filtered=net.temporal(.25,.27,.34,.27,.25);
 assert(filtered>=.25 && filtered<=.34);
 controls.speaker.value='original';
 controls.headMotion.value='off';
 view.capture(1080,1920);
 function sample(neural){
   view.draw({jawOpen:.31,viseme_aa:.68,mouthSmileLeft:.14},{time:.6,playing:true,emphasis:.73,fine:true,neural});
   return [[410,1130,145,110],[300,1030,75,67],[0,0,1080,875],[0,1600,1080,320]]
    .map(box=>hash(ctx.getImageData(...box).data));
 }
 const old=sample(false),hq=sample(true);
 assert.notEqual(hq[0],old[0],'Mouth did not change');
 assert.notEqual(hq[1],old[1],'Cheek did not change');
 assert.deepEqual(hq.slice(2),old.slice(2),'Upper portrait or torso changed');
 assert.deepEqual(sample(true),hq,'Inference must be deterministic');
 assert.deepEqual(sample(false),old,'High renderer changed after neural inference');
 const tiny=createCanvas(3,3),tinyCtx=tiny.getContext('2d'),times=[];
 const expose=net.shutter(tiny,60,100,t=>{
   times.push(t);
   tinyCtx.fillStyle=t===50?'#ffffff':'#000000';tinyCtx.fillRect(0,0,3,3);
 });
 expose(50);
 assert.deepEqual(times,[50-220/60,50+220/60,50]);
 assert(Math.abs(tinyCtx.getImageData(0,0,1,1).data[0]-153)<=1);
 expose(0);expose(100);
 assert(Math.min(...times)===0&&Math.max(...times)===100);
 console.log('Neural model outputs, lower-face region, repeatability and Ultra shutter passed');
 console.log(outlines.size+' distinct interpolated jaw positions and stationary background checks passed');
 console.log('80 distinct mouth cells, 20 distinct eye cells, matched neutral lips, motion/repeatability, stationary torso, off switch and chroma passed.');
})().catch(e=>{console.error(e);process.exitCode=1});
