#!/usr/bin/env node
// Google Play 앱(TWA)이 이 사이트들의 주인임을 알리는 /.well-known/assetlinks.json.
// 로그인(auth.)과 약관(eunupark.com)으로 넘어갈 때도 주소창이 안 뜨려면 세 곳에 같은 파일이 있어야 한다.
//   node scripts/assetlinks.mjs AA:BB:…:FF [두 번째 지문…]   지문을 넣어 세 파일을 쓴다(지금 있는 것을 바꿈)
//   node scripts/assetlinks.mjs --check                     세 파일이 같은지(check.sh)
// 지문은 공개 값이다. Play Console → 앱 → 테스트 및 출시 → 앱 무결성 → 앱 서명 의 "앱 서명 키 인증서" SHA-256 과 "업로드 키 인증서" SHA-256 둘 다 넣는다.
// 서명 키 파일(.keystore·.jks)과 비밀번호는 절대 저장소에 넣지 않는다.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname } from 'node:path'

export const PACKAGE = 'com.eunupark.chill'
export const FILES = ['apps/chill', 'apps/auth/public', 'apps/home'].map((d) => new URL(`../${d}/.well-known/assetlinks.json`, import.meta.url))
const FP = /^([0-9A-F]{2}:){31}[0-9A-F]{2}$/

export function build(prints) {
  const list = prints.map((p) => p.trim().toUpperCase())
  const bad = list.find((p) => !FP.test(p))
  if (bad !== undefined) throw new Error(`SHA-256 지문 모양이 아님: ${bad}`)
  return JSON.stringify(list.length ? [{
    relation: ['delegate_permission/common.handle_all_urls'],
    target: { namespace: 'android_app', package_name: PACKAGE, sha256_cert_fingerprints: list },
  }] : [], null, 2) + '\n'
}

export function check() {
  const all = FILES.map((f) => readFileSync(f, 'utf8'))
  if (new Set(all).size !== 1) throw new Error('assetlinks.json 세 파일이 서로 다름')
  const j = JSON.parse(all[0])
  if (all[0] !== build(j[0]?.target.sha256_cert_fingerprints ?? [])) throw new Error('assetlinks.json 은 scripts/assetlinks.mjs 로 만들 것')
  return j.length
}

if (process.argv[1] && import.meta.url.endsWith(process.argv[1].split('/').pop())) {
  try {
    const args = process.argv.slice(2)
    if (args[0] === '--check') console.log(check() ? 'assetlinks: 지문 있음' : 'assetlinks: 아직 지문 없음')
    else for (const f of FILES) { mkdirSync(dirname(f.pathname), { recursive: true }); writeFileSync(f, build(args)); console.log(f.pathname) }
  } catch (e) { console.error(e.message); process.exit(1) }
}
