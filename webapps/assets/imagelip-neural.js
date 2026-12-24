// ImageLip CPU inference. Matrices are row-major float32, exported by
// tools/imagelip/train.py. Decode on the first neural render, not during TTS.
window.ImageLipNeural=(()=>{
  const clip=(v,a=0,b=1)=>Math.min(b,Math.max(a,v));
  const ease=v=>{v=clip(v);return v*v*(3-2*v)};
  function read(text,count){
    const bytes=Uint8Array.from(atob(text),c=>c.charCodeAt(0));
    if(bytes.length!==count*4)throw Error("Invalid ImageLip weight dimensions");
    return new Float32Array(bytes.buffer);
  }
  function compile(spec){
    const layers=spec.layers.map(({rows,cols,w,b})=>({
      rows,cols,w:read(w,rows*cols),b:read(b,cols),result:new Float32Array(cols)
    }));
    const input=new Float32Array(spec.mean.length);
    return values=>{
      for(let i=0;i<input.length;i++)input[i]=(values[i]-spec.mean[i])/spec.std[i];
      let x=input;
      for(let n=0;n<layers.length;n++){
        const {w,b,rows,cols,result}=layers[n];
        result.set(b);
        for(let i=0;i<rows;i++){
          const a=x[i],k=i*cols;
          for(let j=0;j<cols;j++)result[j]+=a*w[k+j];
        }
        if(n<spec.dense)for(let j=0;j<cols;j++)result[j]=Math.tanh(result[j]);
        x=result;
      }
      return x;
    };
  }
  const nets={};
  function predict(name,x){
    if(!nets[name])nets[name]=compile(window.ImageLipWeights[name]);
    return nets[name](x);
  }
  function temporal(a,b,c,d,e){
    const lo=Math.min(a,b,c,d,e),hi=Math.max(a,b,c,d,e);
    if(hi-lo<.0005)return c;
    // Bound denoising to the local envelope and anchor exactly constant spans.
    return clip(predict('motion',[a,b,c,d,e])[0],lo,hi);
  }
  function decode(w,p,q,o){
    const gap=clip(q.gap/62),spread=clip(2.7*(w.mouthStretchLeft||0)+.62*(w.viseme_I||0));
    const rounding=clip(p.round*.74+.49*(w.viseme_U||0)+.12*(w.viseme_O||0));
    const tongue=clip(1.28*(w.viseme_TH||0)+.8*(w.viseme_nn||0)+.41*(w.viseme_DD||0));
    const dental=clip(1.22*(w.viseme_SS||0)+1.32*(w.viseme_CH||0));
    const bite=clip(w.viseme_FF||0),energy=clip(.68*(o.emphasis||0)+.32*(o.pitchLift||0));
    const smile=clip(3.2*(w.mouthSmileLeft||0)+.26*spread);
    const cheek=clip((w.cheekSquintLeft||0)*1.9+energy*.22);
    const field=predict('skin',[p.jaw,rounding,spread,smile,p.seal,energy,cheek]);
    const oral=predict('oral',[gap,rounding,spread,tongue,dental,bite,clip(.5+.46*energy+.12*gap)]);
    return {field,oral,spread,rounding,bite,tongue,dental,energy};
  }
  // Bilinear interpolation on the learned displacement and lighting grid.
  function warp(field,dx,dy,out){
    const x=clip(28+dx/9,0,55.9999),y=clip(24+dy/9,0,41.9999);
    const i=x|0,j=y|0,k=3*(i+j*57),l=k+171,a=x-i,b=y-j;
    for(let c=0;c<3;c++){
      out[c]=(1-b)*((1-a)*field[k+c]+a*field[k+c+3])+b*((1-a)*field[l+c]+a*field[l+c+3]);
    }
  }
  function faceLayer(photo){
    const s=document.createElement('canvas');
    s.width=528;s.height=416;
    const g=s.getContext('2d',{willReadFrequently:true});
    g.drawImage(photo,171,790,528,416,0,0,528,416);
    const src=g.getImageData(0,0,528,416).data;
    const im=g.createImageData(504,378),pix=im.data,uv=new Float32Array(3);
    s.width=504;s.height=378;
    return (ctx,frame,jaw)=>{
      for(let j=0;j<378;j++){
        const y=806+j,base=y>951?951+(y-951)*260/(260+jaw):y;
        const fade=ease(j/65)*ease((377-j)/55);
        for(let i=0;i<504;i++){
          const x=i+183,k=4*(j*504+i);
          // Keep the warped skin entirely inside the face and leave the
          // original alpha matte, neck, ears and shoulders untouched.
          const a=fade*ease((x-Math.max(199,255+.94*(y-1000)))/39)
            *ease((Math.min(685,675-.88*(y-1035))-x)/42);
          pix[k+3]=a*255;
          if(!pix[k+3])continue;
          warp(frame.field,x-435,y-1022,uv);
          const X=x-171+uv[0],Y=base-790+uv[1];
          const ix=X|0,iy=Y|0,off=4*(ix+iy*528),n=off+2112,u=X-ix,v=Y-iy;
          for(let c=0;c<3;c++){
            pix[k+c]=(1-v)*((1-u)*src[off+c]+u*src[off+c+4])
              +v*((1-u)*src[n+c]+u*src[n+c+4])+uv[2];
          }
        }
      }
      g.putImageData(im,0,0);
      ctx.drawImage(s,183,806);
    };
  }
  function mouth(frame,u,v,out){
    const x=clip((u+1)*96,0,191.999),y=clip(v*64,0,63.999);
    const i=x|0,j=y|0,k=(i+j*193)*3,l=k+579,fx=x-i,fy=y-j,d=frame.oral;
    for(let c=0;c<3;c++)out[c]=(1-fy)*((1-fx)*d[k+c]+fx*d[k+c+3])+fy*((1-fx)*d[l+c]+fx*d[l+c+3]);
  }
  function shutter(stage,fps,duration,draw){
    const c=document.createElement("canvas");c.width=stage.width;c.height=stage.height;
    const sum=c.getContext("2d",{alpha:false}),dest=stage.getContext("2d");
    return t=>{
      const dt=220/fps;
      draw(Math.max(0,t-dt));sum.globalAlpha=1;sum.drawImage(stage,0,0);
      draw(Math.min(duration,t+dt));sum.globalAlpha=.5;sum.drawImage(stage,0,0);
      draw(t);sum.globalAlpha=.6;sum.drawImage(stage,0,0);
      dest.drawImage(c,0,0);
    };
  }
  return {temporal,decode,warp,faceLayer,mouth,predict,shutter};
})();
