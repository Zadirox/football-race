import {readFileSync,writeFileSync,mkdirSync} from 'node:fs';
import assert from 'node:assert/strict';
const [fixturePath, output] = process.argv.slice(2);
if (!fixturePath || !output) throw Error('Укажите локальный файл фикстуры и каталог скриншотов.');
const fixture=JSON.parse(readFileSync(fixturePath,'utf8'));
const base=process.env.SQUAD_BROWSER_ORIGIN ?? 'http://127.0.0.1:39622';
if (!/^http:\/\/127\.0\.0\.1:\d+$/.test(base)) throw Error('Браузерный QA разрешён только на локальном стенде.');
const url=base+'/lineups?squad='+fixture.scope.matchId;
const cdp='http://127.0.0.1:39624';
mkdirSync(output,{recursive:true});
const pause=ms=>new Promise(r=>setTimeout(r,ms));
async function openTab(){
  const target=await (await fetch(cdp+'/json/new?about:blank',{method:'PUT'})).json();
  const socket=new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((ok,fail)=>{socket.onopen=ok;socket.onerror=fail;});
  let id=0;
  const pending=new Map(), listeners=new Map();
  socket.onmessage=event=>{
    const packet=JSON.parse(event.data);
    if(packet.id && pending.has(packet.id)) {
      const {resolve,reject}=pending.get(packet.id); pending.delete(packet.id);
      if(packet.error) reject(Error(packet.error.message)); else resolve(packet.result);
    }
    for(const handler of listeners.get(packet.method)??[]) handler(packet.params);
  };
  const send=(method,params={})=>new Promise((resolve,reject)=>{
    pending.set(++id,{resolve,reject}); socket.send(JSON.stringify({id,method,params}));
  });
  const js=async expression=>{
    const result=await send('Runtime.evaluate',{expression,returnByValue:true,userGesture:true,awaitPromise:true});
    if(result.exceptionDetails) throw Error(result.exceptionDetails.text);
    return result.result.value;
  };
  async function wait(expression,label,timeout=20000){
    const limit=Date.now()+timeout;
    do{
      try{if(await js(expression)){console.log('PASS '+label);return;}}catch{}
      await pause(225);
    }while(Date.now()<limit);
    const safeText=await js(`document.querySelector('section[aria-label="Состав на матч 5+2"]')?.innerText.slice(0,1500)`); throw Error(label+' '+safeText);
  }
  const button=(text,within='document')=>js(`Array.from(${within}.querySelectorAll('button')).find(b=>!b.disabled&&b.textContent.includes(${JSON.stringify(text)}))?.click()`);
  const slot=label=>js(`Array.from(document.querySelectorAll('button[aria-label]')).find(b=>!b.disabled&&b.getAttribute('aria-label').startsWith(${JSON.stringify(label)}))?.click()`);
  const has=text=>`document.body?.innerText.includes(${JSON.stringify(text)})`;
  await send('Page.enable');
  return {send,js,wait,has,button,slot,listen:(event,handler)=>listeners.set(event,[...(listeners.get(event)??[]),handler]),
    goto:targetUrl=>send('Page.navigate',{url:targetUrl}),close:()=>{socket.close();return fetch(cdp+'/json/close/'+target.id);}};
}


