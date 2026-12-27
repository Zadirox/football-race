#!/usr/bin/env python3
"""Исходный генератор партитуры и звуков ART-11. Только оригинальный DSP.
Нет заимствованных мелодий, сэмплов, MIDI-файлов или внешних музыкальных сервисов.
Python + NumPy/SciPy + FFmpeg. 48 кГц, stereo, Ogg Vorbis игровые версии.
Для производственных WAV: MAGIC_WAV_DIR=/path/to/masters python ...
"""
from pathlib import Path
import os, subprocess, json, tempfile
import numpy as np
from scipy import signal
from scipy.io import wavfile

ROOT=Path(__file__).resolve().parents[3]; OUT=ROOT/'public/audio/magic-core'; OUT.mkdir(parents=True,exist_ok=True)
SR=48000; rng=np.random.default_rng(4112026); TAU=2*np.pi
REPORT=[]

def t(d): return np.arange(round(d*SR))/SR

def note(m): return 440*2**((m-69)/12)

def envelope(d,a=.04,r=.14):
    z=t(d); return np.minimum(1,z/max(a,1/SR))**1.5*np.minimum(1,(d-z)/max(r,1/SR))**1.7

def sweep(f0,f1,z,d): return TAU*f0*d/np.log(f1/f0)*((f1/f0)**(z/d)-1) if abs(f1-f0)>.001 else TAU*f0*z

def noise(d,lo,hi):
    return signal.sosfilt(signal.butter(2,[lo,hi],fs=SR,btype='bandpass',output='sos'),rng.standard_normal(len(t(d))))

def voice(m,d,shape='bow',detune=0):
    z=t(d); f=note(m)*2**(detune/1200)
    ph=TAU*f*z+.35*np.sin(TAU*(4.4+detune*.01)*z)+.17*np.sin(TAU*.43*z)
    if shape=='bow':
        a=sum(np.sin(ph*k+np.sin(z*1.5)*(k*.08))*(1/k**1.45) for k in range(1,11))
        a=signal.sosfilt(signal.butter(2,2400,fs=SR,btype='lowpass',output='sos'),a)
        return (.70*a+.05*noise(d,280,3000))*envelope(d,.35,min(.6,d*.24))*(.85+.14*np.sin(z*2.7))
    if shape=='choir':
        # Soft vowel formants over uninterrupted low crystalline fundamentals.
        a=sum(np.sin(k*ph)*(.7/k+.65*np.exp(-((f*k-980)/300)**2)/k**.5) for k in range(1,13))
        return a*.7*envelope(d,.75,min(.75,d*.3))
    if shape=='glass':
        modes=[(1,1,.95),(1.99,.40,.65),(2.77,.22,.46),(4.08,.12,.3),(5.43,.05,.22)]
        a=sum(w*np.sin(TAU*f*k*z+.2*np.sin(TAU*2.6*z))*np.exp(-z/dec) for k,w,dec in modes)
        return .7*a*envelope(d,.009,.38)
    if shape=='brass':
        a=np.sin(ph)+.40*np.sin(ph*2)+.18*np.sin(ph*3)+.09*np.sin(ph*4)
        return np.tanh(a*(.75+.8*np.minimum(1,z/.45)))*envelope(d,.19,.4)
    return np.sin(ph)*envelope(d,.03,.22)

def place(b,position,wave,level=1,pan=0):
    at=round(position*SR); idx=(np.arange(len(wave))+at)%len(b)
    l=np.cos((pan+1)*np.pi/4); r=np.sin((pan+1)*np.pi/4)
    np.add.at(b[:,0],idx,wave*level*l);np.add.at(b[:,1],idx,wave*level*r)

def reverb(mix,strength=.18,loop=False):
    # Stereo cross-fed reflections and a band-limited late room tail, no external IR.
    b=mix.copy(); n=len(b)
    ir=np.zeros(round(SR*1.8))
    positions=rng.integers(round(SR*.053),len(ir)-1,620)
    np.add.at(ir,positions,rng.choice([-1,1],len(positions))*np.exp(-positions/(SR*.48)))
    ir=signal.sosfilt(signal.butter(2,[180,4300],fs=SR,btype='bandpass',output='sos'),ir);ir/=max(np.sqrt(np.sum(ir**2)),1e-6)
    for c in range(2):
        x=signal.fftconvolve(mix[:,1-c]*.65+mix[:,c]*.35,ir)
        b[:,c]+=strength*x[:n]
        if loop:b[:min(n,len(x)-n),c]+=strength*x[n:n+min(n,len(x)-n)]
    for delay,g in [(0.037,.11),(.071,.09),(.107,.065),(.173,.03)]:
        i=round(delay*SR)
        if loop:b+=np.roll(mix[:,::-1],i,axis=0)*g
        else:b[i:]+=mix[:-i,::-1]*g
    return b

