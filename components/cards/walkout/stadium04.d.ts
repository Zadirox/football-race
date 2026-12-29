import type {Run} from './engine';
export function makeStadium04(canvas:HTMLCanvasElement,arena:HTMLElement):{preload():Promise<boolean>;begin(run:Run):boolean;frame(t:number,rm?:boolean,lite?:boolean):void;reset():void;readonly ready:boolean};
