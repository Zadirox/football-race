'use client';
import dynamic from 'next/dynamic';
import { Component, type ComponentProps, type ReactNode } from 'react';
import { PackOpenReveal as Legacy } from '../PackOpenReveal';
import { clubSlug } from './registry';

type Props = ComponentProps<typeof Legacy>;
const Walkout = dynamic(() => import('./Walkout'), {ssr:false,loading:()=> <div role="status" style={{position:'fixed',inset:0,zIndex:80,background:'#071015',color:'white',display:'grid',placeItems:'center'}}>Подготовка открытия…</div>});
class WalkoutBoundary extends Component<{fallback:ReactNode;children:ReactNode},{failed:boolean}> {
  state={failed:false};
  static getDerivedStateFromError(){return {failed:true}}
  render(){return this.state.failed?this.props.fallback:this.props.children}
}
/** Только подтверждённая клубная карточка из существующей очереди выдачи. */
export function PackOpenReveal({ forceLegacy, ...props }: Props & { forceLegacy?: boolean }) {
  const card=props.card;
  const slug=card && clubSlug(card);
  if(forceLegacy || process.env.NEXT_PUBLIC_FR_PACK_WALKOUT!=='1' || props.collectionComplete || !card || card.setKind!=='club' || !slug || !card.position || !Number.isInteger(card.rating) || card.rating<1 || card.rating>99 || !['common','rare','epic','legend'].includes(card.rarity)) return <Legacy {...props}/>;
  return <WalkoutBoundary key={card.instanceId} fallback={<Legacy {...props}/>}><Walkout card={card} slug={slug} variant={props.variant} palette={props.palette} onClose={props.onClose}/></WalkoutBoundary>;
}
