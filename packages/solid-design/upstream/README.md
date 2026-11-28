# Solid Workbench Design CSS

These styles are copied verbatim from `muze-labs/solid-design` at
`3f99575fe707d081dda1e302e9dd9f60f16e8676`. The component files come from
`src/`. The People card and editor styles in `people-example.css` come
from `examples/contacts.css`. The Launcher grid, navigation, shortcut and
wallpaper treatments in `launcher-example.css` come from `examples/launcher.css`. See LICENSE. The source package is private.

The Workbench build combines the sheets into one local stylesheet per opted-in app.
When updating, compare the corresponding HTML patterns, the themed
standalone app and the embedded picker. People owns its data and commands.
