/** Visual-only. The server-authoritative christmasIcon entitlement is required.
 * Archive catalogue keys are reference keys, NOT asserted production UUIDs. */
export type EffectKey='mbappe'|'courtois'|'cucurella'|'raphinha'|'yamal'|'kane'|'bellingham'|'secret';
export type TransferArt={poster:string;mini:string;webm:string;mp4:string;effect:EffectKey};
export type SecretArtDescriptor={schema:1;assetKey:string;effect:'secret'};
export type CardInput={id?:string;instanceId?:string;playerName:string;clubName?:string|null;setKind:string;rating:number;rarity:string;photoUrl?:string|null;position?:string|null;christmasIcon?:{ownerLabel?:string;date?:string;dreamTransferArt?:SecretArtDescriptor}|null};
export const FOLDER='/art/dream-transfers-2027';
export const KNOWN=[
 {catalogKey:'real-madrid:kylian-mbappe',name:'Kylian Mbappé',club:'Реал Мадрид',rating:91,rarity:'legend',position:'ФРВ',photo:'/cards/clubs/real-madrid/kylian-mbappe.webp',stem:'01_Mbappe_91',effect:'mbappe'},
 {catalogKey:'real-madrid:thibaut-courtois',name:'Thibaut Courtois',club:'Реал Мадрид',rating:90,rarity:'legend',position:'ВРТ',photo:'/cards/clubs/real-madrid/thibaut-courtois.webp',stem:'02_Courtois_90',effect:'courtois'},
 {catalogKey:'real-madrid:marc-cucurella',name:'Marc Cucurella',club:'Реал Мадрид',rating:86,rarity:'epic',position:'ЛЗ',photo:'/cards/clubs/real-madrid/marc-cucurella.webp',stem:'03_Cucurella_86',effect:'cucurella'},
 {catalogKey:'barcelona:raphinha',name:'Raphinha',club:'Барселона',rating:89,rarity:'legend',position:'ФРВ',photo:'/cards/clubs/barcelona/raphinha.webp',stem:'04_Raphinha_89',effect:'raphinha'},
 {catalogKey:'barcelona:lamine-yamal',name:'Lamine Yamal',club:'Барселона',rating:90,rarity:'legend',position:'ПВ',photo:'/cards/clubs/barcelona/lamine-yamal.webp',stem:'05_Yamal_90',effect:'yamal'},
 {catalogKey:'bayern-munich:harry-kane',name:'Harry Kane',club:'Бавария',rating:90,rarity:'legend',position:'ФРВ',photo:'/cards/clubs/bayern-munich/harry-kane.webp',stem:'06_Kane_90',effect:'kane'},
 {catalogKey:'real-madrid:jude-bellingham',name:'Jude Bellingham',club:'Реал Мадрид',rating:90,rarity:'legend',position:'ЦАП',photo:'/cards/clubs/real-madrid/jude-bellingham.webp',stem:'07_Bellingham_90',effect:'bellingham'},
] as const;
function norm(v:string|null|undefined){return (v??'').normalize('NFC').trim();}
export function resolveDreamTransferArt(card:CardInput):TransferArt|null{
 if(!card.christmasIcon||card.setKind!=='club'||!Number.isFinite(card.rating))return null;
 const secret=card.christmasIcon.dreamTransferArt;
 // This descriptor must be issued by the server only after the actual entitled card
 // instance exists or a confirmed reveal payload is returned. No secret identity in the client registry.
 if(secret?.schema===1&&secret.effect==='secret'&&/^[A-Za-z0-9_-]{24,64}$/.test(secret.assetKey)){
  const b='/api/dream-transfers/'+secret.assetKey;
  return {poster:b+'/poster.webp',mini:b+'/mini.mp4',webm:b+'/full.webm',mp4:b+'/full.mp4',effect:'secret'};
 }
 const photo=card.photoUrl?.startsWith('cards/')?'/'+card.photoUrl:card.photoUrl;
 const known=KNOWN.find(row=>photo===row.photo&&norm(card.playerName)===row.name&&norm(card.clubName)===row.club&&card.rating===row.rating&&card.rarity===row.rarity&&norm(card.position)===row.position);
 if(!known)return null;
 const b=FOLDER+'/'+known.stem;
 return {poster:b+'.webp',mini:b+'-mini.mp4',webm:b+'.webm',mp4:b+'.mp4',effect:known.effect};
}
