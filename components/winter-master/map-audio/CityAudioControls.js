'use client';
import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { useState } from 'react';
const labels = { master: 'Общая громкость', music: 'Музыка', ambience: 'Город', sfx: 'Эффекты', voice: 'Реплики' };
export function CityAudioControls({ mixer }) {
    const [levels, setLevels] = useState(() => mixer.getLevels());
    const [enabled, setEnabled] = useState(false);
    return _jsxs("fieldset", { "aria-label": "\u041F\u0440\u043E\u0441\u0442\u0440\u0430\u043D\u0441\u0442\u0432\u0435\u043D\u043D\u044B\u0439 \u0437\u0432\u0443\u043A \u0433\u043E\u0440\u043E\u0434\u0430", children: [_jsx("legend", { children: "\u0417\u0432\u0443\u043A \u0433\u043E\u0440\u043E\u0434\u0430" }), _jsx("button", { type: "button", "aria-pressed": enabled, onClick: () => {
                    if (enabled) {
                        mixer.setEnabled(false);
                        setEnabled(false);
                    }
                    else {
                        mixer.setEnabled(true);
                        void mixer.unlock().then(setEnabled);
                    }
                }, children: enabled ? 'Выключить городской звук' : 'Включить городской звук' }), Object.keys(labels).map(bus => _jsxs("label", { children: [labels[bus], _jsx("input", { type: "range", min: 0, max: 1, step: .02, value: levels[bus], onChange: e => {
                            const gain = Number(e.currentTarget.value);
                            mixer.setLevel(bus, gain);
                            setLevels(v => ({ ...v, [bus]: gain }));
                        } })] }, bus))] });
}
