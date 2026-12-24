"""Train the small ImageLip decoders. Run from the unpacked Studio with Python 3,
NumPy and scikit-learn. No web requests or external model files.
"""
import os
os.environ['OPENBLAS_NUM_THREADS']='2'
from pathlib import Path
import base64,json,warnings
import numpy as np
from sklearn.neural_network import MLPRegressor
from sklearn.utils.extmath import randomized_svd
from sklearn.exceptions import ConvergenceWarning
root=Path(__file__).resolve().parent
rng=np.random.default_rng(316)
f=np.float32
model={}
def pack(x):
    a=np.asarray(x,dtype='<f4')
    return base64.b64encode(a.tobytes()).decode()
def weight(a,b):return {'rows':a.shape[0],'cols':a.shape[1],'w':pack(a),'b':pack(b)}
def learn(name,x,y,rank,units=(48,32),epochs=175):
    x=x.astype(f)
    y=y.astype(f)
    # Fit the output basis on training targets only. The held-out split
    # measures fit to the procedural teacher, not human perceptual quality.
    n=int(len(x)*.9)
    xm=x[:n].mean(0);xs=x[:n].std(0)+1e-4
    x=(x-xm)/xs
    ym=y[:n].mean(0)
    if rank:
        _,_,v=randomized_svd(y[:n]-ym,rank,n_iter=3,random_state=31)
    else:v=np.eye(y.shape[1],dtype=f)
    z=(y-ym)@v.T
    zs=z[:n].std(0)+.001
    reg=MLPRegressor(hidden_layer_sizes=units,activation='tanh',learning_rate_init=.003,
                     random_state=20,max_iter=epochs,batch_size=128,alpha=.0001,tol=.000002,n_iter_no_change=22)
    with warnings.catch_warnings():
        warnings.simplefilter('ignore',ConvergenceWarning)
        reg.fit(x[:n],(z[:n]/zs).squeeze())
    pred=reg.predict(x[n:]).reshape(-1,len(zs))*zs@v+ym
    rmse=float(np.sqrt(((pred-y[n:])**2).mean()))
    base=float(np.sqrt(((y[n:]-ym)**2).mean()))
    print(name,n,len(x)-n,'heldout RMSE',rmse,'constant baseline',base,flush=True)
    assert np.isfinite(rmse) and rmse<base*.48
    layers=[weight(a,b) for a,b in zip(reg.coefs_,reg.intercepts_)]
    if rank:layers.append(weight(zs[:,None]*v,ym))
    else:layers[-1]=weight(reg.coefs_[-1]*zs,reg.intercepts_[-1]*zs+ym)
    model[name]={'mean':xm.tolist(),'std':xs.tolist(),'layers':layers,'dense':len(units),
                 'train':n,'test':len(x)-n,'rmse':rmse,'baseline':base}
def ease(t):
    t=np.clip(t,0,1)
    return t*t*(3-2*t)
# Restore the centre value of a 5-sample gesture in the presence of timing
# jitter and amplitude noise, with smooth attacks, holds and short releases.
def temporal():
    n=22000
    t=np.arange(-2,3)[None,:]
    lo=rng.uniform(0,1,(n,1));hi=rng.uniform(0,1,(n,1))
    start=rng.uniform(-6,1,(n,1)); rise=rng.uniform(1.5,7,(n,1));end=start+rise+rng.uniform(0,4,(n,1))
    def path(t):return lo+(hi-lo)*ease((t-start)/rise)*(1-ease((t-end)/rise))
    clean=path(t)
    noisy=np.clip(path(t+rng.normal(0,.14,(n,5)))+rng.normal(0,.032,(n,5)),0,1)
    learn('motion',noisy,clean[:,2:3],0,(18,12),80)
