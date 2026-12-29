import type {Cue,Plan,Run} from './engine';
export function directorPlan(c:Cue, merged?:boolean):Plan;
export function scoreAt(t:number,q:Plan,overall:number,reduced?:boolean):number|null;
export function reelCountFor(q:Plan):number;
export function reelAt(t:number,q:Plan,count:number,reduced?:boolean):number;
export function makeDirector(host:HTMLElement,arena:HTMLElement,onTick?:(t:number)=>void):{start(run:Run):void;update(t:number,reduced?:boolean):void;reset():void;preload():Promise<string>};