async function run(){
 const main=await openTab();
 let extra;
 const field='[aria-label="Четыре линии состава"]';
 const quick='[data-squad-quick-pick]';
 const pick='[aria-label="Выбор футболистов"]';
 try {
  await main.send('Network.clearBrowserCookies');
  await main.send('Page.addScriptToEvaluateOnNewDocument',{source:"try { localStorage.setItem('fg.onboarded.v1','1'); } catch {}"});
  await main.goto(base+'/login');
  await main.wait('document.querySelector("input[name=login]")?.offsetWidth>0','GoTrue form');
  await main.js(`(()=>{document.querySelector('input[name=login]').value=${JSON.stringify(fixture.localEmail)};
    document.querySelector('input[name=password]').value=${JSON.stringify(fixture.localPassword)};
    document.querySelector('input[name=password]').form.requestSubmit();})()`);
  await main.wait('!location.pathname.startsWith("/login")','signed in');
  await main.goto(url);
  await main.wait(`Object.keys(document.querySelector('${quick} button')).some(k=>k.startsWith('__reactProps'))`,'Quick Pick hydrated');
  if(await main.js(main.has('Подтверждённый состав'))) {
    await main.wait(`[...document.querySelectorAll('footer button')].some(b=>b.textContent==='Снять состав'&&!b.disabled)`,'withdraw control ready');
    await main.button('Снять состав');
    await main.wait(main.has('Снять подтверждённый состав?'),'withdraw requires explicit confirmation');
    await main.button('Подтвердить снятие');
    await main.wait(main.has('Состав снят'),'withdraw saved');
  }
  await main.wait(`document.querySelector('button[aria-label="Следующая страница"]:not(:disabled)')!==null`,'pagination');
  await main.js(`document.querySelector('button[aria-label="Следующая страница"]').click()`);
  await main.wait(`document.querySelector('button[aria-label="Предыдущая страница"]:not(:disabled)')!==null`,'next page');
  await main.js(`(()=>{const e=document.querySelector('[aria-label="Поиск футболиста"]');Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(e,'not-a-player');e.dispatchEvent(new Event('input',{bubbles:true}));})()`);
  await main.wait(main.has('Ничего не найдено'),'keyword filtering');
  const labels=await main.js(`[...document.querySelectorAll('${field} button')].map(e=>e.getAttribute('aria-label').split(':')[0])`);
  assert.deepEqual(labels,['Нападающий','Полузащитник','Защитник','Вратарь']);
  assert.equal(await main.js(`document.querySelector('${field} button[aria-label^="Универсал"]')===null`),true);
  assert.equal(await main.js(`document.querySelectorAll('${quick} select[aria-label^="Цель замены"]').length`),2);
  await main.js(`(()=>{const e=document.querySelector('[aria-label="Поиск футболиста"]');Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(e,'');e.dispatchEvent(new Event('input',{bubbles:true}));})()`);
  await main.button('Arsenal FC',`document.querySelector('${pick}')`);
  await main.wait(`[...document.querySelectorAll('${pick} button[aria-label]')].filter(b=>b.querySelector('article')).every(b=>!b.textContent.includes('Manchester United')) && [...document.querySelectorAll('${pick} button[aria-pressed=true]')].some(b=>b.textContent==='Arsenal FC')`,'team filter');
  await main.button('Список');
  await main.wait('!!document.querySelector("[data-view=list]")','list view');
  await main.button('Протокол');
  await main.wait(main.has('Протокол выступлений'),'protocol available');
  await main.button('Расстановка');
  await main.wait('!!document.querySelector("[data-view=list]")','view retained across tabs');
  await main.button('Поле');
  await main.js(`document.querySelector('${field} button[aria-label^="Вратарь"]').click()`);
  await main.wait(`document.querySelector('${pick} button[aria-label="Давид Райя"]:not(:disabled)')!==null`,'keeper selection');
  await main.js(`document.querySelector('${pick} button[aria-label="Давид Райя"]').click()`);
  await main.wait(main.has('Подтвердить 1/5'),'partial draft');
  await main.button('Подтвердить 1/5');
  await main.wait(main.has('Подтверждённый состав'),'partial saved');
  await main.goto(url);
  await main.wait(main.has('Подтверждённый состав'),'partial survives F5');
  await main.wait(`Object.keys(document.querySelector('${quick} button')).some(k=>k.startsWith('__reactProps'))`,'hydrated after F5');
  await main.wait(`[...document.querySelectorAll('button')].some(b=>b.textContent==='Автоподбор'&&!b.disabled)`,'auto-fill ready');
  await main.button('Автоподбор');
  await main.wait(main.has('Подтвердить 5/5'),'auto fills foundation');
  await main.wait(main.has('Запасные 2/2'),'auto fills reserve');
  await main.wait(main.has('Черновик заполнен'),'auto stops at draft');
  await main.button('Подтвердить 5/5');
  await main.wait(main.has('Подтверждённый состав'),'full saved');
  const metrics=[];
  for(const [width,height] of [[1920,1080],[1440,900],[1366,768],[1280,720],[390,844],[320,720]]){
    await main.send('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:width<500});
    await main.send('Emulation.setEmulatedMedia',{features:[{name:'prefers-reduced-motion',value:'reduce'}]});
    await main.js('document.querySelector(".panel__body").scrollTop=0');
    await pause(120);
    const values=await main.js(`(()=>{
      const body=document.querySelector(".panel__body"), box=body.getBoundingClientRect();
      const bounds=e=>{const r=e.getBoundingClientRect();return {w:r.width,h:r.height, top:r.top, bottom:r.bottom,r:r.right,l:r.left}};
      const footer=document.querySelector('section[aria-label="Состав на матч 5+2"] footer'),
        controls=[...document.querySelectorAll('${field} button, aside[aria-label^="Пятая"] button, ${quick} select[aria-label^="Цель замены"], ${quick} button[aria-label^="Запасной"]')];
      const confirm=[...footer.querySelectorAll('button')].find(e=>e.textContent.startsWith('Подтвердить'));
      const rect=confirm.getBoundingClientRect();
      return {viewport:[innerWidth,innerHeight], DPR:devicePixelRatio, scale:visualViewport.scale,
       shell:[body.clientWidth,body.clientHeight,body.scrollHeight,body.scrollWidth],
       ctaVisible:rect.top>=box.top&&rect.bottom<=box.bottom+1,
       slotsVisible:controls.every(e=>{const r=e.getBoundingClientRect();return r.top>=box.top&&r.bottom<=box.bottom+1;}),
       nestedScroll:[...document.querySelector('${quick}').querySelectorAll('*')].some(e=>getComputedStyle(e).overflowY==='auto'&&e.scrollHeight>e.clientHeight+1),
       controls:controls.map(bounds)};
    })()`);
    assert.equal(values.scale,1,'page scale '+width);
    assert.equal(values.DPR,1,'device scale '+width);
    assert(values.shell[3]<=values.shell[0]+1,'horizontal overflow '+width);
    assert.equal(values.nestedScroll,false,'nested scroll '+width);
    if(width>=1280) assert(values.ctaVisible&&values.slotsVisible,'desktop lineup visibility '+width);
    assert(values.controls.every(r=>r.h>=(width<500?44:32)&&r.w>=(width<500?44:32)),'target size '+width);
    metrics.push({width,height,...values});
    const shot=await main.send('Page.captureScreenshot',{format:'png'});
    writeFileSync(output+'/quick-pick-'+width+'.png',Buffer.from(shot.data,'base64'));
    if(width<500){
      await main.js(`document.querySelector('section[aria-label="Состав на матч 5+2"] footer').scrollIntoView({block:"center"})`);
      await pause(120);
      const cta=await main.send('Page.captureScreenshot',{format:'png'});
      writeFileSync(output+'/quick-pick-'+width+'-reserve.png',Buffer.from(cta.data,'base64'));
    }
    console.log('PASS layout '+width+' CTA above fold: '+values.ctaVisible+' slots above fold: '+values.slotsVisible);
  }
  writeFileSync(output+'/layout-metrics.json',JSON.stringify(metrics,null,2));
  await main.goto(url);
  await main.wait(main.has('Основной состав 5/5'),'full survives F5');
  extra=await openTab();
  await extra.goto(url);
  await extra.wait(extra.has('Подтверждённый состав'),'second tab holds saved revision');
  await extra.wait(`[...document.querySelectorAll('footer button')].some(b=>b.textContent==='Снять состав'&&!b.disabled)`,'second tab hydrated');
  await extra.js(`document.querySelector('${field} button[aria-label^="Вратарь"]').click()`);
  await extra.wait(extra.has('Освободить'),'stale draft editable');
  await extra.button('Освободить');
  // A reserve may cover the keeper. Clear such an assignment before submitting the stale draft.
  for(const name of ['Запасной 1','Запасной 2']){
    const value=await extra.js(`document.querySelector('select[aria-label="Цель замены: ${name}"]')?.value`);
    if(value) continue;
    await extra.js(`document.querySelector('${quick} button[aria-label="${name}"]').click()`);
    await extra.button('Освободить');
  }
  await main.wait(`[...document.querySelectorAll('footer button')].some(b=>b.textContent==='Снять состав'&&!b.disabled)`,'original tab hydrated');
  await main.button('Снять состав');
  await main.button('Подтвердить снятие');
  await main.wait(main.has('Состав снят'),'withdrawal committed');
  await extra.button('Подтвердить 4/5');
  await extra.wait(extra.has('Загрузить серверную версию'),'stale revision conflict');
  await extra.button('Загрузить серверную версию');
  await extra.wait(extra.has('Состав снят'),'explicit conflict recovery');
  await main.js(`document.querySelector('${field} button[aria-label^="Вратарь"]').click()`);
  await main.wait(`document.querySelector('${pick} button[aria-label="Давид Райя"]:not(:disabled)')!==null`,'keeper available after withdrawal');
  await main.js(`document.querySelector('${pick} button[aria-label="Давид Райя"]').click()`);
  await main.wait(main.has('Подтвердить 1/5'),'new partial draft');
  let drop=true;
  main.listen('Fetch.requestPaused',event=>{
    if(drop&&event.request.method==='POST'&&event.responseStatusCode){
      drop=false; void main.send('Fetch.failRequest',{requestId:event.requestId,errorReason:'ConnectionClosed'});
    } else void main.send('Fetch.continueRequest',{requestId:event.requestId});
  });
  await main.send('Fetch.enable',{patterns:[{urlPattern:'*/lineups?squad=*',requestStage:'Response'}]});
  await main.button('Подтвердить 1/5');
  await main.wait(main.has('Проверить сервер'),'lost response offers read recovery');
  await main.send('Fetch.disable');
  await main.button('Проверить сервер');
  await main.wait(main.has('Подтверждённый состав'),'lost response restored saved draft');
  if(fixture._locked){
    await main.goto(base+'/lineups?squad='+fixture._locked);
    await main.wait(`[...document.querySelectorAll('footer button')].some(b=>b.disabled&&b.textContent==='Состав закрыт')`,'expired deadline locks editor');
    assert(await main.js('Array.from(document.querySelectorAll("button")).some(b=>b.disabled&&b.textContent.includes("Автоподбор"))'));
  }
  if(fixture._emptyMatch){
    await main.goto(base+'/lineups?squad='+fixture._emptyMatch);
    await main.wait(`document.querySelector('[data-squad-quick-pick]')?.textContent.includes('Нет подходящих карточек')`,'zero eligible cards');
  }
  // The lost-response interception can interrupt hydration in the first tab.
  await extra.goto(url);
  const selector = `[...document.querySelectorAll('select')].find(e=>[...e.options].some(o=>o.value===${JSON.stringify(fixture.legacy)}))`;
  await extra.wait(`(${selector}) && Object.keys(${selector}).some(k=>k.startsWith('__reactProps'))`,'match picker hydrated');
  await extra.js(`(()=>{const select=${selector};select.value=${JSON.stringify(fixture.legacy)};select.dispatchEvent(new Event('change',{bubbles:true}));})()`);
  await extra.wait(`!!document.querySelector('section[aria-label="Состав на выбранный матч"]')`,'legacy match still opens');
 } finally {if(extra) await extra.close();await main.close();}
}
run().catch(error=>{console.error(error.message);process.exitCode=1;});
