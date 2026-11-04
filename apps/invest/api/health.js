'use strict';
// 진단: 키 설정 여부(값은 노출 안 함) + ?test=1 이면 AI 요약/번역을 실제로 1회 시험.
const { digest } = require('../lib/digest');
const { translateBatch } = require('../lib/translate');

let last = null; // 비용 방지: 60초 캐시
module.exports = async (req, res) => {
  const q = req.query || {};
  const out = {
    ok: true,
    keys: { ANTHROPIC_API_KEY: !!process.env.ANTHROPIC_API_KEY, OPENAI_API_KEY: !!process.env.OPENAI_API_KEY },
    provider: process.env.ANTHROPIC_API_KEY ? 'claude' : process.env.OPENAI_API_KEY ? 'openai' : null,
    model: process.env.ANTHROPIC_API_KEY ? process.env.WHYINVEST_MODEL || 'claude-opus-5-5' : process.env.OPENAI_MODEL || 'gpt-4o-mini',
    demo: process.env.WHYINVEST_DEMO === '1',
    // 이름만 표시(값 노출 없음): 키 이름 오타 확인용
    aiEnvNames: Object.keys(process.env).filter((k) => /OPENAI|ANTHROPIC|CLAUDE|GPT|(^|_)AI(_|$)/i.test(k)).sort(),
    vercelEnv: process.env.VERCEL_ENV || null,
  };
  if (q.test === '1') {
    if (!last || Date.now() - last.t > 60000) {
      const sample = [{ title: `Tesla recalls 2,000 Cybertrucks over loose trim panel (${Date.now()})`, desc: 'The recall affects vehicles built in 2024.', time: Date.now(), url: null }];
      const [d, t] = await Promise.all([
        digest(sample, { symbol: 'TSLA', name: 'Tesla', lang: 'ko' }),
        translateBatch(['Tesla shares rise after earnings.'], 'ko'),
      ]);
      last = { t: Date.now(), digest: d ? { ok: d.ok, provider: d.provider, error: d.error || null, sample: d.items && d.items[0] && { title: d.items[0].title, desc: d.items[0].desc } } : { ok: false, error: 'no AI key' }, translate: t };
    }
    out.test = { digest: last.digest, translate: last.translate };
  }
  res.setHeader('Cache-Control', 'no-store');
  res.status(200).json(out);
};
