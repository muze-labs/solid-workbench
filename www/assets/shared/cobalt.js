function getJoinOffsetAfterSeparator(first, second, separator) {
    if (separator.length > 0) {
        return first.text.length + separator.length;
    }
    if (first.text.endsWith("\n")) {
        return first.text.length;
    }
    if (second.text.startsWith("\n")) {
        return first.text.length + 1;
    }
    return first.text.length;
}
function getNextOrder(fragment) {
    if (fragment.annotations.length === 0) {
        return 1;
    }
    return Math.max(...fragment.annotations.map(annotation => annotation.order)) + 1;
}
function addAnnotation(fragment, range, tag) {
    const [start, end] = range;
    if (end <= start) {
        return null;
    }
    const annotation = {
        range: [start, end],
        tag,
        order: getNextOrder(fragment)
    };
    fragment.annotations.push(annotation);
    return annotation;
}
function insertText(fragment, offset, text, options = {}) {
    if (text.length === 0) {
        return;
    }
    const normalizedOffset = clamp(offset, 0, fragment.text.length);
    const growAtEnd = options.growAtEnd ?? true;
    const delta = text.length;
    fragment.text =
        fragment.text.slice(0, normalizedOffset) +
            text +
            fragment.text.slice(normalizedOffset);
    for (const annotation of fragment.annotations) {
        let [start, end] = annotation.range;
        if (normalizedOffset <= start) {
            start += delta;
            end += delta;
        }
        else if (normalizedOffset < end ||
            (growAtEnd && normalizedOffset === end)) {
            end += delta;
        }
        annotation.range = [start, end];
    }
}
function deleteRange(fragment, startOffset, endOffset) {
    const start = clamp(startOffset, 0, fragment.text.length);
    const end = clamp(endOffset, 0, fragment.text.length);
    if (end <= start) {
        return;
    }
    fragment.text =
        fragment.text.slice(0, start) +
            fragment.text.slice(end);
    fragment.annotations = mergeAdjacentMatchingAnnotations(fragment.annotations
        .map(annotation => {
        const [annotationStart, annotationEnd] = annotation.range;
        return {
            ...annotation,
            range: [
                transformDeletedOffset(annotationStart, start, end),
                transformDeletedOffset(annotationEnd, start, end)
            ]
        };
    })
        .filter(annotation => annotation.range[1] > annotation.range[0]));
}
function sliceFragment(fragment, startOffset, endOffset) {
    const start = clamp(startOffset, 0, fragment.text.length);
    const end = clamp(endOffset, 0, fragment.text.length);
    if (end <= start) {
        return {
            text: "",
            annotations: []
        };
    }
    return {
        text: fragment.text.slice(start, end),
        annotations: fragment.annotations
            .map(annotation => {
            const annotationStart = Math.max(annotation.range[0], start);
            const annotationEnd = Math.min(annotation.range[1], end);
            if (annotationEnd <= annotationStart) {
                return null;
            }
            return {
                ...annotation,
                range: [
                    annotationStart - start,
                    annotationEnd - start
                ]
            };
        })
            .filter((annotation) => annotation !== null)
    };
}
function insertFragment(fragment, offset, inserted, options = {}) {
    const normalizedOffset = clamp(offset, 0, fragment.text.length);
    if (inserted.text.length === 0) {
        return;
    }
    const maxOrder = getNextOrder(fragment) - 1;
    insertText(fragment, normalizedOffset, inserted.text, options);
    const sortedAnnotations = [...inserted.annotations].sort((a, b) => {
        if (a.order !== b.order) {
            return a.order - b.order;
        }
        if (a.range[0] !== b.range[0]) {
            return a.range[0] - b.range[0];
        }
        return a.range[1] - b.range[1];
    });
    for (let i = 0; i < sortedAnnotations.length; i++) {
        const annotation = sortedAnnotations[i];
        fragment.annotations.push({
            ...annotation,
            range: [
                annotation.range[0] + normalizedOffset,
                annotation.range[1] + normalizedOffset
            ],
            order: maxOrder + i + 1
        });
    }
    fragment.annotations = mergeAdjacentMatchingAnnotations(fragment.annotations);
}
function splitFragment(fragment, offset) {
    const splitOffset = clamp(offset, 0, fragment.text.length);
    const before = {
        text: fragment.text.slice(0, splitOffset),
        annotations: []
    };
    const after = {
        text: fragment.text.slice(splitOffset),
        annotations: []
    };
    for (const annotation of fragment.annotations) {
        const [start, end] = annotation.range;
        const beforeStart = start;
        const beforeEnd = Math.min(end, splitOffset);
        if (beforeEnd > beforeStart) {
            before.annotations.push({
                ...annotation,
                range: [beforeStart, beforeEnd]
            });
        }
        const afterStart = Math.max(start, splitOffset) - splitOffset;
        const afterEnd = end - splitOffset;
        if (afterEnd > afterStart) {
            after.annotations.push({
                ...annotation,
                range: [afterStart, afterEnd]
            });
        }
    }
    return { before, after };
}
function concatFragments(first, second, separator = "") {
    const joinOffset = getJoinOffsetAfterSeparator(first, second, separator);
    const secondOffset = first.text.length + separator.length;
    return {
        fragment: {
            text: first.text + separator + second.text,
            annotations: mergeAdjacentMatchingAnnotations([
                ...first.annotations.map(annotation => ({
                    ...annotation,
                    range: [...annotation.range]
                })),
                ...second.annotations.map(annotation => ({
                    ...annotation,
                    range: [
                        annotation.range[0] + secondOffset,
                        annotation.range[1] + secondOffset
                    ]
                }))
            ])
        },
        joinOffset
    };
}
function joinFragments(first, second) {
    return concatFragments(first, second, needsJoinSeparator(first, second) ? "\n" : "");
}
function mergeAdjacentMatchingAnnotations(annotations) {
    const sorted = [...annotations].sort((a, b) => {
        if (a.order !== b.order) {
            return a.order - b.order;
        }
        if (a.tag !== b.tag) {
            return a.tag.localeCompare(b.tag);
        }
        if (a.range[0] !== b.range[0]) {
            return a.range[0] - b.range[0];
        }
        return a.range[1] - b.range[1];
    });
    const merged = [];
    for (const annotation of sorted) {
        const previous = merged[merged.length - 1];
        if (previous &&
            previous.order === annotation.order &&
            previous.tag === annotation.tag &&
            previous.range[1] === annotation.range[0]) {
            previous.range = [
                previous.range[0],
                annotation.range[1]
            ];
        }
        else {
            merged.push({
                ...annotation,
                range: [...annotation.range]
            });
        }
    }
    return merged;
}
function needsJoinSeparator(first, second) {
    if (first.text.length === 0 || second.text.length === 0) {
        return false;
    }
    return (!first.text.endsWith("\n") &&
        !second.text.startsWith("\n"));
}
function transformDeletedOffset(offset, deleteStart, deleteEnd) {
    if (offset <= deleteStart) {
        return offset;
    }
    if (offset >= deleteEnd) {
        return offset - (deleteEnd - deleteStart);
    }
    return deleteStart;
}
function clamp(value, min, max) {
    return Math.max(min, Math.min(max, value));
}

