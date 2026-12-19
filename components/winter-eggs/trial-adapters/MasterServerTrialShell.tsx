'use client';

import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { masterShell, masterShellBox } from './master-shell';
import styles from './master-trial.module.css';

const theme = {
  grinch: { accent: '#c4f792', scene: '#0b281c' },
  snowman: { accent: '#8be7ff', scene: '#102e55' },
} as const;

/** The authored browser shell around existing server boards. No attempt is
 * started until the frozen styles load, avoiding a hidden running timer. */
export function MasterServerTrialShell({ id, title, onClose, children }: {
  id: keyof typeof theme; title: string; onClose: () => void; children: ReactNode;
}) {
  const panel = useRef<HTMLDialogElement>(null);
  const closeButton = useRef<HTMLButtonElement>(null);
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState(false);
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    const node = panel.current;
    const origin = document.activeElement;
    if (node && !node.open) node.showModal();
    closeButton.current?.focus({ preventScroll: true });
    return () => {
      if (node?.open) node.close();
      if (origin instanceof HTMLElement && origin.isConnected) origin.focus({ preventScroll: true });
    };
  }, []);
  useEffect(() => {
    let current = true;
    void masterShell().then(() => { if (current) setReady(true); }, () => { if (current) setFailed(true); });
    return () => { current = false; };
  }, [retry]);
  const style = { ...masterShellBox, '--accent': theme[id].accent, '--scene': theme[id].scene } as CSSProperties;
  return createPortal(<dialog ref={panel} className={`fr-trial-dialog fr-editorial67 fr-editorial68 fr-night69 fr-director-shell ${!ready ? styles.loadingFallback : ''}`}
    data-trial-id={id} data-phase={ready ? 'playing' : 'loading'} data-shell="stable" data-testid="trial-overlay"
    aria-labelledby="fr-trial-title" style={style} onCancel={event => { event.preventDefault(); onClose(); }}>
    <header className="ft2-bar">
      <div className="ft2-bar-title"><h2 id="fr-trial-title">{title}</h2></div>
      <div aria-hidden="true" />
      <button ref={closeButton} type="button" className="ft2-close" aria-label="Закрыть" onClick={onClose}>✕</button>
    </header>
    {ready ? <>
      <div className="ft2-hud" aria-hidden="true" />
      <div className="ft2-stage-reserve"><div className="ft2-body-scroll" data-t2-scroll>
        <div className="ft2-host">{children}</div>
      </div></div>
      <footer className="ft2-playfoot"><span>На карте таймер не остановится.</span>
        <button type="button" className="ft2-secondary" onClick={onClose}>Вернуться на карту</button>
      </footer>
    </> : <div className="ft2-sheet fr69-loading-sheet">
      {failed ? <><p role="alert">Не удалось загрузить оформление испытания.</p>
        <button type="button" className="ft2-secondary" onClick={() => { setFailed(false); setRetry(v => v + 1); }}>Загрузить ещё раз</button></>
        : <p role="status">Готовим площадку. Таймер ещё не идёт.</p>}
    </div>}
  </dialog>, document.body);
}
