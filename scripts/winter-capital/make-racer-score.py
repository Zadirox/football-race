"""Rebuild original Racing Pit sound design using only stdlib and existing FFmpeg."""
from array import array
from math import exp, pi, sin, tanh
from pathlib import Path
from random import Random
from subprocess import check_output, run
import sys

RATE=48000
ROOT=Path(__file__).resolve().parents[2]
MASTER=ROOT/'public/art/winter-promotions/audio/pack-new.racer.ogg'
OUT=ROOT/'public/art/winter-promotions/cinema/racer-pit-score.ogg'
def master_samples():
    result=array('f',check_output(['ffmpeg','-v','error','-i',str(MASTER),'-f','f32le','-ac','2','-ar',str(RATE),'-']))
    if sys.byteorder!='little':
        result.byteswap()
    return result

def mix():
    master=master_samples()
    rng=Random(87)
    pcm=array('f')
    phase=whine=fast=slow=0.
    for i in range(round(6.78*RATE)):
        t=i/RATE
        def impact(at,hz,decay):
            d=t-at
            return 0 if d<0 else min(1,d*1000)*exp(-d*decay)*sin(2*pi*(hz*d-20*d*d))
        fast+=.18*(rng.uniform(-1,1)-fast)
        slow+=.013*(fast-slow)
        wind=fast-slow
        high=0.
        if t<3.96:
            launch=max(0,t-2.25)
            rp=40 + 12*t + 8*sin(t*4.1)
            if launch:
                rp=78+64*launch - sum(24*exp(-(launch-s)*13) for s in (.40,.87) if launch>s)
            phase+=2*pi*rp/RATE
            whine+=2*pi*rp*4.6/RATE
            volume=min(1.,t*6)*min(1.,max(0.,(3.96-t)*3.2))
            cylinders=tanh(1.7*(sin(phase)+.29*sin(phase*2+.6)+.17*sin(phase*3+.4)))
            engine=volume*(.092+.015*min(4,t))*cylinders*(.85+.15*sin(phase*.5))
            turbo=volume*min(1.,launch*1.6)*sin(whine)*.029
            air=volume*(.05+.19*min(1.,launch))*wind
            high+=engine+turbo+air
        high+=sum(.036*impact(a, h,17) for a,h in zip((.20,.51,.82,1.13,1.44),(530,560,595,630,680)))
        high+=.11*impact(2.25,85,12)+.045*impact(2.25,940,9)
        for k,at in enumerate((4.04,4.31,4.60,4.90,5.08,5.31,5.53)):
            strength=(.12,.1,.123,.082,.067,.053,.041)[k]
            d=t-at
            if d>=0:
                high+=strength*(.63*impact(at,113+k*14,22)+.38*impact(at,659+k*35,34)+wind*exp(-d*37))
        amb=.017*wind*(min(1,t*3))*min(1,max(0,(6.78-t)*4))
        for ch,direction in enumerate((-1,1)):
            md=i-round(2.13*RATE)
            authored=master[2*md+ch] if 0<=2*md+ch<len(master) else 0
            stereo=1 + .18*direction*sin(min(4,t)*2.1)
            pcm.append(.87*tanh((high*stereo+amb+authored*.81)*1.5))
    if sys.byteorder!='little':
        pcm.byteswap()
    return pcm

if __name__ == '__main__':
    run(['ffmpeg','-y','-v','error','-f','f32le','-ar',str(RATE),'-ac','2','-i','-','-c:a','libvorbis','-q:a','5',str(OUT)],input=mix().tobytes(),check=True)
