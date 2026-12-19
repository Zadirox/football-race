const limit = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
/** Sample the decoded PCM already owned by the active native voice. Read-only,
 * no playback graph/route/timer dependency; the caller provides context time. */
export function samplePortraitVoice(data, sampleRate, position) {
    if (!Number.isFinite(position) || position < 0 || position >= data.length / sampleRate)
        return null;
    const first = Math.max(0, Math.floor((position - .012) * sampleRate));
    const last = Math.min(data.length - 1, Math.floor((position + .008) * sampleRate));
    const stride = Math.max(1, Math.ceil((last - first) / 75));
    let power = 0, rough = 0, n = 0;
    for (let i = first; i < last; i += stride) {
        const value = data[i], delta = value - data[i + 1];
        power += value * value;
        rough += delta * delta;
        n++;
    }
    const rms = n ? Math.sqrt(power / n) : 0;
    const level = limit((rms - .015) * 6.8, 0, 1);
    const round = power > 1e-6 ? limit(1 - Math.sqrt(rough / power) * 4.5, 0, 1) : 0;
    return { level, round, position };
}
export function readPortraitEmotion(text) {
    const t = text.toLowerCase();
    if (/ха[-–\s]ха|ахаха|хехе|\[сме|\(сме|смешно|ору от|уморил/.test(t))
        return 'laugh';
    if (/[?!]{2}|реально\?|погоди|что за|как это|серьёзно\?|серьезно\?|ничего себе|в смысле|опять звонит/.test(t))
        return 'surprised';
    if (/бесит|да сколько|прекрати|да блин|какого чёрта|раздраж|да вы что|не могу уже|дисбаланс|куда пошёл|куда пошел/.test(t))
        return 'irritated';
    if (/ну конечно|гениальн|ну да|ага,|логично|умник|спасибо, кэп|сюрприз века|окай,? гарри|без рофлов|тогда вы неправы/.test(t))
        return 'ironic';
    return 'calm';
}