def mastering(b,peak=.45,loop=False):
    b=signal.sosfilt(signal.butter(2,30,fs=SR,btype='highpass',output='sos'),b,axis=0)
    b=np.tanh(b*1.15); b*=peak/max(.01,np.max(np.abs(b)))
    if not loop:
        m=min(len(b)//2,round(.025*SR));b[-m:]*=np.linspace(1,0,m)[:,None];b[:m//4]*=np.linspace(0,1,m//4)[:,None]
    else:
        # Match edge sample exactly for trouble-free loop in AudioBufferSource.
        f=round(.018*SR);delta=b[-1]-b[0];b[:f]+=np.linspace(1,0,f)[:,None]*delta
    return b

def export(name,b,peak=.45,loop=False):
    b=mastering(b,peak,loop)
    dest=OUT/(name+'.ogg')
    with tempfile.TemporaryDirectory() as d:
        file=Path(d)/'pcm.wav';wavfile.write(file,SR,(b*2147483647).astype(np.int32))
        subprocess.run(['ffmpeg','-hide_banner','-loglevel','error','-y','-i',str(file),'-c:a','libvorbis','-q:a','3.5' if loop else '4.5',str(dest)],check=True)
        if os.getenv('MAGIC_WAV_DIR'):
            folder=Path(os.environ['MAGIC_WAV_DIR']);folder.mkdir(parents=True,exist_ok=True)
            subprocess.run(['ffmpeg','-hide_banner','-loglevel','error','-y','-i',str(file),'-c:a','pcm_s24le',str(folder/(name+'.wav'))],check=True)
    rms=np.sqrt(np.mean(b**2));REPORT.append(dict(file=dest.name,duration=round(len(b)/SR,4),bytes=dest.stat().st_size,peakDb=round(20*np.log10(max(.0000001,np.max(np.abs(b)))),2),rmsDb=round(20*np.log10(max(.0000001,rms)),2),loop=loop))

def drum(d=.8, f=69, decay=.18):
    z=t(d); return (np.sin(sweep(f*2.1,f,z,d))*np.exp(-z/decay)+.36*noise(d,160,2800)*np.exp(-z/.07))*envelope(d,.004,.17)

def pulse(d=.5):
    z=t(d);return np.sin(sweep(170,48,z,d))*np.exp(-z/.155)*envelope(d,.01,.1)

# 8-bar score. A shared, original four-note falling motif; the arrangement,
# harmony and rhythmic density mutate, never simply increasing volume.
for phase in (1,2,3):
    tempo=[0,80,96,120][phase];beat=60/tempo;d=32*beat;M=np.zeros((round(d*SR),2))
    chords=[(38,45,53,60),(34,46,53,57),(41,48,55,60),(37,44,52,58)]
    if phase>=2:chords[1]=(34,46,52,57);chords[3]=(37,43,52,58)
    for bar in range(8):
        at=bar*4*beat; chord=chords[bar//2];root=chord[0]
        for i,m in enumerate(chord):
            for k,det in enumerate([-5,5]):
                place(M,at-.14+(.035*k),voice(m,4.35*beat,'bow' if i<2 or phase==3 else 'choir',det),.065 if i>0 else .09,((-1)**k)*(.34+.07*i))
        if bar%2==0:
            motif=[74,69,65,68] if bar<4 else [72,67,61,65]
            for k,m in enumerate(motif):place(M,at+(k*[0,1.55,1.27,1.0][phase])*beat,voice(m,1.5,'glass'),.069 if phase<3 else .042,(-1)**k*.45)
        if phase>=2:
            pattern=[root+12,chord[1],root+24,chord[2],chord[1],root+24,chord[2],root+12]
            for k,m in enumerate(pattern):
                place(M,at+k*.5*beat,voice(m,.60*beat,'bow',8),.067 if k%4 else .11,(-1)**k*.28)
        if phase==1:
            place(M,at,drum(1.1,46,.31),.13)
            if bar%2:place(M,at+3*beat,noise(.7,220,1100)*envelope(.7,.44,.19),.08,.4)
        if phase==2:
            for beatAt in (0,2.5):place(M,at+beatAt*beat,drum(.75,65,.14),.16)
            for k in range(8):place(M,at+k*beat*.5,noise(.09,2400,8000)*envelope(.09,.008,.075),.05 if k%2 else .075,(-1)**k*.38)
        if phase==3:
            for beatAt in (0,1.5,2,3.5):place(M,at+beatAt*beat,drum(.7,61,.19),.22 if beatAt in (0,2) else .13)
            for k in range(4):place(M,at+k*beat,voice(root+12,.93*beat,'brass'),.11 if k%2==0 else .07,(-1)**k*.14)
            for k in range(8):place(M,at+k*beat*.5,noise(.11,1900,7600)*envelope(.11,.006,.09),.052,(-1)**k*.38)
        if bar%4==3:
            z=t(beat*2);x=noise(beat*2,220,5200)*envelope(beat*2,beat*1.8,.12);place(M,at+2*beat,x,.20,0)
    export('phase-'+str(phase),reverb(M,.24 if phase==1 else .13,True),.50,True)

# Diegetic atmosphere, looped on SFX (independent from score mute).
d=6;z=t(d);A=np.zeros((len(z),2));
for c in range(2):
    # Filtered frozen wind + whistling ice and low motor-like movement.
    x=noise(d,90,1200); x*=.10*(.66+.34*np.sin(TAU*z/d+c*np.pi)**2)
    for f,g in [(55,.11),(81,.025),(164,.018),(348,.006)]:x+=g*np.sin(TAU*f*z+(.7*np.sin(TAU*z/d+c*.8)))
    A[:,c]=x
export('ring-bed',reverb(A,.15,True),.30,True)
# Final phase intentionally no underscoring. Close physical paired heartbeat.
d=1.28; H=np.zeros((len(t(d)),2)); place(H,.03,pulse(.48),.82);place(H,.25,pulse(.35),.47)
export('heartbeat',H,.42,True)

# Individual Foley / energy stingers. Sound design has attack, body, spatial tail.
for kind in ('hit','perfect','error','parry','overdrive','pulse','glitch','transition','win','lose','perfect-win'):
    d={'hit':.85,'perfect':1.32,'error':1.02,'parry':1.5,'overdrive':2.2,'pulse':.8,'glitch':.7,'transition':1.85,'win':3.5,'lose':2.8,'perfect-win':4.5}[kind]; B=np.zeros((len(t(d)),2));z=t(d)
    if kind=='hit':
        place(B,.005,voice(79,.7,'glass'),.25,.25);place(B,0,pulse(.45),.34);place(B,0,noise(.25,800,5500)*envelope(.25,.003,.18),.27,-.28)
    elif kind=='perfect':
        place(B,0,pulse(.45),.3)
        for i,n in enumerate([77,81,91]):place(B,i*.063,voice(n,1.05,'glass'),.22,(-1)**i*.4)
        place(B,0,noise(.55,550,7700)*envelope(.55,.006,.35),.34)
    elif kind=='error':
        place(B,0,drum(.6,75,.14),.56);place(B,.03,np.sin(sweep(440,77,t(.58),.58))*envelope(.58,.016,.32),.25,-.28);place(B,0,noise(.48,140,1700)*envelope(.48,.004,.41),.53,.28)
    elif kind=='parry':
        place(B,0,noise(.48,1200,8200)*envelope(.48,.018,.43),.48,-.35)
        place(B,.07,drum(.75,52,.21),.55)
        for k,m in enumerate([72,79,84]):place(B,.06+k*.022,voice(m,1.15,'glass'),.27,(-1)**k*.4)
    elif kind=='overdrive':
        x=t(1.65); y=(np.sin(sweep(44,380,x,1.65))+.35*np.sin(sweep(90,775,x,1.65)))*envelope(1.65,.48,.42);place(B,0,y,.27)
        place(B,.38,noise(1.1,480,5700)*envelope(1.1,.68,.38),.32,.1)
        for k,m in enumerate([50,57,65,72,77]):place(B,.25+k*.11,voice(m,1.55,'glass'),.18,((-1)**k)*.55)
    elif kind=='pulse':
        place(B,0,noise(.65,500,3300)*envelope(.65,.07,.45),.45)
        place(B,.02,np.sin(sweep(180,620,t(.55),.55))*envelope(.55,.04,.32),.35,-.3)
    elif kind=='glitch':
        for k in range(8):
            x=t(.058);m=[61,79,55,90,72,54,77,65][k];a=np.sin(TAU*note(m)*x)*noise(.058,250,6500)*envelope(.058,.002,.025);place(B,k*.048,a,.4,(-1)**k*.62)
    elif kind=='transition':
        x=t(1.25);place(B,0,noise(1.25,240,7000)*envelope(1.25,.91,.26),.45,-.3);place(B,.6,drum(1,49,.29),.72)
        for k,m in enumerate([38,57,65,74]):place(B,.55+k*.045,voice(m,1.1,'brass' if k<2 else 'glass'),.17,(-1)**k*.42)
    elif kind in ('win','perfect-win','lose'):
        victory=kind!='lose'; chord=[38,45,54,61,69] if victory else [38,44,49,56]
        place(B,.04,drum(1.8,53 if victory else 42,.45),.44)
        for k,m in enumerate(chord):
            place(B,.2+k*.08,voice(m,d-.6,'brass' if k<=1 else 'choir'),.17,(-1)**k*.43)
        if victory:
            for k,m in enumerate([74,81,85,90] if kind=='perfect-win' else [74,78,81]):place(B,.55+k*.32,voice(m,1.8,'glass'),.30,(-1)**k*.49)
            a=t(1.3);place(B,.32,noise(1.3,800,8000)*envelope(1.3,.7,.5),.17,.4)
        else:
            place(B,.28,np.sin(sweep(130,35,t(1.7),1.7))*envelope(1.7,.04,1.3),.25)
    export(kind,reverb(B,.23),.53 if kind in ('perfect-win','win','lose') else .44)

(Path(__file__).parent/'dsp-metrics.json').write_text(json.dumps(REPORT,ensure_ascii=False,indent=2)+'\n')
print('Файлов:',len(REPORT),' байт:',sum(x['bytes'] for x in REPORT))
