/** WhyGames 허브 공용 스크립트(shared/whygames.js) 연동. 없으면(로컬 dev) 기본값 사용 */
export const GAME_ID = 'servicewar';

interface WG {
  WhyAuth?: { user: { name?: string; picture?: string } | null; onChange(cb: (u: unknown) => void): void };
  WhyProfile?: {
    game(id: string): { trophies: number; wins: number; losses: number };
    tierOf(t: number): { name: string; color: string };
    reportResult(id: string, win: boolean): Promise<void>;
    onChange(cb: (d: unknown) => void): void;
  };
}
const w = window as unknown as WG;

export function profile() {
  const user = w.WhyAuth?.user ?? null;
  const g = w.WhyProfile?.game(GAME_ID) ?? { trophies: 0, wins: 0, losses: 0 };
  const tier = w.WhyProfile?.tierOf(g.trophies) ?? { name: 'Bronze', color: '#9a6a4a' };
  return { name: user?.name || 'Guest', picture: user?.picture || '', trophies: g.trophies, tier };
}

export function onProfileChange(cb: () => void) {
  w.WhyAuth?.onChange(() => cb());
  w.WhyProfile?.onChange(() => cb());
}

export function reportResult(win: boolean) {
  w.WhyProfile?.reportResult(GAME_ID, win).catch(() => {});
}
