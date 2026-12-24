"""Fit Phase 7 motion filters and the neural lip shape decoder from local tracks."""
import argparse, base64, json
from pathlib import Path
import numpy as np
from scipy.ndimage import gaussian_filter1d as blur
from scipy.linalg import solve
from sklearn.neural_network import MLPRegressor

HOME=Path(__file__).resolve().parent
WEB=HOME.parent.parent/'webapps/assets'
OFFSETS=[0,0,60,100,0,80,0,0,0]
NAMES='Jaw Slide Pivot Gap Span Lift Drop UpperRoll LowerRoll UpperOut LowerOut ReachL ReachR RiseL RiseR CheekL CheekR TeethTop TeethBase Round Contact Prepare Release Sustain Intake Settle'.split()
TAPS=[-4,1,6]
GAIN=[.62,1,.62]
# Floors prevent an almost motionless coordinate from amplifying tracking noise.
FLOOR=np.array([.073,.037,.032,.115,.067,.033,.073,.024,.029,.044,.049,.048,.048,.044,.044,.032,.032,.25,.21,.12,.55,.18,.18,.25,.16,.27])
TOP=[78,191,80,81,82,13,312,311,310,415,308]
LOW=[78,95,88,178,87,14,317,402,318,324,308]
def unit(v):
    return v/np.maximum(np.linalg.norm(v,axis=1,keepdims=True),1e-6)
def tracks(path):
    with np.load(path) as f:
        pts,oral,frames,fps=(f[k] for k in ('landmarks','oral','frames','fps'))
    eye=pts[:,263]-pts[:,33]
    scale=np.linalg.norm(eye,axis=1)
    ex=unit(eye)
    ez=unit(np.cross(ex,pts[:,2]-pts[:,168]))
    ey=np.cross(ez,ex)
    basis=np.stack((ex,ey,ez),axis=2)
    face=((pts-pts[:,2:3])@basis)/scale[:,None,None]
    x,y,z=face.transpose(2,0,1)
    span=x[:,291]-x[:,61]
    gap=np.maximum(0,y[:,14]-y[:,13])
    good=(scale>28)&(span>.24)&(span<1.04)&(gap<.56)&(abs(ex[:,2])<.65)&(ez[:,2]>.62)
    # Reject mistracks, and isolate cuts rather than smoothing across them.
    jump=np.r_[False,(np.abs(np.diff(np.log(scale)))>.10)|(np.abs(np.diff(gap))>.18)]
    good &= ~(jump|np.r_[jump[1:],False])
    t=frames*1000/fps
    def shifted(ms):
        return np.interp(t+ms,t,gap)
    a,b=shifted(-100),shifted(100)
    past,future=shifted(-240),shifted(240)
    level=np.clip((gap-.007)/.17,0,1)
    contact=np.clip(1-gap/.046,0,1)
    closure=np.maximum(0,gap-b)
    release=np.maximum(0,b-gap)
    hold=level*np.exp(-6*(abs(gap-a)+abs(b-gap)))
    # These are visible pre-phrase and end-of-phrase proxies, not respiration labels.
    intake=np.clip((future-past)*5,0,1)*(1-level)*np.clip(gap/.05,0,1)
    settle=np.clip((past-future)*5,0,1)*(1-level)
    raw=np.c_[y[:,152],x[:,152],np.arctan2(y[:,152]-y[:,172],z[:,172]-z[:,152]),
        gap,span,-y[:,13],y[:,14],y[:,13]-y[:,0],y[:,17]-y[:,14],-z[:,0],-z[:,17],
        -x[:,61],x[:,291],-y[:,61],-y[:,291],-y[:,205],-y[:,425],oral[:,0],oral[:,1],
        gap/np.maximum(.2,span),contact,closure,release,hold,intake,settle]
    med=np.median(raw[good],axis=0)
    spread=np.maximum(FLOOR,np.diff(np.percentile(raw[good],[5,95],axis=0),axis=0)[0])
    targets=np.clip((raw-med)/spread,-1.5,1.5)
    targets=blur(targets,.8,axis=0)
    targets=(targets-np.mean(targets[good],axis=0)).clip(-1.2,1.2)
    # At nine lateral positions learn inner-lip edges in units of the central gap.
    # Remove the line joining the corners for invariance to resting slope.
    grid=np.linspace(.1,.9,9)
    profile=[]
    line=y[:,78,None]*(1-grid)+y[:,308,None]*grid
    for ids in [TOP,LOW]:
        vals=np.stack([np.interp(grid,(u-u[0])/max(.1,u[-1]-u[0]),v)
                       for u,v in zip(x[:,ids],y[:,ids])])
        profile.append(((vals-line)/np.maximum(.035,gap[:,None])).clip(-1.4,1.5))
    return t,good,targets.astype('f'),np.hstack(profile).astype('f'),gap
