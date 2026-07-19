/**
 * WHYHOT? 메인 워드마크 — public/Logo.png
 * `compact`: 상세 페이지용 (홈 대비 약 0.5배)
 */
function Logo({ compact = false }) {
  return (
    <h1 className="m-0 flex w-full justify-center px-2">
      <img
        src="/Logo.png"
        alt="WHYHOT?"
        className={
          compact
            ? 'h-auto w-[min(60vw,12rem)] object-contain sm:w-[min(50vw,14rem)]'
            : 'h-auto w-[min(88vw,24rem)] object-contain sm:w-[min(85vw,28rem)]'
        }
      />
    </h1>
  )
}

export default Logo
