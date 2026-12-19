/** Use the frozen Master sheets and their order. IDs are shared with the QA
 * player so early opens, retries and later QA mounts do not duplicate rules. */
const sheets = [
  ['fr-v2-trials-style', '/trials/player.css'],
  ['fr-v66-chapters', '/trials/chapter66.css'],
  ['fr-v67-editorial', '/trials/editorial67.css'],
  ['fr-v68-polish', '/trials/polish68.css'],
  ['fr-v69-night', '/trials/night69.css'],
  ['fr-v69-review', '/trials/review69.css'],
  ['fr-trial-music', '/trials/music-control.css'],
  ['fr-director-shell-style', '/trials/director-shell.css'],
] as const;
const loads = new Map<string, Promise<void>>();
export function masterSheet(id: string, href: string): Promise<void> {
  const prior = loads.get(id);
  if (prior) return prior;
  const existing = document.getElementById(id) as HTMLLinkElement | null;
  if (existing?.sheet) return Promise.resolve();
  const link = existing ?? Object.assign(document.createElement('link'), { id, rel: 'stylesheet', href });
  const result = new Promise<void>((resolve, reject) => {
    let timer: number;
    const finish = (ok: boolean) => {
      clearTimeout(timer);
      link.removeEventListener('load', onLoad);
      link.removeEventListener('error', onError);
      if (ok) resolve();
      else {
        loads.delete(id);
        link.remove();
        reject(Error('Не загрузилось оформление испытания.'));
      }
    };
    const onLoad = () => finish(true);
    const onError = () => finish(false);
    link.addEventListener('load', onLoad);
    link.addEventListener('error', onError);
    timer = window.setTimeout(onError, 10_000);
    if (!existing) document.head.append(link);
  });
  loads.set(id, result);
  return result;
}

export async function masterShell() {
  await Promise.all(sheets.map(([id, path]) => masterSheet(id, path)));
  await Promise.all([...document.fonts].filter(font =>
    ['FR Trial Display','FR67 Display','FR67 Body'].includes(font.family.replace(/^["']|["']$/g, '')),
  ).map(font => font.load()));
}

export const masterShellBox = {
  position: 'fixed', inset: 0, margin: 'auto', boxSizing: 'border-box', padding: 0,
  minWidth: 0, minHeight: 0, maxWidth: 'none', maxHeight: 'none', overflow: 'hidden',
  width: 'min(1560px,calc(100vw - clamp(12px,3vw,48px)))',
  height: 'min(1040px,calc(100dvh - clamp(12px,3vh,36px)))',
} as const;
