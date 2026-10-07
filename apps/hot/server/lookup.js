/**
 * 통합 검색 — 무엇을 검색하든 "소개 + (지금 핫하면) 핫한 이유"를 한 payload로 돌려준다.
 *
 * 소개(intro): 검색어가 위키 문서와 맞으면 Wikipedia(요약·사진) + Wikidata(출생·소유주·층수 같은
 *   사실) + 좌표 → 지도(장소). 위키에 없으면(날씨, 동네 가게, 덜 알려진 인물 등)
 *   OpenAI Responses API의 웹 검색 답변으로 대신한다.
 * 핫 판정(hot): 최신 뉴스 헤드라인 + Google 급상승 목록으로 "지금 주목받는가"를 판정하고,
 *   주목받으면 그 이유(summary·highlights)를 붙인다. 아니면 hot은 null — 소개만 보여준다.
 * 뉴스(Google News RSS)와 영상(YouTube)도 같이 붙인다.
 */

import { fetchWithTimeout, fetchVideosForQueries } from './mediaFetch.js'
import { fetchTrendingNow } from './trendingNow.js'
import { callOpenAiJson } from './openaiChat.js'
import { getOrGenerateWhyAnalysis } from './whyAnalysis.js'
import { getLanguageByCode } from '../src/data/languages.js'

const USER_AGENT = 'WhyHot/1.0 (https://www.whyhot.net)'
const LIMIT = 10
// 핫 판정이 이 주기로 바뀌므로(whyAnalysis 캐시와 같다) 결과 전체의 캐시도 같게 둔다.
const CACHE_TTL_MS = 10 * 60 * 1000
const TRENDING_TTL_MS = 5 * 60 * 1000
const TRENDING_TIMEOUT_MS = 3500
const GEOCODE_GAP_MS = 1100
const INTRO_TIMEOUT_MS = 8000
const WEB_ANSWER_TIMEOUT_MS = 25000
const MAX_QUERY_LENGTH = 80

const PERSON_PROPS = ['P569', 'P570', 'P19', 'P27', 'P106', 'P108', 'P69', 'P166']
const PLACE_PROPS = ['P131', 'P17', 'P571', 'P127', 'P84', 'P1101', 'P2046', 'P2048', 'P1082', 'P856', 'P6375']
const MAX_FACTS = 8
const MAX_VALUES_PER_FACT = 3
// 값이 여러 개여도 하나만 보여줄 속성(공식 웹사이트가 3개씩 나열되거나 주소가 중복되는 것 방지).
const SINGLE_VALUE_PROPS = new Set(['P856', 'P6375', 'P2046', 'P2048', 'P1082', 'P571', 'P569', 'P570', 'P17'])
// 위키데이터 속성 이름이 너무 길어서("다음 행정구역에 위치함") 짧게 덮어쓴다.
const PROP_LABEL_OVERRIDES = {
  P131: { ko: '소재지', en: 'Location', ja: '所在地', zh: '所在地', es: 'Ubicación', fr: 'Emplacement' },
  P17: { ko: '국가', en: 'Country', ja: '国', zh: '国家', es: 'País', fr: 'Pays' },
  P571: { ko: '설립·완공', en: 'Established', ja: '設立', zh: '建立', es: 'Fundación', fr: 'Fondation' },
  P6375: { ko: '주소', en: 'Address', ja: '住所', zh: '地址', es: 'Dirección', fr: 'Adresse' },
  P856: { ko: '웹사이트', en: 'Website', ja: 'ウェブサイト', zh: '网站', es: 'Sitio web', fr: 'Site web' },
  P108: { ko: '소속', en: 'Employer', ja: '勤務先', zh: '雇主', es: 'Empleador', fr: 'Employeur' },
  P69: { ko: '학력', en: 'Education', ja: '学歴', zh: '学历', es: 'Educación', fr: 'Formation' },
  P166: { ko: '수상', en: 'Awards', ja: '受賞', zh: '奖项', es: 'Premios', fr: 'Distinctions' },
}

const IMAGE_MIME = new Set(['image/jpeg', 'image/png', 'image/webp'])
const SKIP_IMAGE_TITLE = /(logo|icon|flag|symbol|signature|commons|wikidata|disambig|ambox|edit|question|folder|portal|stub|blank|pictogram)/i

const cache = new Map()

function sweepCache() {
  const now = Date.now()
  for (const [key, entry] of cache) {
    if (entry.expiresAt <= now) cache.delete(key)
  }
}

