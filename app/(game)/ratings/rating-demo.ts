/** Только передаваемые в уже активном встроенном режиме snapshot.demo демонстрационные данные.
 * Каталог и карточки исходные, владение и зачтённые выступления условные. Никаких записей в БД.
 */
import master from '@/data/club-cards.master.json';
import type { CardRarity, CardRoleGroup, OwnedCardView } from '@/lib/types';
import type { RatingRow } from '@/lib/game/scoring';
import { buildManagerRatingRow } from '@/lib/bonus2/ratings/manager';
import { computeCollectorRating } from '@/lib/bonus2/ratings/collector';
import type { CollectorRatingView, ManagerRatingView } from './RatingsClient';

const EXHIBIT = ['myles-lewis-skelly','riccardo-calafiori','bukayo-saka','erling-haaland','kylian-mbappe','jurrien-timber','vinicius-junior','jude-bellingham'];
const ranked = [...master.players].sort((a,b)=>{
  const ai=EXHIBIT.indexOf(a.playerSlug),bi=EXHIBIT.indexOf(b.playerSlug);
  return (ai<0?EXHIBIT.length:ai)-(bi<0?EXHIBIT.length:bi);
});
const catalog=ranked.map(p=>({canonicalPlayerKey:p.playerSlug}));
const populations=[148,132,121,110,107,96];
const avatars=(index:number)=>`/assets/art6/ratings/demo-avatar-${String(index+1).padStart(2,'0')}.webp`;
function asCard(p:typeof ranked[number]):OwnedCardView {
  return {id:`demo-${p.playerSlug}`,instanceId:`demo-owned-${p.playerSlug}`,obtainedAt:'2026-12-19T12:00:00Z',
    playerName:p.playerName,nationalTeam:p.clubNameRu,clubId:p.clubSlug,clubName:p.clubNameRu,
    setId:'demo-club-catalog',setKind:'club',roleGroup:p.roleGroup as CardRoleGroup,position:p.mainPos,
    rating:p.overall,photoUrl:`/${p.photoPath}`,rarity:p.rarity as CardRarity};
}
export function buildRatingsDemo(rows:RatingRow[],meId:string|null) {
  const withAvatars=rows.map((r,i)=>({...r,avatarUrl:r.avatarUrl??avatars(i%7)}));
  const manager:ManagerRatingView[]=withAvatars.map((r,i)=>{
    const count=i===withAvatars.length-1?12:24+i;
    const values=[2,2,1.5,1.5,1,1,0] as const;
    const slots=Array.from({length:count},(_,j)=>({slotId:`${r.profileId}:${j}`,status:'finalized' as const,finalizedMultiplier:values[(j+i)%values.length]!}));
    const row=buildManagerRatingRow(r.profileId,slots);
    return {...row,nickname:r.nickname,avatarUrl:r.avatarUrl,preliminary:row.calibration};
  });
  const collector:CollectorRatingView[]=withAvatars.map((r,i)=>{
    const mine=ranked.slice(0,populations[i%populations.length]);
    const row=computeCollectorRating({profileId:r.profileId,owned:mine.map(p=>({canonicalPlayerKey:p.playerSlug,owned:true})),catalog});
    return {...row,nickname:r.nickname,avatarUrl:r.avatarUrl,calibration:false};
  });
  const meIndex=withAvatars.findIndex(r=>r.profileId===meId);
  const own=meIndex>=0?ranked.slice(0,populations[meIndex%populations.length]).map(asCard):[];
  return {rows:withAvatars,manager,collector,own};
}
