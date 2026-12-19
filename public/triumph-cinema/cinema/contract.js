export const TIERS=Object.freeze({
 professional:{name:'Профессионал',roman:'I',caption:'Раздевалка перед выходом',color:0x79dcb2},
 master:{name:'Мастер',roman:'II',caption:'Стадион зажигает свет',color:0x7dbaff},
 elite:{name:'Элита',roman:'III',caption:'Свет в глубине камня',color:0xc491f4},
 legend:{name:'Легенда',roman:'IV',caption:'Выход к трибунам',color:0xf2bc68},
 santa:{name:'Подарок Санты',roman:null,caption:'Вечер в Зимней столице',color:0xffb875}
});
export const CHOICES=Object.freeze(['Пак повышения','Тактический набор','Скаутский драфт','Таинственный чемодан','Набор индивидуальности','Набор гонщика']);
const ranks=['professional','master','elite','legend'];
export function normalizeRequest(input={}){
 const by=(v)=>typeof v==='string' && Object.hasOwn(TIERS,v)?v:
             ['I','II','III','IV'].includes(v)?ranks[['I','II','III','IV'].indexOf(v)]:null;
 const kind=input.kind??'triumph';
 if(!['triumph','santa'].includes(kind))throw new RangeError('Неизвестный вид сундука');
 const base=by(input.baseTier??(kind==='santa'?'santa':'professional'));
 const final=by(input.finalTier??base);
 if(!base||!final||((base==='santa')!==(final==='santa'))||(kind==='santa'&&final!=='santa')||
    (base!=='santa'&&ranks.indexOf(base)>ranks.indexOf(final)))throw new RangeError('Недопустимый переход между сундуками');
 const mode=input.mode??'normal';
 if(!['normal','replay'].includes(mode))throw new RangeError('Неизвестный режим показа');
 return Object.freeze({baseTier:base,finalTier:final,kind:base==='santa'?'santa':'triumph',mode,upgrade:base!==final,motion:input.motion==='reduce'?'reduce':'full'});
}
/** Content-free exactly-once state; caller deals with presentation and assets. */
export function createGate(request, onEvent=()=>{}){
 let phase='loading',dead=false,once=false,ready=false;
 const emit=(type,info={})=>{try{onEvent(Object.freeze({type,...info,mode:request.mode,kind:request.kind,baseTier:request.baseTier,finalTier:request.finalTier}));}catch(e){globalThis.reportError?.(e);}};
 return Object.freeze({
  phase:()=>phase,
  dead:()=>dead,
  settled:()=>once,
  ready(info={}){if(dead||once||ready)return false;ready=true;phase='ready';emit('scene-ready',info);return true;},
  play(p){if(dead||once||phase!=='ready')return false;phase=p;return true;},
  upgraded(){if(dead||once||phase!=='upgrade')return false;phase='opening';emit('upgraded');return true;},
  complete(reason){if(dead||once)return false;once=true;phase=request.mode==='replay'?'history':'choice';
   emit(reason==='skip'?'skipped':'finished',{reason});
   if(dead)return true;
   if(request.mode==='replay')emit('history-return',{reason});
   else emit('choice-ready',{reason,previewOnly:true});
   return true;},
  close(){if(dead)return false;dead=true;phase='closed';emit('close-request',{returnTo:request.mode==='replay'?'history':'caller'});return true;},
  error(code,detail){if(!dead&&!once)emit('error',{code,recoverable:true,detail});},
  dispose(){dead=true;phase='closed';}
 });
}
