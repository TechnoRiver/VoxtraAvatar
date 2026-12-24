"""Optional paired-footage trainer. Run with --help for arguments."""
import argparse
import json
from pathlib import Path
import subprocess as sp
import numpy as np

HOME = Path(__file__).resolve().parent
TARGET = HOME.parents[1]/'webapps/assets/singer-clip.js'


def sound(path):
    cmd = ['ffmpeg','-v','error','-i',str(path),'-map','0:a:0','-ac','1','-af',
           'aresample=16000:async=1:first_pts=0','-f','f32le','-']
    pcm = sp.check_output(cmd)
    r = json.loads(sp.check_output(['node',str(HOME/'features.cjs')],input=pcm))
    return np.array(r['x']),np.array(r['valid'])


def images(path):
    # Audio and video use the same media origin even for offset streams.
    vf = 'fps=25:start_time=0,scale=640:640:force_original_aspect_ratio=decrease,pad=640:640:(ow-iw)/2:(oh-ih)/2,setsar=1'
    cmd = ['ffmpeg','-v','error','-i',str(path),'-map','0:v:0','-vf',vf,
           '-pix_fmt','rgb24','-f','rawvideo','-']
    with sp.Popen(cmd,stdout=sp.PIPE) as proc:
        while True:
            block = proc.stdout.read(640*640*3)
            if not block:
                break
            yield np.frombuffer(block,dtype=np.uint8).reshape((640,640,3))
        if proc.wait():
            raise ValueError('Video decoding failed')


def measure(points):
    P=np.array([(p.x,p.y) for p in points])
    span=lambda a,b: np.linalg.norm(P[a]-P[b])
    scale=span(33,263)
    if scale<.12 or abs(span(1,33)-span(1,263))>.23*scale:
        return None
    return np.array([span(13,14),span(61,291)])/scale


def collect(path,model):
    import mediapipe as mp
    x,valid=sound(path)
    vision=mp.tasks.vision
    options=vision.FaceLandmarkerOptions(base_options=mp.tasks.BaseOptions(model_asset_path=str(model)),
        running_mode=vision.RunningMode.VIDEO,num_faces=1)
    ids,targets=[],[]
    with vision.FaceLandmarker.create_from_options(options) as detector:
        for i,frame in enumerate(images(path)):
            result=detector.detect_for_video(mp.Image(image_format=mp.ImageFormat.SRGB,data=frame.copy()),40*i)
            j=i*4
            if j>=len(x) or not valid[j] or not result.face_landmarks:
                continue
            target=measure(result.face_landmarks[0])
            if target is not None:
                ids.append(j)
                targets.append(target)
    if len(ids)<250:
        raise ValueError(f'{path.name} has too few usable voiced frames ({len(ids)})')
    y=np.array(targets)
    lo,med,hi=np.percentile(y,[5,50,95],axis=0)
    if hi[0]-lo[0]<.035:
        raise ValueError('Insufficient mouth motion')
    # Normalise geometry per take. Very small width changes should remain small.
    y=np.clip(.5+.85*(y-med)/np.maximum(hi-lo,[.12,.10]),0,1)
    print(path.name,len(ids),'usable frames')
    return x[ids],y


def fit(x,y):
    from sklearn.neural_network import MLPRegressor
    return MLPRegressor(hidden_layer_sizes=(24,),activation='tanh',solver='adam',
                        alpha=.08,batch_size=min(96,len(x)),random_state=17,
                        learning_rate_init=.003,max_iter=400,tol=1e-5,
                        n_iter_no_change=25).fit(x,y)


def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('movies',type=Path,nargs='+',help='Single front-facing singer with synchronized vocal audio')
    parser.add_argument('--model',type=Path,required=True,help='Local MediaPipe face_landmarker.task')
    parser.add_argument('--install',action='store_true',help='Replace the optional Studio clip model on successful validation')
    args=parser.parse_args()
    if len(set(p.resolve() for p in args.movies)) != len(args.movies):
        parser.error('Use distinct takes')
    takes=[collect(p,args.model) for p in args.movies]
    x,y=[np.concatenate(items) for items in zip(*takes)]
    cut=len(x)-len(takes[-1][0]) if len(takes)>1 else int(len(x)*.75)
    # Discard a second of voiced samples before a within-take split to keep
    # overlapping input windows out of the evaluation segment.
    end=cut if len(takes)>1 else cut-25
    if end<200 or len(x)-cut<100:
        parser.error('Use a longer recording or supply another take')
    net=fit(x[:end],y[:end])
    pred=net.predict(x[cut:]).clip(0,1)
    err=np.abs(pred-y[cut:]).mean(axis=0)
    base=np.abs(np.median(y[:end],axis=0)-y[cut:]).mean(axis=0)
    print('Held-out normalised MAE for opening and width',err,'constant baseline',base)
    if not np.all(np.isfinite(err)) or np.any(err>=base):
        raise SystemExit('Validation failed for opening or width. Existing weights retained.')
    net=fit(x,y)
    weights=[a.round(8).tolist() for a in (*net.coefs_,*net.intercepts_)]
    dest=TARGET if args.install else Path('singer-clip.js')
    if not args.install and dest.resolve()==TARGET.resolve():
        parser.error('Use --install to update Studio')
    tmp=dest.with_suffix('.js.tmp')
    tmp.write_text('window.VoxSingerClip='+json.dumps(weights,allow_nan=False,separators=(',',':'))+';\n')
    tmp.replace(dest)
    print('Wrote',dest)

if __name__=='__main__':
    main()