class InsertTextCommand {
    offset;
    text;
    options;
    constructor(offset, text, options = {}) {
        this.offset = offset;
        this.text = text;
        this.options = options;
    }
    apply(fragment) {
        insertText(fragment, this.offset, this.text, this.options);
    }
}
class InsertFragmentCommand {
    offset;
    fragmentToInsert;
    options;
    constructor(offset, fragmentToInsert, options = {}) {
        this.offset = offset;
        this.fragmentToInsert = fragmentToInsert;
        this.options = options;
    }
    apply(fragment) {
        insertFragment(fragment, this.offset, this.fragmentToInsert, this.options);
    }
}
class DeleteRangeCommand {
    startOffset;
    endOffset;
    constructor(startOffset, endOffset) {
        this.startOffset = startOffset;
        this.endOffset = endOffset;
    }
    apply(fragment) {
        deleteRange(fragment, this.startOffset, this.endOffset);
    }
}
class AddAnnotationCommand {
    range;
    tag;
    constructor(range, tag) {
        this.range = range;
        this.tag = tag;
    }
    apply(fragment) {
        addAnnotation(fragment, this.range, this.tag);
    }
}
function applyCommands(fragment, commands) {
    for (const command of commands) {
        command.apply(fragment);
    }
}

class AnnotationRegistry {
    definitions = new Map();
    register(definition) {
        this.definitions.set(definition.name, definition);
    }
    get(name) {
        return this.definitions.get(name);
    }
    getAll() {
        return Array.from(this.definitions.values());
    }
    findByShortcut(event) {
        const key = shortcutFromKeyboardEvent(event);
        return this.getAll().find(definition => definition.shortcut?.toLowerCase() === key);
    }
    findByTag(tag) {
        const trimmed = tag.trim();
        for (const definition of this.definitions.values()) {
            if (trimmed === definition.tag) {
                return {
                    name: definition.name,
                    enabled: true,
                    tag: definition.tag,
                    closeTag: createHtmlCloseTag(definition.tag),
                    priority: definition.priority ?? 100
                };
            }
            if (trimmed === createInverseAnnotationTag(definition.tag)) {
                return {
                    name: definition.name,
                    enabled: false,
                    priority: definition.priority ?? 100
                };
            }
        }
        return null;
    }
}
const defaultRegistry = new AnnotationRegistry();
defaultRegistry.register({
    name: "__selection",
    tag: '<span data-cobalt-selection="true">',
    priority: -100,
    supportsPending: false
});
defaultRegistry.register({
    name: "link",
    tag: "<a>",
    priority: 0,
    shortcut: "Ctrl+K",
    supportsPending: false
});
defaultRegistry.register({
    name: "underline",
    tag: "<u>",
    priority: 10,
    shortcut: "Ctrl+U",
    supportsPending: true
});
defaultRegistry.register({
    name: "em",
    tag: "<em>",
    priority: 20,
    shortcut: "Ctrl+I",
    supportsPending: true
});
defaultRegistry.register({
    name: "strong",
    tag: "<strong>",
    priority: 30,
    shortcut: "Ctrl+B",
    supportsPending: true
});
function parseAnnotationTag(tag, registry = defaultRegistry) {
    const trimmed = tag.trim();
    const registryMatch = registry.findByTag(trimmed);
    if (registryMatch) {
        return registryMatch;
    }
    if (isOpeningTag(trimmed, "a")) {
        return {
            name: "link",
            enabled: true,
            tag: trimmed,
            closeTag: createHtmlCloseTag(trimmed),
            priority: registry.get("link")?.priority ?? 0
        };
    }
    if (isClosingTag(trimmed, "a")) {
        return {
            name: "link",
            enabled: false,
            priority: registry.get("link")?.priority ?? 0
        };
    }
    if (isCobaltSelectionOpeningTag(trimmed)) {
        return {
            name: "__selection",
            enabled: true,
            tag: trimmed,
            closeTag: createHtmlCloseTag(trimmed),
            priority: registry.get("__selection")?.priority ?? -100
        };
    }
    return null;
}
function createAnnotationTag(name, enabled, registry = defaultRegistry) {
    const definition = registry.get(name);
    if (!definition) {
        throw new Error(`Unknown annotation type: ${name}`);
    }
    return enabled
        ? definition.tag
        : createInverseAnnotationTag(definition.tag);
}
function createLinkAnnotationTag(href) {
    return `<a href="${escapeAttribute(href)}">`;
}
function createInverseAnnotationTag(openingTag) {
    const trimmed = openingTag.trim();
    if (!trimmed.startsWith("<") || trimmed.startsWith("</")) {
        throw new Error(`Expected opening annotation tag: ${openingTag}`);
    }
    return `</${trimmed.slice(1)}`;
}
function createHtmlCloseTag(tag) {
    const tagName = getTagName(tag);
    if (!tagName) {
        throw new Error(`Could not determine tag name: ${tag}`);
    }
    return `</${tagName}>`;
}
function getTagName(tag) {
    const match = tag.trim().match(/^<\/?\s*([^\s>/]+)/);
    return match?.[1] ?? null;
}
function isOpeningTag(tag, tagName) {
    return new RegExp(`^<${tagName}(?:\\s[^>]*)?>$`, "i").test(tag);
}
function isClosingTag(tag, tagName) {
    return new RegExp(`^</${tagName}(?:\\s[^>]*)?>$`, "i").test(tag);
}
function isCobaltSelectionOpeningTag(tag) {
    return /^<span\s[^>]*data-cobalt-selection=["']true["'][^>]*>$/i.test(tag);
}
function shortcutFromKeyboardEvent(event) {
    const parts = [];
    if (event.ctrlKey) {
        parts.push("ctrl");
    }
    if (event.metaKey) {
        parts.push("meta");
    }
    if (event.altKey) {
        parts.push("alt");
    }
    if (event.shiftKey) {
        parts.push("shift");
    }
    parts.push(event.key.toLowerCase());
    return parts.join("+");
}
function escapeAttribute(value) {
    return value
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;");
}

function createEditorState() {
    return {
        pending: {}
    };
}
function buildPendingAnnotations(state, start, end, registry = defaultRegistry) {
    const result = [];
    for (const name of Object.keys(state.pending)) {
        const enabled = state.pending[name];
        if (enabled === undefined) {
            continue;
        }
        result.push({
            start,
            end,
            tag: createAnnotationTag(name, enabled, registry)
        });
    }
    return result;
}
function clearPendingAnnotations(state) {
    for (const name of Object.keys(state.pending)) {
        delete state.pending[name];
    }
}

const COBALT_CLIPBOARD_MIME = "application/x-cobalt-fragment+json";
const COBALT_NOTEBOOK_CLIPBOARD_MIME = "application/x-cobalt-notebook-fragments+json";
function writeFragmentToClipboard(clipboardData, fragment) {
    clipboardData.setData("text/plain", fragment.text);
    clipboardData.setData(COBALT_CLIPBOARD_MIME, JSON.stringify(fragment));
}
function writeFragmentsToClipboard(clipboardData, fragments) {
    const normalized = fragments.map(normalizeClipboardFragment);
    clipboardData.setData("text/plain", normalized.map(fragment => fragment.text).join("\n"));
    clipboardData.setData(COBALT_NOTEBOOK_CLIPBOARD_MIME, JSON.stringify({ fragments: normalized }));
    if (normalized.length === 1) {
        clipboardData.setData(COBALT_CLIPBOARD_MIME, JSON.stringify(normalized[0]));
    }
}
function readFragmentFromClipboard(clipboardData) {
    const serialized = clipboardData.getData(COBALT_CLIPBOARD_MIME);
    if (serialized) {
        const parsed = JSON.parse(serialized);
        return normalizeClipboardFragment(parsed);
    }
    return {
        text: clipboardData.getData("text/plain"),
        annotations: []
    };
}
function readFragmentsFromClipboard(clipboardData) {
    const serialized = clipboardData.getData(COBALT_NOTEBOOK_CLIPBOARD_MIME);
    if (serialized) {
        const parsed = JSON.parse(serialized);
        if (Array.isArray(parsed.fragments)) {
            return parsed.fragments
                .map(fragment => normalizeClipboardFragment(fragment))
                .filter(fragment => fragment.text.length > 0);
        }
    }
    const fragment = readFragmentFromClipboard(clipboardData);
    return fragment.text.length > 0
        ? [fragment]
        : [];
}
function getClipboardFragment(fragment, start, end) {
    return sliceFragment(fragment, start, end);
}
function normalizeClipboardFragment(fragment) {
    const text = typeof fragment.text === "string"
        ? fragment.text
        : "";
    const annotations = Array.isArray(fragment.annotations)
        ? fragment.annotations
            .filter(annotation => Array.isArray(annotation.range) &&
            annotation.range.length === 2 &&
            typeof annotation.range[0] === "number" &&
            typeof annotation.range[1] === "number" &&
            typeof annotation.tag === "string" &&
            typeof annotation.order === "number")
            .map(annotation => ({
            range: [
                Math.max(0, Math.min(text.length, annotation.range[0])),
                Math.max(0, Math.min(text.length, annotation.range[1]))
            ],
            tag: annotation.tag,
            order: annotation.order
        }))
            .filter(annotation => annotation.range[1] > annotation.range[0])
        : [];
    return {
        text,
        annotations
    };
}

function createEmptyState() {
    return {};
}
function getEffectiveState(annotations, offset) {
    const state = createEmptyState();
    const activeAnnotations = annotations
        .filter(annotation => offset >= annotation.range[0] &&
        offset < annotation.range[1])
        .sort((a, b) => a.order - b.order);
    for (const annotation of activeAnnotations) {
        applyAnnotationToState(state, annotation.tag);
    }
    return state;
}
function getTypingEffectiveState(annotations, offset) {
    const state = createEmptyState();
    const activeAnnotations = annotations
        .filter(annotation => {
        const [start, end] = annotation.range;
        return start < offset && offset <= end;
    })
        .sort((a, b) => a.order - b.order);
    for (const annotation of activeAnnotations) {
        applyAnnotationToState(state, annotation.tag);
    }
    return state;
}
function generateRuns(fragment) {
    const boundaries = new Set();
    boundaries.add(0);
    boundaries.add(fragment.text.length);
    for (const annotation of fragment.annotations) {
        boundaries.add(annotation.range[0]);
        boundaries.add(annotation.range[1]);
    }
    const sortedBoundaries = Array
        .from(boundaries)
        .filter(boundary => boundary >= 0 &&
        boundary <= fragment.text.length)
        .sort((a, b) => a - b);
    const runs = [];
    for (let i = 0; i < sortedBoundaries.length - 1; i++) {
        const start = sortedBoundaries[i];
        const end = sortedBoundaries[i + 1];
        if (start === end) {
            continue;
        }
        runs.push({
            start,
            end,
            state: getEffectiveState(fragment.annotations, start)
        });
    }
    return mergeAdjacentRuns(runs);
}
function stateEquals(a, b) {
    const aKeys = Object.keys(a).sort();
    const bKeys = Object.keys(b).sort();
    if (aKeys.length !== bKeys.length) {
        return false;
    }
    for (let i = 0; i < aKeys.length; i++) {
        const key = aKeys[i];
        if (key !== bKeys[i]) {
            return false;
        }
        if (a[key].tag !== b[key].tag ||
            a[key].priority !== b[key].priority) {
            return false;
        }
    }
    return true;
}
function mergeAdjacentRuns(runs) {
    if (runs.length === 0) {
        return [];
    }
    const merged = [
        {
            start: runs[0].start,
            end: runs[0].end,
            state: copyState(runs[0].state)
        }
    ];
    for (let i = 1; i < runs.length; i++) {
        const current = runs[i];
        const previous = merged[merged.length - 1];
        if (previous.end === current.start &&
            stateEquals(previous.state, current.state)) {
            previous.end = current.end;
        }
        else {
            merged.push({
                start: current.start,
                end: current.end,
                state: copyState(current.state)
            });
        }
    }
    return merged;
}
function copyState(state) {
    return Object.fromEntries(Object.entries(state).map(([key, value]) => [
        key,
        { ...value }
    ]));
}
function applyAnnotationToState(state, tag) {
    const parsed = parseAnnotationTag(tag);
    if (!parsed) {
        return;
    }
    if (!parsed.enabled) {
        delete state[parsed.name];
        return;
    }
    if (!parsed.tag) {
        return;
    }
    state[parsed.name] = {
        name: parsed.name,
        tag: parsed.tag,
        priority: parsed.priority
    };
}

function render(fragment) {
    const runs = generateRuns(fragment);
    let html = "";
    let openTags = [];
    for (const run of runs) {
        const nextTags = getRenderTags(run.state);
        const sharedPrefixLength = getSharedPrefixLength(openTags, nextTags);
        for (let i = openTags.length - 1; i >= sharedPrefixLength; i--) {
            html += openTags[i].close;
        }
        for (let i = sharedPrefixLength; i < nextTags.length; i++) {
            html += nextTags[i].open;
        }
        html += escapeHtml(fragment.text.slice(run.start, run.end));
        openTags = nextTags;
    }
    for (let i = openTags.length - 1; i >= 0; i--) {
        html += openTags[i].close;
    }
    return appendTrailingNewlineSentinel(fragment, html);
}
function appendTrailingNewlineSentinel(fragment, html) {
    if (!fragment.text.endsWith("\n")) {
        return html;
    }
    return `${html}<span data-cobalt-sentinel="true">\u200B</span>`;
}
function getRenderTags(state) {
    return Object
        .values(state)
        .sort(compareActiveAnnotations)
        .map(annotation => ({
        key: `${annotation.name}:${annotation.tag}`,
        open: annotation.tag,
        close: createHtmlCloseTag(annotation.tag)
    }));
}
function compareActiveAnnotations(a, b) {
    if (a.priority !== b.priority) {
        return a.priority - b.priority;
    }
    return a.name.localeCompare(b.name);
}
function getSharedPrefixLength(current, next) {
    const length = Math.min(current.length, next.length);
    for (let i = 0; i < length; i++) {
        if (current[i].key !== next[i].key) {
            return i;
        }
    }
    return length;
}
function escapeHtml(text) {
    return text
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;");
}

function getTextNodes(root) {
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    const nodes = [];
    let current = walker.nextNode();
    while (current) {
        const text = current;
        if (!isSentinelTextNode(text)) {
            nodes.push(text);
        }
        current = walker.nextNode();
    }
    return nodes;
}
function getOffset(root, targetNode, targetOffset) {
    const result = getOffsetFromPosition(root, targetNode, targetOffset);
    return result ?? getTextLength(root);
}
function getDomPosition(root, offset) {
    const textNodes = getTextNodes(root);
    if (textNodes.length === 0) {
        return {
            node: root,
            offset: 0
        };
    }
    let currentOffset = 0;
    for (const node of textNodes) {
        const length = node.textContent?.length ?? 0;
        if (offset <= currentOffset + length) {
            return {
                node,
                offset: offset - currentOffset
            };
        }
        currentOffset += length;
    }
    const lastNode = textNodes[textNodes.length - 1];
    return {
        node: lastNode,
        offset: lastNode.textContent?.length ?? 0
    };
}
function getSelectionRange(root) {
    const selection = window.getSelection();
    if (!selection || selection.rangeCount === 0) {
        return null;
    }
    const range = selection.getRangeAt(0);
    if (!root.contains(range.startContainer) ||
        !root.contains(range.endContainer)) {
        return null;
    }
    const start = getOffset(root, range.startContainer, range.startOffset);
    const end = getOffset(root, range.endContainer, range.endOffset);
    return {
        start: Math.min(start, end),
        end: Math.max(start, end)
    };
}
function setSelectionRange(root, start, end) {
    const startPosition = getDomPosition(root, start);
    const endPosition = getDomPosition(root, end);
    const range = document.createRange();
    range.setStart(startPosition.node, startPosition.offset);
    range.setEnd(endPosition.node, endPosition.offset);
    const selection = window.getSelection();
    if (!selection) {
        return false;
    }
    selection.removeAllRanges();
    selection.addRange(range);
    return true;
}
function getCaretClientRect(root, offset) {
    const textLength = getTextLength(root);
    if (offset === textLength) {
        const sentinel = getSentinelTextNode(root);
        if (sentinel) {
            const sentinelRect = getTextNodeCaretRect(sentinel, 0);
            if (sentinelRect) {
                return sentinelRect;
            }
        }
    }
    const position = getDomPosition(root, offset);
    const range = document.createRange();
    range.setStart(position.node, position.offset);
    range.collapse(true);
    const rect = firstRect(range);
    if (rect) {
        return rect;
    }
    return getMarkerRect(root, range);
}
function isOffsetOnFirstVisualLine(root, offset, tolerance = 3) {
    const current = getCaretClientRect(root, offset);
    const first = getCaretClientRect(root, 0);
    if (!current || !first) {
        return false;
    }
    return current.top <= first.top + tolerance;
}
function isOffsetOnLastVisualLine(root, offset, textLength, tolerance = 3) {
    const current = getCaretClientRect(root, offset);
    const last = getCaretClientRect(root, textLength);
    if (!current || !last) {
        return false;
    }
    return current.bottom >= last.bottom - tolerance;
}
function getOffsetAtPoint(root, x, y) {
    const nearestOffset = getNearestCaretOffset(root, x, y);
    if (nearestOffset !== null) {
        return nearestOffset;
    }
    const position = getDomPositionFromPoint(x, y);
    if (!position || !root.contains(position.node)) {
        return getNearestBoundaryOffset(root, y);
    }
    return getOffset(root, position.node, position.offset);
}
function getWordRangeAtPoint(root, x, y) {
    const offset = getOffsetAtPoint(root, x, y);
    const text = getRootText(root);
    return getWordRange(text, offset);
}
function getParagraphRangeAtPoint(root, x, y) {
    const offset = getOffsetAtPoint(root, x, y);
    const text = getRootText(root);
    return getParagraphRange(text, offset);
}
function getWordRange(text, offset) {
    if (text.length === 0) {
        return { start: 0, end: 0 };
    }
    const clampedOffset = Math.max(0, Math.min(offset, text.length));
    let index = clampedOffset;
    if (index === text.length || !isWordCharacter(text[index])) {
        index = Math.max(0, index - 1);
    }
    if (!isWordCharacter(text[index])) {
        return {
            start: clampedOffset,
            end: clampedOffset
        };
    }
    let start = index;
    let end = index + 1;
    while (start > 0 && isWordCharacter(text[start - 1])) {
        start--;
    }
    while (end < text.length && isWordCharacter(text[end])) {
        end++;
    }
    return { start, end };
}
function getParagraphRange(text, offset) {
    const clampedOffset = Math.max(0, Math.min(offset, text.length));
    let start = clampedOffset;
    let end = clampedOffset;
    while (start > 0 && text[start - 1] !== "\n") {
        start--;
    }
    while (end < text.length && text[end] !== "\n") {
        end++;
    }
    return { start, end };
}
function isWordCharacter(character) {
    return character !== undefined && /[\p{L}\p{N}_]/u.test(character);
}
function getRootText(root) {
    return getTextNodes(root)
        .map(node => node.textContent ?? "")
        .join("");
}
function getNearestCaretOffset(root, x, y) {
    const textLength = getTextLength(root);
    let best = null;
    for (let offset = 0; offset <= textLength; offset++) {
        const rect = getCaretClientRect(root, offset);
        if (!rect) {
            continue;
        }
        const verticalDistance = getVerticalDistanceToRect(y, rect);
        const horizontalDistance = Math.abs(x - rect.left);
        if (!best ||
            verticalDistance < best.verticalDistance ||
            (verticalDistance === best.verticalDistance &&
                horizontalDistance < best.horizontalDistance)) {
            best = {
                offset,
                verticalDistance,
                horizontalDistance
            };
        }
    }
    return best?.offset ?? null;
}
function getVerticalDistanceToRect(y, rect) {
    if (y >= rect.top && y <= rect.bottom) {
        return 0;
    }
    return Math.min(Math.abs(y - rect.top), Math.abs(y - rect.bottom));
}
function getDomPositionFromPoint(x, y) {
    const doc = document;
    if (doc.caretPositionFromPoint) {
        const position = doc.caretPositionFromPoint(x, y);
        if (position) {
            return {
                node: position.offsetNode,
                offset: position.offset
            };
        }
    }
    if (doc.caretRangeFromPoint) {
        const range = doc.caretRangeFromPoint(x, y);
        if (range) {
            return {
                node: range.startContainer,
                offset: range.startOffset
            };
        }
    }
    return null;
}
function getNearestBoundaryOffset(root, y) {
    const rect = root.getBoundingClientRect();
    if (y <= rect.top) {
        return 0;
    }
    return getTextLength(root);
}
function getTextNodeCaretRect(node, offset) {
    const range = document.createRange();
    range.setStart(node, offset);
    range.collapse(true);
    const rect = firstRect(range);
    if (rect) {
        return rect;
    }
    return node.parentElement?.getBoundingClientRect() ?? null;
}
function getSentinelTextNode(root) {
    const sentinel = root.querySelector('[data-cobalt-sentinel="true"]');
    const node = sentinel?.firstChild;
    return node?.nodeType === Node.TEXT_NODE
        ? node
        : null;
}
function firstRect(range) {
    const rects = Array.from(range.getClientRects());
    return rects.length > 0
        ? rects[0]
        : null;
}
function getMarkerRect(root, range) {
    const marker = document.createElement("span");
    marker.setAttribute("data-cobalt-caret-marker", "true");
    marker.textContent = "\u200B";
    range.insertNode(marker);
    const rect = marker.getBoundingClientRect();
    marker.remove();
    root.normalize();
    return rect.width === 0 && rect.height === 0
        ? null
        : rect;
}
function getOffsetFromPosition(root, targetNode, targetOffset) {
    let offset = 0;
    let found = false;
    function walk(node) {
        if (found) {
            return;
        }
        if (node === targetNode) {
            if (node.nodeType === Node.TEXT_NODE) {
                const text = node;
                if (!isSentinelTextNode(text)) {
                    offset += Math.min(targetOffset, text.textContent?.length ?? 0);
                }
            }
            else {
                for (let i = 0; i < targetOffset; i++) {
                    offset += getTextLength(node.childNodes[i]);
                }
            }
            found = true;
            return;
        }
        if (node.nodeType === Node.TEXT_NODE) {
            offset += getTextLength(node);
            return;
        }
        for (const child of Array.from(node.childNodes)) {
            walk(child);
        }
    }
    walk(root);
    return found
        ? offset
        : null;
}
function getTextLength(node) {
    if (!node) {
        return 0;
    }
    if (node.nodeType === Node.TEXT_NODE) {
        const text = node;
        return isSentinelTextNode(text)
            ? 0
            : text.textContent?.length ?? 0;
    }
    let length = 0;
    for (const child of Array.from(node.childNodes)) {
        length += getTextLength(child);
    }
    return length;
}
function isSentinelTextNode(node) {
    return node.parentElement?.hasAttribute("data-cobalt-sentinel") ?? false;
}

const RICH_TEXT_NOTE_FRAGMENT_TYPE = "cobalt.rich-text";
const RICH_TEXT_NOTE_CHANGE_EVENT = "cobalt:change";
function cloneFragment(fragment) {
    return {
        text: fragment.text,
        annotations: fragment.annotations.map(annotation => ({
            ...annotation,
            range: [...annotation.range]
        }))
    };
}
function sameFragment(left, right) {
    return left.text === right.text
        && left.annotations.length === right.annotations.length
        && left.annotations.every((annotation, index) => {
            const other = right.annotations[index];
            return annotation.range[0] === other.range[0]
                && annotation.range[1] === other.range[1]
                && annotation.tag === other.tag
                && annotation.order === other.order;
        });
}
function replaceFragment(target, source) {
    target.text = source.text;
    target.annotations = source.annotations.map(annotation => ({
        ...annotation,
        range: [...annotation.range]
    }));
}
function wrapRichTextFragment(fragment) {
    return {
        type: RICH_TEXT_NOTE_FRAGMENT_TYPE,
        data: cloneFragment(fragment)
    };
}
function isFragment(value) {
    if (!value || typeof value !== "object") {
        return false;
    }
    const fragment = value;
    return typeof fragment.text === "string" &&
        Array.isArray(fragment.annotations);
}
function isRichTextNotebookFragment(fragment) {
    return fragment.type === RICH_TEXT_NOTE_FRAGMENT_TYPE &&
        isFragment(fragment.data);
}
function renderDecoratedFragment(fragment, ranges, active = true) {
    if (ranges.length === 0) {
        return render(fragment);
    }
    const maxOrder = fragment.annotations.reduce((max, annotation) => Math.max(max, annotation.order), 0);
    const annotations = [
        ...fragment.annotations,
        ...ranges
            .filter((range) => range !== null && range.end > range.start)
            .map((range, index) => ({
            range: [range.start, range.end],
            tag: active
                ? '<span data-cobalt-selection="true" data-cobalt-selection-active="true">'
                : '<span data-cobalt-selection="true" data-cobalt-selection-active="false">',
            order: maxOrder + index + 1
        }))
    ];
    return render({
        text: fragment.text,
        annotations
    });
}
function edit(element, fragment) {
    const state = createEditorState();
    let lastNotifiedFragment = cloneFragment(fragment);
    let destroyed = false;
    let composition = null;
    let abandonedComposition = false;
    let selectionDecorationRanges = [];
    let selectionDecorationActive = true;
    function notifyChange() {
        const unchanged = sameFragment(fragment, lastNotifiedFragment);
        if (destroyed || unchanged) {
            return;
        }
        // Retain a separate baseline before dispatch: listeners may synchronously
        // set another value or mutate their event snapshot.
        lastNotifiedFragment = cloneFragment(fragment);
        element.dispatchEvent(new CustomEvent(RICH_TEXT_NOTE_CHANGE_EVENT, {
            bubbles: true,
            detail: { fragment: cloneFragment(fragment) }
        }));
    }
    function rerender(start, end) {
        if (composition) {
            if (sameFragment(fragment, composition)) {
                // Selection decoration must not replace the browser's active
                // composition DOM. Render it when the composition has ended.
                return;
            }
            // An explicit API edit takes precedence over a now-stale native
            // composition. Its eventual end must not overwrite the new value.
            composition = null;
            abandonedComposition = true;
        }
        element.innerHTML = renderDecoratedFragment(fragment, selectionDecorationRanges, selectionDecorationActive);
        if (start !== undefined &&
            end !== undefined) {
            setSelectionRange(element, start, end);
        }
        notifyChange();
    }
    const editor = {
        element,
        fragment,
        state,
        getType() {
            return RICH_TEXT_NOTE_FRAGMENT_TYPE;
        },
        getValue() {
            return cloneFragment(fragment);
        },
        isComposing() {
            return composition !== null || abandonedComposition;
        },
        setValue(value) {
            if (!isFragment(value)) {
                throw new Error("Expected a rich-text fragment value.");
            }
            replaceFragment(fragment, value);
            const selection = getSelectionRange(element);
            rerender(selection?.start, selection?.end);
        },
        getLength() {
            return fragment.text.length;
        },
        getText(start = 0, end = fragment.text.length) {
            return fragment.text.slice(Math.max(0, Math.min(fragment.text.length, start)), Math.max(0, Math.min(fragment.text.length, end)));
        },
        focus(start = 0, end = start) {
            element.focus();
            setSelectionRange(element, start, end);
        },
        getSelection() {
            return getSelectionRange(element);
        },
        getCaretClientRect(offset) {
            if (offset !== undefined) {
                return getCaretClientRect(element, offset);
            }
            const selection = getSelectionRange(element);
            if (!selection || selection.start !== selection.end) {
                return null;
            }
            return getCaretClientRect(element, selection.start);
        },
        isCaretOnFirstVisualLine() {
            const selection = getSelectionRange(element);
            if (!selection || selection.start !== selection.end) {
                return false;
            }
            return isOffsetOnFirstVisualLine(element, selection.start);
        },
        isCaretOnLastVisualLine() {
            const selection = getSelectionRange(element);
            if (!selection || selection.start !== selection.end) {
                return false;
            }
            return isOffsetOnLastVisualLine(element, selection.start, fragment.text.length);
        },
        focusNearestPoint(x, y) {
            const offset = getOffsetAtPoint(element, x, y);
            this.focus(offset, offset);
        },
        getOffsetAtPoint(x, y) {
            return getOffsetAtPoint(element, x, y);
        },
        getWordRangeAtPoint(x, y) {
            return getWordRangeAtPoint(element, x, y);
        },
        getParagraphRangeAtPoint(x, y) {
            return getParagraphRangeAtPoint(element, x, y);
        },
        getClientRect() {
            return element.getBoundingClientRect();
        },
        showSelectionRanges(ranges, active = true) {
            selectionDecorationActive = active;
            selectionDecorationRanges = ranges.filter((range) => range !== null && range.end > range.start);
            const selection = getSelectionRange(element);
            rerender(selection?.start, selection?.end);
        },
        clearSelectionRanges() {
            if (selectionDecorationRanges.length === 0) {
                return;
            }
            selectionDecorationRanges = [];
            const selection = getSelectionRange(element);
            rerender(selection?.start, selection?.end);
        },
        deleteRange(start, end) {
            deleteRange(fragment, start, end);
            rerender(start, start);
        },
        insertText(offset, text) {
            insertText(fragment, offset, text);
            const caret = Math.min(fragment.text.length, Math.max(0, offset) + text.length);
            rerender(caret, caret);
        },
        sliceFragment(start, end) {
            return wrapRichTextFragment(sliceFragment(fragment, start, end));
        },
        canInsertFragment(notebookFragment) {
            return isRichTextNotebookFragment(notebookFragment);
        },
        insertFragment(offset, notebookFragment) {
            if (!isRichTextNotebookFragment(notebookFragment)) {
                return offset;
            }
            const inserted = notebookFragment.data;
            insertFragment(fragment, offset, inserted);
            const caret = Math.min(fragment.text.length, Math.max(0, offset) + inserted.text.length);
            rerender(caret, caret);
            return caret;
        },
        splitFragment(offset) {
            const result = splitFragment(fragment, offset);
            return {
                before: wrapRichTextFragment(result.before),
                after: wrapRichTextFragment(result.after)
            };
        },
        canMergeFragment(notebookFragment, _direction) {
            return isRichTextNotebookFragment(notebookFragment);
        },
        mergeFragment(notebookFragment, direction) {
            if (!isRichTextNotebookFragment(notebookFragment)) {
                return null;
            }
            const result = direction === "after"
                ? joinFragments(fragment, notebookFragment.data)
                : joinFragments(notebookFragment.data, fragment);
            return {
                fragment: wrapRichTextFragment(result.fragment),
                joinOffset: result.joinOffset
            };
        },
        canApplyCommand(command, range, value) {
            if (range.end <= range.start || command === "__selection") {
                return false;
            }
            if (command === "link") {
                return typeof value === "string" && value.length > 0;
            }
            return defaultRegistry.get(command) !== undefined;
        },
        getCommandState(command, offset) {
            return getEffectiveState(fragment.annotations, offset)[command];
        },
        applyCommand(command, range, value) {
            if (!this.canApplyCommand(command, range, value)) {
                return false;
            }
            const tag = command === "link" && typeof value === "string"
                ? createLinkAnnotationTag(value)
                : createAnnotationTag(command, value !== false);
            addAnnotation(fragment, [range.start, range.end], tag);
            rerender(range.start, range.end);
            return true;
        },
        destroy() {
            destroyed = true;
            composition = null;
            abandonedComposition = false;
            element.removeEventListener("compositionstart", handleCompositionStart);
            element.removeEventListener("compositionend", handleCompositionEnd);
            element.removeEventListener("keydown", handleKeyDown);
            element.removeEventListener("beforeinput", handleBeforeInput);
            element.removeEventListener("copy", handleCopy);
            element.removeEventListener("cut", handleCut);
            element.removeEventListener("paste", handlePaste);
            element.removeAttribute("contenteditable");
        }
    };
    function handleKeyDown(event) {
        if (editor.isComposing() || event.isComposing) {
            return;
        }
        if (event.key === "Enter") {
            if (event.ctrlKey || event.metaKey || event.altKey) {
                return;
            }
            event.preventDefault();
            insertNewline();
            return;
        }
        if (!event.ctrlKey) {
            return;
        }
        const definition = defaultRegistry.findByShortcut(event);
        if (!definition) {
            return;
        }
        event.preventDefault();
        if (definition.name === "link") {
            addLink();
            return;
        }
        toggleAnnotation(definition);
    }
    function handleBeforeInput(event) {
        const inputEvent = event;
        if (editor.isComposing() || inputEvent.isComposing) {
            return;
        }
        const selection = getSelectionRange(element);
        if (!selection) {
            return;
        }
        const commands = buildInputCommands(inputEvent, selection.start, selection.end);
        if (commands.length === 0) {
            return;
        }
        event.preventDefault();
        applyCommands(fragment, commands);
        const caret = getNextCaretPosition(inputEvent, selection.start, selection.end);
        rerender(caret, caret);
    }
    function handleCompositionStart() {
        composition = cloneFragment(fragment);
        abandonedComposition = false;
    }
    function compositionText() {
        // Cobalt's trailing-newline sentinel is presentation, not user text.
        const walker = element.ownerDocument.createTreeWalker(element, NodeFilter.SHOW_TEXT);
        let text = "";
        let node = walker.nextNode();
        while (node) {
            if (!node.parentElement?.closest('[data-cobalt-sentinel="true"]')) {
                text += node.textContent || "";
            }
            node = walker.nextNode();
        }
        return text;
    }
    function handleCompositionEnd() {
        const before = composition;
        composition = null;
        if (!before) {
            if (abandonedComposition) {
                abandonedComposition = false;
                // API rendering can itself end a composition synchronously.
                queueMicrotask(() => {
                    if (!destroyed && !editor.isComposing()) {
                        rerender();
                    }
                });
            }
            return;
        }
        if (!sameFragment(fragment, before)) {
            rerender();
            return;
        }
        const text = compositionText();
        const selection = getSelectionRange(element);
        const focused = element.contains(element.ownerDocument.activeElement);
        if (text === before.text) {
            // Cancellation and a same-text commit leave the native fragment
            // unchanged. Empty event.data alone cannot distinguish deletion.
            rerender(focused ? selection?.start : undefined, focused ? selection?.end : undefined);
            return;
        }
        let start = 0;
        while (start < before.text.length && start < text.length
            && before.text[start] === text[start]) {
            start += 1;
        }
        let oldEnd = before.text.length;
        let newEnd = text.length;
        while (oldEnd > start && newEnd > start
            && before.text[oldEnd - 1] === text[newEnd - 1]) {
            oldEnd -= 1;
            newEnd -= 1;
        }
        // Offsets use UTF-16, but a replacement must include whole code points.
        const lowSurrogate = (value) => value >= 0xdc00 && value <= 0xdfff;
        if (start > 0 && (lowSurrogate(before.text.charCodeAt(start))
            || lowSurrogate(text.charCodeAt(start)))) {
            start -= 1;
        }
        if (lowSurrogate(before.text.charCodeAt(oldEnd))) {
            oldEnd += 1;
            newEnd += 1;
        }
        const inserted = text.slice(start, newEnd);
        applyCommands(fragment, buildInsertCommands(start, oldEnd, inserted));
        const caret = start + inserted.length;
        rerender(focused ? caret : undefined, focused ? caret : undefined);
    }
    function handleCopy(event) {
        const selection = getSelectionRange(element);
        if (!selection || selection.start === selection.end || !event.clipboardData) {
            return;
        }
        event.preventDefault();
        writeFragmentToClipboard(event.clipboardData, getClipboardFragment(fragment, selection.start, selection.end));
    }
    function handleCut(event) {
        const selection = getSelectionRange(element);
        if (!selection || selection.start === selection.end || !event.clipboardData) {
            return;
        }
        event.preventDefault();
        writeFragmentToClipboard(event.clipboardData, getClipboardFragment(fragment, selection.start, selection.end));
        applyCommands(fragment, [
            new DeleteRangeCommand(selection.start, selection.end)
        ]);
        rerender(selection.start, selection.start);
    }
    function handlePaste(event) {
        const selection = getSelectionRange(element);
        if (!selection || !event.clipboardData) {
            return;
        }
        event.preventDefault();
        const pastedFragment = readFragmentFromClipboard(event.clipboardData);
        const commands = [];
        if (selection.start !== selection.end) {
            commands.push(new DeleteRangeCommand(selection.start, selection.end));
        }
        commands.push(new InsertFragmentCommand(selection.start, pastedFragment));
        applyCommands(fragment, commands);
        const caret = selection.start + pastedFragment.text.length;
        rerender(caret, caret);
    }
    function toggleAnnotation(definition) {
        const selection = getSelectionRange(element);
        if (!selection) {
            return;
        }
        if (selection.start === selection.end) {
            const inheritedState = getTypingEffectiveState(fragment.annotations, selection.start);
            if (!definition.supportsPending) {
                return;
            }
            const inheritedEnabled = inheritedState[definition.name] !== undefined;
            const currentTypingEnabled = state.pending[definition.name] ?? inheritedEnabled;
            const nextTypingEnabled = !currentTypingEnabled;
            if (nextTypingEnabled === inheritedEnabled) {
                delete state.pending[definition.name];
            }
            else {
                state.pending[definition.name] = nextTypingEnabled;
            }
            rerender(selection.start, selection.end);
            return;
        }
        const currentState = getEffectiveState(fragment.annotations, selection.start);
        const tag = createAnnotationTag(definition.name, currentState[definition.name] === undefined);
        applyCommands(fragment, [
            new AddAnnotationCommand([selection.start, selection.end], tag)
        ]);
        rerender(selection.start, selection.end);
    }
    function insertNewline() {
        const selection = getSelectionRange(element);
        if (!selection) {
            return;
        }
        const commands = [];
        if (selection.start !== selection.end) {
            commands.push(new DeleteRangeCommand(selection.start, selection.end));
        }
        commands.push(new InsertTextCommand(selection.start, "\n", { growAtEnd: false }));
        applyCommands(fragment, commands);
        const caret = selection.start + 1;
        rerender(caret, caret);
    }
    function addLink() {
        const selection = getSelectionRange(element);
        if (!selection || selection.start === selection.end) {
            return;
        }
        const href = promptForHref();
        if (!href) {
            return;
        }
        applyCommands(fragment, [
            new AddAnnotationCommand([selection.start, selection.end], createLinkAnnotationTag(href))
        ]);
        rerender(selection.start, selection.end);
    }
    function promptForHref() {
        const href = window.prompt("Enter URL");
        if (href === null) {
            return null;
        }
        const trimmed = href.trim();
        return trimmed.length > 0
            ? trimmed
            : null;
    }
    function buildInputCommands(event, selectionStart, selectionEnd) {
        switch (event.inputType) {
            case "insertText":
            case "insertFromPaste":
                return buildInsertCommands(selectionStart, selectionEnd, event.data ?? "");
            case "deleteContentBackward":
                return buildDeleteBackwardCommands(selectionStart, selectionEnd);
            case "deleteContentForward":
                return buildDeleteForwardCommands(selectionStart, selectionEnd);
            case "insertParagraph":
            case "insertLineBreak": {
                const commands = [];
                if (selectionStart !== selectionEnd) {
                    commands.push(new DeleteRangeCommand(selectionStart, selectionEnd));
                }
                commands.push(new InsertTextCommand(selectionStart, "\n", { growAtEnd: false }));
                return commands;
            }
            default:
                return [];
        }
    }
    function buildInsertCommands(selectionStart, selectionEnd, text) {
        const commands = [];
        if (selectionStart !== selectionEnd) {
            commands.push(new DeleteRangeCommand(selectionStart, selectionEnd));
        }
        if (text.length === 0) {
            return commands;
        }
        commands.push(new InsertTextCommand(selectionStart, text));
        const pendingAnnotations = buildPendingAnnotations(state, selectionStart, selectionStart + text.length);
        for (const pending of pendingAnnotations) {
            commands.push(new AddAnnotationCommand([pending.start, pending.end], pending.tag));
        }
        if (pendingAnnotations.length > 0) {
            clearPendingAnnotations(state);
        }
        return commands;
    }
    function buildDeleteBackwardCommands(selectionStart, selectionEnd) {
        if (selectionStart !== selectionEnd) {
            return [
                new DeleteRangeCommand(selectionStart, selectionEnd)
            ];
        }
        if (selectionStart === 0) {
            return [];
        }
        return [
            new DeleteRangeCommand(selectionStart - 1, selectionStart)
        ];
    }
    function buildDeleteForwardCommands(selectionStart, selectionEnd) {
        if (selectionStart !== selectionEnd) {
            return [
                new DeleteRangeCommand(selectionStart, selectionEnd)
            ];
        }
        if (selectionStart >= fragment.text.length) {
            return [];
        }
        return [
            new DeleteRangeCommand(selectionStart, selectionStart + 1)
        ];
    }
    function getNextCaretPosition(event, selectionStart, selectionEnd) {
        switch (event.inputType) {
            case "insertText":
            case "insertFromPaste":
                return selectionStart + (event.data?.length ?? 0);
            case "deleteContentBackward":
                return selectionStart === selectionEnd
                    ? Math.max(0, selectionStart - 1)
                    : selectionStart;
            case "deleteContentForward":
                return selectionStart;
            case "insertParagraph":
            case "insertLineBreak":
                return selectionStart + 1;
            default:
                return selectionStart;
        }
    }
    element.contentEditable = "true";
    rerender();
    element.addEventListener("compositionstart", handleCompositionStart);
    element.addEventListener("compositionend", handleCompositionEnd);
    element.addEventListener("keydown", handleKeyDown);
    element.addEventListener("beforeinput", handleBeforeInput);
    element.addEventListener("copy", handleCopy);
    element.addEventListener("cut", handleCut);
    element.addEventListener("paste", handlePaste);
    return editor;
}

/**
 * Import the default editor's HTML subset without dropping unsupported content.
 * Requires a browser DOM. Keep the original HTML if this function throws.
 */
function fragmentFromHtml(html, options = {}) {
    if (typeof html !== "string") {
        throw importError("Expected an HTML string.");
    }
    // This is a fragment API, not a document importer. The fragment parser
    // otherwise ignores document wrappers, potentially losing their metadata.
    if (/<(?:!doctype|\/?(?:html|head|body))(?=[\s>])/i.test(html)) {
        throw importError("Document-level HTML is not supported.");
    }
    const inertDocument = document.implementation.createHTMLDocument("");
    const template = inertDocument.createElement("template");
    template.innerHTML = html;
    const fragment = { text: "", annotations: [] };
    const inlineTags = {
        STRONG: "<strong>", B: "<strong>", EM: "<em>", I: "<em>", U: "<u>"
    };
    const walk = (node) => {
        if (node.nodeType === Node.TEXT_NODE) {
            fragment.text += node.textContent;
            return;
        }
        if (node.nodeType !== Node.ELEMENT_NODE) {
            throw importError("Unsupported HTML node; original content retained.");
        }
        const element = node;
        if (isTrailingSentinel(element, template.content, fragment.text)) {
            return;
        }
        const tagName = element.tagName;
        const block = tagName === "P" || tagName === "DIV";
        if (!block && tagName !== "BR" && tagName !== "A" && !inlineTags[tagName]) {
            throw importError(`Unsupported element: ${tagName.toLowerCase()}.`);
        }
        for (const attribute of Array.from(element.attributes)) {
            if (tagName !== "A" || attribute.name !== "href") {
                throw importError(`Unsupported attribute: ${attribute.name}.`);
            }
        }
        if (tagName === "BR") {
            fragment.text += "\n";
            return;
        }
        if (block && fragment.text && !fragment.text.endsWith("\n")) {
            fragment.text += "\n";
        }
        const start = fragment.text.length;
        for (const child of Array.from(element.childNodes)) {
            walk(child);
        }
        const end = fragment.text.length;
        if (block) {
            // A container around paragraphs must not add an extra blank line.
            // An actually empty block still represents an empty line.
            if (end === start || !fragment.text.endsWith("\n")) {
                fragment.text += "\n";
            }
            return;
        }
        const tag = tagName === "A"
            ? linkTag(element.getAttribute("href"), options.baseUrl)
            : inlineTags[tagName];
        addAnnotation(fragment, [start, end], tag);
    };
    for (const child of Array.from(template.content.childNodes)) {
        walk(child);
    }
    return fragment;
}
function linkTag(href, baseUrl) {
    if (href === null) {
        return "<a>";
    }
    let url;
    try {
        url = new URL(href, baseUrl);
    }
    catch {
        throw importError("Relative links require a valid baseUrl.");
    }
    if (!["https:", "http:", "mailto:"].includes(url.protocol)) {
        throw importError("Unsupported link protocol.");
    }
    return createLinkAnnotationTag(url.href);
}
function isTrailingSentinel(element, root, text) {
    return element.tagName === "SPAN" &&
        element.getAttribute("data-cobalt-sentinel") === "true" &&
        element.attributes.length === 1 &&
        element.childNodes.length === 1 &&
        element.firstChild?.nodeType === Node.TEXT_NODE &&
        element.textContent === "\u200b" &&
        element.parentNode === root && !element.nextSibling &&
        text.endsWith("\n");
}
function importError(message) {
    return new Error("cobalt-rich-text-note/html: " + message);
}

export { COBALT_NOTEBOOK_CLIPBOARD_MIME as C, readFragmentsFromClipboard as a, readFragmentFromClipboard as b, createLinkAnnotationTag as c, defaultRegistry as d, edit as e, fragmentFromHtml as f, render as r, writeFragmentsToClipboard as w };
//# sourceMappingURL=cobalt.js.map
