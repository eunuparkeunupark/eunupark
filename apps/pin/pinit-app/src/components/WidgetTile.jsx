// Wraps non-bookmark grid items (Clock, SearchBar) so they get the same
// widget-edit-mode affordance as BookmarkTile (dashed ring + move cursor)
// without any of the link-navigation or delete-button behavior that only
// makes sense for an actual bookmark.
//
// `containerType: 'inline-size'` turns this div into a CSS container query
// context, so a widget like Clock can size its font with `cqw`/`cqh` units
// that track *this box's* actual pixel size - letting the text visibly
// grow/shrink as the widget is resized, instead of only responding to
// viewport-width breakpoints (which never change during a resize drag).
function WidgetTile({ isEditMode, children }) {
  return (
    <div
      style={{ containerType: 'inline-size' }}
      className={`flex h-full w-full items-center justify-center rounded-2xl transition-colors ${
        isEditMode ? 'cursor-move ring-2 ring-dashed ring-white/50' : ''
      }`}
    >
      {children}
    </div>
  )
}

export default WidgetTile