def design(path,t):
    z=np.fromfile(path,dtype='<f4').reshape(-1,1536)
    valid=np.any(z,axis=1)
    # Fused early and late Wav2Vec states. Keep contextual and local information.
    z=.63*np.tanh(z[:,:768]*3)+.37*np.tanh(z[:,768:]*3)
    z[valid]-=z[valid].mean(0)
    f=np.rint((t-12)/20).astype(int)
    samples=[]
    for tap,gain in zip(TAPS,GAIN):
        s=sum((3-abs(d))/9*z[(f+tap+d).clip(0,len(z)-1)] for d in range(-2,3))
        samples.append(gain*s)
    return np.hstack(samples).astype('f'),valid[f.clip(0,len(z)-1)]
def sample(root,cache,i):
    t,ok,y,prof,gap=tracks(root/f'{i}.npz')
    x,available=design(cache/f'{i}.emb',t+OFFSETS[i-1])
    keep=ok&available
    print('clip',i,'tracked',len(t),'accepted',sum(keep),'contours',sum(keep&(gap>.045)),flush=True)
    return x[keep],y[keep],prof[keep],gap[keep],t[keep]
def fit(data):
    gram=sum(x.T@x for x,*_ in data)
    xy=sum(x.T@y for x,y,*_ in data)
    def regression(a,b,n):
        r=a.copy()
        r.flat[::len(a)+1]+=n*.11
        return solve(r,b,assume_a='pos')
    n=sum(len(d[0]) for d in data)
    held=[]
    for i,(x,y,_,g,t) in enumerate(data):
        pred=x@regression(gram-x.T@x,xy-x.T@y,n-len(x))
        print('held out',i+1,'gap r',round(float(np.corrcoef(pred[:,3],g)[0,1]),3),flush=True)
        held.append(pred)
    Y=np.vstack([d[1] for d in data])
    P=np.vstack(held)
    print('Pooled held-out correlations per channel')
    print(dict(zip(NAMES,np.diag(np.corrcoef(P.T,Y.T)[:26,26:]).round(3).tolist())))
    w=regression(gram,xy,n).reshape(3,768,len(NAMES))*np.array(GAIN)[:,None,None]
    return w,held
def contour(data,held):
    def train(indices):
        x=[];y=[]
        for j in indices:
            _,a,b,g,_=data[j]
            use=g>.045
            x.extend((a[use],held[j][use]))
            y.extend((b[use],b[use]))
        X=np.vstack(x)
        Y=np.vstack(y)
        net=MLPRegressor(hidden_layer_sizes=(40,24),activation='tanh',solver='adam',
                 batch_size=192,max_iter=220,alpha=.06,learning_rate_init=.004,
                 random_state=702,tol=0.000005,n_iter_no_change=10)
        net.fit(X,Y)
        return net,Y.mean(0)
    # Separate video for the spatial decoder check. Only measured inputs
    # are used in this split, so the test video cannot affect training.
    original=held
    held=[d[1] for d in data]
    ids=[i for i in range(len(data)) if i!=5]
    net,mean=train(ids)
    _,a,b,g,_=data[5]
    use=g>.045
    print('Clip 6 contours, MAE per gap',abs(net.predict(a[use])-b[use]).mean(),
          'constant',abs(b[use]-mean).mean(),'using predicted inputs',abs(net.predict(original[5][use])-b[use]).mean(),flush=True)
    held=original
    return train(range(len(data)))[0]
def main():
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument('tracks',type=Path)
    p.add_argument('audio',type=Path)
    p.add_argument('--install',action='store_true')
    args=p.parse_args()
    data=[sample(args.tracks,args.audio,i) for i in range(1,9)]
    w,held=fit(data)
    x,y,_,g,_=sample(args.tracks,args.audio,9)
    print('Ninth clip gap r',np.corrcoef(x@np.vstack([a/b for a,b in zip(w,GAIN)])[:,3],g)[0,1])
    net=contour(data,held)
    if args.install:
        spec={'names':NAMES,'weights':base64.b64encode(w.astype('<f4').tobytes()).decode(),
              'layers':[{'w':a.astype(float).round(7).tolist(),'b':b.astype(float).round(7).tolist()}
                        for a,b in zip(net.coefs_,net.intercepts_)]}
        (WEB/'phase7-weights.js').write_text('window.VoxWeights7='+json.dumps(spec,separators=(',',':'),allow_nan=False)+';\n')
if __name__=='__main__':
    main()
