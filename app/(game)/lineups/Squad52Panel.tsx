'use client';

import { useMemo } from 'react';
import { useRouter } from 'next/navigation';
import { CardTile } from '@/components/cards/CardTile';
import { SquadExpansion, type SquadExpansionProps } from '@/components/squad-expansion/SquadExpansion';
import { readSquad52Action, saveSquad52Action } from '@/lib/actions/squad-expansion';
import type { OwnedCardView } from '@/lib/types';
import type { SquadCard } from '@/components/squad-expansion/types';

type Props = Pick<SquadExpansionProps, 'match' | 'snapshot' | 'protocol' | 'initialTab'> & {
  cards: (SquadCard & { display: OwnedCardView })[];
};

export function Squad52Panel({ cards, ...props }: Props) {
  const router = useRouter();
  const visuals = useMemo(() => new Map(cards.map(card => [card.instanceId,card.display])), [cards]);
  return <SquadExpansion {...props} cards={cards} save={saveSquad52Action} read={readSquad52Action}
    renderCard={card => {
      const owned = visuals.get(card.instanceId);
      return owned && <CardTile card={owned} size="sm" palette="lux" interactive={false} />;
    }}
    onOpenCollection={() => router.push('/collection')}
  />;
}
