import './shared/ui.js';
import { f as fragmentFromHtml, e as edit, c as createLinkAnnotationTag } from './shared/cobalt.js';
import { G as validateFragment } from './shared/data.js';
import { c as cobaltBody } from './shared/cobalt-html.js';

function openNoteEditor(surface, html, fragment) {
  const state = simply.signal(
    fragment === undefined ? fragmentFromHtml(html) : validateFragment(fragment)
  );
  const editor = edit(surface, state);
  return {
    editor,
    createLinkAnnotationTag,
    body: () => cobaltBody(editor.getValue())
  };
}

export { openNoteEditor };
//# sourceMappingURL=note-editor.js.map
