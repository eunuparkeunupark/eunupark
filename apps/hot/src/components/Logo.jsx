/**
 * WHYHOT? 메인 워드마크 — public/Logo.png (가로 약 3배 크기)
 */
function Logo() {
  return (
    <h1 className="m-0 flex w-full justify-center px-2">
      <img
        src="/Logo.png"
        alt="WHYHOT?"
        className="h-auto w-[min(92vw,36rem)] object-contain sm:w-[min(90vw,42rem)]"
      />
    </h1>
  )
}

export default Logo
