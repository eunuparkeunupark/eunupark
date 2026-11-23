import { APP_VERSION } from '../version'

/**
 * 루트 페이지: min-h-screen, flex column, 배경 #fafafa(공통 규격).
 * footer는 margin-top:auto로 항상 바닥에 붙는다.
 */
function AppShell({ children }) {
  return (
    <div className="flex min-h-svh w-full flex-col bg-wh-bg text-wh-text">
      <div className="w-full flex-1">{children}</div>

      <footer className="mt-auto px-7 pt-4 pb-5 text-right font-serif text-base leading-[1.5] tracking-[0.01em] text-wh-footer [font-variant-numeric:tabular-nums]">
        <p className="m-0">Ver. {APP_VERSION}</p>
        <p className="m-0">
          Made By <span className="border-b border-wh-footer pb-px">Eunu Park</span>
        </p>
      </footer>
    </div>
  )
}

export default AppShell