function normalizeQuery(q) {
  return String(q || '')
    .trim()
    .replace(/\s+/g, ' ')
    .slice(0, MAX_QUERY_LENGTH)
}

async function getJson(url, timeoutMs = 7000) {
  const response = await fetchWithTimeout(
    url,
    { headers: { 'User-Agent': USER_AGENT, Accept: 'application/json' } },
    timeoutMs,
  )
  if (!response.ok) throw new Error(`요청 실패 (status: ${response.status})`)
  return response.json()
}

function wikiLang(locale) {
  return getLanguageByCode(locale).code
}

// ---------------------------------------------------------------- Wikipedia

/**
 * 위키 문서 후보. exact면 제목이 q인 문서(리다이렉트 따라감: "BTS" → "방탄소년단")만,
 * 아니면 전문 검색 결과 상위 5개.
 */
async function wikiCandidates(lang, q, { exact = false } = {}) {
  const params = new URLSearchParams({
    action: 'query',
    format: 'json',
    ...(exact ? { titles: q } : { generator: 'search', gsrsearch: q, gsrlimit: '5' }),
    prop: 'extracts|pageimages|coordinates|pageprops|description',
    exintro: '1',
    explaintext: '1',
    exsentences: '6',
    exlimit: '5',
    piprop: 'thumbnail',
    pithumbsize: '900',
    pilimit: '5',
    colimit: '5',
    ppprop: 'wikibase_item|disambiguation',
    redirects: '1',
  })
  const data = await getJson(`https://${lang}.wikipedia.org/w/api.php?${params.toString()}`)
  return Object.values(data?.query?.pages || {})
    .sort((a, b) => (a.index || 0) - (b.index || 0))
    .filter((page) => page.missing === undefined)
    .filter((page) => !page.pageprops || page.pageprops.disambiguation === undefined)
}

async function isHuman(qid) {
  if (!qid) return false
  try {
    const params = new URLSearchParams({
      action: 'wbgetclaims',
      format: 'json',
      entity: qid,
      property: 'P31',
    })
    const data = await getJson(`https://www.wikidata.org/w/api.php?${params.toString()}`)
    return (data?.claims?.P31 || []).some((claim) => claim?.mainsnak?.datavalue?.value?.id === 'Q5')
  } catch {
    return false
  }
}

/**
 * 검색어가 가리키는 위키 문서를 찾고 종류를 판별한다:
 * 사람(Wikidata P31=Q5) → person, 좌표가 있으면 place, 나머지 → topic.
 * 제목이 q인 문서(리다이렉트 포함)를 먼저, 없으면 검색 결과 중 제목이 q와 같은 것. 부분 일치("BTS" → "신어BTS",
 * "서울 날씨" → "서울특별시")는 다른 대상이라 위키 문서가 아니라고 본다.
 * 사용자 언어 위키에 없으면 영문 위키로 한 번 더 찾는다(예: 한국어 위키에 없는 해외 인물).
 */
async function findEntity(q, lang) {
  for (const code of lang === 'en' ? ['en'] : [lang, 'en']) {
    const [exact] = await wikiCandidates(code, q, { exact: true }).catch(() => [])
    const page =
      exact ||
      (await wikiCandidates(code, q).catch(() => [])).find(
        (candidate) => compact(candidate.title.replace(/\s*\(.*?\)\s*/g, '')) === compact(q),
      )
    if (!page) continue
    const kind = (await isHuman(page.pageprops?.wikibase_item))
      ? 'person'
      : page.coordinates?.length > 0
        ? 'place'
        : 'topic'
    return { page, kind, activeLang: code }
  }
  return null
}

async function wikiImages(lang, title) {
  try {
    const params = new URLSearchParams({
      action: 'query',
      format: 'json',
      generator: 'images',
      titles: title,
      gimlimit: '40',
      prop: 'imageinfo',
      iiprop: 'url|mime',
      iiurlwidth: '640',
    })
    const data = await getJson(`https://${lang}.wikipedia.org/w/api.php?${params.toString()}`)
    return Object.values(data?.query?.pages || {})
      .map((page) => ({ title: page.title || '', info: page.imageinfo?.[0] }))
      .filter(({ title: fileTitle, info }) => info && IMAGE_MIME.has(info.mime) && !SKIP_IMAGE_TITLE.test(fileTitle))
      .map(({ title: fileTitle, info }) => ({
        type: 'photo',
        title: fileTitle.replace(/^(File|파일|ファイル|文件|Archivo|Fichier):/i, '').replace(/\.[a-z]+$/i, ''),
        url: info.descriptionurl || info.url,
        source: 'Wikimedia',
        picture: info.thumburl || info.url,
        snippet: '',
      }))
  } catch {
    return []
  }
}

