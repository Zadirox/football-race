import { describe, expect, it } from 'vitest';
import { MasterModuleInput, interpolatedServerTime, localTrialTime, outcomeOfModuleInput, type ModuleScope } from '../../components/winter-eggs/trial-adapters/master-module-input';

const pair = (row: number, id: string, round = 2) => ({ type: 'pair' as const, row, id, round });
const confirm = { type: 'submit' as const, round: 2 };
const context = (pairs = ['', '', '']): ModuleScope => ({
  attempt: 'a', phase: 'question', deadline: 1500,
  state: { index: 2, pairs, order: [], questions: [{}, {}, {
    kind: 'match', choices: [{ id: 'a' }, { id: 'b' }, { id: 'c' }],
  }] },
});
function take(queue: MasterModuleInput, scope: ModuleScope, at = 600) {
  const next = queue.take(scope, at);
  expect(next && 'intent' in next).toBe(true);
  if (!next || !('intent' in next)) throw Error('intent required');
  return next.intent;
}

describe('master module input admission and exact server-relative rendering', () => {
  it('accepts a three-pair burst and a single submit while a background read owns transport', () => {
    const queue = new MasterModuleInput('manholeUltra'), state = context();
    expect(queue.propose(state, confirm, 100)).toEqual({ reason: 'invalid-selection' });
    for (const [i, id] of ['a','b','c'].entries()) expect(queue.propose(state, pair(i,id), 150 + 80*i)).toHaveProperty('intent');
    expect(queue.project(state).pairs).toEqual(['a','b','c']); // Not an authoritative write.
    expect(queue.propose(state, confirm, 400)).toHaveProperty('intent');
    expect(queue.propose(state, confirm, 401)).toEqual({ reason: 'confirming' });
    expect(queue.propose(state, pair(1, 'a'), 402)).toEqual({ reason: 'confirming' });
    let server = state;
    for (const [i, id] of ['a','b','c'].entries()) {
      const current = take(queue, server);
      expect(current.action).toEqual(pair(i,id));
      expect(queue.take(server, 610)).toBeNull(); // Only one write.
      expect(queue.project(server).pairs).toEqual(['a','b','c']);
      queue.settle(current.id);
      server = context([...server.state!.pairs!.slice(0,i),id,...server.state!.pairs!.slice(i+1)]);
      expect(queue.project(server).pairs).toEqual(['a','b','c']);
    }
    const last = take(queue, server);
    expect(last.action).toEqual(confirm);
    queue.settle(last.id);
    expect(queue.take(server, 700)).toBeNull();
  });

  it('reflects changing a pair immediately; an already-observed pair is not toggled by a late read', () => {
    const queue = new MasterModuleInput('manholeUltra'), state = context();
    queue.propose(state, pair(0,'a'), 100);
    queue.propose(state, pair(1,'b'), 200);
    queue.propose(state, pair(0,'c'), 300);
    expect(queue.project(state).pairs).toEqual(['c','b','']);
    expect(queue.take(context(['a','','']), 600)).toMatchObject({reason:'already-applied'});
    const next = take(queue, context(['a','','']));
    queue.settle(next.id);
    expect(queue.project(context(['a','b',''])).pairs).toEqual(['c','b','']);
  });

  it('never sends a recorded confirm for a different composition written by another tab', () => {
    const queue = new MasterModuleInput('manholeUltra');
    expect(queue.propose(context(['a','b','c']), confirm, 300)).toHaveProperty('intent');
    expect(queue.take(context(['b','a','c']), 600)).toMatchObject({reason:'changed-selection'});
  });

  it('coalesces repeated unsent alternation only if the final whole arrangement is identical', () => {
    const queue = new MasterModuleInput('manholeUltra'), state = context();
    queue.propose(state,pair(0,'a'),100);
    expect(queue.propose(state,pair(0,'b'),200)).toMatchObject({superseded:{action:pair(0,'a')}});
    expect(queue.actions()).toEqual([pair(0,'b')]);
    expect(queue.project(state).pairs).toEqual(['b','','']);
    expect(queue.propose(state,pair(0,'b'),300)).toMatchObject({netEmpty:true});
    expect(queue.actions()).toEqual([]);
  });

  it('moves a club to another row and supports an explicit second click on an assigned pair', () => {
    const queue = new MasterModuleInput('manholeUltra'), state = context(['a','b','c']);
    queue.propose(state, pair(1,'a'),100);
    expect(queue.project(state).pairs).toEqual(['','a','c']);
    queue.propose(state, pair(1,'a'),200);
    expect(queue.project(state).pairs).toEqual(['','','c']);
    const first = take(queue,state);
    queue.settle(first.id);
    expect(take(queue,context(['','a','c'])).action).toEqual(pair(1,'a'));
  });

  it('expires locally and clears old queued input instead of replaying on another attempt or round', () => {
    const queue = new MasterModuleInput('manholeUltra'), state = context();
    expect(queue.propose(state, pair(0,'a'), 1500)).toEqual({reason:'deadline'});
    queue.propose(state, pair(0,'a'), 1499);
    expect(queue.take(state, 1500)).toMatchObject({reason:'deadline'});
    queue.propose(state, pair(0,'c'), 100);
    expect(queue.take({...state, attempt:'b'},600)).toMatchObject({reason:'changed-attempt'});
    queue.propose(state, pair(0,'a'), 100);
    expect(queue.take({...state, state:{...state.state,index:3}},600)).toMatchObject({reason:'changed-phase'});
  });

  it('keeps unsent and active intents distinct when the user hides the tab', () => {
    const queue = new MasterModuleInput('manholeUltra'), state = context();
    queue.propose(state,pair(0,'a'),100);
    queue.propose(state,pair(1,'b'),200);
    const sent = take(queue,state);
    expect(queue.discardWaiting().map(({action})=>action)).toEqual([pair(1,'b')]);
    expect(queue.actions()).toEqual([pair(0,'a')]);
    queue.settle(sent.id);
    expect(queue.actions()).toEqual([]);
  });

  it('keeps a unique claw drop queued across a read, not another drop during pending settle', () => {
    const queue = new MasterModuleInput('gift');
    const play={attempt:'a',phase:'play',deadline:120000};
    const drop={type:'claw-drop' as const,x:0.1,z:-0.2};
    expect(queue.propose(play,drop,200)).toHaveProperty('intent');
    expect(queue.propose(play,drop,201)).toEqual({reason:'confirming'});
    const sent=take(queue,play);
    queue.settle(sent.id);
    expect(queue.propose({...play,phase:'pending'},drop,250)).toEqual({reason:'phase'});
    expect(queue.propose(play,drop,500)).toHaveProperty('intent');
  });

  it('retains warehouse actions beyond the former five-item cap without accepting duplicate committed moves', () => {
    const queue = new MasterModuleInput('passenger'), s={attempt:'a',phase:'play',deadline:120000,state:{
      deadline:120000,items:Array.from({length:9},(_,i)=>({id:i+1,state:'waiting',at:0,until:60000})),
      orders:[{id:901,at:0,until:60000,state:'open',filled:[2]}],
    }};
    for (let item=1;item<=9;item++) expect(queue.propose(s,{type:'place',item,to:901},item)).toHaveProperty('intent');
    expect(queue.propose(s,{type:'place',item:2,to:'return'},18)).toEqual({reason:'already-sent'});
    expect(queue.propose(s,{type:'ship',order:901},20)).toHaveProperty('intent');
    expect(queue.propose(s,{type:'ship',order:901},21)).toEqual({reason:'already-sent'});
    expect(queue.actions()).toHaveLength(10);
    for(let i=1;i<=9;i++) {
      const sent=take(queue,s);
      expect(sent.action).toEqual({type:'place',item:i,to:901});
      queue.settle(sent.id);
    }
    expect(take(queue,s).action).toEqual({type:'ship',order:901});
  });

  it('rejects expired warehouse items and closed boxes, not an open wrong destination',()=>{
    const queue=new MasterModuleInput('passenger');
    const warehouse:ModuleScope={attempt:'a',phase:'play',deadline:121000,state:{
      deadline:120000,
      items:[{id:17,state:'waiting',at:0,until:850},{id:18,state:'waiting',at:0,until:1200}],
      orders:[{id:39,at:0,until:900,state:'open',filled:[null]}],
    }};
    const transfer={type:'place' as const,item:17,to:39};
    expect(queue.propose(warehouse,transfer,1830)).toHaveProperty('intent');
    expect(queue.take(warehouse,1860)).toMatchObject({reason:'item-unavailable'});
    expect(queue.propose(warehouse,{...transfer,item:18},1905)).toEqual({reason:'order-closed'});
    expect(queue.propose(warehouse,{type:'ship',order:39},1830)).toEqual({reason:'order-incomplete'});
    queue.propose(warehouse,{...transfer,item:18},1830);
    const move=take(queue,warehouse,1840);
    const record={...warehouse,state:{...warehouse.state,log:[{action:'place',item:18,chosen:39,ok:false}]}};
    expect(outcomeOfModuleInput(move,warehouse,record)).toBe('recorded-game-error');
    expect(outcomeOfModuleInput(move,warehouse,warehouse)).toBe('not-applied');
  });

  it('admits a visibly arrived warehouse item even if an older held reply arrives later',()=>{
    const queue=new MasterModuleInput('passenger');
    const priorReceipt=100, receiptOfHeldReply=700, stageStart=10_000;
    const visibleTime=Math.max(4800,localTrialTime(5000,priorReceipt,receiptOfHeldReply));
    const eligibilityTime=Math.max(14_800,interpolatedServerTime(15_000,priorReceipt,receiptOfHeldReply));
    expect(visibleTime).toBe(5600);
    expect(eligibilityTime-stageStart).toBe(visibleTime);
    const scope:ModuleScope={attempt:'a',phase:'play',deadline:130_000,state:{
      deadline:120_000,items:[{id:7,state:'waiting',at:5200,until:6100}],orders:[],
    }};
    const transfer={type:'place' as const,item:7,to:'return' as const};
    expect(queue.propose(scope,transfer,14_800)).toEqual({reason:'item-unavailable'});
    expect(queue.propose(scope,transfer,eligibilityTime)).toHaveProperty('intent');
    const intent=take(queue,scope,eligibilityTime);
    expect(intent.action).toEqual(transfer);
    queue.settle(intent.id);
    // The aligned clock does not reopen a later, genuine item deadline.
    expect(queue.propose(scope,transfer,16_100)).toEqual({reason:'item-unavailable'});
  });

  it('steps the player clock from the response receipt and preserves the true claw elapsed time', () => {
    expect(interpolatedServerTime(10000,500,700)).toBe(10200);
    expect(interpolatedServerTime(10000,500,490)).toBe(10000);
    expect(localTrialTime(16000,500,700)).toBe(16200);
    expect(localTrialTime(undefined,500,700)).toBe(0);
  });

  it('never sends a pending undo for another composition',()=>{
    const queue=new MasterModuleInput('manholeUltra');
    const state=(order:string[]):ModuleScope=>({...context(),state:{index:2,order,pairs:[],questions:[{},{},{kind:'order',choices:[{id:'a'},{id:'b'},{id:'c'}]}]}});
    queue.propose(state(['a','b']),{type:'undo',round:2},200);
    queue.propose(state(['a','b']),{type:'order',round:2,id:'c'},220);
    expect(queue.project(state(['a','b'])).order).toEqual(['a','c']);
    expect(queue.take(state(['b','a']),300)).toMatchObject({reason:'changed-selection'});
  });
});

