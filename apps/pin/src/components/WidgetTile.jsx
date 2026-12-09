import { Settings, X } from 'lucide-react'
import { useLanguage } from '../i18n/LanguageContext'

export const WIDGET_SETTINGS_BUTTON_CLASS = 'widget-settings-handle'
export const WIDGET_HIDE_BUTTON_CLASS = 'widget-hide-handle'

// Fills its grid cells; content scales with the widget's size (container
// queries), so resizing the widget in edit mode resizes what's inside.
function WidgetTile({ isEditMode, onOpenSettings, onHide, children }) {
  const { t } = useLanguage()

  return (
    <div className="relative flex h-full w-full items-center justify-center">
      <div
        style={{ containerType: 'size' }}
        className={`pin-widget group relative flex h-full w-full items-center justify-center transition-transform duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] ${
          isEditMode ? '' : '[@media(hover:hover)]:hover:scale-[1.02]'
        }`}
      >
        {children}

        <div
          className={`absolute right-1 top-1 z-10 flex items-center gap-1 transition-opacity ${isEditMode ? 'opacity-100' : 'pointer-events-none invisible opacity-0'}`}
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
