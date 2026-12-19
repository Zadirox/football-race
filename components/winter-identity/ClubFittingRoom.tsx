'use client';

import dynamic from 'next/dynamic';
import { useCallback, useEffect, useState } from 'react';
import { DressingNiche, useNicheStage } from './DressingNiche';
import { DiceSoundSample } from '@/components/winter-cosmetics/DiceSoundSample';
import type { Pose } from '@/components/winter-cosmetics/ModelStage';
import { fittingChoice, type CollectionItem } from './owned-collection-view';
import styles from './winter-equipment-collection.module.css';

const ModelStage = dynamic(() => import('@/components/winter-cosmetics/ModelStage'), { ssr: false });
const EffectStage = dynamic(() => import('@/components/winter-cosmetics/EffectStage'), { ssr: false });
const POSES = [['studio','Под углом'],['front','Спереди'],['top','Сверху']] as const;

export function ClubFittingRoom({ item, choices, token, aura, trail, muted, onSettled }: {
  item: CollectionItem; choices: readonly CollectionItem[]; token?: string | null;
  aura?: string | null; trail?: string | null; muted: boolean;
  onSettled: (id:string) => void;
}) {
  const [pose, setPose] = useState<Pose>('studio');
  const [stamp, setStamp] = useState(0);
  const [demo, setDemo] = useState(0);
  const [run, setRun] = useState(0);
  const [attempt, setAttempt] = useState(0);
  const [setMode, setSetMode] = useState(false);
  const [chosenToken, setToken] = useState<string>();
  const [chosenAura, setAura] = useState<string>();
  const [chosenTrail, setTrail] = useState<string>();
  const tokens = choices.filter(row => row.family === 'tokens');
  const auras = choices.filter(row => row.family === 'auras');
  const trails = choices.filter(row => row.family === 'trails');
  const tokenId = fittingChoice(tokens, chosenToken, token, true);
  const auraId = fittingChoice(auras, chosenAura, aura);
  const trailId = fittingChoice(trails, chosenTrail, trail);
  const piece = item.family === 'tokens' ? item : tokens.find(row => row.id === tokenId);
  const activeAura = item.family === 'auras' ? item : auras.find(row => row.id === auraId);
  const activeTrail = item.family === 'trails' ? item : trails.find(row => row.id === trailId);
  const lead = item.kind === 'effect' ? item : setMode && activeAura?.kind === 'effect' ? activeAura :
    setMode && activeTrail?.kind === 'effect' ? activeTrail : undefined;
  const tokenUrl = piece?.kind === 'model' ? piece.url : undefined;
  const scene = [item.id, lead?.id, tokenUrl, attempt].join(':');
  const {phase, ready, error} = useNicheStage(scene);
  const settle = useCallback(() => onSettled(item.id),[item.id,onSettled]);
  useEffect(() => { if (phase === 'ready') settle(); },[phase,settle]);
  const reset = () => {setRun(0);setAttempt(x=>x+1);};
  const stageTag = item.family === 'trails' ? 'ПОЛОСА ДВИЖЕНИЯ' : item.family === 'auras' ? 'СВЕТОВАЯ СТУДИЯ' :
    item.family === 'dice' ? 'СТОЛ БРОСКА' : 'ПОДИУМ ФИШЕК';
  return <>
    <div className={styles.viewport} data-fitting-render={phase}>
      <DressingNiche label={item.label} phase={phase} accent={item.ink} poster={item.poster} retry={reset}
        tag={stageTag} onFallback={settle} onContextLost={error}>
        {lead?.kind === 'effect' ? <EffectStage key={scene} family={lead.family} id={lead.effect}
          moving={false} onReady={ready} onError={error} niche
          fitting={{tokenUrl,aura:setMode&&activeAura?.kind==='effect'?activeAura.effect:undefined,
            trail:setMode&&activeTrail?.kind==='effect'?activeTrail.effect:undefined,run}} />
          : item.kind === 'model' && <ModelStage key={scene} request={attempt} url={item.url} ink={item.ink}
            niche club pose={pose} stamp={stamp} demoStamp={demo} onReady={ready} onError={error} />}
      </DressingNiche>
    </div>
    <div className={styles.controls}>
      {lead?.kind === 'effect'
        ? <button type="button" disabled={phase!=='ready'} onClick={() => setRun(n=>n+1)}>{run ? 'Повторить пробежку' : 'Пробежка по полю'}</button>
        : item.kind === 'model' && POSES.map(([value,name])=> <button key={value} type="button" aria-pressed={pose===value}
            disabled={phase!=='ready'} onClick={()=>{setPose(value);setStamp(n=>n+1);}}>{name}</button>)}
      {item.kind === 'model' && item.dice && <>
        <button type="button" disabled={phase!=='ready'} onClick={()=>setDemo(n=>n+1)}>Пробный бросок</button>
        <DiceSoundSample entry={item.dice} muted={muted} />
      </>}
      {item.family !== 'dice' && (tokens.length + auras.length + trails.length > 1) &&
        <button type="button" aria-pressed={setMode} onClick={()=>{setSetMode(v=>!v);setRun(0);}}>Посмотреть комплект</button>}
    </div>
    {setMode && <div className={styles.setControls}>
      <p>Примерка не меняет экипировку</p>
      {([['tokens','Фишка',tokenId,setToken,tokens],['auras','Аура',auraId,setAura,auras],['trails','Трейл',trailId,setTrail,trails]] as const).map(([family,label,id,change,options])=>
        <label key={family}>{label}
          <select aria-label={label} disabled={item.family===family || options.length===0} value={item.family===family?item.id:id} onChange={e=>{
            if (e.target.value === '' || options.some(row=>row.id === e.target.value)) { change(e.target.value); setRun(0); }
          }}>
            <option value="">{family==='tokens'?'Нейтральная фишка':'Без эффекта'}</option>
            {options.map(row=><option key={row.id} value={row.id}>{row.label}</option>)}
          </select>
        </label>)}
    </div>}
  </>;
}
