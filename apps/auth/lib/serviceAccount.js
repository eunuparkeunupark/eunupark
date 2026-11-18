// FIREBASE_SERVICE_ACCOUNT 환경변수를 최대한 관대하게 읽는다.
// Vercel 에 붙여넣을 때 흔히 생기는 변형을 모두 받아들인다:
//   - 정상 JSON(여러 줄/한 줄)
//   - base64 로 인코딩한 JSON
//   - private_key 안의 \n 이 실제 줄바꿈으로 바뀌어 JSON 이 깨진 경우
//   - 전체가 따옴표로 한 번 더 감싸진 경우, BOM, 앞뒤 공백
// 값 자체(특히 private_key)는 오류 메시지에 절대 넣지 않는다.

const stripBom = (s) => s.replace(/^﻿/, '').trim()

function tryJson(s) {
  try {
    const v = JSON.parse(s)
    // 문자열로 한 번 더 감싸진 경우("{\"type\":...}")
    return typeof v === 'string' ? tryJson(v.trim()) : v
  } catch {
    return null
  }
}

function tryBase64(s) {
  if (!/^[A-Za-z0-9+/=\s_-]+$/.test(s)) return null
  try {
    return tryJson(stripBom(Buffer.from(s, 'base64').toString('utf8')))
  } catch {
    return null
  }
}

// JSON 이 깨져 있어도 필요한 세 필드만 정규식으로 뽑는다.
function tryExtract(s) {
  const pick = (key) => {
    const m = s.match(new RegExp(`"${key}"\\s*:\\s*"([\\s\\S]*?)"\\s*(?:,\\s*"|\\})`))
    return m ? m[1] : null
  }
  const project_id = pick('project_id')
  const client_email = pick('client_email')
  let private_key = pick('private_key')
  if (!project_id || !client_email || !private_key) return null
  // 리터럴 \n(두 글자)과 실제 줄바꿈 모두 정상 PEM 줄바꿈으로
  private_key = private_key.replace(/\\n/g, '\n').replace(/\r\n/g, '\n')
  return { type: 'service_account', project_id, client_email, private_key }
}

/** @returns {object|null} 파싱된 서비스 계정 객체, 못 읽으면 null */
export function parseServiceAccount(raw) {
  if (typeof raw !== 'string') return null
  const s = stripBom(raw)
  if (!s) return null
  return tryJson(s) ?? tryBase64(s) ?? tryExtract(s)
}
