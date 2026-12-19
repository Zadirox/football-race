import {clubs} from './football-2026.js';
const directory='assets/game/football/crests/';
// Only configured club IDs. No external runtime requests and no fictitious fallback.
export const clubBadgePath=id=>Object.hasOwn(clubs,id)?directory+id+'.png':undefined;
export const clubBadgeURL=id=>{
 const path=clubBadgePath(id);
 return path?new URL('../'+path,import.meta.url).href:undefined;
};
