"""Extract face mesh coordinates and tooth visibility from local reference video."""
import sys
from pathlib import Path
import numpy as np
import cv2
import mediapipe as mp

def measure(image,points):
    # Sample between the inner lip outlines along matched vertical sections.
    upper=[78,191,80,81,82,13,312,311,310,415,308]
    lower=[78,95,88,178,87,14,317,402,318,324,308]
    top,bottom=points[upper,:2],points[lower,:2]
    def interp(p):
        return np.stack([np.interp(np.linspace(1.6,8.4,32),np.arange(11),v) for v in p.T],axis=-1)
    a,b=interp(top),interp(bottom)
    pos=a[None]+np.linspace(.09,.91,24)[:,None,None]*(b-a)[None]
    def sample(q):
        return cv2.remap(image,q.astype('f'),None,cv2.INTER_LINEAR).astype('f')
    blue,green,red=sample(pos).transpose(2,0,1)
    skin=sample(points[[205,425,4,123,352],None,:2]).mean(axis=2)
    ref=max(70,np.median(skin))
    # Light, low-chroma regions inside the mouth are candidate teeth.
    bright=np.clip((green/ref-.46)/.40,0,1)
    neutral=np.clip(1.45-(red-green)/ref*4.8,0,1)*np.clip(1.25-(green-blue)/ref*3,0,1)
    valid=np.clip((np.linalg.norm(b-a,axis=1)-.6)/2.2,0,1)
    enamel=bright*neutral*valid
    return np.array([enamel[:13].mean(),enamel[13:].mean(),enamel[:,:16].mean(),enamel[:,16:].mean(),green.mean()/ref])

def track(src,dest):
    cv2.setNumThreads(1)
    video=cv2.VideoCapture(str(src))
    if not video.isOpened():raise RuntimeError(src)
    fps=video.get(cv2.CAP_PROP_FPS)
    rows=[];stats=[];idx=[]
    n=0
    with mp.solutions.face_mesh.FaceMesh(max_num_faces=1,min_detection_confidence=.45,min_tracking_confidence=.5) as faces:
        while True:
            ok,im=video.read()
            if not ok:break
            if n%500==0:print(dest,n,len(rows),flush=True)
            h,w=im.shape[:2]
            frame=cv2.resize(im,(round(540*w/h),540),interpolation=cv2.INTER_LINEAR) if h>600 else im
            result=faces.process(cv2.cvtColor(frame,cv2.COLOR_BGR2RGB))
            if result.multi_face_landmarks:
                points=np.array([(p.x*w,p.y*h,p.z*w) for p in result.multi_face_landmarks[0].landmark],dtype='f')
                stats.append(measure(im,points))
                rows.append(points)
                idx.append(n)
            n+=1
    if not rows:raise ValueError('No track found')
    np.savez(dest,landmarks=np.stack(rows),oral=np.stack(stats),frames=idx,fps=fps,count=n)
    print('Done',src,len(rows),n,flush=True)
if __name__=='__main__':
    track(sys.argv[1],sys.argv[2])
