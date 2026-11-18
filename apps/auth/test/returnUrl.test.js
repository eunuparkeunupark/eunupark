import test from 'node:test'
import assert from 'node:assert/strict'
import { parseReturnUrl, safeReturnUrl, isAllowedOrigin, DEFAULT_RETURN } from '../lib/returnUrl.js'

const ok = [
  'https://eunupark.com',
  'https://eunupark.com/',
  'https://www.eunupark.com/a?b=1#c',
  'https://whymemo.eunupark.com/notes/1',
  'https://a.b.eunupark.com/',
  'https://WHYHOT.EunuPark.com/',
  'https://whyhot.eunupark.com./', // 끝의 점
  'https://whyhot.eunupark.com:443/',
  'https://my-app.eunupark.com/',
]

const bad = [
  // 도메인 우회
  'https://eunupark.com.evil.com/',
  'https://evil.com/.eunupark.com',
  'https://evil.com/?x=.eunupark.com',
  'https://evil.com#.eunupark.com',
  'https://noteunupark.com/',
  'https://eunupark.com@evil.com/',
  'https://a.eunupark.com@evil.com/',
  'https://evil.com\\@a.eunupark.com/',
  'https://evil.com%2f.eunupark.com/',
  'https://.eunupark.com/',
  'https://a..eunupark.com/',
  'https://-a.eunupark.com/',
  'https://xn--eunupark-9ya.com/',
  // 스킴/형식
  'http://a.eunupark.com/',
  'javascript:alert(1)//a.eunupark.com',
  'data:text/html,hi',
  '//evil.com',
  '//a.eunupark.com/x', // 스킴 없는 상대 URL
  '/relative/path',
  'a.eunupark.com',
  'https:a.eunupark.com',
  // 자격증명·포트
  'https://user:pw@a.eunupark.com/',
  'https://a.eunupark.com:8443/',
  'https://a.eunupark.com:80/',
  // 문자
  ' https://a.eunupark.com/',
  'https://a.eunupark.com/\n',
  'https://a.eunupark.com/\t',
  'https://a.eunupark.com/\u0000',
  'https://a.eunupark.com/\\evil',
  // localhost 는 기본 거부
  'http://localhost:3000/',
  'https://localhost/',
  // 타입/길이
  '',
  null,
  undefined,
  42,
  {},
  'https://a.eunupark.com/' + 'x'.repeat(2100),
]

test('허용되는 return URL', () => {
  for (const u of ok) assert.ok(parseReturnUrl(u), `허용되어야 함: ${u}`)
})

test('거부되는 return URL', () => {
  for (const u of bad) assert.equal(parseReturnUrl(u), null, `거부되어야 함: ${JSON.stringify(u)}`)
})

test('정규화: 대소문자·끝점 처리', () => {
  assert.equal(parseReturnUrl('https://WHYHOT.EunuPark.com/x'), 'https://whyhot.eunupark.com/x')
})

test('safeReturnUrl 은 거부 시 기본 홈', () => {
  assert.equal(safeReturnUrl('https://evil.com/'), DEFAULT_RETURN)
  assert.equal(safeReturnUrl(undefined), DEFAULT_RETURN)
  assert.equal(safeReturnUrl('https://a.eunupark.com/x'), 'https://a.eunupark.com/x')
})

test('localhost 는 allowLocalhost 일 때만', () => {
  const o = { allowLocalhost: true }
  assert.ok(parseReturnUrl('http://localhost:5173/x', o))
  assert.ok(parseReturnUrl('http://app.localhost:3000/', o))
  assert.equal(parseReturnUrl('http://localhost.evil.com/', o), null)
  assert.equal(parseReturnUrl('http://evil.com/', o), null)
  assert.equal(parseReturnUrl('javascript:alert(1)', o), null)
  // 운영 도메인 규칙은 그대로
  assert.equal(parseReturnUrl('http://a.eunupark.com/', o), null)
})

test('isAllowedOrigin', () => {
  assert.equal(isAllowedOrigin('https://whymemo.eunupark.com'), true)
  assert.equal(isAllowedOrigin('https://eunupark.com'), true)
  assert.equal(isAllowedOrigin('https://whymemo.eunupark.com/'), false) // 경로 포함은 Origin 아님
  assert.equal(isAllowedOrigin('https://whymemo.eunupark.com/x'), false)
  assert.equal(isAllowedOrigin('https://evil.com'), false)
  assert.equal(isAllowedOrigin('https://eunupark.com.evil.com'), false)
  assert.equal(isAllowedOrigin('null'), false)
  assert.equal(isAllowedOrigin(undefined), false)
  assert.equal(isAllowedOrigin('http://localhost:5173'), false)
  assert.equal(isAllowedOrigin('http://localhost:5173', { allowLocalhost: true }), true)
})
