/** A reveal host can be active without a native <dialog> or aria-modal=true. */
export const WINTER_STORY_BLOCKING_UI =
  'dialog[open], [aria-modal="true"], .winter-reveal-host, [data-winter-opening-reserved], [data-arrival-scene][open]';

export function winterStoryRoomFree(doc: Pick<Document, 'visibilityState' | 'querySelector'>): boolean {
  return doc.visibilityState === 'visible' && !doc.querySelector(WINTER_STORY_BLOCKING_UI);
}
