"""Train a temporal readout on frozen, quantized Wav2Vec 2.0 states."""
from pathlib import Path
import base64, argparse
import numpy as np
from scipy.linalg import solve

HOME = Path(__file__).resolve().parent
OFFSETS = [0,0,60,100,0,80,0,0,0]
TAPS = [-3, 1, 5]
GAIN = [.60,1,.60]
SMOOTH = np.array([1,2,3,2,1])/9

def samples(root):
    labels=np.loadtxt(HOME/'phase6.csv',delimiter=',',skiprows=1,dtype=int)
    for i,offset in enumerate(OFFSETS,1):
        z=np.fromfile(root/f'{i}.emb',dtype='<f4').reshape(-1,1536)
        valid=np.any(z,axis=1)
        z=np.tanh(3*z)
        z-=z[valid].mean(0)
        _,ms,aperture,width=labels[labels[:,0]==i].T
        frame=(ms+offset-12+10)//20
        x=np.hstack([gain*sum(k*z[(frame+t+d).clip(0,len(z)-1)] for d,k in zip(range(-2,3),SMOOTH))
                     for t,gain in zip(TAPS,GAIN)])
        yield x, np.c_[aperture/9,(width-2)/6,np.clip((2-aperture)/2,0,1),np.clip((4-width)/2,0,1)]

def fit(data,cols,alpha,base):
    X=np.vstack([x for x,y in data])
    Y=np.vstack([y[:,cols] for x,y in data])
    group=np.concatenate([np.full(len(x),i) for i,(x,y) in enumerate(data)])
    target=np.vstack([y[:,cols]-y[:,cols].mean(0) for x,y in data])
    kernel=X@X.T
    # The regularizer is fixed per feature dimension and independent of labels.
    lam=alpha*X.shape[1]
    pred=Y.copy()
    for i in range(len(data)):
        test=group==i
        train=~test
        dual=solve(kernel[train][:,train]+lam*np.eye(train.sum()),target[train],assume_a='pos')
        pred[test]=(base+kernel[test][:,train]@dual).clip(0,1)
        print(i+1,len(Y[test]),np.mean(abs(pred[test]-Y[test]),axis=0).round(4))
    print('Pooled',cols,alpha,len(Y),np.mean(abs(pred-Y),axis=0).round(5),np.corrcoef(pred[:,0],Y[:,0])[0,1].round(4))
    W=X.T@solve(kernel+lam*np.eye(len(Y)),target,assume_a='pos')
    return W.reshape(3,1536,2)*np.asarray(GAIN)[:,None,None]

def main():
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument('cache',type=Path)
    p.add_argument('--install',action='store_true')
    args=p.parse_args()
    data=list(samples(args.cache))
    a=fit(data[:8],[0,2],.15,[.4,.16])
    b=fit(data[:4],[1,3],.35,[.45,.18])
    X,Y=data[8]
    q=np.vstack([m/g for m,g in zip(a,GAIN)])
    print('Extra clip opening MAE',abs((.4+X@q[:,0]).clip(0,1)-Y[:,0]).mean(), 'constant',abs(.4-Y[:,0]).mean())
    if args.install:
        w=np.concatenate([a,b],axis=2).astype('<f4')
        payload=base64.b64encode(w.tobytes()).decode()
        (HOME.parent.parent/'webapps/assets/phase6-weights.js').write_text('window.VoxMotionWeights="'+payload+'";\n')

if __name__=='__main__':
    main()
