'use client';

import { useEffect, useState } from 'react';
import { mixerDefaults, readWinterMixer, saveWinterMixer, type MixerChannel, type WinterMixerLevels } from './winter-mixer-levels';

const labels: Record<MixerChannel, string> = {
  master: 'Общая громкость города', ambience: 'Окружение', sfx: 'Эффекты', voice: 'Голоса',
  eggs: 'Пасхалки', automaticDialogue: 'Автоматические диалоги', cinematics: 'Музыка сцен города', ui: 'Интерфейс',
};
const core = ['master', 'ambience', 'sfx', 'voice'] as const;
const scenes = ['eggs', 'automaticDialogue', 'cinematics', 'ui'] as const;
export function WinterMixerControls() {
  const [values, setValues] = useState<WinterMixerLevels>(mixerDefaults);
  useEffect(() => { setValues(readWinterMixer()); }, []);
  const render = (id: MixerChannel) => <label key={id}>{labels[id]}
    <input type="range" min="0" max="1" step=".01" value={values[id]}
      aria-valuetext={`${Math.round(values[id] * 100)}%`} onChange={(event) => {
        const gain = event.currentTarget.valueAsNumber;
        const next = { ...values, [id]: gain };
        setValues(next);
        saveWinterMixer(next);
      }} />
  </label>;
  return <div className="winter-music__mixer" role="group" aria-label="Звуки зимнего города">
    {core.map(render)}
    <details className="winter-music__advanced">
      <summary>Пасхалки и сцены</summary>
      <div className="winter-music__scene-levels">{scenes.map(render)}</div>
    </details>
  </div>;
}
