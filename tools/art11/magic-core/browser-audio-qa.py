#!/usr/bin/env python3
"""Численный QA реального WebAudio в Chromium с настоящим CityAudioMixer.
Локальный диагностический стенд, не игровой интерфейс. Не использует production.
CHROMIUM_PATH=/path/to/chromium [LD_LIBRARY_PATH=/path/to/libs] python ...
"""
from playwright.sync_api import sync_playwright
from pathlib import Path
from http.server import ThreadingHTTPServer,SimpleHTTPRequestHandler
from functools import partial
from tempfile import TemporaryDirectory
from threading import Thread
import os, subprocess, json, time
ROOT=Path(__file__).resolve().parents[3]

def collect(p,dur=.55):
 ends=time.monotonic()+dur;v={}
 while time.monotonic()<ends:
  for k,x in p.evaluate('sample()').items():v[k]=max(v.get(k,0),x)
  p.wait_for_timeout(35)
 return v
class Quiet(SimpleHTTPRequestHandler):
 def log_message(self, *_): pass
with TemporaryDirectory() as tmp:
 folder=Path(tmp);(folder/'audio').symlink_to(ROOT/'public/audio',target_is_directory=True)
 subprocess.run([str(ROOT/'node_modules/.bin/esbuild'),str(Path(__file__).with_name('browser-audio-entry.ts')),'--bundle','--platform=browser','--tsconfig='+str(ROOT/'tsconfig.json'),'--outfile='+str(folder/'app.js'),'--log-level=error'],cwd=ROOT,check=True)
 (folder/'index.html').write_text('<html lang=ru><head><title>Magic Core audio QA</title></head><body><script src="/app.js"></script></body></html>')
 server=ThreadingHTTPServer(('127.0.0.1',0),partial(Quiet,directory=str(folder)));Thread(target=server.serve_forever,daemon=True).start()
 try:
  with sync_playwright() as pw:
   opts=dict(headless=True,args=['--no-sandbox']);
   if os.getenv('CHROMIUM_PATH'):opts['executable_path']=os.environ['CHROMIUM_PATH']
   b=pw.chromium.launch(**opts);p=b.new_page();errors=[];network=[];p.on('pageerror',lambda e: errors.append(str(e)));p.on('response',lambda r:network.append([r.url.split('/')[-1],r.status]) if '/audio/magic-core/' in r.url else None)
   p.goto(f'http://127.0.0.1:{server.server_port}/');assert not network
   p.get_by_role('button',name='Start').click();p.wait_for_function('window.started===true');p.wait_for_timeout(1000)
   results={};results['phase1']=collect(p,1.5); assert results['phase1']['music']>.002
   p.evaluate("audio.cue('hit')");results['hit']=collect(p,.6);assert results['hit']['sfx']>.015
   p.evaluate("mixer.setMusicMuted(true)");p.wait_for_timeout(650);results['music-muted']=collect(p);assert results['music-muted']['music']<.001 and results['music-muted']['sfx']>.001
   p.evaluate("mixer.setMusicMuted(false);audio.setPhase(2)");p.wait_for_timeout(700);results['phase2']=collect(p,1.);assert results['phase2']['music']>.002
   p.evaluate("mixer.setLevel('voice',0)");p.wait_for_timeout(650);results['voice-volume-zero']=collect(p);assert results['voice-volume-zero']['voice']<.001
   p.evaluate("mixer.setLevel('voice',.92);audio.setPhase(3)");p.wait_for_timeout(700);results['phase3']=collect(p,1.);assert results['phase3']['music']>.002
   p.evaluate("mixer.setLevel('sfx',0)");p.wait_for_timeout(650);results['sfx-volume-zero']=collect(p);assert results['sfx-volume-zero']['sfx']<.001
   p.evaluate("mixer.setLevel('sfx',.82);audio.setPhase(4)");p.wait_for_timeout(650);results['heartbeat']=collect(p,1.5);assert results['heartbeat']['music']<.001 and results['heartbeat']['sfx']>.01
   p.evaluate("()=>{window.releasePack=acquirePackAudio();window.releaseReward=acquireRewardCinematicAudio();return true;}");p.wait_for_timeout(180);results['pack-reward-held']=collect(p);assert max(results['pack-reward-held'].values())<.001;assert p.evaluate('audio.nodes.size')==0;assert p.evaluate('mixer.stats().trialDucks')==0
   p.evaluate("()=>{releasePack();return true;}");p.wait_for_timeout(120);results['reward-only-held']=collect(p);assert max(results['reward-only-held'].values())<.001
   p.evaluate("releaseReward();audio.setHidden(true)");p.wait_for_timeout(150);results['hidden']=collect(p);assert max(results['hidden'].values())<.001
   p.evaluate("audio.setHidden(false)");p.wait_for_timeout(300);results['resumed']=collect(p,1.5);assert results['resumed']['sfx']>.01
   p.evaluate("audio.cue('perfect-win')");p.wait_for_timeout(1300);results['perfect-win']=collect(p,2.4);assert results['perfect-win']['voice']>.015
   p.evaluate("audio.dispose()");p.wait_for_timeout(180);results['disposed']=collect(p);assert max(results['disposed'].values())<.001
   assert p.evaluate('mixer.stats().trialDucks')==0;assert p.evaluate('audio.nodes.size')==0
   # Actual re-open, ordinary win/lose event rendering. No scoring is fabricated.
   p.evaluate('newTrial()');p.get_by_role('button',name='Start').click();p.wait_for_function('window.started===true');p.evaluate("audio.cue('lose')");p.wait_for_timeout(1400);results['loss']=collect(p,1.7);assert results['loss']['voice']>.015 and results['loss']['music']<.001
   p.evaluate('audio.dispose();newTrial()');p.get_by_role('button',name='Start').click();p.wait_for_function('window.started===true');p.evaluate("audio.cue('win')");p.wait_for_timeout(1400);results['ordinary-win']=collect(p,1.7);assert results['ordinary-win']['voice']>.015 and results['ordinary-win']['music']<.001
   p.evaluate('audio.dispose()');p.wait_for_timeout(200);results['repeat-disposed']=collect(p);assert max(results['repeat-disposed'].values())<.001
   assert p.evaluate('mixer.stats().trialDucks')==0;assert p.evaluate('audio.nodes.size')==0;assert not errors;assert all(status in (200,304) for _,status in network)
   report={'browser':b.version,'results':results,'requests_before_start':0,'requests':network,'errors':errors,'stats':p.evaluate('mixer.stats()'),'nodes_after_dispose':p.evaluate('audio.nodes.size'),'test':'PASS'}
   print(json.dumps(report,indent=2));(Path(__file__).parent/'browser-audio-evidence.json').write_text(json.dumps(report,indent=2)+'\n')
   p.evaluate('zero.stop();mixer.dispose()');b.close()
 finally:server.shutdown()
