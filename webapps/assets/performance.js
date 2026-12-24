// ImageLip expression rig. All gesture phases use media time, including hair
// inertia, so seeks, out-of-order renders and shutter samples are repeatable.
window.ImageLipPerformance=(()=>{
  const unit=x=>Math.max(0,Math.min(1,x));
  const smooth=x=>{x=unit(x);return x*x*(3-2*x)};
  const pulse=(t,a,b,c,d)=>smooth((t-a)/(b-a))*smooth((d-t)/(d-c));
  const {sin,cos,exp}=Math;
  const settings=()=>{
    const read=(key,def)=>document.getElementById(key)?.value||def;
    return {emotion:read('emotion','auto'),intensity:Number(read('expressionStrength','70'))/100,
      motion:read('headMotion','natural'),hair:read('hairMotion','gentle')};
  };
  // Simple word cues, smoothed across neighbouring syllables. Audio without
  // word timing still has the continuous prosody and phrase motion below.
  const memo=new WeakMap();
  function cues(words,ms){
    if(!words?.length)return 0;
    let tags=memo.get(words);
    if(!tags){
      tags=[];
      for(let i=0;i<words.length;i++){
        const w=words[i],current=w.text||'';
        const s=/^\p{Script=Han}$/u.test(current)?current+(words[i+1]?.text||''):current;
        const val=/\b(sad|miss|sorry|cry|lost|tears?|alone|grief)\b|伤心|悲|泪|难过|想念|遗憾|痛苦/iu.test(s)?-1:
          /\b(smile|love|happy|joy|thanks?|great|welcome|wonderful|beautiful)\b|开心|快乐|高兴|笑|爱|美好|谢谢|欢迎|[!！]/iu.test(s)?1:0;
        if(val)tags.push([w.startMs,w.endMs,val]);
      }
      memo.set(words,tags);
    }
    let v=0;
    for(const [a,b,k] of tags){
      if(a>ms+400)break;
      if(b>ms-780)v+=k*pulse(ms,a-400,a+60,b+90,b+780);
    }
    return Math.min(1,Math.max(-1,v));
  }
  function perform(t,o,w,s=settings()){
    const A=unit(o.accent??o.emphasis??0),note=unit(o.pitchLift||0);
    const k=unit(s.intensity),mode=s.emotion;
    const move=({off:0,natural:.52,normal:1,expressive:1.36})[s.motion]??.52;
    const breeze=({off:0,gentle:o.singing?0:.38,breeze:1})[s.hair]??.38;
    const u=(t+.37)%5.86,h=(t+.75)%7.32;
    const swell=pulse(u,.39,1.37,2.63,4.65),beat=pulse(h,.54,1.36,2.43,3.43)-.8*pulse(h,3.67,4.77,5.85,7.21);
    const glance=pulse(h,.34,.53,1.08,1.47)-pulse(h,3.47,3.7,4.59,5.01);
    const lift=.8+.2*swell;
    let smile=0,sorrow=0,brow=0,soft=0,down=0,tilt=0,asym=0;
    switch(mode){
      case 'happy': smile=.67+.32*swell;brow=.38+.22*A;soft=.63;tilt=.5;break;
      case 'sad': smile=-.7*lift;sorrow=lift;brow=-.26;down=.84;tilt=-.62;soft=.52;break;
      case 'excited': smile=.65+.22*swell;brow=.79+.2*A;soft=-.8;tilt=.15;break;
      case 'thoughtful': brow=.18;asym=.94;down=.28;tilt=-.91;soft=.23;break;
      case 'romantic': smile=.37+.36*swell;brow=.16;soft=.84;down=.39;tilt=1;break;
      case 'confident': smile=.27+.22*swell;brow=.08;asym=.66;down=-.56;soft=.19;break;
      case 'serious': smile=-.21;brow=-.64;soft=.34;down=.16;break;
      case 'neutral': break;
      default:{
        const val=cues(o.words,o.tMs??1000*t);
        smile=.54*swell+.13*A+.5*val;
        sorrow=Math.max(0,-val)*.86;down=.54*sorrow;
        brow=.45*A+.26*note+.18*beat;soft=.41*swell+.25*note;tilt=.35*beat;
      }
    }
    let sung=o.singing?o.song:null;
    if(sung&&window.VoxMotion7?.valid(sung)){
      // Keep the measured rest envelope authoritative. These two learned
      // motion cues shape an existing inhale and the end of a phrase.
      const intake=2*sung.faceIntake-1,release=2*sung.faceSettle-1;
      sung={...sung,breath:unit(sung.breath*(1+.55*intake)),
        phrase:unit(sung.phrase*(1-.36*release))};
    }
    if(sung && mode==='auto'){
      // Sustain the expression through vibrato, soften near phrase endings.
      smile=.48*smile+.10*sung.phrase;
      brow=.66*sung.phrase+.34*sung.pitch-.24*sung.breath;
      soft=.52*sung.phrase+.32*sung.effort+.36*sung.breath;
      down=.46*sung.breath-.49*sung.phrase;
      tilt=.34*beat+.68*sung.phrase;
    }
    const expressive=mode==='neutral'?0:k;
    const lid=unit(Math.max(w.eyeBlinkLeft||0,w.eyeBlinkRight||0));
    const weight=expressive*(1-lid);
    const eyeAim=mode==='thoughtful'?.92:mode==='confident'?.18:.57;
    const look=mode==='thoughtful'?.6+.29*glance:eyeAim*glance;
    const breath=sung?.74*sung.breath+.21*(1-sung.phrase)*(.5-.5*cos(t*1.54)):(.5-.5*cos(1.54*t+.23*sin(.91*t)))*(1-.27*A);
    const turn=move*(.084*beat+.018*sin(1.97*t)+.012*sin(.87*t));
    const nod=move*(k*down*.064+.007*sin(1.85*t)+.012*A+(sung?.023*sung.breath-.022*sung.pitch:0));
    const wind=(phase)=>breeze*(.60*sin(2.49*t+phase)+.24*sin(4.76*t+phase*1.6)
      +.13*sin(7.55*t+phase*2.3)+.41*sin(.83*t+phase));
    // Steady-state response to a periodic gust. Free ends lag pinned roots.
    const lock=(p)=>wind(p)-.20*breeze*move*sin(2.1*t+p);
    return {move,turn,nod,breath:move*breath,tilt:move*k*tilt*(.034+.011*sin(1.31*t)),
      smile:Math.max(-1,Math.min(1,smile*k)),sorrow:k*sorrow,brow:expressive*brow,asym:expressive*asym,
      squint:soft*weight,gazeX:weight*(look*8.2-28*turn),gazeY:weight*(down*5.1+.84*sin(1.45*t)),
      fringe:lock(0),side:lock(-.87),ends:lock(-1.74)};
  }
  // Precompute a shallow 3D surface and local muscle influences at 8px
  // intervals. The nose projects farther than the temples or ear during yaw.
  const W=1080,H=1240,S=8,C=W/S+1,R=H/S+1;
  let basis;
  function build(){
    const map=[];
    for(let j=0;j<R;j++)for(let i=0;i<C;i++){
      const x=i*S,y=j*S;
      const bell=(a,b,c,d)=>exp(-(((x-a)/c)**2+((y-b)/d)**2));
      const side=x<421?-1:1,ex=side<0?283:567,ey=side<0?731:704;
      const face=smooth((y-384)/255)*smooth((1212-y)/112);
      const depth=324*Math.sqrt(Math.max(.008,1-((x-474)/438)**2-((y-652)/703)**2));
      const nose=bell(418,872,76,139),socket=bell(ex,ey,101,61);
      const z=(.86*depth+90*nose+52*bell(435,1010,183,142)-32*socket-126)*face;
      const brow=bell(ex,ey-88,100,39);
      const inner=bell(side<0?349:502,ey-74,65,48);
      const dist=Math.abs(x-435);
      const corner=smooth(dist/139)*bell(435,1022-.075*(x-435),246,68)*smooth((215-dist)/77)*1.43;
      const cheek=bell(side<0?293:597,933,102,112);
      const eye=bell(ex,ey,94,38);
      const iris=bell(ex,ey-1,47,24);
      const fringe=bell(411,578,228,94)+.55*bell(640,534,108,131);
      const lock=bell(299,577,54,80)-.57*bell(479,567,61,104)+.72*bell(624,553,77,138);
      const left=bell(128,803,49,239),right=bell(777,952,46,121);
      const hair=bell(114,1064,58,163)+bell(834,1061,51,137);
      const fade=smooth((y-64)/200)*smooth((1206-y)/105)*smooth(x/64)*smooth((1080-x)/64);
      map.push({x,y,z,face,side,brow,inner,corner,cheek,eye,iris,ey,fringe,lock,left,right,hair,fade});
    }
    return map;
  }
  function projection(){
    basis??=build();
    const uv=new Float32Array(C*R*2);
    function field(e){
      const st=sin(e.turn),ct=1-cos(e.turn),sp=sin(e.nod),cp=1-cos(e.nod);
      for(let i=0;i<basis.length;i++){
        const b=basis[i],side=b.side;
        // Inverse projection of a small rotation about the neck, then
        // independently weighted cheek, lip, brow, gaze and hair motion.
        const yaw=b.z*st-(b.x-470)*ct*b.face;
        const pitch=b.z*sp-(b.y-820)*cp*b.face;
        const dx=side*e.smile*(12*b.corner+5*b.cheek)+e.gazeX*b.iris
          +e.fringe*(11*b.fringe+3*b.left)+e.side*(13*b.left+9*b.right+5*b.lock)+19*e.ends*b.hair;
        const dy=-e.smile*(22*b.corner+9*b.cheek+3*b.eye)
          -b.brow*(14*e.brow+side*10*e.asym)-19*e.sorrow*b.inner
          +e.gazeY*b.iris-e.squint*(b.y-b.ey)*.34*b.eye
          +e.fringe*3*b.fringe+e.side*(3*b.left+4*b.lock)+3*e.ends*b.hair;
        uv[2*i]=-b.fade*(yaw+dx);
        uv[2*i+1]=-b.fade*(pitch+dy);
      }
    }
    const levels=[];
    return (target,e,fine,paint)=>{
      field(e);
      const scale=fine?1:.5,width=W*scale,height=H*scale,step=S*scale;
      function make(){
        const canvas=document.createElement('canvas');
        canvas.width=width;canvas.height=height;
        return canvas.getContext('2d',{willReadFrequently:true});
      }
      const {src,out,img}=levels[step]??=(function(){
        const src=make(),out=make();
        src.scale(scale,scale);
        return {src,out,img:out.createImageData(width,height)};
      })();
      src.clearRect(0,0,W,H);paint(src);
      const data=src.getImageData(0,0,width,height).data,pix=img.data;
      for(let y=0;y<height;y++){
        const j=(y/step)|0,v=y/step-j;
        for(let col=0;col<C-1;col++){
          const k=2*(j*C+col),n=k+2*C;
          const a=uv[k]+(uv[n]-uv[k])*v,b=uv[k+1]+(uv[n+1]-uv[k+1])*v;
          const dx=(uv[k+2]+(uv[n+2]-uv[k+2])*v-a)/S,dy=(uv[k+3]+(uv[n+3]-uv[k+3])*v-b)/S;
          const x0=col*step;
          let x=x0+a*scale,Y=y+b*scale;
          for(let r=0;r<step;r++,x+=1+dx,Y+=dy){
            const ix=Math.min(width-2,Math.max(0,x|0)),iy=Math.min(height-2,Math.max(0,Y|0));
            const u=x-ix,f=Y-iy,p=4*(ix+iy*width),q=p+4*width,d=4*(x0+r+y*width);
            const l=(1-u)*(1-f),m=u*(1-f),s=(1-u)*f,t=u*f;
            const A=data[p+3]*l,B=data[p+7]*m,D=data[q+3]*s,E=data[q+7]*t;
            const alpha=A+B+D+E;
            pix[d+3]=alpha;
            if(alpha<.5)continue;
            for(let c=0;c<3;c++)
              pix[d+c]=(A*data[p+c]+B*data[p+4+c]+D*data[q+c]+E*data[q+4+c])/alpha;
          }
        }
      }
      out.putImageData(img,0,0);
      target.drawImage(out.canvas,0,0,W,H);
    };
  }
  return {perform,projection,settings};
})();
