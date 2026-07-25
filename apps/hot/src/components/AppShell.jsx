import SidePromo from './SidePromo'

/**
 * 중앙 max-w-3xl 콘텐츠 + lg 이상에서만 좌우 프리미엄 유도 레일.
 * 레일은 메인 클릭을 가리지 않도록 사이드 칼럼에만 둠.
 */
function AppShell({ children }) {
  return (
    <div className="relative min-h-svh bg-[#faf9f6]">
      <div className="mx-auto grid min-h-svh w-full max-w-[90rem] grid-cols-1 lg:grid-cols-[minmax(0,1fr)_minmax(0,48rem)_minmax(0,1fr)] lg:gap-4 lg:px-4 xl:gap-6">
        <div className="hidden lg:flex lg:justify-end lg:pt-24 lg:pr-1">
          <SidePromo side="left" />
        </div>

        <div className="min-w-0 w-full">{children}</div>

        <div className="hidden lg:flex lg:justify-start lg:pt-24 lg:pl-1">
          <SidePromo side="right" />
        </div>
      </div>
    </div>
  )
}

export default AppShell
