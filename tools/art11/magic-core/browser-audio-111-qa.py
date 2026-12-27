#!/usr/bin/env python3
"""Изолированный браузерный контроль нового звука третьего поражения (не игровой тест)."""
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
   opts=dict(headless=True,args=['--no-sandbox'])
   if os.getenv('CHROMIUM_PATH'):opts['executable_path']=os.environ['CHROMIUM_PATH']
   b=pw.chromium.launch(**opts);p=b.new_page();errors=[];network=[];p.on('pageerror',lambda e: errors.append(str(e)));p.on('response',lambda r:network.append([r.url.split('/')[-1],r.status]) if '/audio/magic-core/' in r.url else None)
   p.goto(f'http://127.0.0.1:{server.server_port}/');assert not network
   p.get_by_role('button',name='Start').click();p.wait_for_function('window.started===true');p.wait_for_timeout(350)
   p.evaluate("audio.cue('cooldown-lose');audio.cue('cooldown-lose');audio.cue('lose')");p.wait_for_timeout(1550)
   results={'confirmed-third-defeat':collect(p,1.5)};assert results['confirmed-third-defeat']['voice']>.015 and results['confirmed-third-defeat']['music']<.001
   # Explicit ownership during the longer new clip: silence across all three buses.
   p.evaluate("()=>{window.releasePack=acquirePackAudio();return true;}");p.wait_for_timeout(200);results['pack-held']=collect(p);assert max(results['pack-held'].values())<.001;assert p.evaluate('audio.nodes.size')==0
   p.evaluate('releasePack();audio.setHidden(true);audio.setHidden(false)');p.wait_for_timeout(300);results['after-priority-resume']=collect(p);assert max(results['after-priority-resume'].values())<.001
   p.evaluate('audio.dispose()');p.wait_for_timeout(130);results['disposed']=collect(p);assert max(results['disposed'].values())<.001;assert p.evaluate('mixer.stats().trialDucks')==0;assert p.evaluate('audio.nodes.size')==0
   # A fresh ordinary loss does not choose the cooldown voice.
   p.evaluate('newTrial()');p.get_by_role('button',name='Start').click();p.wait_for_function('window.started===true');p.evaluate("audio.cue('lose')");p.wait_for_timeout(1550);results['ordinary-loss']=collect(p,1.4);assert results['ordinary-loss']['voice']>.015
   p.evaluate('audio.dispose()');p.wait_for_timeout(200);results['repeat-disposed']=collect(p);assert max(results['repeat-disposed'].values())<.001
   assert p.evaluate('mixer.stats().trialDucks')==0;assert p.evaluate('audio.nodes.size')==0;assert not errors;assert all(status in (200,304) for _,status in network);assert any('voice-cooldown-lose' in a for a,_ in network)
   report={'browser':b.version,'results':results,'requests_before_start':0,'requests':network,'errors':errors,'stats':p.evaluate('mixer.stats()'),'nodes_after_dispose':p.evaluate('audio.nodes.size'),'test':'PASS'}
   print(json.dumps(report,indent=2));(Path(__file__).parent/'browser-audio-111-evidence.json').write_text(json.dumps(report,indent=2)+'\n')
   p.evaluate('zero.stop();mixer.dispose()');b.close()
 finally:server.shutdown()
