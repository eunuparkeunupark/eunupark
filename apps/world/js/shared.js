// 화면에 하나뿐인 부품(카메라·이모트 휠·설정 창·클릭 창)을 공원과 집(js/home)이 같이 쓴다: 한 번만 만들고, 부품이 부르는 것(A.canUse …)만 지금 쓰는 쪽 것으로 바뀐다.
// const createX = shared((A) => …): createX(opts) = 이제부터 opts 를 씀. createX.lend(opts) = [부품, 돌려주기]: 집에 있는 동안만 빌리고 나갈 때 돌려준다.
export function shared(make) {
  let one = null, cur = null; const A = new Proxy({}, { get: (_, k) => cur?.[k] });
  const use = (o) => { cur = o; return (one ||= make(A)); };
  use.lend = (o) => { const was = cur; return [use(o), () => { if (cur === o) cur = was; }]; };
  return use;
}