it('accepts a ship click behind a pending matching fill, then requires confirmed contents to send', () => {
  const snapshot = {
    attempt: 'a', phase: 'play', deadline: 120000,
    state: {
      deadline: 120000,
      items: [{ id: 1, order: 2, state: 'waiting', at: 0, until: 3000, product: 'ball' }],
      orders: [{ id: 2, state: 'open', at: 0, until: 4000, need: ['ball'], filled: [''] }],
    },
  };
  for (const confirmed of [false, true]) {
    const queue = new MasterModuleInput('passenger');
    const place = { type: 'place', item: 1, to: 2 } as const;
    const ship = { type: 'ship', order: 2 } as const;
    expect(queue.propose(snapshot, ship, 1000)).toEqual({ reason: 'order-incomplete' });
    expect(queue.propose(snapshot, place, 1000)).toHaveProperty('intent');
    const inFlight = queue.take(snapshot, 1000);
    if (!inFlight || !('intent' in inFlight)) throw Error('missing fill');
    expect(queue.propose(snapshot, ship, 1050)).toHaveProperty('intent');
    expect(queue.take(snapshot, 1050)).toBeNull();
    queue.settle(inFlight.intent.id);
    const latest = structuredClone(snapshot);
    if (confirmed) latest.state.orders[0]!.filled[0] = 'ball';
    const result = queue.take(latest, 1100);
    if (confirmed) expect(result).toMatchObject({ intent: { action: ship } });
    else expect(result).toMatchObject({ dropped: { action: ship }, reason: 'order-incomplete' });
  }
});
