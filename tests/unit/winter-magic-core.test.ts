import { describe, it, expect } from 'vitest';
import {
  createMagicCoreState, advanceMagicCoreState, viewMagicCoreState, magicCoreRingAngle,
  MAGIC_CORE_MAX_PLAY_MS, MAGIC_CORE_RULES_VERSION, MAGIC_CORE_ARM_WINDOW_MS,
  type MagicCoreState, type MagicCoreAction,
} from '@/lib/repo/trials/magic-core';

const playAt = 123456;
const active = (state: MagicCoreState) => {
  const view = viewMagicCoreState(state, playAt, playAt + state.slotStart);
  if (view.phase !== 'core') throw Error('Expected core slot');
  return view;
};
const correct = (state: MagicCoreState): MagicCoreAction => {
  const v = active(state);
  return v.kind === 'parry' ? { slot: v.slot, type: 'parry' } : { slot: v.slot, type: 'hit', ring: v.targetRing };
};
function resolve(state: MagicCoreState, offsetMs = 0, action = correct(state)) {
  const v = active(state);
  const at = v.hitAt - playAt + offsetMs;
  advanceMagicCoreState(state, at, action);
}
function tickSlot(state: MagicCoreState) {
  if (!state.result) advanceMagicCoreState(state, active(state).slotEndAt - playAt);
}
function nextSuccess(state: MagicCoreState, offset = 0) {
  resolve(state, offset);
  tickSlot(state);
}

