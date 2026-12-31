export type Binding={templateId:string;playerName:string;clubName:string;rating:number;rarity:string;position:string;assetKey:string};
export type SecretDescriptor={schema:1;assetKey:string;effect:'secret'};
export function getSecretArtDescriptor(binding:Binding,card:{id?:string;instanceId?:string;playerName?:string;clubName?:string|null;rating?:number;rarity?:string;position?:string|null;setKind?:string;christmasIcon?:unknown},proof:{confirmedEntitlement:boolean;identityRevealed:boolean;specificGrant:boolean}):SecretDescriptor|null;
export function respondSecretMedia(args:{request:Request;key:string;file:string;binding:Binding;assetRoot:string;authorize:(target:Binding,request:Request)=>Promise<boolean>}):Promise<Response>;
