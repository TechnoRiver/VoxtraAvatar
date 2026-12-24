"""Train from eight matching local videos using the supplied hand scores."""
import argparse
import json
import subprocess
from pathlib import Path
import numpy as np
from sklearn.neural_network import MLPRegressor
from train_video import HOME, TARGET


def examples(paths, offsets):
    scores = np.loadtxt(HOME/'observations.csv', skiprows=1, delimiter=',', dtype=int)
    for k, (movie, offset) in enumerate(zip(paths, offsets), 1):
        pcm = subprocess.check_output(['ffmpeg','-v','error','-i',str(movie),'-vn',
                                       '-ar','16000','-ac','1','-f','f32le','-'])
        features = json.loads(subprocess.check_output(['node',str(HOME/'features.cjs')], input=pcm))
        rows = scores[scores[:,0] == k]
        yield np.asarray(features['x'])[(rows[:,1]+offset)//10], rows[:,2]/9


def fit(x, y):
    return MLPRegressor(hidden_layer_sizes=(12,), activation='tanh', alpha=2,
                        solver='lbfgs', random_state=17, max_iter=800, tol=.0001).fit(x, y)


def train(data, dest):
    x,y = [np.concatenate(blocks) for blocks in zip(*data)]
    groups = np.repeat(np.arange(len(data)), [len(part[0]) for part in data])
    # A performer with a wide resting mouth should not change the overall
    # jaw bias. Only the training clips contribute to each fold's fit.
    target = np.concatenate([v-v.mean()+.4 for _,v in data])
    pred,base = np.zeros_like(y),np.zeros_like(y)
    for i in range(len(data)):
        m = groups==i
        pred[m] = fit(x[~m], target[~m]).predict(x[m]).clip(0,1)
        base[m] = y[~m].mean()
        print('Clip',i+1, 'frames',sum(m),'opening MAE',np.mean(abs(pred[m]-y[m])),
              'constant',np.mean(abs(base[m]-y[m])))
    print('Pooled MAE',np.mean(abs(pred-y)), 'constant',np.mean(abs(base-y)))
    net = fit(x,target)
    weights = [a.round(8).tolist() for a in (*net.coefs_,*net.intercepts_)]
    if dest:
        dest.write_text('window.VoxSingerClip='+json.dumps(weights,separators=(',',':'),allow_nan=False)+';\n')


if __name__=='__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('paths', type=Path, nargs=8, help='The eight original inputs in documented order')
    parser.add_argument('--install', action='store_true', help='Replace the bundled weights')
    parser.add_argument('--unaligned', action='store_true', help='Evaluate without per-clip offsets')
    args=parser.parse_args()
    if args.install and args.unaligned:
        parser.error('Unaligned mode is evaluation only')
    offsets = [0]*8 if args.unaligned else [0,0,60,100,0,80,0,0]
    train(list(examples(args.paths, offsets)), TARGET if args.install else None)
