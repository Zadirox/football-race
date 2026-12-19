import { expect, it } from 'vitest';
import { advanceFootballState, createFootballState, viewFootballState } from '@/lib/repo/trials/football';

it.each(['fan', 'manholeUltra'] as const)('keeps upcoming %s answer fields private through phase changes', (id) => {
  const state = createFootballState(id, 'review-privacy-canonical-test');
  const originalFieldPresence = state.questions.map((question) => [
    Object.hasOwn(question, 'correct'), Object.hasOwn(question, 'source'),
  ]);
  expect(originalFieldPresence.every(([correct]) => correct)).toBe(true);
  const assertRedaction = (now: number, reviewed: number) => {
    const view = viewFootballState(id, state, 0, now);
    if (!('state' in view)) throw Error('Expected in-play view');
    const fieldPresence = view.state.questions.map((question) => [
      Object.hasOwn(question, 'correct'), Object.hasOwn(question, 'source'),
    ]);
    expect(fieldPresence).toEqual(originalFieldPresence.map((present, i) => i < reviewed ? present : [false, false]));
    // Redaction belongs to the serialization boundary. It must not change server rules or input validation.
    expect(state.questions.map((q) => [Object.hasOwn(q, 'correct'), Object.hasOwn(q, 'source')])).toEqual(originalFieldPresence);
  };
  assertRedaction(0, 0);
  advanceFootballState(id, state, state.deadline);
  assertRedaction(state.questionAt!, 0);
  advanceFootballState(id, state, state.deadline); // no answer; status does not disclose the key
  expect(state.phase).toBe('review');
  assertRedaction(state.deadline - 1, 0);
  advanceFootballState(id, state, state.deadline);
  expect(state.phase).toBe('brief');
  assertRedaction(state.deadline - 1, 0);
  advanceFootballState(id, state, 600_000);
  expect(state.phase).toBe('done');
  assertRedaction(600_000, state.questions.length);
});

it.each(['fan', 'manholeUltra'] as const)('archives issued timed-out %s rounds, not skipped ones', (id) => {
  const state = createFootballState(id, 'review-issued-timeout');
  advanceFootballState(id, state, state.deadline);
  // Model the database JSON round trip between live commands and terminal review.
  const restored = JSON.parse(JSON.stringify(state)) as typeof state;
  advanceFootballState(id, restored, 600_000);
  const view = viewFootballState(id, restored, 0, 600_000);
  expect(view).toMatchObject({
    phase: 'done',
    review: {
      football: { correct: 0, total: 5, answered: 0 },
      rows: [
        expect.objectContaining({ status: 'missed', prompt: expect.any(String), options: expect.any(Array), correct: expect.anything(), explanation: expect.any(String) }),
        ...Array.from({ length: 4 }, () => expect.not.objectContaining({ correct: expect.anything() })),
      ],
    },
  });
});
