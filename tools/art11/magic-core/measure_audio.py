#!/usr/bin/env python3
"""Проверка фактических декодируемых игровых файлов, не выходов синтезатора."""
from pathlib import Path
import subprocess, re, json, hashlib, sys
ROOT=Path(__file__).resolve().parents[3]; folder=ROOT/'public/audio/magic-core'; rows=[]
for f in sorted(folder.glob('*')):
 if f.suffix not in {'.ogg','.m4a'}:continue
 probe=subprocess.run(['ffprobe','-v','error','-select_streams','a:0','-show_entries','stream=codec_name,sample_rate,channels,duration','-of','json',str(f)],check=True,text=True,capture_output=True)
 audio=json.loads(probe.stdout)['streams'][0]
 log=subprocess.run(['ffmpeg','-hide_banner','-nostats','-i',str(f),'-af','ebur128=peak=true','-f','null','-'],check=True,text=True,capture_output=True).stderr
 summary=log.rsplit('Summary:',1)[-1]
 integrated=float(re.search(r'I:\s+(-?[\d.]+) LUFS',summary).group(1));peak=float(re.search(r'Peak:\s+(-?[\d.]+) dBFS',summary).group(1));
 row=dict(file=f.name,bytes=f.stat().st_size,sha256=hashlib.sha256(f.read_bytes()).hexdigest(),duration=round(float(audio['duration']),4),sampleRate=int(audio['sample_rate']),channels=audio['channels'],codec=audio['codec_name'],integratedLUFS=integrated,truePeakDbFS=peak)
 assert row['bytes']<380000 and row['duration']<30 and row['sampleRate']==48000 and peak<-.1,row
 rows.append(row)
report={'files':len(rows),'oggBytes':sum(r['bytes'] for r in rows if r['file'].endswith('.ogg')),'aacBytes':sum(r['bytes'] for r in rows if r['file'].endswith('.m4a')),'highestTruePeakDbFS':max(r['truePeakDbFS'] for r in rows),'rows':rows}
(Path(__file__).parent/'decoded-metrics.json').write_text(json.dumps(report,indent=2,ensure_ascii=False)+'\n')
print(json.dumps({k:v for k,v in report.items() if k!='rows'},indent=2))
