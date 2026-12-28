import { christmasIdentityAssets, type ChristmasEquipment } from '@/lib/secret-wish/identity';
import styles from './christmas-identity.module.css';
/** Existing avatars remain untouched. Static image layers in compact rankings;
 * gentle transform only in profile/large, respects reduced motion. */
export function ChristmasIdentityLayers({equipment,large=false}:{equipment?:ChristmasEquipment;large?:boolean}){
 const aura=christmasIdentityAssets(equipment?.aura);
 const frame=christmasIdentityAssets(equipment?.frame);
 if(!aura&&!frame)return null;
 return <span aria-hidden="true" className={styles.layers} data-large={large} data-christmas-identity={aura?.id??frame?.id}>
  {aura&&(large?<picture className={styles.aura}>
    <source media="(prefers-reduced-motion: no-preference)" srcSet={aura.aura.replace('-aura.webp','-aura-animated.webp')}/>
    <img src={aura.aura} alt="" decoding="async" loading="lazy"/>
  </picture>:<img src={aura.aura} className={styles.aura} alt="" decoding="async" loading="lazy"/>)}
  {frame&&<img src={frame.frame} className={styles.frame} alt="" decoding="async" loading="lazy"/>}
 </span>;
}
