import {readFileSync,writeFileSync,mkdirSync} from 'node:fs';
import assert from 'node:assert/strict';
const [fixturePath, output] = process.argv.slice(2);
if (!fixturePath || !output) throw Error('Укажите локальный файл фикстуры и каталог скриншотов.');
const fixture=JSON.parse(readFileSync(fixturePath,'utf8'));
const base='http://127.0.0.1:39622';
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
    const safeText=await js('document.body?.innerText.slice(0,250)'); throw Error(label+' '+safeText);
  }
  const button=(text,within='document')=>js(`Array.from(${within}.querySelectorAll('button')).find(b=>!b.disabled&&b.textContent.includes(${JSON.stringify(text)}))?.click()`);
  const slot=label=>js(`Array.from(document.querySelectorAll('button[aria-label]')).find(b=>!b.disabled&&b.getAttribute('aria-label').startsWith(${JSON.stringify(label)}))?.click()`);
  const has=text=>`document.body?.innerText.includes(${JSON.stringify(text)})`;
  await send('Page.enable');
  return {send,js,wait,has,button,slot,listen:(event,handler)=>listeners.set(event,[...(listeners.get(event)??[]),handler]),
    goto:targetUrl=>send('Page.navigate',{url:targetUrl}),close:()=>{socket.close();return fetch(cdp+'/json/close/'+target.id);}};
}

async function pick(tab,label,player){
  await tab.slot(label);
  await tab.wait('Boolean(document.querySelector("dialog[open]"))','picker '+label);
  await tab.button(player,'document.querySelector("dialog[open]")');
  await tab.wait('!document.querySelector("dialog[open]")','select '+player);
}
async function run(){
 const main=await openTab(); let extra;
 try{
  await main.send('Network.clearBrowserCookies');
  await main.goto(base+'/login');
  await main.wait('document.querySelector("input[name=login]")?.offsetWidth>0', 'native login form');
  await main.js(`(()=>{const e=document.querySelector('input[name=login]');e.value=${JSON.stringify(fixture.localEmail)};
    const p=document.querySelector('input[name=password]');p.value=${JSON.stringify(fixture.localPassword)};})()`);
  await main.js('document.querySelector("input[name=password]").form.requestSubmit()');
  await main.wait('!location.pathname.startsWith("/login")','real GoTrue login',30000);
  await main.goto(url);
  await main.wait('Boolean(Array.from(document.querySelectorAll("section")).find(e=>e.getAttribute("aria-label")==="Состав на матч 5+2"))','native signed-in squad');
  await main.wait('Array.from(document.querySelectorAll("button")).some(b=>!b.disabled&&b.getAttribute("aria-label")?.startsWith("Вратарь,"))','hydrated slots');
  await pick(main,'Вратарь,','Давид Райя');
  await main.goto(url);
  await main.wait(main.has('Состав ещё не подтверждён'),'reload discards unsaved draft');
  await main.wait('Array.from(document.querySelectorAll("button")).some(b=>!b.disabled&&b.getAttribute("aria-label")?.startsWith("Вратарь,"))','hydrated reload');
  await main.slot('Вратарь,');
  await main.wait('Boolean(document.querySelector("dialog[open]"))','keyboard modal');
  await main.send('Input.dispatchKeyEvent',{type:'keyDown',key:'Escape',code:'Escape',windowsVirtualKeyCode:27});
  await main.send('Input.dispatchKeyEvent',{type:'keyUp',key:'Escape',code:'Escape',windowsVirtualKeyCode:27});
  await main.wait('!document.querySelector("dialog[open]")','Escape closes picker');
  for(const [slot,player] of [['Вратарь,','Давид Райя'],['Защитник,','Вильям Салиба'],['Полузащитник,','Деклан Райс'],
    ['Нападающий,','Виктор Дьёкереш'],['Универсал,','Бруну Фернандеш']]) await pick(main,slot,player);
  await main.button('Запас');
  await pick(main,'Первый запасной','Юрриен Тимбер');
  await pick(main,'Второй запасной','Диогу Далот');
  await main.js('for(const select of document.querySelectorAll("select")){if(Array.from(select.options).some(option=>option.value==="DEF")){select.value="DEF";select.dispatchEvent(new Event("change",{bubbles:true}));}}');
  await main.button('Расстановка');
  await main.button('Подтвердить 5/5');
  await main.wait(main.has('Подтверждённый состав'),'five starters and two substitutes saved');
  await main.goto(url);
  await main.wait(main.has('Подтверждённый состав'),'confirmed squad survives reload');
  for(const width of [1920,1440,1280,390,320]){
   await main.send('Emulation.setDeviceMetricsOverride',{width,height:width>=1280?900:844,deviceScaleFactor:1,mobile:width<500});
   await main.send('Emulation.setEmulatedMedia',{features:[{name:'prefers-reduced-motion',value:'reduce'}]});
   await main.wait('document.images.length>0&&[...document.images].filter(x=>x.src.includes("/cards/")).every(x=>x.complete&&x.naturalWidth>0)','original portraits '+width);
   const layout=await main.js('({w:innerWidth, scroll:document.documentElement.scrollWidth, viewport:document.documentElement.clientWidth, panel:Array.from(document.querySelectorAll("section")).find(e=>e.getAttribute("aria-label")==="Состав на матч 5+2")?.getBoundingClientRect().right})');
   assert(layout.scroll<=layout.viewport+1&&layout.panel<=layout.viewport+1,JSON.stringify(layout));
   const artworkFits=await main.js('Array.from(document.querySelectorAll("button article")).filter(a=>a.querySelector("img")).every(a=>{const r=a.getBoundingClientRect(),p=a.parentElement.getBoundingClientRect();return r.width<=p.width+1&&r.height<=p.height+1})');
   assert(artworkFits,'cropped card '+width);
   const shot=await main.send('Page.captureScreenshot',{format:'png'});
   writeFileSync(output+'/squad-'+width+'.png',Buffer.from(shot.data,'base64'));
   console.log('PASS no horizontal overflow '+width);
  }
  extra=await openTab(); await extra.goto(url);
  await extra.wait(extra.has('Подтверждённый состав'),'second tab same saved revision');
  await main.button('Снять состав');
  await main.button('Подтвердить снятие');
  await main.wait(main.has('Состав снят'),'withdrawal committed once');
  await extra.slot('Вратарь,');
  await extra.wait('Boolean(document.querySelector("dialog[open]"))','stale tab editable');
  await extra.button('Освободить позицию','document.querySelector("dialog[open]")');
  await extra.button('Подтвердить 4/5');
  await extra.wait(extra.has('Загрузить серверную версию'),'stale revision conflict preserves draft');
  await extra.button('Загрузить серверную версию');
  await extra.wait(extra.has('Состав снят'),'explicit conflict recovery');
  await pick(main,'Вратарь,','Давид Райя');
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
  await main.wait(main.has('Подтверждённый состав'),'lost response restores committed snapshot');
  await main.goto(base+'/matches?match='+fixture.scope.matchId);
  await main.wait("Array.from(document.links).some(a=>a.textContent.includes('Открыть состав')&&a.href.includes('squad='))",'Match Center uses pinned squad route');
  await main.send('Emulation.setDeviceMetricsOverride',{width:1440,height:900,deviceScaleFactor:1,mobile:false});
  const matchCenter=await main.send('Page.captureScreenshot',{format:'png'});
  writeFileSync(output+'/match-center.png',Buffer.from(matchCenter.data,'base64'));
 }finally{extra?.close();main.close();}
}
run().catch(error=>{console.error(error.message);process.exitCode=1;});
