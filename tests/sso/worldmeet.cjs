// EP World 집에서 두 사람(탭 둘)이 실제 P2P 로 만나는 시험: world.cjs 의 W23 만 따로 돌린다
process.env.WORLD_PART = 'meet';
require('./world.cjs');
