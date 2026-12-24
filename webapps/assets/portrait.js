// ImageLip • local Canvas 2D renderer. All landmarks in 1080 x 1920 portrait pixels.
// Image data is embedded to keep file:// recording origin-clean.
window.VoxPortrait=function(){
  const $=id=>document.getElementById(id);
  const clamp=(v,a=0,b=1)=>Math.max(a,Math.min(b,v));
  const smooth=x=>{x=clamp(x);return x*x*(3-2*x)};
  function layer(w,h){
    const c=document.createElement('canvas');c.width=w;c.height=h;return c.getContext('2d');
  }
  function image(src){return new Promise((resolve,reject)=>{
    const i=new Image();i.onload=()=>resolve(i);i.onerror=()=>reject(Error('Check portrait-data.js'));i.src=src;
  })}
  let skinLayer,photoSource,project;
  let stage,ctx,keyed,mouthSheet,eyeSheet,loaded=false,locked=false,drag=null;
  let zoom=1,panX=0,panY=0,preset='front';
  function prepare(photo,sheet,lids){
    if(sheet.width!==1440||sheet.height!==3584||lids.width!==2080||lids.height!==640)
      throw Error('ImageLip atlas mismatch. Extract the entire Studio folder.');
    photoSource=photo;
    registerMouth(photo,sheet);mouthSheet=sheet;eyeSheet=lids;
    const cut=layer(1080,1920);
    // A hand-traced silhouette keeps the white blouse separate from the grey backdrop.
    cut.clip(new Path2D('M1 1920 L1 1843 Q64 1730 229 1618 L348 1502 Q382 1436 413 1306 L389 1186 Q298 1115 251 1052 Q205 980 176 917 L159 810 Q150 737 118 693 Q27 521 83 352 Q132 175 314 114 Q392 74 486 96 Q570 34 655 110 Q755 126 817 242 Q907 398 876 548 L869 659 Q891 727 830 797 L804 851 Q799 888 774 879 L737 988 Q718 1054 760 1178 Q790 1161 803 1221 L923 1404 Q1019 1458 1079 1494 L1080 1920 Z'));
    cut.drawImage(photo,0,0);
    // Estimate thin hair from local contrast with the grey source wall.
    // Keep the shirt and jewellery within the traced silhouette. The moving
    // layer has no rectangular background, even at the limits of head tilt.
    const pix=cut.getImageData(0,0,1080,1920),d=pix.data;
    const raw=layer(1080,1180);raw.drawImage(photo,0,0);
    const src=raw.getImageData(0,0,1080,1180).data;
    for(let y=3;y<1180;y++)for(let x=4;x<1076;x++){
      const j=4*(y*1080+x);
      if(y>=590&&x>275&&x<665)continue;
      if(y>787&&y<884&&x>755&&x<816)continue;
      const r=src[j],g=src[j+1],b=src[j+2];
      const keep=smooth((Math.max(r-b,199-g)-7)/13);
      const wall=205+17*smooth((x-218)/640);
      const dark=wall-g;
      const a=Math.max(d[j+3]*keep/255,smooth((dark-9)/40));
      if(!a){d[j+3]=0;continue}
      d[j]=r;d[j+1]=g;d[j+2]=b;d[j+3]=255*a;
    }
    cut.putImageData(pix,0,0);keyed=cut.canvas;
  }
  function pose(w){
    const v=k=>w['viseme_'+k]||0;
    const seal=clamp(Math.max(w._seal||0,v('PP')*1.15));
    const jaw=clamp((w.jawOpen||0)*2.76)*(1-seal);
    const round=clamp((w.mouthPucker||0)*2.2+(w.mouthFunnel||0)*1.8+v('O')*.65);
    const gap=clamp(jaw*.95+.19*v('I')+.12*v('SS')+.24*v('TH')+.075*v('FF')+.1*v('CH'))*(1-seal);
    const weights=Array(16).fill(0);
    function ramp(nodes,x,amount){
      let n=1;
      while(n<nodes.length-1&&nodes[n][0]<x)n++;
      const [a,i]=nodes[n-1],[b,j]=nodes[n],f=clamp((x-a)/(b-a));
      weights[i]+=amount*(1-f); weights[j]+=amount*f;
    }
    ramp([[0,0],[.093,1],[.28,4],[.51,5],[.74,6],[1,7]],gap,1-round);
    ramp([[0,8],[.25,9],[.67,10],[1,11]],gap,round);
    function mix(i,q){
      q=clamp(q);for(let k=0;k<16;k++)weights[k]*=1-q;weights[i]+=q;
    }
    mix(3,v('I')*1.63);mix(14,(v('nn')+v('DD'))*.97);
    mix(2,v('SS')*1.26);mix(15,v('CH')*1.5);mix(13,v('TH')*1.3);mix(12,v('FF')*1.06);
    mix(0,seal);
    return {gap,weights,round,jaw,seal};
  }

  // A pose has a sound family (row) and articulation strength (column).
  // Every cell is registered to (435,1022), at the source portrait's scale.
  function selectCells(w,p,o){
    const {weights,gap,seal}=p, entries=[];
    const accent=clamp((o.emphasis||0)*.63+(o.pitchLift||0)*.37);
    const articulation=clamp(.43+accent*.47+(o.style==='mumbled'?-.39:
      o.style==='enunciated'?.17:o.style==='emphatic'?.35:0));
    const put=(index,q)=>{if(q>.0001)entries.push([index,q])};
    for(let row=0;row<16;row++){
      if(weights[row]<.005)continue;
      const q=weights[row]**1.32;
      const hi=VoxApertures[row*5+4],lo=VoxApertures[row*5];
      const desired=row===0?seal:clamp((gap*59-lo)/(hi-lo));
      const strong=clamp(articulation*.58+desired*.42+(o.singing?.08:0));
      const u=4*strong,c=Math.floor(u);
      put(row*5+c,q*(1-u+c));put(row*5+c+1,q*(u-c));
    }
    return entries.sort((a,b)=>b[1]-a[1]);
  }
  // ImageLip's lip seam measured on the source portrait, every 10px from x=330.
  const line=[1029,1030,1029,1027,1026,1025,1023,1022,1024,1023,1022,1021,1021,1020,1019,1019,1018,1018,1018,1016,1014,1012];
  function seam(x){
    const t=clamp((x-330)/10,0,20.999999),k=Math.floor(t);
    return line[k]+(line[k+1]-line[k])*(t-k);
  }
  const halfWidths=[105,101,103,105,102,101,100,100,77,79,82,85,101,100,101,94];
  // Cell geometry before blending. Map each interior onto a common (u,v)
  // domain bounded by its own upper and lower lip edges. Only teeth and
  // tongue are mixed. The contour itself is drawn once from the photograph.
  function cellGeometry(k){
    const i=Math.floor(k/5),s=k%5/4,round=i>=8&&i<=11;
    const half=halfWidths[i]+(105-halfWidths[i])*.40*(1-s)-(i===0?s*1.08:0);
    const ratio=i===8?.29:i===9?.48:round||i===15?.79:.984;
    return {index:k,half,radius:ratio*half,gap:VoxApertures[k],
      exponent:i===8?.72:i===9?.70:round||i===15?.78:1.05,
      roll:round?5:i===0?s*1.2:0,smile:(i===3?5:i===2||i===4||i===5||i===15?1:0)*(s+.5)};
  }
  function sampleRGB(data,stride,x,y,out,weight){
    const ix=Math.floor(x),iy=Math.floor(y),u=x-ix,v=y-iy;
    const j=4*(iy*stride+ix),l=j+4*stride;
    for(let c=0;c<3;c++){
      const a=data[j+c],b=data[l+c];
      out[c]+=weight*((a+u*(data[j+c+4]-a))*(1-v)+(b+u*(data[l+c+4]-b))*v);
    }
  }
  let sourcePixels,interiors;
  const buffers=[];
  function registerMouth(photo,sheet){
    const skin=layer(344,300);
    skin.drawImage(photo,263,894,344,300,0,0,344,300);
    sourcePixels=skin.getImageData(0,0,344,300).data;
    const ref=layer(288,224),rgb=new Float32Array(3);
    interiors=Array.from({length:80},(_,k)=>{
      const m=cellGeometry(k);
      if(!m.gap)return m;
      ref.clearRect(0,0,288,224);
      ref.drawImage(sheet,k%5*288,Math.floor(k/5)*224,288,224,0,0,288,224);
      const src=ref.getImageData(0,0,288,224).data;
      m.tex=new Uint8ClampedArray(193*65*4);
      for(let x=0;x<=192;x++){
        const u=(x/96-1)*.96,dx=u*m.radius;
        const height=m.gap*(1-u*u)**m.exponent;
        const middle=90-.075*dx+m.roll-m.smile*(dx/m.half)**2;
        for(let y=0;y<=64;y++){
          const j=(193*y+x)*4;
          rgb.fill(0);
          sampleRGB(src,288,144+dx,middle+height*(.04+.92*y/64-.2),rgb,1);
          for(let c=0;c<3;c++)m.tex[j+c]=rgb[c];
        }
      }
      return m;
    });
  }
  function shape(w,p,o){
    const anchors=selectCells(w,p,o);
    const q={half:0,radius:0,gap:0,exponent:0,roll:0,smile:0};
    const sum=anchors.reduce((a,v)=>a+v[1],0);
    const textures=[];
    let mass=0;
    for(const [k,v] of anchors){
      const m=interiors[k],weight=v/sum;
      for(const key in q)q[key]+=weight*m[key];
      const a=weight*smooth(m.gap/10);
      if(m.tex && a>.0003){textures.push([m.tex,a]);mass+=a}
    }
    for(const entry of textures)entry[1]/=mass||1;
    const active=clamp(p.gap*6+p.seal+p.round);
    const f=w.viseme_FF||0,spread=clamp((w.mouthStretchLeft||0)*2.4);
    const rounding=clamp(p.round*.68+(w.viseme_U||0)*.42);
    const emphasis=clamp(o.emphasis||0),pitch=clamp(o.pitchLift||0);
    const strength=1+.075*emphasis+.06*pitch;
    q.gap=clamp((q.gap*.70+p.gap*59*.30)*strength*(1-p.seal),0,66);
    q.half=clamp(q.half+active*(spread*2.8-2.5*rounding),76,105);
    q.radius=Math.min(q.half*.985,q.radius*(1-.055*rounding));
    if(w._sungWidth){
      const widen=active*w._sungWidth;
      q.half=clamp(q.half+7*widen,76,105);
      q.radius=clamp(q.radius+6*widen,0,q.half*.985);
    }
    q.smile+=active*(7*(w.mouthSmileLeft||0)+2*spread-1.2*rounding);
    q.skew=active*clamp(((w.mouthStretchRight||0)-(w.mouthStretchLeft||0))*30,-1.3,1.3);
    q.roll+=active*(1.4*rounding-1.8*f);
    q.upper=.20+.075*f+.04*spread;
    if(w._vowelLift){
      const lift=active*w._vowelLift;
      q.smile+=2.6*lift;
      q.upper+=.045*lift;
      q.roll-=.85*lift;
    }
    // Quick win 6: independent upper/lower lip motion outside Neural HQ/Ultra.
    const lips=!o.neural;
    q.lipLift=lips?(w._lipLift||0)*(1-p.seal):0;
    q.lipDrop=lips?(w._lipDrop||0)*(1-p.seal):0;
    if(q.lipLift||q.lipDrop){
      q.upper=clamp(q.upper+.19*q.lipLift-.09*q.lipDrop,.13,.45);
      q.gap=clamp(q.gap+4.6*(q.lipDrop+q.lipLift)*(1-p.seal),0,66);
    }
    q.press=p.seal;
    q.textures=textures;
    return q;
  }
  function drawContinuous(w,p,o){
    if(p.gap+p.round+p.seal<.001)return;
    const q=shape(w,p,o),ss=o.fine?2:1,W=288*ss,H=224*ss;
    // The contour decoder runs in both HQ and Ultra. Earlier projects
    // pass through the original renderer without a change of pose.
    const refinement=o.neural&&o.singing?window.VoxMotion7?.refine(w,o.song,q):null;
    const neural=o.neural?ImageLipNeural.decode(w,p,q,o):null;
    const uv=new Float32Array(3);
    if(neural){
      skinLayer??=ImageLipNeural.faceLayer(photoSource);
      skinLayer(ctx,neural,21*p.jaw);
      q.exponent=clamp(q.exponent-.16*(1-p.seal)+.07*neural.spread,.62,1.1);
      q.smile+=1.5*neural.spread+.64*neural.energy;
      q.upper+=.04*neural.spread+.045*neural.bite;
    }
    if(!buffers[ss]){
      const surface=layer(W,H);
      buffers[ss]={surface,im:surface.createImageData(W,H)};
    }
    const {surface,im}=buffers[ss],d=im.data;
    const color=new Float32Array(3),oral=new Float32Array(3);
    for(let i=0;i<W;i++){
      const dx=(i+.5)/ss-144.5,abs=Math.abs(dx),r=dx/q.half;
      const oralX=refinement?dx-refinement.shift*smooth((q.half-abs)/48):dx;
      const u=oralX/q.radius,taper=smooth((1.38-Math.abs(r))/.39);
      const side=smooth((145-abs)/(145-q.half));
      const sx=435+dx+(105-q.half)*clamp(r,-1,1)*side;
      const rest=seam(sx);
      const base=Math.max(0,1-u*u)**q.exponent;
      const contour=refinement&&Math.abs(u)<1?VoxMotion7.contour(refinement,u,base):null;
      const aperture=q.gap*(contour?contour[0]:base);
      const center=rest+(1022-.075*dx-rest)*smooth(aperture/10)
        +taper*(q.roll-q.smile*r*r+q.skew*r)+(contour?contour[1]*q.gap:0);
      let top=center-q.upper*aperture,bottom=top+aperture;
      const trim=smooth(aperture/7)*3.45,edgeFade=smooth((142-abs)/44);
      if(q.lipDrop)bottom+=q.lipDrop*1.6*edgeFade*(1-p.seal);
      const upperScale=1-.0018*q.gap-q.press*.085+(refinement?refinement.upperScale*edgeFade:0);
      const lowerScale=1-.0043*q.gap-q.press*.15+(refinement?refinement.lowerScale*edgeFade:0)+.10*(q.lipDrop||0)*edgeFade;
      const xFade=smooth((143-abs)/18);
      for(let j=0;j<H;j++){
        const y=932+(j+.5)/ss-.5,k=4*(j*W+i);
        const a=xFade*smooth((111-Math.abs(y-1044))/22)*smooth((435+dx-.80*(y-1000)-258)/15);
        d[k+3]=255*a;if(!d[k+3])continue;
        const v=y-top,inside=v>=0&&y<=bottom&&aperture>.01;
        const py=inside?rest:y<top?rest-trim+v/upperScale:rest+trim+(y-bottom)/lowerScale;
        const sy=y+(py-y)*edgeFade*smooth((y-941)/34)*smooth((1153-y)/48);
        color.fill(0);
        if(neural){
          ImageLipNeural.warp(neural.field,dx,y-1022,uv);
          const follow=1-.8*smooth((120-abs)/50)*smooth((95-Math.abs(y-1022))/36);
          sampleRGB(sourcePixels,344,clamp(sx-263+follow*uv[0],0,342),clamp(sy-894+follow*uv[1],0,298),color,1);
          for(let c=0;c<3;c++)color[c]+=uv[2];
        }else sampleRGB(sourcePixels,344,sx-263,clamp(sy-894,0,298),color,1);
        if(inside&&(neural||q.textures.length)){
          oral.fill(0);
          // Upper teeth move less than the jaw. Preserve the vertical contact
          // while the aperture changes, allowing more tongue on open vowels.
          const depth=v/aperture;
          const tv=clamp(depth+.14*(aperture/48-.5)*depth*(1-depth),0,.99999);
          const tx=clamp(96+u*99.8,0,191.999);
          if(neural){
            const edge=smooth((1-Math.abs(u))/.32);
            const horizontal=clamp(oralX/101,-.999,.999);
            // Remap tooth visibility inside the oral field. Keep both
            // boundaries pinned so the teeth cannot bleed across the lips.
            const depth7=refinement?clamp(tv+4*tv*(1-tv)*edge*
              (tv*refinement.base-(1-tv)*refinement.top),0,.99999):tv;
            ImageLipNeural.mouth(neural,horizontal,depth7,oral);
            const occlusion=(.46+.54*edge)*(.75+.25*smooth(v/3.2));
            for(let c=0;c<3;c++)oral[c]*=occlusion;
          }else for(let n=0;n<q.textures.length;n++){
            const src=q.textures[n];
            sampleRGB(src[0],193,tx,tv*64,oral,src[1]);
          }
          const cover=smooth(Math.min(v,aperture-v)/1.55)*smooth((1-Math.abs(u))/.14);
          for(let c=0;c<3;c++)color[c]+=(oral[c]-color[c])*cover;
        }
        d[k]=color[0];d[k+1]=color[1];d[k+2]=color[2];
      }
    }
    surface.putImageData(im,0,0);
    ctx.save();
    ctx.imageSmoothingEnabled=true;
    ctx.imageSmoothingQuality=o.fine?'high':'medium';
    ctx.drawImage(surface.canvas,291,932,288,224);
    ctx.restore();
  }
  function drawMouth(w,p,o){
    if(!p.jaw&&!p.gap&&!p.round&&!p.seal)return;
    const cells=selectCells(w,p,o);
    let total=0,mean=0;
    for(const [k,weight] of cells){mean+=weight*VoxApertures[k];total+=weight}
    mean/=total||1;
    total=0;
    ctx.save();
    for(const [k,weight] of cells){
      total+=weight;
      ctx.globalAlpha=weight/total;
      const x=k%5*288,y=Math.floor(k/5)*224;
      // Register the lower lip across neighbouring vowel openings before blending.
      const h=VoxApertures[k],dy=clamp(mean-h,-11,11)*.62;
      if(h<6||Math.abs(dy)<.25){
        ctx.drawImage(mouthSheet,x,y,288,224,291,932,288,224);
        continue;
      }
      const y1=90-.2*h,y2=90+.8*h;
      const segment=(a,b,c,d)=>ctx.drawImage(mouthSheet,x,y+a,288,b-a,291,932+c,288,d-c+.42);
      segment(0,y1,0,y1-.2*dy);
      segment(y1,y2,y1-.2*dy,y2+.8*dy);
      segment(y2,224,y2+.8*dy,224);
    }
    ctx.restore();
  }
  function eyePose(w,t){
    const blink=clamp(Math.max(w.eyeBlinkLeft||0,w.eyeBlinkRight||0)+.12*(w.eyeSquintLeft||0));
    if(blink>.016){
      const u=blink*10,lo=Math.floor(u);
      return [lo,Math.min(10,lo+1),u-lo];
    }
    const glance=[13,16,17,14,11,19,12,15,18];
    const n=Math.floor(t/2.11),a=t-n*2.11;
    const start=.52+.15*Math.sin(n*3.71);
    return [0,glance[n%glance.length],smooth((a-start)/.135)*smooth((start+.6-a)/.16)];
  }
  function drawEyes(w,t){
    const [first,next,mix]=eyePose(w,t);
    const put=i=>ctx.drawImage(eyeSheet,(i%4)*520,Math.floor(i/4)*128,520,128,166,646,520,128);
    ctx.save();if(first)put(first);
    if(mix>0){ctx.globalAlpha=mix;put(next)}
    ctx.restore();
  }
  // Timed gestures are functions of media time, including when a frame is rendered out of order.
  function gesture(t,o,e){
    const amount=(e?e.move:$('headMotion')?.value==='off'?0:1)*(preset==='mouth'?.1:1);
    const accent=clamp(o.emphasis||0),tone=clamp(o.pitchLift||0);
    const n=Math.floor(t/2.76),a=t-2.76*n,center=1.14+.41*Math.sin(n*7.5);
    let beat=Math.exp(-(((a-center)/.205)**2))-.44*Math.exp(-(((a-center+.26)/.19)**2));
    let nod=beat*(5.3+accent*5)+accent*2.4-tone*3.6;
    // Quick win 7: singing nods follow vocal onsets, effort rises and pitch peaks.
    const accents=o.qw?.accents;
    if(accents&&window.VoxQuickWins&&o.tMs!=null){
      const song=o.song,resting=song?clamp(1-(song.voice||0)*2):0;
      const ambient=resting*1.6*Math.sin(1.8*t);
      nod=window.VoxQuickWins.nodAt(accents,o.tMs,ambient)*(1+.35*accent)-tone*3.6;
      beat=clamp(nod/8,-1,1);
      // Quick win 3: tiny vertical head ripple locked to vibrato.
      if(o.morphsForVibrato?._vibrato)nod+=.9*o.morphsForVibrato._vibrato;
    }
    const tilt=.012*Math.sin(1.39*t)+.008*Math.sin(2.07*t)+.003*beat;
    return {angle:amount*tilt+(e?.tilt||0)*(preset==='mouth'?.1:1),x:amount*(3*Math.sin(1.91*t)+2*Math.sin(.76*t)),
      y:amount*(nod+2.4*Math.sin(1.8*t))-(e?.breath||0)*3.4,pitch:amount*(nod*.00076+.0025*Math.sin(1.52*t))};
  }
  // Taper the head transform through the neck. Breathing tapers to zero at the lower edge.
  function transform(g,weight){
    ctx.translate(537+g.x*weight,1183+g.y*weight);
    ctx.rotate(g.angle*weight);
    ctx.scale(1,1-g.pitch*weight);
    ctx.translate(-537,-1183);
  }
  function draw(w,o){
    if(!loaded)return;
    const width=stage.width,height=stage.height,green=$('backdrop').value==='green';
    const mirror=$('speaker').value==='mirror',t=Math.max(0,o.time||0);
    const p=pose(w),jaw=21*p.jaw;
    const rig=window.ImageLipPerformance;
    const e=rig?.perform(t,o,w,o.performanceSettings);
    const g=gesture(t,{...o,morphsForVibrato:w},e);
    if(e){
      // Feed the predicted expression into the existing neural cheek and
      // mouth decoders. Keep the speech seal and primary vowel unchanged.
      const warmth=Math.max(0,e.smile)*(1-.72*p.round);
      w={...w,mouthSmileLeft:clamp((w.mouthSmileLeft||0)+warmth*.24),
        mouthSmileRight:clamp((w.mouthSmileRight||0)+warmth*.23),
        cheekSquintLeft:clamp((w.cheekSquintLeft||0)+warmth*.32)};
      e.smile*=1-.58*p.round;
      if(preset==='mouth'){e.turn*=.15;e.nod*=.15}
    }
    const rise=(e?.breath||0)*9.2;
    const [cx,cy,h]=preset==='mouth'?[436,1034,370]:preset==='singer'?[437,862,705]:preset==='close'?[445,842,955]:width/height>.62?[467,719,1410]:[470,842,1680];
    const scale=Math.max(height/(width/height>.62?1422:1910),Math.min(height/h,width/(preset==='front'?934:preset==='singer'?878:preset==='mouth'?380:685)))*zoom;
    ctx.save();ctx.fillStyle=green?'#00ff00':'#dddcd9';ctx.fillRect(0,0,width,height);
    ctx.translate(width*(.5+panX),clamp(height*(.5+panY),height-(1900-cy)*scale,(cy-8)*scale));
    ctx.scale(mirror?-scale:scale,scale);
    ctx.translate(-cx,-cy);
    // Draw only the cutout over the fixed, full-frame colour in both modes.
    const source=keyed;
    ctx.save();
    transform(g,1);
    const paint=surface=>{
      const target=ctx;
      ctx=surface;
      try{
        ctx.drawImage(source,1,2,1078,950,1,2,1078,950);
        ctx.drawImage(source,1,951,1078,260,1,951,1078,260+jaw);
        if(o.fast)drawMouth(w,p,o);else drawContinuous(w,p,o);
        drawEyes(w,t);
      }finally{ctx=target}
    };
    if(e && (e.move||e.smile||e.brow||e.squint||e.asym||e.gazeX||e.gazeY||e.fringe||e.side||e.ends)){
      project??=rig.projection();
      project(ctx,e,!!o.fine||preset!=='front',paint);
    }else paint(ctx);
    ctx.restore();
    // Short overlapping strips keep motion attached to the neck and let the
    // shirt stay still even at the widest portrait framing.
    const steps=14;
    // Quick win 6: subtle under-chin stretch on wide jaw drops (belts).
    const chinStretch=14*smooth((p.jaw-.42)/.5)*(1-p.seal);
    for(let i=0;i<steps;i++){
      const a=i/steps,amount=1-smooth(a);
      const sy=1210+196*a,dy=sy+(jaw+chinStretch)*(1-a)-rise*a;
      ctx.save();transform(g,amount);
      ctx.drawImage(source,1,sy-1,1078,196/steps+3,1,dy-1,1078,(196-jaw-chinStretch-rise)/steps+3);
      ctx.restore();
    }
    ctx.drawImage(source,1,1405,1078,515,1,1405+chinStretch-rise,1078,515-chinStretch+rise);
    ctx.restore();
    return p;
  }
  function resize(){
    if(locked||!stage||!stage.clientWidth)return;
    const r=Math.min(2,window.devicePixelRatio||1);
    stage.width=Math.round(stage.clientWidth*r);stage.height=Math.round(stage.clientHeight*r);
  }
  function setPreset(mode){if(locked)return;preset=mode;panX=panY=0;zoom=1}
  async function init(canvas){
    stage=canvas;ctx=stage.getContext('2d',{alpha:false});resize();
    stage.onwheel=e=>{if(locked)return;e.preventDefault();zoom=clamp(zoom*Math.exp(-e.deltaY*.001),preset==='singer'?.62:1,3.5)};
    stage.onpointerdown=e=>{if(locked)return;stage.setPointerCapture(e.pointerId);drag=[e.clientX,e.clientY,panX,panY]};
    stage.onlostpointercapture=()=>drag=null;
    stage.onpointermove=e=>{
      if(!drag||locked)return;
      panX=clamp(drag[2]+(e.clientX-drag[0])/stage.clientWidth,-.35,.35);
      panY=clamp(drag[3]+(e.clientY-drag[1])/stage.clientHeight,-.36,.30);
    };
    stage.ondblclick=()=>{if(!locked){$('ctrlCamera').value='singer';setPreset('singer')}};
    prepare(...await Promise.all(VoxPortraitData.map(image)));
    loaded=true;draw({},{time:0});
  }
  return {init,resize,draw,setPreset,pose,gesture,selectCells,shape,eyePose,get loaded(){return loaded},
    capture(w,h){locked=true;stage.width=w;stage.height=h},
    release(){locked=false;resize()}};
};
