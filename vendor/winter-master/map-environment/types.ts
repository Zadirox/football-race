import type {Group,Texture} from 'three'
export const CATEGORY=['snow','station','stadium','plaza','park','market','river','districts','traffic','events'] as const
export type Category=typeof CATEGORY[number]
export type Quality='low'|'medium'|'high'|'ultra'
export type UV=readonly [number,number] // x,y normalized, top-left image origin
export type Bounds=readonly [number,number,number,number] // left, top, right, bottom normalized
export type FireworkVisualCue={
 id:string;phase:'prepare'|'launch'|'burst';site:'roof'|'plaza';shell:number;variant:number;u:number;v:number;lag:number
}
export interface LayerFrame {
 time:number;dt:number;quality:Quality;detail:number;reduced:boolean;snow:number;budget:number
 viewport:Bounds; fireworks:number; show:number // seconds since event, -1 if inactive
 /** Seconds since the independent plaza event, -1 if inactive. */
 plazaShow?:number
 /** Host hook; fired only when the visible train crosses an earned departure edge. */
 onTrainDeparture?:(cycle:number,u:number,v:number)=>void
 /** Audio acknowledges only phases dispatched by a rendered, foreground shell. */
 onFireworkSound?:(cue:FireworkVisualCue)=>void
 pixelHeight:number // drawing buffer height in pixels
 /** Projected map width in CSS pixels, stable across DPR. Optional for older integrations. */
 mapPixels?:number
 /** Continuous weights, not visibility switches. */
 closeDetail?:number
 /** Independent opt-in scenic art direction; legacy by default. */
 creativeEnvironment?:boolean
 overview?:number
}
/** Optional color-correct, rect-registered local texture crops. No full-size HD map goes to WebGL. */
export type DetailMaps=Partial<Record<'station'|'market'|'park',Texture>>
export interface LayerContext { group:Group; map?:Texture; detailMaps?:DetailMaps }
export interface CityLayer {id:Category; bounds?:Bounds; demand?:number; update(f:LayerFrame):number|void;dispose():void }
export type Factory=(ctx:LayerContext)=>CityLayer
// All groups have identity transforms; normalization helper point(u,v,h) maps to world x/y/z.
// World is 20x10 centered at origin, Y up. Camera at +Y, up [0,0,-1].
// Layer mesh heights 0.012..0.11, effects above JPEG but below cosmetic tokens at .16.
// Particle demand is ceiling; emit <= f.budget and return exact active visible particle count.
// No world color capture; a river mask may locally sample optional `map` texture.