# Distil a smooth, expression-conditioned inverse skin warp and light field
# into a shared decoder. Coordinates are relative to the resting lip seam.
def surface():
    y,x=np.mgrid[-216:169:9,-252:253:9].astype(f)
    def bell(a,b,c,d):return np.exp(-((np.abs(x)-a)/c)**2-((y-b)/d)**2)
    def target(c):
        jaw,rounding,spread,smile,press,energy,cheek=c
        lift=smile*(1-.45*rounding)+spread*.5+.38*cheek
        side=np.tanh(x/52)
        corners=bell(103,-5,70,52)
        cheeks=bell(155,-65-13*lift,77,83)
        fold=bell(108-.48*y, -38,24,60)
        chin=bell(0,96+12*jaw,91,50)
        base=bell(0,9,82,64)
        dx=side*((rounding*6.4-spread*3.1)*corners+1.7*jaw*cheeks-2.2*lift*cheeks)
        dy=(4.8*lift+1.7*energy)*cheeks+(4*lift-2.8*rounding)*corners+press*3*chin
        dy-=jaw*(3.8*bell(119,32,86,68)+6*chin)+1.8*energy*base
        light=(4.6*lift+1.8*energy)*cheeks-(7*lift+4*rounding+2*jaw)*fold
        light-=(7*jaw+5*press+3*rounding)*bell(0,68+25*jaw,75,18)
        light+=3*jaw*chin-2.6*rounding*base
        return np.stack([dx,dy,light],axis=-1).ravel()
    xtrain=rng.uniform(0,1,(1600,7)).astype(f);xtrain[:20]=0
    learn('skin',xtrain,np.stack([target(c) for c in xtrain]),14,(40,32),220)
# Reconstruct aligned oral texture in canonical coordinates. Six views at
# each of two strengths, sampled from the generated ImageLip speech sheets.
def oral():
    src=np.fromfile(root/'reference.rgb',np.uint8).reshape(2,6,65,193,3).astype(f)
    v,u=np.mgrid[0:65,0:193].astype(f);u=(u-96)/96;v=v/64
    def target(c):
        gap,rounding,spread,tongue,dental,bite,effort=c
        grin,short,mid,wide,th,sh=src[0]*effort+src[1]*(1-effort)
        # Register the lower edge of the incisors before mixing targets.
        # A single upper dental plate gives the teeth a stable arrangement.
        def mix(a,b,w):return a+(b-a)*w
        cavity=mix(mid,wide,ease((gap-.52)*2.3))
        cavity=mix(short,cavity,ease((gap-.23)*2.6))
        cavity=mix(cavity,th,tongue)
        cavity=mix(cavity,sh,dental*(.8+.2*rounding))
        cavity=mix(cavity,grin,max(bite,spread*(1-gap))*.9)
        teeth=src[0,0]
        # Horizontal and vertical registration in the common tooth frame.
        # Use aligned pixels from the same column.
        upper=teeth[np.minimum((v*35).astype(int),34),np.arange(193)]
        shadow=ease((np.abs(u)-.45)*2)*.48+.18*(1-ease(v*6))
        shade=(1-shadow)*(.92+.12*u+.05*effort)
        tex=mix(cavity,upper.copy(),(1-ease((v-.16)/.18))[:,:,None])
        tex=mix(tex,np.array([37,12,14],dtype=f),(.94*rounding**2*(1-ease((gap-.22)*3.2))))
        return (tex*shade[:,:,None]).ravel()
    # Most oral examples are voiced. Also sample contacts and round vowels.
    inputs=rng.uniform(0,1,(1350,7)).astype(f)
    inputs[:,1:6]**=3
    for i in range(5):inputs[i*90:(i+1)*90,1+i]=1
    inputs[450:600,1:6]=0
    learn('oral',inputs,np.stack([target(c) for c in inputs]),16,(64,48),270)
if __name__=='__main__':
    temporal();surface();oral()
    (root/'../../webapps/assets/imagelip-weights.js').write_text('window.ImageLipWeights='+json.dumps(model,separators=(',',':'))+';\n')
