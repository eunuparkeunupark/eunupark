import { Settings } from 'lucide-react'

// Matched by BookmarkGrid's dragConfig.cancel, same purpose as
// BookmarkTile's button classes (kept for consistency even though widgets
// are no longer draggable, in case that ever changes again).
export const WIDGET_SETTINGS_BUTTON_CLASS = 'widget-settings-handle'

// Wraps non-bookmark grid items (Clock, SearchBar). Clock and SearchBar are
// pinned in place (static in BookmarkGrid's layout) so there's no drag/
// resize affordance to show here anymore - the only optional chrome is a
// settings button (passed only for widgets that have settings, e.g. Clock).
//
// `containerType: 'inline-size'` turns this div into a CSS container query
// context, so a widget like Clock can size its font with `cqw`/`cqh` units
// that track *this box's* actual pixel size.
function WidgetTile({ isEditMode, onOpenSettings, children }) {
  return (
    <div
      style={{ containerType: 'inline-size' }}
      className="group relative flex h-full w-full items-center justify-center rounded-2xl"
    >
      {children}

      {onOpenSettings && (
        <button
          type="button"
          onMouseDown={(event) => event.stopPropagation()}
          onClick={(event) => {
            event.preventDefault()
            event.stopPropagation()
            onOpenSettings()
          }}
          aria-label="위젯 설정"
          className={`${WIDGET_SETTINGS_BUTTON_CLASS} absolute right-1 top-1 z-10 flex h-5 w-5 items-center justify-center rounded-full bg-black/60 text-white shadow-md transition-opacity hover:bg-purple-500 ${
            isEditMode ? 'opacity-100' : 'opacity-0 group-hover:opacity-100'
          }`}
        >
          <Settings size={11} strokeWidth={2.5} />
        </button>
      )}
    </div>
  )
}

export default WidgetTile
