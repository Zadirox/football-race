import type { ReactNode } from 'react';
import styles from './master-trial.module.css';
import type { TrialId } from './protocol';

type Copy = { caption: string; teaser: string; rule: string; tip: string; start: string; count: string };
export type MasterTrialEntryArt = {
  art: string; accent: string; dark: string; chapter: string; title: string; kind: string; goal: string;
  timing: string; tutorial: string; copy: Copy; icon: (name: string, size?: number) => string; sigil: string;
};
type MasterMeta = { chapter: string; title: string; type: string; color: string; dark: string; sigil: string };

export async function masterTrialEntryArt(id: TrialId): Promise<MasterTrialEntryArt> {
  const configURL = '/trials/config.js';
  const displayURL = '/trials/presentation.js';
  const copyURL = '/trials/copy68.js';
  const [{ META }, presentation, text] = await Promise.all([
    import(/* webpackIgnore: true */ configURL) as Promise<{ META: Record<TrialId, MasterMeta> }>,
    import(/* webpackIgnore: true */ displayURL) as Promise<{ asset: (id: TrialId) => string; icon: MasterTrialEntryArt['icon'] }>,
    import(/* webpackIgnore: true */ copyURL) as Promise<{
      copy68: Record<TrialId, Copy>; phaseCopy68: { tutorial: string }; timing68: (id: TrialId, mode: string) => string;
      goal68: (id: TrialId, mode: string) => string;
    }>,
  ]);
  const m = META[id];
  const art = presentation.asset(id);
  const image = new Image();
  image.src = art;
  await image.decode();
  return { art, accent: m.color, dark: m.dark, chapter: m.chapter, title: m.title, kind: m.type, icon: presentation.icon,
    sigil: m.sigil, tutorial: text.phaseCopy68.tutorial, copy: text.copy68[id], timing: text.timing68(id, 'standard'), goal: text.goal68(id, 'standard') };
}

export function MasterTrialIcon({ art, name, size }: { art: MasterTrialEntryArt; name: string; size: number }) {
  // Extract only the fixed shape of the frozen local presentation icon; use a
  // real SVG root so it participates in the same inline and grid layout.
  const shape = art.icon(name, size).replace(/^<svg[^>]*>|<\/svg>$/g, '');
  return <svg className={styles.masterIcon} aria-hidden="true" width={size} height={size} viewBox="0 0 24 24"
    fill="none" stroke="currentColor" strokeWidth="1.55" strokeLinecap="round" strokeLinejoin="round"
    dangerouslySetInnerHTML={{ __html: shape }} />;
}
export function MasterNightMark({ art, size }: { art: MasterTrialEntryArt; size: number }) {
  // Match the layered medal geometry used by the frozen player.js.
  return <svg className="fr69-medal-mark" width={size} height={size} viewBox="0 0 96 96" aria-hidden="true">
    <path className="fr69-ring" d="M25 5h46l20 20v46L71 91H25L5 71V25Z" />
    <circle className="fr69-ring-inner" cx="48" cy="48" r="32" />
    <path className="fr69-ring-pin" d="M48 5v8m0 70v8M5 48h8m70 0h8" />
    <g transform="translate(24 24) scale(2)" dangerouslySetInnerHTML={{ __html: art.icon(art.sigil, 24) }} />
  </svg>;
}
export function MasterTrialEntry({ cooldown, art, onStart, onPractice, disabled, close }:
  { cooldown: string | null; art: MasterTrialEntryArt; onStart: () => void; onPractice: () => void; disabled: boolean; close: ReactNode }) {
  return <>{close}<div className="ft2-body-scroll" data-t2-scroll>
    <section className="fr66-entry">
      <div className="fr66-poster" style={{ backgroundImage: `url("${art.art}")` }} aria-hidden="true">
        <span className="fr67-masthead">FOOTBALLRACE <small>ЗИМНЯЯ СТОЛИЦА</small></span>
        <span className="fr66-number">{art.chapter}</span>
        <div className="fr66-sigil"><MasterNightMark art={art} size={126} /></div>
        <span className="fr67-caption">{art.kind}</span>
      </div>
      <div className="ft2-sheet fr66-copy">
        <p className="ft2-eyebrow"><span className="fr67-mark">ИСПЫТАНИЕ {art.chapter}</span> <span>{art.copy.caption}</span></p>
        <h2 tabIndex={-1} id="fr-trial-title">{art.title}</h2>
        <p className="fr68-teaser">{art.copy.teaser}</p>
        <p className="ft2-instruction">{art.copy.rule}</p>
        <p className="fr66-goal"><MasterTrialIcon art={art} name="check" size={16} /> <strong>{art.goal}</strong></p>
        {art.timing && <small className="fr68-timing">{art.timing}</small>}
        <p className="fr68-tip"><MasterTrialIcon art={art} name="detect" size={16} /> <span>{art.copy.tip}</span></p>
        <div className="ft2-actions">
          <button type="button" className="ft2-primary" data-t2="confirm" disabled={disabled || !!cooldown} onClick={onStart}>
            {cooldown ? <span data-testid="entry-cooldown">Следующая попытка через <span role="timer">{cooldown}</span></span> : art.copy.start} <MasterTrialIcon art={art} name="arrow" size={18} />
          </button>
          <button type="button" className="ft2-secondary" data-t2="tutorial" disabled={disabled} onClick={onPractice}>{art.tutorial}</button>
        </div>
        <small>Тренировка не тратит попытку.</small>
      </div>
    </section>
  </div></>;
}
