// Изолированный диагностический вход браузерного теста. Не игровой маршрут.
import { MagicCoreAudio } from '../../../components/winter-eggs/trial-adapters/magic-core-audio';
import { CityAudioMixer } from '../../../components/winter-master/map-audio/CityAudioMixer';
import { acquirePackAudio } from '../../../lib/ui/pack-audio-ownership';
import { acquireRewardCinematicAudio } from '../../../lib/audio';
const w=window as any;
const mixer=new CityAudioMixer('/audio/city-v4/');
let audio=new MagicCoreAudio(()=>mixer.getTrialAudioHost());
w.mixer=mixer;w.audio=audio;w.acquirePackAudio=acquirePackAudio;w.acquireRewardCinematicAudio=acquireRewardCinematicAudio;
const button=document.createElement('button');button.textContent='Start';document.body.append(button);
button.onclick=async()=>{
  w.started=await audio.start();const p=mixer.getTrialAudioHost().getAudioPorts()!;
  if (w.analyzers) return;
  const groups={music:p.music,sfx:p.sfx,voice:p.voice};
  // Нулевой тестовый поток удерживает анализаторы в активном графе: иначе WebAudio
  // может вернуть последний FFT-буфер уже отсоединённого источника.
  const zero=p.context.createConstantSource();zero.offset.value=0;Object.values(groups).forEach(v=>zero.connect(v));zero.start();w.zero=zero;
  w.analyzers=Object.fromEntries(Object.entries(groups).map(([k,v])=>{const a=p.context.createAnalyser();a.fftSize=2048;v.connect(a);return [k,a];}));
};
w.newTrial=()=>{audio.dispose();audio=new MagicCoreAudio(()=>mixer.getTrialAudioHost());w.audio=audio;w.started=false;};
w.sample=()=>Object.fromEntries(Object.entries(w.analyzers||{}).map(([k,an])=>{const a=an as AnalyserNode;const b=new Float32Array(a.fftSize);a.getFloatTimeDomainData(b);return [k,Math.max(...b.map(x=>Math.abs(x)))];}));
