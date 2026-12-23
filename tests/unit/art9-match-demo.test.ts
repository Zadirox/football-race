import { describe, expect, it } from 'vitest';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { ART9_DEMO_MATCHES, ART9_DEMO_MATCH_META, ART9_DEMO_LINEUPS } from '@/app/(game)/matches/match-art9-demo';

describe('ART-9: изолированные протоколы эталона ART-7.5', () => {
  it('сохраняет три разных состояния протокола и исходные идентификаторы', () => {
    expect(ART9_DEMO_MATCHES.map(m => m.id)).toEqual(['city-arsenal','madrid-barcelona','arsenal-barcelona']);
    expect(ART9_DEMO_MATCHES.map(m => ART9_DEMO_MATCH_META[m.id]?.status)).toEqual(['confirmed','review','upcoming']);
    expect(ART9_DEMO_MATCHES.map(m => [m.homeScore,m.awayScore])).toEqual([[3,1],[2,2],[null,null]]);
  });
  it('содержит два подтверждённых и два предварительных выступления без событий выдачи', () => {
    const slots = Object.values(ART9_DEMO_LINEUPS).flat();
    expect(slots).toHaveLength(4);
    expect(slots.map(s => s.card?.id)).toEqual(['haaland','saka','mbappe','pedri']);
    expect(slots.map(s => s.performanceMultiplier)).toEqual([2,1,null,null]);
    expect(slots.map(s => s.bonusPoints)).toEqual([100,50,null,null]);
    expect(slots.every(s => s.bonusEventId === null && s.bonusAwardedAt === null)).toBe(true);
    expect(ART9_DEMO_LINEUPS['arsenal-barcelona']).toHaveLength(0);
  });
  it('сохраняет байты четырёх утверждённых игровых карточек', () => {
    const hashes = {
      haaland:'0ab631a7f5f20332c2265a08d5e696705595f9ad63460443b8b7dd9130aa4b50',
      saka:'ecd01b4736d9a5227432859c20e9eea3ab62d18ed65b8280f49d4f6d99acf5c6',
      mbappe:'77337d2283af722baed2b3c22fbc83e05cdebba1aa7cc8b89324ac5b9f2ffcf5',
      pedri:'2e162ad295d6ac0f0a0d9002ac21a7852f056152962d7f9f62e2c9a0c1642d4d',
    };
    for (const [id, sha] of Object.entries(hashes)) {
      expect(createHash('sha256').update(readFileSync('public/assets/art5/analytics/people/'+id+'-card.webp')).digest('hex')).toBe(sha);
    }
  });
});
