// Local paired-footage training and inference share this exact feature extractor.
// Each row is centred at the animation timestamp and uses ±120 ms of audio.
window.VoxSingerTemporal=(()=>{
  const clip=x=>Math.max(0,Math.min(1,x));
  function features(frames){
    const voiced=frames.filter(f=>!f.silent&&f.voiced&&f.f0>0).map(f=>f.f0).sort((a,b)=>a-b);
    const ref=voiced[voiced.length>>1]||200;
    const rows=frames.map(f=>[
      f.rmsN,clip(1+Math.log10(Math.max(.001,f.rmsN))/2),+f.voiced,
      f.voiced?Math.tanh(Math.log2(f.f0/ref)):0,
      f.low,f.midL,f.midH,f.high,clip(f.zcr*3),clip((f.centroid||0)/5000),clip(f.flat||0)
    ]);
    const offsets=[-12,-6,-3,0,3,6,12];
    const limit=i=>Math.max(0,Math.min(rows.length-1,i));
    // Centre a 70 ms box on each context sample. Replicate edge frames.
    const means=rows.map((row,i)=>row.map((_,j)=>{
      let sum=0;
      for(let k=-3;k<=3;k++)sum+=rows[limit(i+k)][j];
      return sum/7;
    }));
    return rows.map((_,i)=>offsets.flatMap(d=>means[limit(i+d)]));
  }
  function predict(frames,net,smooth){
    const rows=features(frames),[a,b,c,d]=net;
    const open=new Float32Array(rows.length),width=d.length>1?open.slice():null;
    rows.forEach((row,i)=>{
      let v=d[0],h=d[1]||0;
      for(let k=0;k<c.length;k++){
        let z=c[k];
        for(let j=0;j<row.length;j++)z+=row[j]*a[j][k];
        const u=Math.tanh(z);
        v+=u*b[k][0];if(width)h+=u*b[k][1];
      }
      open[i]=clip(v);if(width)width[i]=clip(h);
    });
    return [smooth(open,4),width&&smooth(width,4)];
  }
  return {features,predict};
})();
