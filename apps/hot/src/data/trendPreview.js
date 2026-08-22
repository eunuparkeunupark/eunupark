/**
 * 트렌드 하나에 붙일 "왜 핫한지" 미니 미리보기 한 줄.
 * Circle 뷰 버블과 리스트 뷰 hover 미리보기가 공유한다.
 */
export function whySnippet(trend) {
  if (trend?.newsHeadline) return trend.newsHeadline
  const firstNewsTitle = Array.isArray(trend?.newsItems)
    ? trend.newsItems.find((item) => item?.title)?.title
    : null
  if (firstNewsTitle) return firstNewsTitle
  if (trend?.newsContext) return trend.newsContext
  if (Array.isArray(trend?.relatedQueries) && trend.relatedQueries.length > 0) {
    return trend.relatedQueries.slice(0, 3).join(' · ')
  }
  return ''
}
