export type StoryPhase = 'off' | 'arrival' | 'promotion' | 'waiting' | 'kubych' | 'free';

export function winterStoryPhase(input: { active: boolean; arrival: boolean; promotion: boolean; blocked: boolean; seen: boolean }): StoryPhase {
  if (!input.active) return 'off';
  if (input.arrival) return 'arrival';
  if (input.promotion) return 'promotion';
  if (input.seen) return 'free';
  return input.blocked ? 'waiting' : 'kubych';
}
