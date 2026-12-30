// House — 무늬 계산만 하는 Worker: 1024px 무늬 하나에 0.5초쯤 걸려서 화면 스레드에서 하면 3D 로 바꿀 때 멈춘다
import { drawKey } from './pix.js';
onmessage = async ({ data: { k, S } }) => {
  try { const { col, h } = drawKey(k, S), a = await createImageBitmap(col), b = h ? await createImageBitmap(h) : null; postMessage({ k, S, a, b }, b ? [a, b] : [a]); } catch (e) { postMessage({ k, S, err: String(e) }); }
};
