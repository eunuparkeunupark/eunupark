import { Settings, X } from 'lucide-react'
import { useLanguage } from '../i18n/LanguageContext'

// Matched by BookmarkGrid's dragConfig.cancel so pressing either button
// never starts a react-grid-layout drag.
export const WIDGET_SETTINGS_BUTTON_CLASS = 'widget-settings-handle'
export const WIDGET_HIDE_BUTTON_CLASS = 'widget-hide-handle'

// Wraps non-bookmark grid items (Clock, SearchBar). They're pinned in place
// (static in BookmarkGrid's layout) so there's no drag/resize affordance to
// show here anymore - the chrome is a settings button (opens the shared
// widget settings panel) and an X button (hides the widget, rather than
// deleting it outright, since it can always be turned back on from that
// same panel). Both mirror BookmarkTile's delete-button visibility rule:
// always visible in edit mode, hover-reveal otherwise.
//
// `containerType: 'inline-size'` turns this div into a CSS container query
// context, so a widget like Clock can size its font with `cqw`/`cqh` units
// that track *this box's* actual pixel size.
function WidgetTile({ isEditMode, onOpenSettings, onHide, children }) {
  const { t } = useLanguage()

  return (
    <div
      style={{ containerType: 'inline-size' }}
      className="group relative flex h-full w-full items-center justify-center rounded-2xl transition-transform duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] will-change-transform [@media(hover:hover)]:hover:z-10 [@media(hover:hover)]:hover:scale-[1.06] active:scale-[1.03]"
    >
      {children}

      <div
        className={`absolute right-1 top-1 z-10 flex items-center gap-1 transition-opacity ${
          isEditMode ? 'opacity-100' : 'opacity-0 group-hover:opacity-100'
        }`}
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
  )
}

export default WidgetTile
