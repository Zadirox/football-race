#!/usr/bin/env python3
"""Оригинальные реплики Кубыча. Локальная речь Piper ru_RU-denis-medium.
Piper 1.9.2, модель/конфиг отдельно (см. AUDIO_README.md). Не отправляет текст в API.
Не заменяет и не клонирует ранее утверждённые голосовые дорожки игры.
"""
from pathlib import Path
import subprocess, sys, tempfile

ROOT=Path(__file__).resolve().parents[3]; OUT=ROOT/'public/audio/magic-core'
LINES={
 'voice-1':'Кубокрут, ядро проснулось. Лови ритм!',
 'voice-2':'Кольца хитрят. Не путай настоящие метки с пустышками.',
 'voice-3':'Перегрузка! Отражай разряды вовремя.',
 'voice-4':'Ещё три точных удара подряд, кубокрут. Соберись!',
 'voice-win':'Так держать, кубокрут! Ядро снова спокойно.',
 'voice-lose':'Не сдавайся, кубокрут. Ядро ещё дождётся тебя.',
 'voice-perfect':'Так… А ты точно кубокрут? Или тебя из другой игры занесло?',
 'voice-cooldown-lose':'Ну всё, кубокрут, ядро выдохлось. Дай ему четыре часа, а потом попробуй снова',
}
model=Path(sys.argv[1]);config=Path(sys.argv[2]);
selected=sys.argv[3:] or list(LINES)
if any(name not in LINES for name in selected): raise SystemExit("Неизвестное имя реплики")
with tempfile.TemporaryDirectory() as d:
 for name in selected:
  line=LINES[name]
  raw=Path(d)/f'{name}.wav';out=OUT/f'{name}.ogg'
  subprocess.run([sys.executable,'-m','piper','--model',str(model),'--config',str(config),'--length-scale','1.04','--noise-scale','.5','--noise-w-scale','.333','--sentence-silence','.18','--output-file',str(raw)],input=line+'\n',text=True,check=True)
  # Retain intelligibility; subtle thickening, speech-range EQ, short room tail,
  # controlled compression and loudness. No added copyrighted audio.
  subprocess.run(['ffmpeg','-hide_banner','-loglevel','error','-y','-i',str(raw),'-af','highpass=f=78,lowpass=f=6900,equalizer=f=190:t=q:w=1:g=1.6,equalizer=f=3200:t=q:w=1.3:g=1.2,acompressor=threshold=0.075:ratio=2.8:attack=6:release=90:makeup=1.35,aecho=0.95:0.93:36|74:0.07|0.04,loudnorm=I=-21:TP=-4:LRA=7,afade=t=in:st=0:d=0.018','-ar','48000','-ac','1','-c:a','libvorbis','-q:a','3.5',str(out)],check=True)
  print(name,out.stat().st_size)
