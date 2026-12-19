'use client'
import {useState} from 'react'
import {type CityAudioBus, type CityAudioMixer} from './CityAudioMixer'
const labels:Record<CityAudioBus,string>={master:'Общая громкость',music:'Музыка',ambience:'Город',sfx:'Эффекты',voice:'Реплики'}
export function CityAudioControls({mixer}:{mixer:CityAudioMixer}){
 const [levels,setLevels]=useState(()=>mixer.getLevels())
 const [enabled,setEnabled]=useState(false)
 return <fieldset aria-label="Пространственный звук города">
  <legend>Звук города</legend>
  <button type="button" aria-pressed={enabled} onClick={()=>{
   if(enabled){mixer.setEnabled(false);setEnabled(false)}
   else {mixer.setEnabled(true);void mixer.unlock().then(setEnabled)}
  }}>{enabled?'Выключить городской звук':'Включить городской звук'}</button>
  {(Object.keys(labels) as CityAudioBus[]).map(bus=><label key={bus}>{labels[bus]}<input type="range" min={0} max={1} step={.02} value={levels[bus]} onChange={e=>{
   const gain=Number(e.currentTarget.value)
   mixer.setLevel(bus,gain);setLevels(v=>({...v,[bus]:gain}))
  }}/></label>)}
 </fieldset>
}
