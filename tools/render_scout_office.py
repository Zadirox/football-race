"""Reproducible original FootballRace Foley; no external samples or voices."""
from pathlib import Path
import sys
import numpy as np
from scipy import signal
from scipy.io.wavfile import write
rng=np.random.default_rng(535046)
sr=24000
out=Path(sys.argv[1]) if len(sys.argv)>1 else Path('.')
out.mkdir(parents=True,exist_ok=True)
def time(d): return np.arange(round(sr*d))/sr
def band(x, lo, hi):
    return signal.sosfilt(signal.butter(2,[lo,hi],fs=sr,btype='bandpass',output='sos'),x)
def noise(t,lo,hi): return band(rng.normal(size=len(t)),lo,hi)
def gate(t,a,d):
    return (1-np.exp(-np.maximum(t,0)/a))*np.exp(-np.maximum(t,0)/d)*(t>=0)
def save(name, y, db):
    y=y*10**(db/20)/max(np.max(np.abs(y)),1e-8)
    write(out/(name+'.wav'),sr,(32767*y).astype(np.int16))
def pan(y,p): return np.c_[y*np.sqrt(1-p),y*np.sqrt(p)]
t=time(24)
room=pan(noise(t,45,105)*.018+noise(t,220,780)*.009,.5)
for voice, p, base in [(0,.18,111),(1,.74,143),(2,.53,97)]:
    y=np.zeros_like(t)
    for start in (np.arange(1+voice*.8,22,3.8)+rng.uniform(-.45,.42,6 if voice!=2 else 6))[:5]:
        at=start
        for n in range(rng.integers(2,7)):
            d=rng.uniform(.14,.41); u=time(d)
            f=base+rng.uniform(-13,15)+12*np.sin(u*6)+3*np.sin(u*38)
            phase=np.cumsum(f)/sr*2*np.pi
            excitation=sum(np.sin(phase*k)*k**(-.70) for k in range(1,13))
            form=rng.uniform(320,530)
            z=band(excitation,form,form+130)*.40+band(excitation,690,960)*.12+noise(u,550,1450)*.040
            z*=np.sin(np.pi*u/d)**1.35
            i=round(at*sr);y[i:i+len(z)]+=z
            at+=d*rng.uniform(.65,1.08)
    room+=pan(y*.115,p)
for off,gain in ((1531,.14),(2911,.09),(4139,.04)):
    room[off:]+=room[:-off,::-1]*gain
w=.5-.5*np.cos(np.pi*np.clip(np.minimum(t,24-t)/.8,0,1))
save('office-murmur',room*w[:,None],-12)
t=time(.71)
paper=sum(noise(t,750,6400)*gate(t-off,.009,.071)*g for off,g in [(.02,.56),(.11,.75),(.265,.44),(.344,.26)])
save('dossier-paper',paper,-8)
t=time(.56)
folder=noise(t,140,1100)*gate(t,.009,.13)*.75 + noise(t,650,2900)*gate(t-.09,.012,.08)*.45 + np.sin(t*2*np.pi*133)*gate(t-.299,.002,.025)*.25
save('dossier-folder',folder,-7)
t=time(.53)
stamp=noise(t,150,2100)*gate(t,.002,.025)*.80+np.sin(2*np.pi*(109*t-38*t*t))*gate(t,.002,.052)*.59+noise(t,1000,6200)*gate(t-.078,.005,.041)*.17
save('dossier-stamp',stamp,-7)
