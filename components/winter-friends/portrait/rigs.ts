import type {ResidentId} from '../../winter-master/map-residents/catalog'

type Point=readonly [x:number,y:number,width:number,height:number,angle?:number]
/** Features are located in the intrinsic image (0–1000), not CSS pixels. */
export type PortraitRig={
 file:string; ratio?:number; focus?:string; mouth:Point; eyes:readonly [Point,Point]; skin:string; ink:string; lip:string; accent:string;
}
// Only reviewed, available art is enabled. Other roles preserve their exact approved portraits.
export const portraitRigs:Partial<Record<ResidentId,PortraitRig>>={
 malder:{file:'malder/portrait.webp',ratio:676/636,focus:'43%',mouth:[375,410,84,38,-13],eyes:[[309,302,59,25,-13],[430,275,68,24,-10]],skin:'#edac7d',ink:'#35242a',lip:'#8d474c',accent:'#f2ca88'},
 serge:{file:'serge/portrait.webp',ratio:676/636,focus:'43%',mouth:[417,413,101,36,-10],eyes:[[341,305,65,24,-11],[467,282,76,25,-8]],skin:'#edbb9a',ink:'#30202c',lip:'#a25862',accent:'#c0b9ee'},
 klyk:{file:'klyk/portrait.webp',ratio:676/623,focus:'45%',mouth:[552,385,111,34,7],eyes:[[485,268,67,24,7],[620,285,64,23,13]],skin:'#f1ba99',ink:'#352229',lip:'#9d5a5b',accent:'#9ddfd6'},
 proxy:{file:'proxy/portrait.webp',ratio:676/636,focus:'46%',mouth:[452,524,105,34,-8],eyes:[[364,370,77,26,-11],[512,340,86,26,-15]],skin:'#e6ab8d',ink:'#37232a',lip:'#9b5353',accent:'#f3a570'},
 fazzy:{file:'fazzy/portrait.webp',ratio:676/636,focus:'43%',mouth:[487,405,95,32,-10],eyes:[[399,293,56,20,-16],[524,253,66,21,-14]],skin:'#edbc9c',ink:'#30232b',lip:'#9b5757',accent:'#c9dfa1'},
}
