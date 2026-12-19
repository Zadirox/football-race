import {beforeEach, describe, expect, it, vi} from 'vitest';
import {recordMyNewYearVisitAction} from '@/lib/actions/new-year-2027';

const deps=vi.hoisted(()=>({getViewer:vi.fn(),hasDatabase:vi.fn(),record:vi.fn(),invalidate:vi.fn(),begin:vi.fn()}));
vi.mock('next/cache',()=>({revalidatePath:deps.invalidate}));
vi.mock('@/lib/auth/session',()=>({getViewer:deps.getViewer}));
vi.mock('@/lib/env',()=>({hasDatabase:deps.hasDatabase}));
vi.mock('@/lib/db',()=>({db:()=>({begin:deps.begin})}));
vi.mock('@/lib/repo/new-year-2027',()=>({recordNewYearVisit:deps.record}));

describe('mount-time New Year visits',()=>{
  beforeEach(()=>{
    vi.resetAllMocks();
    deps.getViewer.mockResolvedValue({profileId:'synthetic-player',role:'player'});
    deps.hasDatabase.mockReturnValue(true);
    deps.begin.mockImplementation(fn=>fn({}));
  });
  it.each([false,true])('does not refresh the game shell for a visit with no visible delta (recorded=%s)',async recorded=>{
    deps.record.mockResolvedValue({recorded,mskDate:'2026-12-18',curfewAwarded:false,holidayVisitCounted:false});
    expect(await recordMyNewYearVisitAction()).toMatchObject({ok:true});
    expect(deps.record).toHaveBeenCalledTimes(1);
    expect(deps.invalidate).not.toHaveBeenCalled();
  });
  it.each([{curfewAwarded:true,holidayVisitCounted:false},{curfewAwarded:false,holidayVisitCounted:true}])
    ('refreshes when the authorized visit changes the visible reward or progress (%j)',async delta=>{
      deps.record.mockResolvedValue({recorded:true,mskDate:'2027-01-01',...delta});
      expect(await recordMyNewYearVisitAction()).toMatchObject({ok:true,data:{curfewAwarded:delta.curfewAwarded}});
      expect(deps.invalidate).toHaveBeenCalledWith('/','layout');
    });
});
