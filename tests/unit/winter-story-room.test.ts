import { expect, it, vi } from 'vitest';
import { winterStoryRoomFree, WINTER_STORY_BLOCKING_UI } from '@/lib/ui/winter-story-room';
it('не открывает следующий сюжет поверх постановки без модального dialog', () => {
  const selector = vi.fn(() => ({}) as Element);
  expect(winterStoryRoomFree({visibilityState:'visible', querySelector:selector})).toBe(false);
  expect(WINTER_STORY_BLOCKING_UI).toContain('.winter-reveal-host');
  expect(WINTER_STORY_BLOCKING_UI).toContain('[data-winter-opening-reserved]');
  expect(selector).toHaveBeenCalledWith(WINTER_STORY_BLOCKING_UI);
  expect(winterStoryRoomFree({visibilityState:'hidden', querySelector:()=>null})).toBe(false);
  expect(winterStoryRoomFree({visibilityState:'visible', querySelector:()=>null})).toBe(true);
});
