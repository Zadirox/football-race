export interface Cue {duration:number;tear:number;club:number;position:number;rating:number;rarity:number;reveal:number;bpmEstimate:number;sha256:string;accentCandidates:number[]}
export interface Plan {merged:boolean;tuned?:boolean;reel:number;club:number;pitch:number;position:number;count:number;rating:number;rarity:number;lights:number;blackout:number;reveal:number}
export interface Run {id:number;player:{clubSlug:string;clubNameRu:string;mainPos:string;overall:number;rarity:string};cue:Cue;plan:Plan;time:number}
