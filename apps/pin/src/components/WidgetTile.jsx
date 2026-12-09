import { Settings, X } from 'lucide-react'
import { useLanguage } from '../i18n/LanguageContext'

export const WIDGET_SETTINGS_BUTTON_CLASS = 'widget-settings-handle'
export const WIDGET_HIDE_BUTTON_CLASS = 'widget-hide-handle'

// `compact` shrinks the hover/hit chrome to hug the content (used by the
// clock) instead of filling the whole grid cell — so the clock doesn't feel
// like a giant invisible button across the screen.
function WidgetTile({ isEditMode, onOpenSettings, onHide, compact = false, children }) {
  const { t } = useLanguage()

  return (
    <div className="relative flex h-full w-full items-center justify-center">
      <div
        style={{ containerType: 'inline-size' }}
        className={`pin-widget group relative flex items-center justify-center transition-transform duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] will-change-transform [@media(hover:hover)]:hover:z-10 [@media(hover:hover)]:hover:scale-[1.04] active:scale-[1.02] ${
          compact
            ? 'h-auto max-h-full w-[min(100%,20rem)] max-w-full px-2 py-1 sm:w-[min(100%,24rem)]'
            : 'h-full w-full'
        }`}
      >
        {children}

        <div
          className={`absolute z-10 flex items-center gap-1 transition-opacity ${
            compact ? 'right-0 top-0' : 'right-1 top-1'
          } ${isEditMode ? 'opacity-100' : 'opacity-0 group-hover:opacity-100'}`}
        >
          <button
            type="button"
            onMouseDown={(event) => event.stopPropagation()}
            onClick={(event) => {
              event.preventDefault()
              event.stopPropagation()
              onOpenSettings()
            }}
            aria-label={t.widgetSettingsAria}
            className={`${WIDGET_SETTINGS_BUTTON_CLASS} flex h-5 w-5 items-center justify-center rounded-full bg-black/60 text-white shadow-md transition-colors hover:bg-neutral-500`}
          >
            <Settings size={11} strokeWidth={2.5} />
          </button>

          <button
            type="button"
            onMouseDown={(event) => event.stopPropagation()}
            onClick={(event) => {
              event.preventDefault()
              event.stopPropagation()
              onHide()
            }}
            aria-label={t.hideWidget}
            className={`${WIDGET_HIDE_BUTTON_CLASS} flex h-5 w-5 items-center justify-center rounded-full bg-black/60 text-white shadow-md transition-colors hover:bg-red-500`}
          >
            <X size={12} strokeWidth={3} />
          </button>
        </div>
      </div>
    </div>
  )
}

export default WidgetTile
