import type {Cue} from './engine';
export function makeScene(host:HTMLElement,quality?:string):Promise<{frame(t:number,cue:Cue,phase:string,rarity:string,clubColor?:string,reduce?:boolean):void;dispose():void;renderer:{domElement:HTMLCanvasElement}}>;
