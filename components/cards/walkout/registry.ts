import type { CardRarity, OwnedCardView } from '@/lib/types';
export const CLUB_CRESTS: Record<string,string> = {
  'ac milan': '/crests/ac-milan.png',
  'milan': '/crests/ac-milan.png',
  'arsenal': '/crests/arsenal.png',
  'aston villa': '/crests/aston-villa.png',
  'atletico madrid': '/crests/atletico-madrid.png',
  'атлетико мадрид': '/crests/atletico-madrid.png',
  'barcelona': '/crests/barcelona.png',
  'барселона': '/crests/barcelona.png',
  'bayern munich': '/crests/bayern-munich.png',
  'bayern': '/crests/bayern-munich.png',
  'бавария': '/crests/bayern-munich.png',
  'borussia dortmund': '/crests/borussia-dortmund.png',
  'боруссия д': '/crests/borussia-dortmund.png',
  'боруссия дортмунд': '/crests/borussia-dortmund.png',
  'brighton': '/crests/brighton.png',
  'chelsea': '/crests/chelsea.png',
  'челси': '/crests/chelsea.png',
  'como': '/crests/como.png',
  'fenerbahce': '/crests/fenerbahce.png',
  'фенербахче': '/crests/fenerbahce.png',
  'galatasaray': '/crests/galatasaray.png',
  'галатасарай': '/crests/galatasaray.png',
  'inter': '/crests/inter.png',
  'интер': '/crests/inter.png',
  'juventus': '/crests/juventus.png',
  'ювентус': '/crests/juventus.png',
  'lille': '/crests/lille.png',
  'лилль': '/crests/lille.png',
  'liverpool': '/crests/liverpool.png',
  'ливерпуль': '/crests/liverpool.png',
  'manchester city': '/crests/manchester-city.png',
  'манчестер сити': '/crests/manchester-city.png',
  'manchester united': '/crests/manchester-united.png',
  'манчестер юнайтед': '/crests/manchester-united.png',
  'napoli': '/crests/napoli.png',
  'наполи': '/crests/napoli.png',
  'psg': '/crests/psg.png',
  'paris saint-germain': '/crests/psg.png',
  'псж': '/crests/psg.png',
  'rb leipzig': '/crests/rb-leipzig.png',
  'рб лейпциг': '/crests/rb-leipzig.png',
  'real madrid': '/crests/real-madrid.png',
  'реал мадрид': '/crests/real-madrid.png',
  'roma': '/crests/roma.png',
  'рома': '/crests/roma.png',
  'tottenham': '/crests/tottenham.png',
  'тоттенхэм': '/crests/tottenham.png',
};
export const REVEAL_SOUNDS: Record<CardRarity,string[]> = {
  common: [
    '/sounds/packs/reveal/common/baby-laughing-meme.mp3',
    '/sounds/packs/reveal/common/meme-violin-sad-violin.mp3',
    '/sounds/packs/reveal/common/movie_1.mp3',
    '/sounds/packs/reveal/common/omg-bruh-oh-hell-nah.mp3',
    '/sounds/packs/reveal/common/sad-violin-meme-hamster-mp3.mp3',
    '/sounds/packs/reveal/common/spongebob-fail.mp3',
    '/sounds/packs/reveal/common/vot-takaia-vot-kh-nia-sobachka.mp3',
  ],
  rare: [
    '/sounds/packs/reveal/rare/1-000-000-000-iq.mp3',
    '/sounds/packs/reveal/rare/dexter-meme.mp3',
    '/sounds/packs/reveal/rare/faaah.mp3',
    '/sounds/packs/reveal/rare/spiderman-meme-song.mp3',
    '/sounds/packs/reveal/rare/zvuk-litvina.mp3',
  ],
  epic: [
    '/sounds/packs/reveal/epic/gol-messi-vs-getafe-narrat-per-puyal-full-hd-1080p-audiotrimmer-1.mp3',
    '/sounds/packs/reveal/epic/suuuuuuuuuuuuu.mp3',
    '/sounds/packs/reveal/epic/verity-edit.mp3',
  ],
  legend: [
    '/sounds/packs/reveal/legendary/gta-san-andreas-gorevi-gecme-muzigi-respect-mp3indirdur.mp3',
    '/sounds/packs/reveal/legendary/tiki-tiki-boosted.mp3',
  ],
};
export const CLUBS: Record<string,string> = {"arsenal": "Арсенал", "aston-villa": "Астон Вилла", "liverpool": "Ливерпуль", "manchester-city": "Манчестер Сити", "manchester-united": "Манчестер Юнайтед", "brighton": "Брайтон", "atletico-madrid": "Атлетико Мадрид", "barcelona": "Барселона", "real-madrid": "Реал Мадрид", "bayern-munich": "Бавария", "borussia-dortmund": "Боруссия Дортмунд", "inter": "Интер", "napoli": "Наполи", "ac-milan": "Милан", "juventus": "Ювентус", "psg": "ПСЖ", "rb-leipzig": "РБ Лейпциг", "como": "Комо", "roma": "Рома", "lille": "Лилль", "galatasaray": "Галатасарай", "fenerbahce": "Фенербахче", "tottenham": "Тоттенхэм", "chelsea": "Челси"};
export function clubSlug(card: OwnedCardView): string | null {
 const path = card.photoUrl?.match(/\/cards\/clubs\/([a-z0-9-]+)\//)?.[1];
 const alias = CLUB_CRESTS[(card.clubName || card.nationalTeam || '').trim().toLowerCase()]?.split('/').pop()?.replace(/\.png$/,'');
 const byName = Object.keys(CLUBS).find(s=>CLUBS[s]===card.clubName || CLUBS[s]===card.nationalTeam);
 const slug=path || alias || byName; return slug && Object.hasOwn(CLUBS,slug) ? slug : null;
}
export function legendVideo(card: OwnedCardView) { const name=card.photoUrl?.split('/').pop()?.replace(/\.[^.]+$/,'');return card.rarity==='legend' && name && /^[a-z0-9-]+$/.test(name) ? '/videos/legendary-reveals/'+name+'.mp4' : null; }