describe('ART-11 Магическое ядро — серверные игровые инварианты', () => {
  it('initial countdown and no seeds/future slots in view', () => {
    const s = createMagicCoreState('count');
    expect(s.version).toBe(MAGIC_CORE_RULES_VERSION);
    expect(viewMagicCoreState(s, playAt, playAt-1)).toEqual({ phase: 'countdown', playAt });
    expect(advanceMagicCoreState(s, -1, correct(s))).toBe(false);
    const v = active(s);
    expect(v).not.toHaveProperty('seed');
    expect(v).not.toHaveProperty('beat');
    expect(v.rings).toHaveLength(1);
    expect(v).toMatchObject({ stage: 1, hits: 0, goal: 5, errors: 0, slot: 0, slotResolved: false });
  });

  it('1000 seeds: deterministic reachable perfect completion, controlled timings and all phases/rings', () => {
    for (let n = 0; n < 1000; n++) {
      const seed = 'art11-seed-'+n;
      const s = createMagicCoreState(seed);
      expect(createMagicCoreState(seed)).toEqual(s);
      const phases = new Set<number>();
      let parries = 0;
      let overdriveSlots = 0;
      for (let i=0; i<18; i++) {
        const v = active(s);
        phases.add(v.stage);
        if (v.kind === 'parry') parries++;
        if (v.overdrive) overdriveSlots++;
        expect(v.rings).toHaveLength(Math.min(3, v.stage));
        expect(v.rings.filter(r=>r.valid)).toHaveLength(1);
        const ring = v.rings[v.targetRing]!;
        expect(ring.valid).toBe(true);
        // Angular target and time window are geometrically identical; modulo wrap is harmless.
        const angle = magicCoreRingAngle(ring, v.hitAt-v.slotStartAt);
        const error = Math.abs(((angle-ring.targetAngle+540)%360)-180);
        expect(error).toBeLessThan(0.00001);
        expect(360 / Math.abs(ring.degreesPerSecond) * 1000).toBeGreaterThan(MAGIC_CORE_ARM_WINDOW_MS * 2);
        expect(v.hitAt-v.toleranceMs).toBeGreaterThanOrEqual(v.slotStartAt);
        expect(v.hitAt+v.toleranceMs).toBeLessThan(v.slotEndAt);
        if (v.stage > 1) {
          expect(v.rings[0]!.degreesPerSecond * v.rings[1]!.degreesPerSecond).toBeLessThan(0);
          expect(ring.fakeAngle).not.toBe(ring.targetAngle);
        }
        nextSuccess(s);
      }
      expect(s.result?.won).toBe(true);
      expect(s.result?.perfect).toBe(true);
      expect(s.result!.at + 3000).toBeGreaterThan(60_000);
      expect(s.result!.at + 3000).toBeLessThan(90_000);
      expect(s.totalPerfect).toBe(18);
      expect([...phases]).toEqual([1,2,3,4]);
      expect(parries).toBe(2);
      expect(overdriveSlots).toBeGreaterThan(1);
    }
  }, 30_000);

  it('inclusive hit boundaries, strict perfect boundaries and false on early/late inputs', () => {
    for (const sign of [-1,1]) {
      const onTolerance = createMagicCoreState('edge-t');
      resolve(onTolerance, sign * active(onTolerance).toleranceMs);
      expect(onTolerance.totalHits).toBe(1);
      expect(onTolerance.totalPerfect).toBe(0);
      const outside = createMagicCoreState('edge-x');
      resolve(outside, sign * (active(outside).toleranceMs+1));
      expect(outside.errors).toBe(1);
      expect(outside.totalHits).toBe(0);
      const perfect = createMagicCoreState('edge-p');
      resolve(perfect, sign * active(perfect).perfectMs);
      expect(perfect.totalPerfect).toBe(1);
      const ordinary = createMagicCoreState('edge-h');
      resolve(ordinary, sign * (active(ordinary).perfectMs+1));
      expect(ordinary.totalHits).toBe(1);
      expect(ordinary.totalPerfect).toBe(0);
    }
  });

  it('one action per slot, stale/duplicated/future slots ignored without penalizing next slot', () => {
    const s = createMagicCoreState('retry');
    const action = correct(s);
    const v = active(s);
    resolve(s, 0, { ...action, slot: 9 });
    expect(s.slotResolved).toBe(false);
    expect(s.errors).toBe(0);
    resolve(s);
    expect(s.totalHits).toBe(1);
    for(let i=0;i<100;i++) expect(advanceMagicCoreState(s,v.hitAt-playAt, action)).toBe(false);
    tickSlot(s);
    expect(s.slot).toBe(1);
    resolve(s,0,action);
    expect(s.totalHits).toBe(1);
    expect(s.errors).toBe(0);
    expect(s.slotResolved).toBe(false);
  });

  it('three errors allowed, fourth loses; repeated miss on same slot does not count twice', () => {
    const s = createMagicCoreState('fail');
    for(let i=0;i<3;i++) {
      resolve(s, -999);
      expect(s.errors).toBe(i+1);
      expect(s.result).toBeNull();
      resolve(s);
      expect(s.errors).toBe(i+1);
      tickSlot(s);
    }
    resolve(s,-999);
    expect(s.result).toMatchObject({ won:false,perfect:false });
    expect(s.errors).toBe(4);
    expect(advanceMagicCoreState(s, MAGIC_CORE_MAX_PLAY_MS, correct(createMagicCoreState('no-recovery')))).toBe(false);
  });

  it('tab close / huge elapsed derives exactly four failures without relying on RAF or client clock', () => {
    const s = createMagicCoreState('hidden');
    advanceMagicCoreState(s, MAGIC_CORE_MAX_PLAY_MS+3000);
    expect(s.errors).toBe(4);
    expect(s.result?.won).toBe(false);
    expect(s.result!.at).toBeLessThan(16_000);
    const copy = JSON.parse(JSON.stringify(s)) as MagicCoreState;
    expect(advanceMagicCoreState(copy,MAGIC_CORE_MAX_PLAY_MS+20_000)).toBe(false);
    expect(copy).toEqual(s);
  });

  it('fake ring in stage II costs one error; parry success, wrong kind, early and late parry', () => {
    const s = createMagicCoreState('parry');
    for(let i=0;i<5;i++) nextSuccess(s);
    expect(s.stage).toBe(2);
    const v = active(s);
    resolve(s,0,{ slot:v.slot,type:'hit',ring:1-v.targetRing });
    expect(s.lastEvent).toBe('fake');
    expect(s.errors).toBe(1);
    tickSlot(s);
    for(let i=0;i<5;i++) nextSuccess(s);
    expect(s.stage).toBe(3);
    nextSuccess(s);
    expect(active(s).kind).toBe('parry');
    const p = JSON.parse(JSON.stringify(s)) as MagicCoreState;
    resolve(p, 0,{slot:p.slot,type:'hit',ring:p.beat.targetRing});
    expect(p.lastEvent).toBe('wrong');
    const early = JSON.parse(JSON.stringify(s)) as MagicCoreState;
    resolve(early,-active(early).toleranceMs-1);
    expect(early.errors).toBe(2);
    const late = JSON.parse(JSON.stringify(s)) as MagicCoreState;
    resolve(late,active(late).toleranceMs+1);
    expect(late.errors).toBe(2);
    resolve(s,0);
    expect(['parry','overdrive']).toContain(s.lastEvent);
    expect(s.hits).toBe(2);
  });

  it('fake zone on the correct ring occurs before truth and is detected distinctly', () => {
    const s = createMagicCoreState('fake-geometry');
    for(let i=0;i<5;i++) nextSuccess(s, 100);
    const v = active(s);
    const ring = v.rings[v.targetRing]!;
    expect(ring.fakeAngle).not.toBeNull();
    let offset = -430;
    let closest = Infinity;
    for(let t=-500;t<=-430;t++) {
      const angle = magicCoreRingAngle(ring, v.hitAt-v.slotStartAt+t);
      const distance = Math.abs(((angle-ring.fakeAngle!+540)%360)-180);
      if(distance<closest) { closest=distance; offset=t; }
    }
    expect(closest).toBeLessThan(0.25);
    resolve(s,offset);
    expect(s.lastEvent).toBe('fake');
    expect(s.errors).toBe(1);
  });

  it('maximum permitted final resets still allow victory before the absolute time limit', () => {
    const s = createMagicCoreState('three-final-errors');
    for(let i=0;i<15;i++) nextSuccess(s);
    for(let mistake=0;mistake<3;mistake++) {
      nextSuccess(s);
      nextSuccess(s);
      resolve(s, -900);
      tickSlot(s);
    }
    expect(s.errors).toBe(3);
    for(let i=0;i<3;i++) nextSuccess(s);
    expect(s.result?.won).toBe(true);
    expect(s.result?.perfect).toBe(false);
    expect(s.result!.at).toBeLessThan(MAGIC_CORE_MAX_PLAY_MS);
  });

  it('overdrive activates after perfect streak, slows exactly two subsequent slots and ends; nonperfect resets streak', () => {
    const s = createMagicCoreState('drive');
    nextSuccess(s);
    nextSuccess(s);
    resolve(s);
    expect(s.lastEvent).toBe('overdrive');
    expect(active(s).overdrive).toBe(false);
    tickSlot(s);
    const driven = active(s);
    expect(driven.overdrive).toBe(true);
    expect(Math.abs(driven.rings[0]!.degreesPerSecond)).toBeLessThan(123);
    nextSuccess(s, 100);
    expect(active(s).overdrive).toBe(true);
    expect(s.perfectStreak).toBe(0);
    nextSuccess(s, 100);
    expect(active(s).overdrive).toBe(false);
    expect(s.stage).toBe(2);
  });

  it('final stage requires three uninterrupted hits; no cosmetic perfect reward on mistakes', () => {
    const s = createMagicCoreState('last');
    for(let i=0;i<15;i++) nextSuccess(s);
    expect(s.stage).toBe(4);
    nextSuccess(s);
    nextSuccess(s);
    expect(s.hits).toBe(2);
    resolve(s, -500);
    expect(s.hits).toBe(0);
    expect(s.errors).toBe(1);
    tickSlot(s);
    for(let i=0;i<2;i++) nextSuccess(s);
    expect(s.result).toBeNull();
    nextSuccess(s);
    expect(s.result).toMatchObject({won:true,perfect:false});
    expect(s.totalHits).toBe(20);
  });

  it('stable result across polling rates, no dependence on animation sampling', () => {
    const reference = createMagicCoreState('fps');
    for(let i=0;i<18;i++) nextSuccess(reference, 84);
    for(const hz of [30,60,120,144]) {
      const s = createMagicCoreState('fps');
      for(let i=0;i<18;i++) {
        const v = active(s);
        for(let t=v.slotStartAt-playAt;t<v.hitAt-playAt+84;t+=1000/hz) advanceMagicCoreState(s,t);
        resolve(s,84);
        tickSlot(s);
      }
      expect(s).toEqual(reference);
    }
  });
});
