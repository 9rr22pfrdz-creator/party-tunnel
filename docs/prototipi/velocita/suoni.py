# How many strong sounds of a song have a block (python3 docs/prototipi/velocita/suoni.py SONG...): onsets on the 16th grid of the chart against the notes of every level.
import sys,json,numpy as np,librosa,warnings; warnings.filterwarnings('ignore')
import os; R=os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)),'..','..','..'))+'/'
for s in sys.argv[1:]:
    y,sr=librosa.load(f'{R}assets/audio/{s}.mp3',sr=22050,mono=True); hop=256
    M=librosa.feature.melspectrogram(y=y,sr=sr,hop_length=hop,n_fft=1024,n_mels=96,fmax=10000); D=librosa.power_to_db(M,ref=np.max)
    env=librosa.onset.onset_strength_multi(S=D,sr=sr,hop_length=hop,channels=[0,12,40,96],aggregate=np.mean)   # low, middle, high
    m=json.load(open(f'{R}maps/{s}.expertplus.json')); b=np.array(m['beats']); g=np.interp(np.arange(0,len(b)-1,.25),np.arange(len(b)),b); g=g[g<m['musicEnd']]
    T=librosa.frames_to_time(np.arange(env.shape[1]),sr=sr,hop_length=hop)
    st=np.zeros(len(g))
    for e in env:
        ref=np.percentile(e[e>0],97); p=librosa.util.peak_pick(e,pre_max=3,post_max=3,pre_avg=10,post_avg=10,delta=ref*.12,wait=3)
        i=np.abs(g[:,None]-T[p][None]).argmin(0); ok=np.abs(g[i]-T[p])<.04
        for k,v in zip(i[ok],(e[p]/ref)[ok]): st[k]=max(st[k],min(v,1.5))
    snd=st>=.45; out=[]
    dur=m['musicEnd']
    for d in ('hard','expert','expertplus'):
        n=json.load(open(f'{R}maps/{s}.{d}.json'))['notes']; t=np.unique(np.round([x['t'] for x in n],3)); k=np.unique(np.abs(g[:,None]-t[None]).argmin(0)); hit=np.zeros(len(g),bool); hit[k]=1
        out.append((len(k)/dur,(hit&snd).sum()/snd.sum(),len(n)/dur))
    print(json.dumps(dict(s=s,bpm=m['bpm'],suoni=round(snd.sum()/dur,2),sedicesimi=round(len(g)/dur,2),hard=round(out[0][1],2),expert=round(out[1][1],2),plus=round(out[2][1],2),colpi=round(out[2][0],2),note=round(out[2][2],2))),flush=True)
