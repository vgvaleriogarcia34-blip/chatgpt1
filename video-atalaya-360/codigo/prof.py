# profundidad de cada fotograma clave (a partir del pase de posicion)
import sys,glob,numpy as np;from comp import *
k=sys.argv[1]
for q in sorted({int(f[-8:-4]) for f in glob.glob(f'fr/{k}/k_*.exr') if 'tmp' not in f}):
    if os.path.exists(f'fr/{k}/d_{q:04d}.npy') or not os.path.exists(f'fr/{k}/p_{q:04d}.exr'):continue
    P,_=rdp(k,q);c=Cam(k,q);sk=np.abs(P).sum(-1)==0;z=-((P@c.R.T)[...,2]+c.m[2,3]);np.save(f'fr/{k}/d_{q:04d}.npy',np.where(sk,1e6,z).astype(np.float32))