/**
 * 같은 파일이 썸네일(…/thumb/a/ab/Name.jpg/900px-Name.jpg)과 원본(…/a/ab/Name.jpg)으로
 * 따로 올라와 중복되어 보이는 걸 막기 위해 URL에서 파일명만 뽑아 비교 키로 쓴다.
 */
function imageFileKey(url) {
  const match = String(url || '').match(/\/(?:thumb\/)?[0-9a-f]\/[0-9a-f]{2}\/([^/?#]+)/i)
  if (!match) return String(url || '')
  try {
    return decodeURIComponent(match[1]).toLowerCase()
  } catch {
    return match[1].toLowerCase()
  }
}

/**
 * 위키 문서에 쓰인 그림이 적을 때(특히 한국어 위키) Wikimedia Commons를 이름으로 검색해 보충한다.
 */
async function commonsImages(q) {
  try {
    const params = new URLSearchParams({
      action: 'query',
      format: 'json',
      generator: 'search',
      gsrsearch: q,
      gsrnamespace: '6',
      gsrlimit: '12',
      prop: 'imageinfo',
      iiprop: 'url|mime',
      iiurlwidth: '640',
    })
    const data = await getJson(`https://commons.wikimedia.org/w/api.php?${params.toString()}`)
    return Object.values(data?.query?.pages || {})
      .sort((a, b) => (a.index || 0) - (b.index || 0))
      .map((page) => ({ title: page.title || '', info: page.imageinfo?.[0] }))
      .filter(({ title, info }) => info && IMAGE_MIME.has(info.mime) && !SKIP_IMAGE_TITLE.test(title))
      .map(({ title, info }) => ({
        type: 'photo',
        title: title.replace(/^File:/i, '').replace(/\.[a-z]+$/i, ''),
        url: info.descriptionurl || info.url,
        source: 'Wikimedia Commons',
        picture: info.thumburl || info.url,
        snippet: '',
      }))
  } catch {
    return []
  }
}

// ----------------------------------------------------------------- Wikidata

function formatTime(value) {
  const match = String(value?.time || '').match(/^[+-]?(\d{4,})-(\d{2})-(\d{2})/)
  if (!match) return ''
  const [, year, month, day] = match
  const precision = Number(value.precision) || 9
  if (precision >= 11 && month !== '00' && day !== '00') return `${year}-${month}-${day}`
  if (precision >= 10 && month !== '00') return `${year}-${month}`
  return String(Number(year))
}

function formatAmount(amount) {
  const number = Number(String(amount).replace('+', ''))
  if (!Number.isFinite(number)) return ''
  return number.toLocaleString('en-US', { maximumFractionDigits: 2 })
}

async function wikidataLabels(ids, lang) {
  const labels = new Map()
  const unique = [...new Set(ids)].filter(Boolean)
  for (let start = 0; start < unique.length; start += 50) {
    const params = new URLSearchParams({
      action: 'wbgetentities',
      format: 'json',
      ids: unique.slice(start, start + 50).join('|'),
      props: 'labels',
      languages: `${lang}|en`,
    })
    const data = await getJson(`https://www.wikidata.org/w/api.php?${params.toString()}`)
    for (const [id, entity] of Object.entries(data?.entities || {})) {
      const label = entity?.labels?.[lang]?.value || entity?.labels?.en?.value
      if (label) labels.set(id, label)
    }
  }
  return labels
}

/**
 * 위키데이터 claim에서 보여줄 사실(생년월일, 소유주, 층수 …)을 뽑는다.
 * 속성 이름·값의 이름은 모두 위키데이터 라벨(해당 언어)을 쓰므로 번역표를 따로 두지 않는다.
 */
async function wikidataFacts(qid, props, lang) {
  if (!qid || props.length === 0) return []
  try {
    const params = new URLSearchParams({ action: 'wbgetentities', format: 'json', ids: qid, props: 'claims' })
    const data = await getJson(`https://www.wikidata.org/w/api.php?${params.toString()}`, 9000)
    const claims = data?.entities?.[qid]?.claims || {}

    const rows = []
    const idsToResolve = []
    for (const prop of props) {
      const list = (claims[prop] || [])
        .filter((claim) => claim?.rank !== 'deprecated' && claim?.mainsnak?.datavalue)
        .sort((a, b) => (b.rank === 'preferred') - (a.rank === 'preferred'))
        .slice(0, SINGLE_VALUE_PROPS.has(prop) ? 1 : MAX_VALUES_PER_FACT)
      if (list.length === 0) continue

      const values = list
        .map((claim) => {
          const datavalue = claim.mainsnak.datavalue
          const value = datavalue.value
          if (datavalue.type === 'wikibase-entityid') {
            idsToResolve.push(value.id)
            return { entity: value.id }
          }
          if (datavalue.type === 'time') return { text: formatTime(value) }
          if (datavalue.type === 'quantity') {
            const unitId = String(value.unit || '').split('/').pop()
            if (/^Q\d+$/.test(unitId)) idsToResolve.push(unitId)
            return { text: formatAmount(value.amount), unit: /^Q\d+$/.test(unitId) ? unitId : '' }
          }
          if (datavalue.type === 'monolingualtext') return { text: value.text }
          if (datavalue.type === 'string') return { text: String(value) }
          return null
        })
        .filter(Boolean)
      if (values.length > 0) rows.push({ prop, values })
    }

    const labels = await wikidataLabels([...props.filter((prop) => rows.some((row) => row.prop === prop)), ...idsToResolve], lang)

    return rows
      .map((row) => {
        const value = row.values
          .map((item) => {
            if (item.entity) return labels.get(item.entity) || ''
            if (item.unit) return `${item.text} ${labels.get(item.unit) || ''}`.trim()
            return item.text || ''
          })
          .filter(Boolean)
          .join(', ')
        const label = PROP_LABEL_OVERRIDES[row.prop]?.[lang] || labels.get(row.prop) || row.prop
        return { prop: row.prop, label: label.charAt(0).toUpperCase() + label.slice(1), value }
      })
      .filter((fact) => fact.value)
      .slice(0, MAX_FACTS)
  } catch {
    return []
  }
}

// ---------------------------------------------------------------- Nominatim

async function geocode(q, lang) {
  try {
    const params = new URLSearchParams({ q, format: 'jsonv2', limit: '1', 'accept-language': lang })
    const results = await getJson(`https://nominatim.openstreetmap.org/search?${params.toString()}`)
    const hit = Array.isArray(results) ? results[0] : null
    if (!hit) return null
    return { lat: Number(hit.lat), lon: Number(hit.lon), address: hit.display_name || '' }
  } catch {
    return null
  }
}

async function reverseGeocode(lat, lon, lang) {
  try {
    const params = new URLSearchParams({
      lat: String(lat),
      lon: String(lon),
      format: 'jsonv2',
      zoom: '18',
      'accept-language': lang,
    })
    const hit = await getJson(`https://nominatim.openstreetmap.org/reverse?${params.toString()}`)
    return hit?.display_name || ''
  } catch {
    return ''
  }
}

function buildMap(lat, lon) {
  if (!Number.isFinite(lat) || !Number.isFinite(lon)) return null
  return {
    lat,
    lon,
    embedUrl: `https://maps.google.com/maps?q=${lat},${lon}&z=16&output=embed`,
    linkUrl: `https://www.google.com/maps?q=${lat},${lon}`,
  }
}

// ------------------------------------------------------------------- 영상

async function fetchVideos(q, region) {
  try {
    const result = await fetchVideosForQueries({ queries: [q], region, relevanceTerms: [q], limit: LIMIT })
    return (result.videos || []).map((video) => ({
      type: 'video',
      title: video.title,
      url: video.url,
      source: video.source,
      picture: video.picture || '',
      snippet: video.snippet || '',
    }))
  } catch {
    return []
  }
}

// ------------------------------------------------------------- 웹 검색 답변

function extractJson(text) {
  const raw = String(text || '')
  const start = raw.indexOf('{')
  const end = raw.lastIndexOf('}')
  if (start < 0 || end <= start) throw new Error('AI 응답을 해석하지 못했습니다.')
  return JSON.parse(raw.slice(start, end + 1))
}

function promptFor(q, language) {
  return `검색어: "${q}". 웹에서 최신 정보를 찾아 ${language}로 정리한다. 찾은 근거에 없는 내용은 지어내지 말고, 확인되지 않으면 "확인되지 않음"이라고 쓴다.
먼저 검색어가 무엇인지 판단해 kind에 "place"(가게·건물·관광지 등 장소) / "person"(공인) / "other" 중 하나를 쓴다.
- place: subtitle에는 주소만(설명 문장 금지. 예: "서울특별시 성동구 아차산로 7"), facts에 종류·운영 시간·연락처·특징 같은 핵심 정보.
- person: 공인(널리 알려진 인물)만 다룬다. 사인(私人)으로 보이거나 검색으로 같은 사람임이 확인되지 않으면 summary를 빈 문자열로 둔다. subtitle에 한 줄 소개, facts에 출생·국적·직업·소속, sections에 주요 경력.
- other: 날씨·환율·시간·순위처럼 실시간 값이면 기준 시각을 summary 첫 문장에 밝히고 facts에 핵심 수치를 넣는다. 그 외에는 무엇인지 소개한다.
meaningful에는 검색어가 의미 있는 대상(사물·사건·인물·장소·실시간 정보 등)을 가리킨다는 근거를 검색에서 찾았으면 true, 아이디·임의의 문자열처럼 못 찾았으면 false를 쓴다.
summary는 "이것이 무엇인지"를 짧고 간결하게 소개하는 1~3문장이고, 이름·핵심 용어·핵심 수치는 **굵게**(별표 두 개) 표시한다. 최근 논란·사건 같은 화제성 소식은 별도로 다루므로 넣지 않는다.
JSON만 반환: {"meaningful":true,"kind":"","title":"","subtitle":"","summary":"1~3문장","facts":[{"label":"","value":""}],"sections":[{"title":"","body":"2~3문장"}],"sources":[{"title":"","url":""}]} (facts 최대 8개, sections 최대 4개, sources는 답의 근거로 실제 검색에서 쓴 페이지만 최대 4개)`
}

async function webAnswer({ q, region, locale, apiKey }) {
  if (!apiKey) throw new Error('OPENAI_API_KEY가 설정되지 않았습니다.')
  const language = getLanguageByCode(locale).label
  const response = await fetchWithTimeout(
    'https://api.openai.com/v1/responses',
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${apiKey}` },
      body: JSON.stringify({
        model: 'gpt-4o-mini',
        tools: [{ type: 'web_search_preview', user_location: { type: 'approximate', country: region } }],
        include: ['web_search_call.action.sources'],
        input: promptFor(q, language),
      }),
    },
    WEB_ANSWER_TIMEOUT_MS,
  )
  const data = await response.json().catch(() => null)
  if (!response.ok) throw new Error(data?.error?.message || `웹 검색 요청 실패 (status: ${response.status})`)

  const message = (data?.output || []).find((item) => item.type === 'message')
  const content = (message?.content || []).find((item) => item.type === 'output_text')
  const parsed = extractJson(content?.text)
  // 웹 검색 도구를 실제로 호출했는지 — 안 불렀다면 모델이 기억으로만 답한 것이라 근거가 없다.
  const searchCalls = (data?.output || []).filter((item) => item.type === 'web_search_call')
  const searched = searchCalls.length > 0

  const stripTracking = (url) => String(url || '').replace(/[?&]utm_source=openai$/, '')
  // 검색에서 실제로 가져온 URL들 — 모델이 sources에 적은 URL이 여기 없으면 지어낸 것으로 보고 버린다.
  const consulted = new Set(
    searchCalls.flatMap((call) => call.action?.sources || []).map((source) => stripTracking(source.url)),
  )

  const seen = new Set()
  const sources = []
  const addSource = (title, url, { verified = false } = {}) => {
    const clean = stripTracking(url)
    if (!/^https?:\/\//.test(clean) || seen.has(clean)) return
    if (verified && !consulted.has(clean)) return
    seen.add(clean)
    sources.push({ title: title || clean, url: clean })
  }
  for (const annotation of content?.annotations || []) {
    if (annotation.type === 'url_citation') addSource(annotation.title, annotation.url)
  }
  for (const source of Array.isArray(parsed.sources) ? parsed.sources : []) {
    addSource(typeof source?.title === 'string' ? source.title.trim() : '', source?.url, { verified: true })
  }

  // 모델이 본문에 "([사이트](url))" 꼴로 출처를 박아 오기도 한다 — 출처 목록으로 옮기고 본문에서는 뺀다.
  const text = (value) =>
    (typeof value === 'string' ? value : '')
      .replace(/\s*\(\s*\[([^\]]*)\]\((https?:[^)\s]+)\)\s*\)/g, (_, label, url) => {
        addSource(label, url)
        return ''
      })
      .replace(/\[([^\]]+)\]\((https?:[^)\s]+)\)/g, (_, label, url) => {
        addSource(label, url)
        return label
      })
      .trim()

  const answer = {
    meaningful: parsed.meaningful !== false,
    kind: parsed.kind === 'place' || parsed.kind === 'person' ? parsed.kind : 'other',
    title: text(parsed.title),
    subtitle: text(parsed.subtitle),
    summary: text(parsed.summary),
    facts: (Array.isArray(parsed.facts) ? parsed.facts : [])
      .map((fact) => ({ label: text(fact?.label), value: text(fact?.value) }))
      .filter((fact) => fact.label && fact.value)
      .slice(0, MAX_FACTS),
    sections: (Array.isArray(parsed.sections) ? parsed.sections : [])
      .map((section) => ({ title: text(section?.title), body: text(section?.body) }))
      .filter((section) => section.title && section.body)
      .slice(0, 4),
  }
  return { ...answer, sources: sources.slice(0, 6), grounded: searched }
}

// ------------------------------------------------------------------- 조합

const compact = (text) => String(text || '').toLowerCase().replace(/[\s\p{P}]/gu, '')

/**
 * 제목이 검색어가 가리키는 대상인지(비슷한 이름의 다른 사람·엉뚱한 브랜드가 아닌지) 거르는 검사. 위키 문서와 웹 답변에 모두 쓴다.
 * 답의 제목이 검색어를 포함하거나, 검색어가 제목을 포함하면서 제목이 충분히 길 때만 통과한다.
 */
function titleMatchesQuery(title, q) {
  const normalizedTitle = compact(title)
  const normalizedQuery = compact(q)
  if (!normalizedTitle || !normalizedQuery) return false
  if (normalizedTitle.includes(normalizedQuery)) return true
  return normalizedQuery.includes(normalizedTitle) && normalizedTitle.length >= normalizedQuery.length * 0.7
}


function emptyIntro(q) {
  return {
    kind: 'topic',
    name: q,
    title: q,
    subtitle: '',
    summary: '',
    facts: [],
    sections: [],
    photos: [],
    map: null,
    sources: [],
    found: false,
  }
}

/**
 * 위키 첫 문단에서 괄호 속 외국어 표기·각주를 걷어내고 앞 두 문장만 남긴다.
 * AI 요약을 못 쓸 때(키 없음·실패)의 대체이며 굵은 표시는 없다.
 */
function plainIntro(extract) {
  let text = String(extract || '').split('\n')[0].replace(/\[[^\]]*\]/g, '')
  for (let previous = ''; previous !== text; ) {
    previous = text
    text = text.replace(/\s*[(（][^()（）]*[)）]/g, '')
  }
  const sentences = text.match(/[^.!?。]+[.!?。]?/g) || [text]
  let result = ''
  for (const sentence of sentences) {
    if (result && (result + sentence).length > 160) break
    result += sentence
    if (result.length >= 60) break
  }
  return result.trim()
}

/**
 * 위키 소개문을 "이게 무엇인지" 1~2문장으로 줄이고 핵심 용어를 **굵게** 표시한다.
 * 위키 첫 문단은 외국어 표기·순위·연혁까지 길게 나와서 그대로 쓰면 읽기 힘들다.
 */
async function shortIntro({ title, extract, locale, apiKey }) {
  const fallback = plainIntro(extract)
  if (!apiKey || !extract) return fallback
  try {
    const language = getLanguageByCode(locale).label
    const data = await callOpenAiJson(
      [
        {
          role: 'system',
          content: `위키 소개문을 ${language}로 "이게 무엇인지(누구인지)"만 1~2문장, 120자 안쪽으로 요약한다.
규칙: 소개문에 있는 사실만 쓴다. 괄호 속 외국어 표기·발음·각주는 뺀다. 순위·재무·연혁 같은 세부는 넣지 않는다. 이름과 무엇인지를 나타내는 핵심 용어는 **굵게**(별표 두 개) 표시한다.
JSON만 반환: {"summary":""}`,
        },
        { role: 'user', content: `대상: ${title}\n\n[위키 소개문]\n${extract}` },
      ],
      apiKey,
      { temperature: 0.2, timeoutMs: INTRO_TIMEOUT_MS },
    )
    const summary = JSON.parse(data?.choices?.[0]?.message?.content || '{}').summary
    return typeof summary === 'string' && summary.trim() ? summary.trim() : fallback
  } catch {
    return fallback
  }
}

/** 소개 ① 위키 문서가 있을 때: 요약 + 위키데이터 사실 + 사진 + (장소면) 지도. */
async function wikiIntro({ entity, lang, locale, apiKey }) {
  const { page, kind, activeLang } = entity
  const qid = page.pageprops?.wikibase_item
  const wikiUrl = `https://${activeLang}.wikipedia.org/wiki/${encodeURIComponent(page.title.replace(/ /g, '_'))}`

  const [facts, images, place, summary] = await Promise.all([
    wikidataFacts(qid, kind === 'place' ? PLACE_PROPS : kind === 'person' ? PERSON_PROPS : [], lang),
    wikiImages(activeLang, page.title),
    kind === 'place' ? geocode(page.title, lang) : Promise.resolve(null),
    shortIntro({ title: page.title, extract: String(page.extract || '').trim(), locale, apiKey }),
  ])

  const photos = []
  const seen = new Set()
  const addPhoto = (photo) => {
    const key = imageFileKey(photo.picture)
    if (!photo.picture || seen.has(key)) return
    seen.add(key)
    photos.push(photo)
  }
  if (page.thumbnail?.source) {
    addPhoto({
      type: 'photo',
      title: page.title,
      url: wikiUrl,
      source: 'Wikipedia',
      picture: page.thumbnail.source,
      snippet: '',
    })
  }
  images.forEach(addPhoto)
  if (photos.length < 6) (await commonsImages(page.title)).forEach(addPhoto)

  const coordinate = page.coordinates?.[0]
  const lat = coordinate?.lat ?? place?.lat
  const lon = coordinate?.lon ?? place?.lon

  // 주소는 제목 아래 부제로 올리고 사실 목록에서는 뺀다(지도 목업의 "주소" 자리).
  const addressFact = facts.find((fact) => fact.prop === 'P6375')
  const shownFacts = facts.filter((fact) => fact.prop !== 'P6375').map(({ label, value }) => ({ label, value }))

  // 위키·지오코딩 어디에도 주소가 없으면 좌표로 주소를 역으로 찾아 부제를 채운다.
  const knownAddress = addressFact?.value || place?.address || ''
  const address =
    kind === 'place' && !knownAddress && !page.description && Number.isFinite(lat)
      ? await reverseGeocode(lat, lon, lang)
      : knownAddress

  return {
    kind,
    name: page.title,
    title: page.title,
    subtitle: kind === 'place' ? address || page.description || '' : page.description || '',
    summary,
    facts: shownFacts,
    sections: [],
    photos: photos.slice(0, 12),
    map: kind === 'place' ? buildMap(lat, lon) : null,
    sources: [{ title: `Wikipedia (${activeLang})`, url: wikiUrl }],
    found: true,
  }
}

/**
 * 소개 ② 위키에 없을 때(날씨, 동네 가게, 덜 알려진 인물 등): 웹 검색 답변.
 * 검색 근거(실제 웹 검색 호출·출처)가 없거나 요약이 비어 있으면 쓰지 않는다 — 모호한 이름에
 * 그럴듯한 대상을 지어내 보여주는 것보다 "찾지 못함"이 낫다. 장소·인물은 이름이 같은 다른
 * 대상을 설명하기 쉬워서 답의 제목이 검색어와 맞는지도 확인한다.
 */
async function webIntro({ q, region, locale, apiKey, lang }) {
  let answer
  try {
    answer = await webAnswer({ q, region, locale, apiKey })
  } catch (error) {
    return { ...emptyIntro(q), error }
  }
  if (!answer.meaningful || !answer.grounded || !answer.summary) return emptyIntro(q)
  if (answer.kind !== 'other' && !titleMatchesQuery(answer.title, q)) return emptyIntro(q)

  // 이름으로 좌표를 못 찾는 가게는 답변에 나온 주소로 찾는다. 번지·건물명까지 붙은 주소는 OSM에 없는
  // 일이 많아서, 안 잡히면 끝 단어를 하나씩 떼며 다시 찾는다(Nominatim은 초당 1회 제한이라 간격을 둔다).
  let located = null
  if (answer.kind === 'place') {
    located = await geocode(q, lang)
    const words = answer.subtitle.split(/\s+/).filter(Boolean)
    for (let count = words.length, tries = 0; !located && count >= 3 && tries < 3; count -= 1, tries += 1) {
      await new Promise((resolve) => setTimeout(resolve, GEOCODE_GAP_MS))
      located = await geocode(words.slice(0, count).join(' '), lang)
    }
  }

  return {
    kind: answer.kind === 'other' ? 'topic' : answer.kind,
    name: answer.title || q,
    title: answer.title || q,
    subtitle: answer.subtitle || located?.address || '',
    summary: answer.summary,
    facts: answer.facts,
    sections: answer.sections,
    photos: [],
    map: located ? buildMap(located.lat, located.lon) : null,
    sources: answer.sources,
    found: true,
  }
}

// ---------------------------------------------------------------- 핫 판정

const trendingMemo = new Map()

function trendingKeywords(geo) {
  const memo = trendingMemo.get(geo)
  if (memo && memo.expiresAt > Date.now()) return memo.promise
  const promise = fetchTrendingNow({ geo, hours: 24 }).then((trends) => trends.map((trend) => trend.keyword))
  trendingMemo.set(geo, { promise, expiresAt: Date.now() + TRENDING_TTL_MS })
  promise.catch(() => trendingMemo.delete(geo))
  return promise
}

/** 검색어가 지금 Google 급상승 목록에 그대로 있는지. 느리거나 실패하면 "아님"으로 본다. */
async function isTrendingNow(q, geo) {
  let timer
  try {
    const keywords = await Promise.race([
      trendingKeywords(geo),
      new Promise((resolve) => {
        timer = setTimeout(() => resolve([]), TRENDING_TIMEOUT_MS)
      }),
    ])
    const key = compact(q)
    return keywords.some((keyword) => compact(keyword) === key)
  } catch {
    return false
  } finally {
    clearTimeout(timer)
  }
}

/** 뉴스 헤드라인 + 급상승 여부로 "지금 주목받는가"와 그 이유를 얻는다. 실패하면 null. */
async function analyzeHot({ q, region, locale, apiKey }) {
  try {
    const trending = await isTrendingNow(q, region)
    return await getOrGenerateWhyAnalysis({ keyword: q, region, locale, mode: 'search', trending }, apiKey)
  } catch {
    return null
  }
}

// ------------------------------------------------------------------- 조합

async function run({ q, region, locale, apiKey }) {
  const lang = wikiLang(locale)

  const hotPromise = analyzeHot({ q, region, locale, apiKey })
  const entity = await findEntity(q, lang)
  const videosPromise = fetchVideos(entity ? entity.page.title : q, region)
  const intro = entity ? await wikiIntro({ entity, lang, locale, apiKey }) : await webIntro({ q, region, locale, apiKey, lang })
  const analysis = await hotPromise

  const materials = analysis?.materials || []
  const news = materials.filter((item) => item.type === 'news')
  if (!intro.found && intro.error && news.length === 0) throw intro.error
  if (!intro.found && !analysis && news.length === 0) throw new Error('조회에 실패했습니다.')

  const isHot = Boolean(analysis?.hot && analysis.summary)

  // 영상: 핫하면 그 사건 영상을 먼저, 이어서 대상 이름 영상. 소개도 없고 핫하지도 않은 검색어는
  // 이름만으로 긁어온 영상이 같은 대상이라는 보장이 없어 붙이지 않는다.
  const nameVideos = intro.found ? await videosPromise : []
  const seenVideos = new Set()
  const videos = [...(isHot ? materials.filter((item) => item.type === 'video') : []), ...nameVideos]
    .filter((video) => !seenVideos.has(video.url) && seenVideos.add(video.url))
    .slice(0, LIMIT)

  return {
    query: q,
    kind: intro.kind,
    title: intro.title,
    subtitle: intro.subtitle,
    summary: intro.summary,
    facts: intro.facts,
    sections: intro.sections,
    photos: intro.photos,
    videos,
    news,
    map: intro.map,
    sources: intro.sources,
    // highlights의 sourceIndexes는 이 payload의 news 순서를 가리킨다.
    hot: isHot ? { summary: analysis.summary, highlights: analysis.highlights } : null,
    found: intro.found || isHot || news.length > 0,
  }
}

/**
 * @param {{ q: string, region?: string, locale?: string, apiKey?: string }} params
 */
export function lookup({ q, region = 'KR', locale = 'ko', apiKey }) {
  const query = normalizeQuery(q)
  if (!query) throw new Error('q가 필요합니다.')
  const geo = String(region).toUpperCase() === 'US' ? 'US' : 'KR'

  sweepCache()
  const key = `${geo}:${locale}:${query.toLowerCase()}`
  const cached = cache.get(key)
  if (cached && cached.expiresAt > Date.now()) return cached.promise

  const promise = run({ q: query, region: geo, locale, apiKey })
  cache.set(key, { promise, expiresAt: Date.now() + CACHE_TTL_MS })
  promise.catch(() => cache.delete(key))
  return promise
}
