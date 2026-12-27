import { describe, expect, it } from 'vitest';
import { WINTER_TRIAL_COOLDOWN_MS } from '@/lib/game/winter-trials';
import { lossCycleAfter, projectMagicCoreChances } from '@/lib/repo/trials/magic-core-chances';

describe('ART-11.1: server-clock chance projection', () => {
  it('initial 3; only confirmed loss subtracts; active snapshot does not', () => {
    const t=1000;
    expect(projectMagicCoreChances(null,t)).toMatchObject({max:3,remaining:3,availableAt:null,active:false});
    expect(projectMagicCoreChances(null,t,false,'test-active')).toMatchObject({remaining:3,active:true});
    const first=lossCycleAfter(null,t);
    expect(first).toEqual({losses:1,cooldownUntil:null});
    expect(projectMagicCoreChances(first,t)).toMatchObject({remaining:2,availableAt:null});
    const second=lossCycleAfter(first,t+2000);
    expect(second).toEqual({losses:2,cooldownUntil:null});
    expect(projectMagicCoreChances(second,t+2000)).toMatchObject({remaining:1,availableAt:null});
    const third=lossCycleAfter(second,t+4000);
    expect(third).toEqual({losses:3,cooldownUntil:t+4000+WINTER_TRIAL_COOLDOWN_MS});
    expect(projectMagicCoreChances(third,t+4000)).toMatchObject({remaining:0,availableAt:third.cooldownUntil});
  });

  it('exact 4h DB-clock boundary, one second and one millisecond before, new cycle', () => {
    const lostAt=1700000000000;
    const third=lossCycleAfter({losses:2,cooldownUntil:null},lostAt);
    const end=lostAt+4*60*60*1000;
    expect(third.cooldownUntil).toBe(end);
    for(const now of [end-1000,end-1]) {
      expect(projectMagicCoreChances(third,now)).toMatchObject({serverTime:now,remaining:0,availableAt:end,active:false});
      expect(()=>lossCycleAfter(third,now)).toThrow('Перезарядка');
    }
    expect(projectMagicCoreChances(third,end)).toMatchObject({remaining:3,availableAt:null,serverTime:end});
    expect(projectMagicCoreChances(third,end+1)).toMatchObject({remaining:3,availableAt:null});
    expect(lossCycleAfter(third,end)).toEqual({losses:1,cooldownUntil:null});
  });

  it('completed always overrides current cycle and hides active retry/cooldown', () => {
    expect(projectMagicCoreChances({losses:3,cooldownUntil:99999},1000,true,'test-active'))
      .toEqual({max:3,remaining:0,availableAt:null,serverTime:1000,completed:true,active:false,activeAttemptId:null});
  });
});
