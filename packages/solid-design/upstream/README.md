# Solid Workbench Design CSS

These styles are copied verbatim from `muze-labs/solid-design` at
`50d9a3f`, with `app.css`, `list-detail.css`, `files-example.css`,
`viewer-example.css`, `bookmarks-example.css` (`examples/bookmarks.css`) and
`documents-example.css` (`examples/documents.css`) refreshed to `4d9d4d7` (`3801b2c`, Files detail vertical space and head layout), and `comments.css`
added from `muze-labs/solid-design` (`src/comments.css`, threaded comments on
native `<details>`/`<summary>`).
The shared source refresh from `81d4968` updates list-detail pane bars and
pivot sizing. Account styles are retained at `81d4968`. Account styles in
`account-example.css` come from `examples/account.css`.
`launcher-example.css` stays at `53ec15b9dedff4c81778158d50a940e25194943b`
until the Launcher adopts the newer shortcut icons. The Launcher grid, navigation, shortcut and wallpaper treatments in
`launcher-example.css` come from `examples/launcher.css`, Profile styles in
`profile-example.css` from `examples/profile.css`, and Preferences styles in
`preferences-example.css` from `examples/preferences-app.css`.

`people-example.css` is retained from `3f99575fe707d081dda1e302e9dd9f60f16e8676`
(`examples/contacts.css`) while People continues to use its `.contact-*` class
names alongside the shared `solid-design` components. See LICENSE. The source
package is private.

The Workbench build emits one shared `www/assets/solid-design.css` from the
component sheets (hoisting `@property` declarations outside `@layer solid-design`)
plus each opted-in app's small example stylesheet. Legacy apps load a scoped
variant for the shared account corner and frame dialogs. When updating, compare the
corresponding HTML patterns, the themed standalone app and embedded views.
