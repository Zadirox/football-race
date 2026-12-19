import { describe, expect, it } from 'vitest';
import { scheduledShared } from '../../components/winter-master/map-residents/catalog.js';
import { fromBody, fromFragments, toPath } from '../../components/winter-friends/hitboxes';
import { crossingResidentMeeting, readResidentMeetingSchedule } from '../../components/winter-friends/meeting-schedule';

const start = 10_000_000;
const sceneId = scheduledShared[0]!.id;
const entry = { id: 'win:2:1', sceneId, startsAtMs: start + 5000 };
const normal = { serverNowMs: start, validUntilMs: start + 60000, slots: [entry] };
describe('authoritative presentation projection', () => {
  it('accepts known original shared scenes only, with bounded ordered non-duplicate slots', () => {
    const second = { id: 'win:2:2', sceneId, startsAtMs: start + 10000 };
    expect(readResidentMeetingSchedule({ ...normal, slots: [second, entry] })?.slots).toEqual([entry, second]);
    for (const invalid of [
      null, { ...normal, slots: [entry, entry] }, { ...normal, slots: [{ ...entry, sceneId: 'malder' }] },
      { ...normal, slots: [{ ...entry, id: '<script>bad</script>' }] },
      { ...normal, slots: [{ ...entry, startsAtMs: start - 1 }] },
      { ...normal, validUntilMs: Infinity }, { ...normal, serverNowMs: 0 },
    ]) expect(readResidentMeetingSchedule(invalid)).toBeNull();
  });
  it('does not queue missed meetings, replay consumed slots, or treat a backwards tick as an event', () => {
    const data = readResidentMeetingSchedule(normal)!;
    expect(crossingResidentMeeting(data, start + 4850, start + 5080, new Set())).toEqual(entry);
    expect(crossingResidentMeeting(data, start + 4850, start + 6800, new Set())).toBeNull();
    expect(crossingResidentMeeting(data, start + 4850, start + 5080, new Set([entry.id]))).toBeNull();
    expect(crossingResidentMeeting(data, start + 5150, start + 5080, new Set())).toBeNull();
    expect(crossingResidentMeeting(data, start + 4850, normal.validUntilMs, new Set())).toBeNull();
  });
});

describe('adapted Master silhouette', () => {
  it('never punches through a cell or secret hotspot and cannot include detached props', () => {
    const clip = [0, 0, 600, 400] as const;
    const occupier = [270, 183, 316, 224] as const;
    const silhouette = { head: [.492, .44, .505, .46], torso: [.489, .47, .506, .51], legs: [.490, .512, .503, .55], torsoAnchor: [.498,.485] } as const;
    const fragments = fromBody(silhouette, clip, clip, [occupier], true);
    expect(fragments.length).toBeGreaterThan(0);
    expect(fragments.every(({ box }) => box[2] <= occupier[0] || box[0] >= occupier[2] || box[3] <= occupier[1] || box[1] >= occupier[3])).toBe(true);
    expect(fromFragments(fragments)?.every(Number.isFinite)).toBe(true);
    expect(toPath(fragments)).toContain('M');
  });
});
