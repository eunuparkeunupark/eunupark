import type { ModelId } from '../assets/Assets';
import type { IconKind } from '../assets/Icons';

export interface AbilityInfo {
  slot: 'Attack' | 'Skill' | 'R';
  key: string;
  name: string;
  desc: string;
  stats: string[];
  icon: 'book3d' | 'eye' | 'brain';
}

export interface HeroInfo {
  id: string;
  name: string; // "Why" + suffix
  color: string; // 머리 아이콘 원 색
  icon: IconKind;
  model: ModelId;
  colors: Record<string, string>;
  playable: boolean;
  abilities: AbilityInfo[];
}

const SKIN = { Skin: '#eee5dc', Socks: '#f2efe9', Shoes: '#1b1b1b', Eyes: '#111111' };

export const HEROES: HeroInfo[] = [
  {
    id: 'whyhot', name: 'WhyHot', color: '#de5a3e', icon: 'flame', model: 'Male_Casual', playable: false, abilities: [],
    colors: { ...SKIN, Shirt: '#c8151c', Pants: '#222326', Hair: '#2a1d14' },
  },
  {
    id: 'whyinvest', name: 'WhyInvest', color: '#6cc070', icon: 'dollar', model: 'Male_Suit', playable: false, abilities: [],
    colors: { ...SKIN, Shirt: '#2f6f45', Pants: '#22262a', Details: '#e8e8e8' },
  },
  {
    id: 'whymemo', name: 'WhyMemo', color: '#6699cc', icon: 'pencil', model: 'Male_LongSleeve', playable: false, abilities: [],
    colors: { ...SKIN, Shirt: '#3f6fa8', Pants: '#2a2d33' },
  },
  {
    id: 'whystudy', name: 'WhyStudy', color: '#f5c518', icon: 'book', model: 'Male_Shirt', playable: true,
    colors: { ...SKIN, Shirt: '#ecb92a', Shirt2: '#d29f17', Pants: '#38383f', Hair: '#3a2a18', Hair2: '#3a2a18' },
    abilities: [
      {
        slot: 'Attack', key: '좌클릭', name: 'Power of Knowledge!', icon: 'book3d',
        desc: 'Throw books to opponents. It might hurt! Good luck to stupids!',
        stats: ['Book Damage : 12'],
      },
      {
        slot: 'Skill', key: '우클릭', name: 'Remind', icon: 'eye',
        desc: 'Start to remind what he learned, close his eye in meditation posture. There will be protection.',
        stats: ['Damage Protected : -80%', 'Duration : 8 sec'],
      },
      {
        slot: 'R', key: 'Shift', name: 'Respect of Studying', icon: 'brain',
        desc: 'Full of Knowledge! Being Master of knowledge and start to levitate high and lazerbim opponents! Click 5 times to fire.',
        stats: ['Lazerbim Damage : 30 per shot (wide area)', 'Shots : 5'],
      },
    ],
  },
  {
    id: 'whyconnect', name: 'WhyConnect', color: '#6fa3ad', icon: 'globe', model: 'Male_Shirt', playable: false, abilities: [],
    colors: { ...SKIN, Shirt: '#3f8794', Shirt2: '#336f7a', Pants: '#2b2b30' },
  },
];

export const COMING_SOON = { id: 'soon', name: 'Coming Soon', color: '#000', icon: 'soon' as IconKind };

export function heroById(id: string): HeroInfo {
  const h = HEROES.find((x) => x.id === id);
  if (!h) throw new Error(`unknown hero ${id}`);
  return h;
}
