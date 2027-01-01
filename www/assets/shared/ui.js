import { s as sameTerm, n as named, h as httpUrl, S as StateGraph, i as idOf, v as valueAt, p as prefixes, m as many, o as oldm$1, l as local, a as apps, b as literal, c as loadDocument, g as graphDigest, d as saveDocument, e as parseLaunchUrl, f as launchUrl, L as LocalAccountIndex, j as prepareDefinition, M as ManagedApp, w as writeFragmentRoute, W as WorkspaceBroker, k as logoutAccount, q as authorizeProvider, r as accountAddress, t as connectSession, u as capabilityError, x as editPreferencesCapability, y as editProfileCapability, P as PortConnection, z as exposeDefinition, A as workspace, B as resource, C as solid, D as collection } from './data.js';

function diagnostic$1(module, message, topic)
{
    return `🌊 simplyflow/${module}: ${message}\nhttps://simplyflow.docs.muze.nl/details/${module}/${topic}/`
}

function unknown(module, name, candidates)
{
    const suggestion = closest(name, candidates);
    const hint = suggestion ? `. Did you mean "${suggestion}"?` : '';
    return diagnostic$1(module, `unknown ${module} "${name}"${hint}`, 'unknown-' + module)
}

/**
 * Return the closest valid option name to a possibly misspelled name.
 *
 * Used for developer-friendly typo suggestions. Short unknown names such as
 * `api` or `db` are ignored by default because they are common app extension
 * properties and edit-distance suggestions are noisy for short strings.
 *
 * @param {string} name The unknown name to compare.
 * @param {Iterable<string>} options Valid option names to compare against.
 * @param {object} [settings] Optional matching settings.
 * @param {number} [settings.maxDistance=2] Maximum edit distance to accept.
 * @param {number} [settings.minLength=4] Minimum unknown-name length to check.
 * @returns {string|undefined} The closest option, or undefined when no useful suggestion exists.
 */
function closest(name, options, { maxDistance = 2, minLength = 4 } = {})
{
    if (name.length < minLength) {
        return
    }

    let result;
    let resultDistance = Infinity;
    for (const option of options) {
        const distance = editDistance(name, option, maxDistance);
        if (distance < resultDistance) {
            result = option;
            resultDistance = distance;
        }
    }
    return resultDistance <= maxDistance ? result : undefined
}

/**
 * Return the edit distance between two short strings.
 *
 * This is used only for friendly typo suggestions in developer warnings, so it
 * intentionally caps large length differences early instead of doing extra work.
 *
 * @param {string} a First string to compare.
 * @param {string} b Second string to compare.
 * @param {number} [maxDistance=2] Maximum useful distance for the caller.
 * @returns {number} The Levenshtein edit distance, or maxDistance + 1 when the strings are too far apart.
 */
function editDistance(a, b, maxDistance = 2)
{
    const tooFar = maxDistance + 1;
    if (Math.abs(a.length - b.length) > maxDistance) {
        return tooFar
    }

    const previous = Array.from({ length: b.length + 1 }, (_, index) => index);
    const current = new Array(b.length + 1);

    for (let ai = 1; ai <= a.length; ai++) {
        current[0] = ai;
        for (let bi = 1; bi <= b.length; bi++) {
            const cost = a[ai - 1] === b[bi - 1] ? 0 : 1;
            current[bi] = Math.min(
                previous[bi] + 1,
                current[bi - 1] + 1,
                previous[bi - 1] + cost
            );
        }
        previous.splice(0, previous.length, ...current);
    }

    return previous[b.length]
}

const installations = new WeakMap();

function fail(message, topic = 'invalid-binding') {
    throw new TypeError(diagnostic$1('events', message, topic))
}

function throwFailures(errors) {
    if (errors.length === 1) {
        throw errors[0]
    }
    if (errors.length > 1) {
        throw new AggregateError(errors, '🌊 simplyflow/events: multiple failures')
    }
}

function currentAction(app, name, binding) {
    if (!Object.hasOwn(app.actions || {}, name)) {
        const suggestion = closest(name, Object.keys(app.actions || {}));
        const hint = suggestion ? ` Did you mean "${suggestion}"?` : '';
        fail(`Event "${binding}" refers to unknown action "${name}".${hint}`, 'unknown-action');
    }
    const definition = Object.getOwnPropertyDescriptor(app.actions, name);
    if (typeof definition.value !== 'function') {
        fail(binding + ': Action must be callable: ' + name);
    }
    return app.actions[name]
}

function validate(binding, descriptor) {
    if (!descriptor || typeof descriptor !== 'object') {
        fail(binding + ': Expected an event descriptor');
    }
    const { action, target, type, subscribe, when } = descriptor;
    if (typeof action !== 'string' || !action) {
        fail(binding + ': Expected an action name');
    }
    if (when !== undefined && typeof when !== 'function') {
        fail(binding + ': when must be a function');
    }
    if (subscribe !== undefined) {
        if (typeof subscribe !== 'function' || target !== undefined || type !== undefined) {
            fail(binding + ': Use subscribe or target/type, exclusively');
        }
    } else if (
        (target !== 'window' && typeof target !== 'function') ||
        typeof type !== 'string' ||
        !type
    ) {
        fail(binding + ': Expected target resolver or window, and event type');
    }
}

function installEvents(app) {
    if (app.destroyed) {
        fail('Cannot install on a destroyed app');
    }
    const installed = installations.get(app);
    if (installed) {
        if (installed.destroyed) {
            fail('Cannot reinstall disposed bindings');
        }
        return installed
    }
    if ('eventBindings' in app || typeof app.destroy !== 'function') {
        fail('Expected an app with destroy and no eventBindings property');
    }
    let session;
    let disposed = false;
    let starting = false;
    let stopping = false;

    function release(binding) {
        const cleanup = binding.cleanup;
        binding.cleanup = undefined;
        cleanup?.();
    }

    function stop() {
        const previous = session;
        session = undefined;
        if (!previous) {
            return
        }
        // Invalidate every callback before any unsubscribe can emit another event.
        for (const binding of previous) {
            binding.active = false;
        }
        const errors = [];
        stopping = true;
        try {
            for (const binding of previous.slice().reverse()) {
                try {
                    release(binding);
                } catch (error) {
                    errors.push(error);
                }
            }
        } finally {
            stopping = false;
        }
        throwFailures(errors);
    }

    function start() {
        if (disposed || app.destroyed || session || starting || stopping) {
            return
        }
        const bindings = [];
        starting = true;
        session = bindings;
        try {
            if (!app.events || typeof app.events !== 'object' || Array.isArray(app.events)) {
                fail('Expected a map of named events');
            }
            const entries = Object.entries(app.events).map(([name, descriptor]) => [
                name,
                descriptor && { ...descriptor }
            ]);
            // Check all declarations before creating any connection.
            for (const [name, descriptor] of entries) {
                validate(name, descriptor);
            }
            for (const [name, descriptor] of entries) {
                if (session !== bindings || disposed || app.destroyed) {
                    break
                }
                if (descriptor.when) {
                    const enabled = descriptor.when.call(app);
                    if (typeof enabled !== 'boolean') {
                        fail(name + ': when must return a synchronous boolean');
                    }
                    if (!enabled) {
                        continue
                    }
                }
                if (session !== bindings || disposed || app.destroyed) {
                    break
                }
                currentAction(app, descriptor.action, name);
                const binding = { active: true };
                bindings.push(binding);
                const notify = (...args) => {
                    if (binding.active && !disposed && !app.destroyed) {
                        return currentAction(app, descriptor.action, name).apply(app, args)
                    }
                };
                if (descriptor.subscribe) {
                    binding.cleanup = descriptor.subscribe.call(app, notify);
                    if (typeof binding.cleanup !== 'function') {
                        binding.cleanup = undefined;
                        fail(name + ': subscribe must return a synchronous cleanup function');
                    }
                } else {
                    const ownerDocument = app.container?.ownerDocument || app.container;
                    const target =
                        descriptor.target === 'window'
                            ? ownerDocument?.defaultView
                            : descriptor.target.call(app);
                    if (
                        typeof target?.addEventListener !== 'function' ||
                        typeof target?.removeEventListener !== 'function'
                    ) {
                        fail(name + ': target must return an EventTarget synchronously');
                    }
                    // A resolver can synchronously stop/destroy its owner.
                    if (!binding.active || session !== bindings) {
                        continue
                    }
                    target.addEventListener(descriptor.type, notify);
                    binding.cleanup = () => target.removeEventListener(descriptor.type, notify);
                }
                // A source may synchronously notify and stop/destroy during setup.
                if (!binding.active || session !== bindings) {
                    release(binding);
                }
            }
        } catch (error) {
            const errors = [error];
            // A callback may already have stopped/destroyed this activation.
            if (session === bindings) {
                try {
                    stop();
                } catch (cleanupError) {
                    errors.push(cleanupError);
                }
            }
            throwFailures(errors);
        } finally {
            starting = false;
        }
    }

    const controller = {
        start,
        stop,
        destroy() {
            disposed = true;
            stop();
        },
        get destroyed() {
            return disposed
        }
    };
    installations.set(app, controller);
    app.eventBindings = controller;
    return controller
}

function diagnostic(message, topic)
{
    return `🌊 simplyflow/bind: ${message}\nhttps://simplyflow.docs.muze.nl/details/bind/${topic}/`
}

const DEP = {
    ITERATE: Symbol.for('@simplyedit/simplyflow.iterate'),
    XRAY: Symbol.for('@simplyedit/simplyflow.xRay'),
    SIGNAL: Symbol.for('@simplyedit/simplyflow.Signal'),
    RERENDER: Symbol.for('@simplyedit/simplyflow.rerender'),
    TEMPLATE: Symbol.for('@simplyedit/simplyflow.bindTemplate'),
    VALUE: Symbol.for('@simplyedit/simplyflow.bindValue'),
    LENGTH: 'length',
    SIZE: 'size'
};

const MAP_READS_KEY = new Set(['get', 'has']);
const MAP_READS_ITERATION = new Set(['keys', 'values', 'entries', 'forEach', Symbol.iterator]);
const MAP_WRITES = new Set(['set', 'delete', 'clear']);
const SET_WRITES = new Set(['add', 'delete', 'clear']);
const SET_ITERATION_PROPERTIES = {
    entries: {},
    forEach: {},
    has: {},
    keys: {},
    values: {},
    [Symbol.iterator]: {}
};

function isObjectLike(value) {
    return value !== null && (typeof value === 'object' || typeof value === 'function')
}

/**
 * Returns true when value is a SimplyFlow signal proxy.
 *
 * @param {*} value Value to inspect.
 * @returns {boolean} True if value is a signal proxy, otherwise false.
 * @throws {never} Does not intentionally throw.
 */
function isSignal(value) {
    return Boolean(isObjectLike(value) && value[DEP.SIGNAL])
}

/**
 * Returns the raw target for a signal, or value unchanged when it is not a signal.
 *
 * @param {*} value Signal or ordinary value.
 * @returns {*} The signal target, or the original value.
 * @throws {never} Does not intentionally throw.
 */
function raw(value) {
    return isSignal(value) ? value[DEP.XRAY] : value
}

/**
 * Returns the existing signal proxy for value, if one has been registered.
 *
 * @param {*} value Raw target or signal proxy.
 * @returns {*} The existing signal proxy, the same signal when value is already a signal, or undefined.
 * @throws {never} Does not intentionally throw.
 */
function getSignal(value) {
    return isSignal(value) ? value : signals.get(value)
}

function targetSignal(target) {
    return signals.get(target)
}

function readTarget(target, property) {
    // Reflect.get() uses the proxy as the receiver for accessors. That breaks
    // native Map/Set size getters and class getters that rely on private fields.
    return target?.[property]
}

function bindMethod(target, receiver, value) {
    if (
        (typeof HTMLElement !== 'undefined' && target instanceof HTMLElement)
        || target instanceof Number
        || target instanceof String
        || target instanceof Boolean
    ) {
        return value.bind(target)
    }

    // For user-defined classes, bind to the signal so method bodies remain
    // reactive when they read or write public properties through `this`.
    return value.bind(receiver)
}

function collectRemovedArrayValues(target, nextLength) {
    const values = new Map();
    if (!Array.isArray(target) || nextLength >= target.length) {
        return values
    }

    for (let index = nextLength; index < target.length; index++) {
        if (Object.hasOwn(target, index)) {
            values.set(index, target[index]);
        }
    }
    return values
}

function addArrayLengthChanges(context, target, oldLength, removedValues = new Map()) {
    if (!Array.isArray(target) || oldLength === target.length) {
        return
    }

    context.set(DEP.LENGTH, { was: oldLength, now: target.length });
    context.set(DEP.ITERATE, {});

    // Directly shrinking .length deletes indexes without going through the
    // proxy's delete trap. Notify listeners of those indexes explicitly.
    for (const [index, oldValue] of removedValues) {
        context.set(String(index), { delete: true, was: oldValue, now: undefined });
    }
}

function notifyContext(receiver, context) {
    if (context.size) {
        notifySet(receiver, context);
    }
}

function wrapArrayMethod(target, property, receiver, value) {
    return (...args) => {
        const oldLength = target.length;

        // Native array methods must run with the proxy as `this`. That lets
        // their internal get/set/delete operations pass through the proxy traps.
        const result = value.apply(receiver, args);

        if (oldLength !== target.length) {
            notifySet(receiver, makeContext(DEP.LENGTH, { was: oldLength, now: target.length }));
        }
        return result
    }
}

function addMapWriteChanges(context, target, property, args, oldSize) {
    if (property === 'set') {
        const [key, nextValue] = args;
        const hadKey = target.has(key);
        const oldValue = target.get(key);

        return () => {
            if (!hadKey || !Object.is(oldValue, nextValue)) {
                context.set(key, { was: oldValue, now: nextValue });
                // Existing value changes affect values(), entries(), forEach()
                // and direct iteration. The current dependency model uses one
                // iteration token, so keys() listeners are also conservatively
                // notified until Map iteration dependencies are split further.
                context.set(DEP.ITERATE, {});
            }
            if (!hadKey) {
                context.set(DEP.SIZE, { was: oldSize, now: target.size });
            }
        }
    }

    if (property === 'delete') {
        const [key] = args;
        const hadKey = target.has(key);
        const oldValue = target.get(key);

        return () => {
            if (hadKey) {
                context.set(key, { delete: true, was: oldValue, now: undefined });
                context.set(DEP.SIZE, { was: oldSize, now: target.size });
                context.set(DEP.ITERATE, {});
            }
        }
    }

    if (property === 'clear') {
        const oldEntries = oldSize ? Array.from(target.entries()) : [];

        return () => {
            if (oldEntries.length) {
                for (const [key, oldValue] of oldEntries) {
                    context.set(key, { delete: true, was: oldValue, now: undefined });
                }
                context.set(DEP.SIZE, { was: oldSize, now: target.size });
                context.set(DEP.ITERATE, {});
            }
        }
    }

    return () => {}
}

function wrapMapMethod(target, property, receiver, value) {
    return (...args) => {
        if (MAP_READS_KEY.has(property)) {
            notifyGet(receiver, args[0]);
        }
        if (MAP_READS_ITERATION.has(property)) {
            notifyGet(receiver, DEP.ITERATE);
        }

        const oldSize = target.size;
        const context = new Map();
        const addChanges = MAP_WRITES.has(property)
            ? addMapWriteChanges(context, target, property, args, oldSize)
            : () => {};
        const result = value.apply(target, args);

        addChanges();
        notifyContext(receiver, context);
        return result
    }
}

function addSetWriteChanges(context, target, property, args, oldSize) {
    const [value] = args;
    const hadValue = property === 'add' || property === 'delete'
        ? target.has(value)
        : false;

    return () => {
        const changed = property === 'clear'
            ? oldSize > 0
            : target.size !== oldSize || (property === 'delete' && hadValue);

        if (!changed) {
            return
        }

        context.set(DEP.SIZE, { was: oldSize, now: target.size });

        // Set.has(value) currently tracks at method level rather than per value.
        // Notify all Set read methods after real writes so this remains correct,
        // but suppress add(existing), delete(missing), and clear(empty).
        for (const prop of Reflect.ownKeys(SET_ITERATION_PROPERTIES)) {
            context.set(prop, {});
        }
    }
}

function wrapSetMethod(target, property, receiver, value) {
    return (...args) => {
        const oldSize = target.size;
        const context = new Map();
        const addChanges = SET_WRITES.has(property)
            ? addSetWriteChanges(context, target, property, args, oldSize)
            : () => {};
        const result = value.apply(target, args);

        addChanges();
        notifyContext(receiver, context);
        return result
    }
}

function propertyValueChanged(descriptor, oldDescriptor, oldValue, newDescriptor, newValue) {
    return (
        (Object.hasOwn(descriptor, 'value') && !Object.is(oldValue, newValue))
        || (Object.hasOwn(descriptor, 'get') && oldDescriptor?.get !== newDescriptor?.get)
        || (Object.hasOwn(descriptor, 'set') && oldDescriptor?.set !== newDescriptor?.set)
    )
}

const signalHandler = {
    get(target, property, receiver) {
        const value = readTarget(target, property);
        notifyGet(receiver, property);

        // Proxy invariants require the exact value of fixed own properties.
        // In particular, a graph owner or frozen method cannot be wrapped.
        const descriptor = Object.getOwnPropertyDescriptor(target, property);
        if (descriptor?.configurable === false && (
            (Object.hasOwn(descriptor, 'value') && descriptor.writable === false)
            || (Object.hasOwn(descriptor, 'get') && descriptor.get === undefined)
        )) return value

        if (typeof value === 'function') {
            if (Array.isArray(target)) {
                return wrapArrayMethod(target, property, receiver, value)
            }
            if (target instanceof Map) {
                return wrapMapMethod(target, property, receiver, value)
            }
            if (target instanceof Set) {
                return wrapSetMethod(target, property, receiver, value)
            }
            return bindMethod(target, receiver, value)
        }

        return isObjectLike(value) ? signal$1(value) : value
    },

    set(target, property, value, receiver) {
        const hadOwn = Object.hasOwn(target, property);
        const oldLength = Array.isArray(target) ? target.length : undefined;
        const removedValues = property === DEP.LENGTH
            ? collectRemovedArrayValues(target, Number(value))
            : new Map();
        const oldValue = target[property];

        target[property] = value;

        const hasOwn = Object.hasOwn(target, property);
        const newValue = target[property];
        const context = new Map();

        if (!Object.is(oldValue, newValue) || (!hadOwn && hasOwn)) {
            context.set(property, { was: oldValue, now: newValue });
        }
        if (!hadOwn && hasOwn) {
            context.set(DEP.ITERATE, {});
        }

        addArrayLengthChanges(context, target, oldLength, removedValues);
        notifyContext(receiver, context);
        return true
    },

    has(target, property) {
        // The has trap has no receiver argument. Look up the stable proxy so
        // `property in signal` can still be tracked reactively.
        const receiver = targetSignal(target);
        if (receiver) {
            notifyGet(receiver, property);
        }
        return Reflect.has(target, property)
    },

    deleteProperty(target, property) {
        const hadOwn = Object.hasOwn(target, property);
        if (!hadOwn) {
            return true
        }

        const oldValue = target[property];
        const oldLength = Array.isArray(target) ? target.length : undefined;
        const result = Reflect.deleteProperty(target, property);
        if (!result) {
            return result
        }

        const receiver = targetSignal(target);
        const context = makeContext(property, { delete: true, was: oldValue, now: undefined });
        context.set(DEP.ITERATE, { delete: true, property });
        addArrayLengthChanges(context, target, oldLength);
        notifySet(receiver, context);
        return result
    },

    defineProperty(target, property, descriptor) {
        const hadOwn = Object.hasOwn(target, property);
        const oldDescriptor = Object.getOwnPropertyDescriptor(target, property);
        const oldValue = target[property];
        const oldLength = Array.isArray(target) ? target.length : undefined;
        const removedValues = property === DEP.LENGTH && Object.hasOwn(descriptor, 'value')
            ? collectRemovedArrayValues(target, Number(descriptor.value))
            : new Map();

        const result = Reflect.defineProperty(target, property, descriptor);
        if (!result) {
            return result
        }

        const hasOwn = Object.hasOwn(target, property);
        const newDescriptor = Object.getOwnPropertyDescriptor(target, property);
        const newValue = target[property];
        const context = new Map();

        if (!hadOwn && hasOwn) {
            context.set(property, { was: oldValue, now: newValue });
            context.set(DEP.ITERATE, {});
        } else if (hadOwn && hasOwn) {
            if (propertyValueChanged(descriptor, oldDescriptor, oldValue, newDescriptor, newValue)) {
                context.set(property, { was: oldValue, now: newValue });
            }
            if (oldDescriptor?.enumerable !== newDescriptor?.enumerable) {
                context.set(DEP.ITERATE, {});
            }
        }

        addArrayLengthChanges(context, target, oldLength, removedValues);
        notifyContext(targetSignal(target), context);
        return result
    },

    ownKeys(target) {
        const receiver = targetSignal(target);
        notifyGet(receiver, DEP.ITERATE);
        return Reflect.ownKeys(target)
    }
};

/**
 * Low-level registry for signal proxies and effect result signals.
 *
 * @type {WeakMap<object|Function, Proxy>}
 * @returns {WeakMap<object|Function, Proxy>} Maps raw targets to signals, and effect functions to result signals.
 * @throws {never} Reading this property does not throw.
 * @deprecated Prefer createSignal(), getSignal(), registerSignal(), isSignal(), and raw().
 */
const signals = new WeakMap();

function assertSignalTarget(value, name) {
    if (!isObjectLike(value)) {
        throw new TypeError(
            `🌊 simplyflow/state: ${name}() expects an object, array, Map, Set, class instance, function, or DOM node; received ${typeof value}`
        )
    }
}

function assertProxyHandler(handler, name) {
    if (!handler || typeof handler !== 'object') {
        throw new TypeError(`🌊 simplyflow/state: ${name}() expects a Proxy handler object`)
    }
}

function signalProxyHandler(handler) {
    // All signal implementations must answer these two private symbol reads in
    // the same way. Keeping that boilerplate here lets custom signal handlers
    // focus on their own get/set/observe behavior.
    return {
        ...handler,
        get(target, property, receiver) {
            if (property === DEP.XRAY) {
                return target
            }
            if (property === DEP.SIGNAL) {
                return true
            }
            if (handler.get) {
                return handler.get(target, property, receiver)
            }
            return readTarget(target, property)
        }
    }
}

/**
 * Registers a custom signal proxy for a raw target.
 *
 * @param {object|Function} target Raw object, function, class instance, collection, or DOM node to register.
 * @param {Proxy} proxy Signal proxy that represents target.
 * @returns {Proxy} The registered proxy.
 * @throws {TypeError} If target is not object-like or proxy is not a signal.
 * @throws {Error} If target is already registered with a different signal.
 */
function registerSignal(target, proxy) {
    const rawTarget = raw(target);
    assertSignalTarget(rawTarget, 'registerSignal');

    if (!isSignal(proxy)) {
        throw new TypeError('🌊 simplyflow/state: registerSignal() expects a signal proxy')
    }

    const existing = signals.get(rawTarget);
    if (existing && existing !== proxy) {
        throw new Error('🌊 simplyflow/state: registerSignal() target already has a different signal')
    }

    signals.set(rawTarget, proxy);
    return proxy
}

/**
 * Creates or returns a signal proxy using a custom Proxy handler.
 *
 * @param {object|Function} target Raw object, function, class instance, collection, or DOM node to wrap.
 * @param {ProxyHandler<object>} [handler={}] Custom proxy traps for the signal.
 * @param {Function} [init] Optional initializer called once with (target, proxy).
 * @returns {Proxy} Existing or newly created signal proxy for target.
 * @throws {TypeError} If target is not object-like, handler is not an object, or init is not a function.
 * @throws {*} Re-throws errors from init.
 */
function createSignal(target, handler = {}, init) {
    assertSignalTarget(target, 'createSignal');
    assertProxyHandler(handler, 'createSignal');
    if (init !== undefined && typeof init !== 'function') {
        throw new TypeError('🌊 simplyflow/state: createSignal() expects init to be a function')
    }

    if (isSignal(target)) {
        return target
    }

    const existing = getSignal(target);
    if (existing) {
        return existing
    }

    const proxy = new Proxy(target, signalProxyHandler(handler));
    registerSignal(target, proxy);
    init?.(target, proxy);
    return proxy
}

/**
 * Creates a transparent reactive proxy for an object, collection, class instance, DOM node, or function.
 *
 * @param {object|Function} [value={}] Target to wrap.
 * @returns {Proxy} Existing or newly created signal proxy for value.
 * @throws {TypeError} If value is not object-like.
 */
function signal$1(value = {}) {
    if (!isObjectLike(value)) {
        throw new TypeError(
            `🌊 simplyflow/state: signal() expects an object, array, Map, Set, class instance, or function; received ${typeof value}`
        )
    }
    return createSignal(value, signalHandler)
}

let tracers = [];
let tracing = false;

function callTracers(kind, ...params) {
    for (const tracer of tracers) {
        tracer[kind]?.(...params);
    }
}

let batchedListeners = new Set();
let batchDepth = 0;

// A bulk operation can read raw rows after declaring its dependencies.
// Share membership across operations on the same input. A row edit only
// visits subscriptions for the changed key, even across different models.
const rowMembers = new WeakMap();
const rowFields = new Map();
const arrayContents = Symbol('array contents');

/**
 * Track structural edits and writes to the declared top-level row fields.
 * Returns raw records for a synchronous bulk read within an effect.
 */
function trackRows(rows, fields) {
    const source = raw(rows);
    const compute = computeStack.at(-1);
    if (!compute || !isSignal(rows) || !Array.isArray(source)) {
        return rows
    }

    notifyGet(rows, arrayContents);
    let index = rowMembers.get(rows);
    if (!index) {
        const members = new WeakSet();
        let records = source;
        for (let i = 0; i < source.length; i++) {
            const row = source[i];
            const record = raw(row);
            // A preceding filter can return an array of proxies. Unwrap
            // once, without changing its result or copying plain arrays.
            if (isObjectLike(row) && row !== record) {
                if (records === source) records = source.slice();
                records[i] = record;
            }
            if (isObjectLike(record)) members.add(record);
        }
        index = {members, records};
        rowMembers.set(rows, index);
    }

    compute.rowSubscriptions ??= [];
    for (const field of fields) {
        const key = typeof field === 'symbol' ? field : String(field);
        if (!rowFields.has(key)) rowFields.set(key, new Set());
        const subscription = {compute, members: index.members, key};
        rowFields.get(key).add(subscription);
        compute.rowSubscriptions.push(subscription);
    }
    return index.records
}

function clearRowSubscriptions(compute) {
    for (const subscription of compute.rowSubscriptions) {
        const group = rowFields.get(subscription.key);
        group.delete(subscription);
        if (!group.size) rowFields.delete(subscription.key);
    }
    delete compute.rowSubscriptions;
}

/**
 * Triggers effects that depend on the changed signal properties in context.
 *
 * @param {Proxy} self Signal whose properties changed.
 * @param {Map<string|symbol|number, object>} [context=new Map()] Change map, usually created with makeContext().
 * @returns {void}
 * @throws {TypeError} If self is not a signal or context is not a Map.
 */
function notifySet(self, context = new Map()) {
    if (!isSignal(self)) {
        throw new TypeError('🌊 simplyflow/state: notifySet() expects a signal as first argument')
    }
    if (!(context instanceof Map)) {
        throw new TypeError('🌊 simplyflow/state: notifySet() expects context to be a Map; use makeContext()')
    }

    const listeners = new Set();
    if (Array.isArray(self) && context.size) {
        rowMembers.delete(self);
        for (const listener of listenersFor(self, arrayContents)) {
            addContextChange(listener, arrayContents, {});
            listeners.add(listener);
        }
    }
    context.forEach((change, property) => {
        const group = rowFields.get(property);
        if (group) {
            const row = raw(self);
            for (const {compute, members} of group) {
                if (members.has(row)) {
                    addContextChange(compute, property, change);
                    listeners.add(compute);
                }
            }
        }

        for (const listener of listenersFor(self, property)) {
            // Avoid makeContext() here: notifySet() is a hot path and this loop
            // can run once per changed property per listener. Writing directly
            // to the listener context keeps object/Map keys intact and avoids
            // creating a short-lived Map for every listener notification.
            addContextChange(listener, property, change);
            listeners.add(listener);
        }
    });

    if (!listeners.size) {
        return
    }

    if (batchDepth) {
        for (const listener of listeners) {
            batchedListeners.add(listener);
        }
        return
    }

    runListeners(listeners, self, context);
}

/**
 * Creates a normalized change context map for notifySet().
 *
 * @param {Map|object|string|symbol|number} property Property name, property-to-change object, or existing context Map.
 * @param {object} [change] Change metadata when property names a single changed property.
 * @returns {Map<string|symbol|number, object>} Normalized change context.
 * @throws {never} Does not intentionally throw.
 */
function makeContext(property, change) {
    const context = new Map();

    if (property instanceof Map) {
        property.forEach((change, prop) => context.set(prop, change));
        return context
    }

    if (property !== null && typeof property === 'object') {
        for (const prop of Reflect.ownKeys(property)) {
            context.set(prop, property[prop]);
        }
    } else {
        context.set(property, change);
    }
    return context
}

function addContextChange(listener, property, change) {
    if (!listener.context) {
        listener.context = new Map();
    }
    listener.context.set(property, change);
    listener.needsUpdate = true;
}

function clearContext(listener) {
    delete listener.context;
    delete listener.needsUpdate;
}

/**
 * Records a dependency on self[property] for the currently running effect.
 *
 * @param {Proxy} self Signal being read.
 * @param {string|symbol|number} property Property being read.
 * @returns {void}
 * @throws {never} Does not intentionally throw.
 */
function notifyGet(self, property) {
    const currentCompute = computeStack[computeStack.length - 1];
    if (!currentCompute || currentCompute.skipDependency?.(self, property)) {
        return
    }
    setListeners(self, property, currentCompute);
}

const listenersMap = new WeakMap();
const computeMap = new WeakMap();

const emptyListeners = new Set();

function listenersFor(self, property) {
    return listenersMap.get(self)?.get(property) || emptyListeners
}

function setListeners(self, property, compute) {
    if (!listenersMap.has(self)) {
        listenersMap.set(self, new Map());
    }
    const listeners = listenersMap.get(self);
    if (!listeners.has(property)) {
        listeners.set(property, new Set());
    }
    listeners.get(property).add(compute);

    if (!computeMap.has(compute)) {
        computeMap.set(compute, new Map());
    }
    const dependencies = computeMap.get(compute);
    if (!dependencies.has(property)) {
        dependencies.set(property, new Set());
    }
    dependencies.get(property).add(self);
}

function clearListeners(compute) {
    if (compute.rowSubscriptions) clearRowSubscriptions(compute);
    const dependencies = computeMap.get(compute);
    if (!dependencies) {
        return
    }

    dependencies.forEach((signals, property) => {
        signals.forEach(signal => {
            const listeners = listenersMap.get(signal);
            listeners?.get(property)?.delete(compute);
        });
    });

    computeMap.delete(compute);
}

const computeStack = [];
const effectStack = [];
const signalStack = [];
const effectMap = new WeakMap();

function assertFunction(fn, name) {
    if (typeof fn !== 'function') {
        throw new TypeError(`🌊 simplyflow/state: ${name}() expects a function`)
    }
}

function assertNotRecursive(fn) {
    if (effectStack.includes(fn)) {
        throw new Error('🌊 simplyflow/state: Recursive update() call', { cause: fn })
    }
}

function effectSignal(fn) {
    let connectedSignal = signals.get(fn);
    if (!connectedSignal) {
        connectedSignal = signal$1({ current: null });
        signals.set(fn, connectedSignal);
    }
    return connectedSignal
}

function setEffectResult(connectedSignal, result) {
    if (result instanceof Promise) {
        result.then(value => {
            connectedSignal.current = value;
        });
    } else {
        connectedSignal.current = result;
    }
}

function runTracked(compute, connectedSignal, fn, effectType, args = [compute, computeStack, signalStack]) {
    if (signalStack.includes(connectedSignal)) {
        throw new Error('🌊 simplyflow/state: Cyclical dependency in update() call', { cause: fn })
    }

    clearListeners(compute);
    compute.effectFunction = fn;
    compute.effectType = effectType;
    computeStack.push(compute);
    signalStack.push(connectedSignal);

    let result;
    try {
        result = fn(...args);
    } finally {
        computeStack.pop();
        signalStack.pop();
        setEffectResult(connectedSignal, result);
    }
}

function runListeners(listeners, signal, context) {
    const currentEffect = computeStack[computeStack.length - 1];

    for (const listener of listeners) {
        if (listener !== currentEffect && listener?.needsUpdate) {
            if (listener.scheduleClock) {
                listener.scheduleClock();
            } else {
                if (signal && tracing && tracers.length) {
                    callTracers('set', signal, context, listener);
                }
                listener();
            }
        }
        clearContext(listener);
    }
}

/**
 * Runs fn immediately and reruns it synchronously when any signal property it reads changes.
 *
 * @param {Function} fn Effect function to run and track.
 * @returns {Proxy} Signal whose current property contains the latest effect result.
 * @throws {TypeError} If fn is not a function.
 * @throws {Error} If fn is already running recursively or creates a cyclic dependency.
 * @throws {*} Re-throws errors from fn during the initial run.
 */
function effect(fn) {
    assertFunction(fn, 'effect');
    assertNotRecursive(fn);
    effectStack.push(fn);

    const connectedSignal = effectSignal(fn);
    const compute = function computeEffect() {
        runTracked(compute, connectedSignal, fn, effect);
    };
    compute.fn = fn;
    effectMap.set(connectedSignal, compute);

    compute();
    return connectedSignal
}

/**
 * Stops an effect, clears its dependencies, and releases its reusable function mapping.
 *
 * @param {Proxy} connectedSignal Signal returned by effect(), throttledEffect(), or clockEffect().
 * @param {{flush?: boolean}} [options] Run a pending throttled update before disposal.
 * @returns {void}
 * @throws {TypeError} If connectedSignal is not a signal.
 */
function destroy(connectedSignal, { flush = false } = {}) {
    if (!isSignal(connectedSignal)) {
        throw new TypeError('🌊 simplyflow/state: destroy() expects an effect signal')
    }

    const compute = effectMap.get(connectedSignal);
    if (!compute) {
        return
    }

    compute.destroy?.(flush);
    clearListeners(compute);

    if (compute.fn) {
        signals.delete(compute.fn);
        const index = effectStack.findIndex(fn => fn === compute.fn);
        if (index !== -1) {
            effectStack.splice(index, 1);
        }
    }

    effectMap.delete(connectedSignal);
}

/**
 * Runs fn while deferring effect execution until the outermost batch finishes.
 *
 * @param {Function} fn Function to run inside the batch.
 * @returns {*} The value returned by fn.
 * @throws {TypeError} If fn is not a function.
 * @throws {*} Re-throws errors from fn.
 */
function batch(fn) {
    assertFunction(fn, 'batch');
    batchDepth++;

    let result;
    try {
        result = fn();
    } finally {
        const finish = () => {
            batchDepth--;
            if (!batchDepth) {
                runBatchedListeners();
            }
        };

        if (result instanceof Promise) {
            result.then(finish, finish);
        } else {
            finish();
        }
    }
    return result
}

function runBatchedListeners() {
    const listeners = batchedListeners;
    batchedListeners = new Set();

    // Batched clocked dependency changes must be marked before clock ticks are
    // flushed. Otherwise batch(() => { clock.time++; source.value++ }) would see
    // the tick first and leave the source change pending until the next tick.
    const clocked = new Set();
    const ready = new Set();
    for (const listener of listeners) {
        if (listener.scheduleClock) {
            clocked.add(listener);
        } else {
            ready.add(listener);
        }
    }

    runListeners(clocked);
    runListeners(ready);
}

function scheduleTimeout(run, delay)
{
    const timer = globalThis.setTimeout(run, delay);
    return () => globalThis.clearTimeout(timer)
}

/**
 * Runs fn as an effect, throttling reruns to at most once per throttleTime milliseconds.
 *
 * @param {Function} fn Effect function to run and track.
 * @param {number} throttleTime Minimum time in milliseconds between reruns after the initial run.
 * @param {object} [options]
 * @param {Function} [options.schedule] Schedules a callback after a delay and returns its cancellation function.
 * @returns {Proxy} Signal whose current property contains the latest effect result.
 * @throws {TypeError} If fn is not a function or throttleTime is not a non-negative finite number.
 * @throws {Error} If fn is already running recursively or creates a cyclic dependency.
 * @throws {*} Re-throws errors from fn during the initial run.
 */
function throttledEffect(fn, throttleTime, { schedule = scheduleTimeout } = {}) {
    assertFunction(fn, 'throttledEffect');
    if (!Number.isFinite(throttleTime) || throttleTime < 0) {
        throw new TypeError('🌊 simplyflow/state: throttledEffect() expects throttleTime to be a non-negative number')
    }
    assertNotRecursive(fn);
    effectStack.push(fn);

    const connectedSignal = effectSignal(fn);
    let throttledUntil = 0;
    let hasChange = true;
    let cancelPending = null;

    const compute = function computeEffect() {
        const now = Date.now();
        if (throttledUntil > now) {
            hasChange = true;
            scheduleUpdate();
            return
        }

        runTracked(compute, connectedSignal, fn, throttledEffect);
        hasChange = false;
        throttledUntil = Date.now() + throttleTime;
    };

    function scheduleUpdate() {
        if (cancelPending) {
            return
        }

        const delay = Math.max(0, throttledUntil - Date.now());
        cancelPending = schedule(() => {
            cancelPending = null;
            if (hasChange) {
                compute();
            }
        }, delay);
    }

    compute.fn = fn;
    compute.destroy = flush => {
        try {
            if (flush && hasChange) {
                throttledUntil = 0;
                compute();
            }
        } finally {
            cancelPending?.();
            cancelPending = null;
            hasChange = false;
        }
    };
    effectMap.set(connectedSignal, compute);

    try {
        compute();
    } catch (error) {
        destroy(connectedSignal);
        throw error
    }
    return connectedSignal
}

/**
 * Runs fn without recording signal reads as dependencies for the current effect.
 *
 * @param {Function} fn Function to run without dependency tracking.
 * @returns {*} The value returned by fn.
 * @throws {TypeError} If fn is not a function.
 * @throws {*} Re-throws errors from fn.
 */
function untracked(fn) {
    assertFunction(fn, 'untracked');
    const index = computeStack.length - 1;
    const current = computeStack[index];
    computeStack[index] = false;
    try {
        return fn()
    } finally {
        computeStack[index] = current;
    }
}

// Comment placeholders participate in the same row ordering as elements,
// but only elements can carry a key attribute.
const commentKeys = new WeakMap();

function getItemKey(node, attribute)
{
    return node.getAttribute?.(attribute) ?? commentKeys.get(node)
}

function setItemKey(node, attribute, key)
{
    if (node.nodeType === Node.COMMENT_NODE) {
        commentKeys.set(node, String(key));
    } else {
        node.setAttribute(attribute, key);
    }
}


// Dynamic :key command values use the row path to distinguish nested rows.
const commandKeyPaths = new WeakMap();

function writesFromDom(binding, context)
{
    return binding.options.twoway || context.edit
}

/**
 * This function is used by default to render dom elements with the `data-flow-field` attribute.
 * It will switch to only switching in template content if the context has any templates.
 * Otherwise it will call the matching render function depending on the tagName of the
 * context.element
 */
function field(context)
{
    if (context.templates?.length) {
        fieldByTemplates.call(this, context);
        // TODO: check if existence of one or more templates must mean that
        // only the template rendering is applied, instead of also rendering attributes
    } else if (Object.hasOwnProperty.call(this.options.renderers, context.element.tagName)) {
        const renderer = this.options.renderers[context.element.tagName];
        if (renderer) {
            renderer.call(this, context);
        }
    } else if (this.options.renderers['*']) {
        this.options.renderers['*'].call(this, context);
    }
    return context
}

/**
 * This function is used by default to render DOM elements with the `data-flow-list` attribute.
 * The context.value must be an array. And context.templates must not be empty.
 */
function list(context)
{
    if (!Array.isArray(context.value)) {
        context.value = [context.value];
    }
    // make sure this effect is triggered if the length of the array changes
    context.value.length;
    if (!context.templates?.length) {
        console.error('🌊 simplyflow/bind: No templates found in', context.element);
    } else {
        arrayByTemplates.call(this, context);
    }
    return context
}

/**
 * This function is used by default to render DOM elements with the `data-flow-map` attribute.
 * The context.value must be a non-null object. And context.templates must not be empty.
 */
function map(context)
{
    if (typeof context.value != 'object' || !context.value) {
        console.error('🌊 simplyflow/bind: Value is not an object.', context.element, context.path, context.value);
    } else if (!context.templates?.length) {
        console.error('🌊 simplyflow/bind: No templates found in', context.element);
    } else {
        objectByTemplates.call(this, context);
    }
    return context
}

function isInt(s) {
    if (parseInt(s)==s) {
        return true
    }
}

/**
 * This function sets a given value on the given path, starting at the given root.
 * It will automatically create objects if a path part does not yet exist.
 * @param root the root object
 * @param path a JSON path
 * @param value the value to set
 */
function setValueByPath(root, path, value, options={})
{
    batch(() => {
        let parts = path.split('.');
        let curr = root;
        let part;
        part = parts.shift();
        let prev = null;
        let prevPart = null;
        let prevCurr = curr;
        while (part && curr) {
            prevCurr = curr;
            part = decodeURIComponent(part);
            if (part=='0' && !Array.isArray(curr)) {
                // ignore so that data-flow-list="nonarray" will work
            } else if (part==':key') {
                // FIXME: should change the key, not the value... not supported yet?
                throw new Error('🌊 simplyflow/bind: setting key not yet supported')
                curr = prevPart;
            } else if (part==':value') {
                // do nothing
            } else if (Array.isArray(curr) && !isInt(part) && typeof curr[part]=='undefined') {
                prev = curr[0];
                curr = curr[0][part]; // so that data-flow-field="array.foo" works
            } else {
                prev = curr;
                curr = curr[part];
            }
            prevPart = part;
            part = parts.shift();
            if (part && !curr) {
                // path in html does not exist yet, so create it
                const intKey = parseInt(part);
                if (intKey>=0 && part===''+intKey) {
                    prevCurr[prevPart] = [];
                } else {
                    prevCurr[prevPart] = {};
                }
                curr = prevCurr[prevPart];
            }
        }
        if (prev && prevPart && options.replace) {
            prev[prevPart] = value;
        } else if (prev && prevPart && prev[prevPart]!==value) {
            if (Array.isArray(value)) {
                prev[prevPart] = value;
            } else if (value && typeof value=='object') {
                curr = prev[prevPart];
                if (!curr) {
                    // last part of path in html does not exist yet, create it
                    prev[prevPart] = {};
                    curr = prev[prevPart];
                }
                for (const prop in value) {
                    if (curr[prop]!==value[prop]) {
                        curr[prop] = value[prop];
                    }
                }
            } else {
                prev[prevPart] = value;
            }
        }
    });
}

const stableRowKeys = new WeakMap();

function listKeys(values, path, host)
{
    const seen = new Set();
    return Array.from(values, (value, index) => {
        const key = getValueByPath(value, path);
        const duplicate = seen.has(key);
        if (duplicate || (typeof key !== 'string' && !Number.isFinite(key))) {
            const problem = duplicate
                ? 'duplicates an earlier key'
                : 'must be a string or finite number';
            throw new Error(diagnostic(
                `list key "${path}" at row ${index + 1} ${problem}.`, 'list-key'
            ), { cause: host })
        }
        seen.add(key);
        return key
    })
}

/**
 * Renders an array value by applying templates for each entry
 * Replaces or removes existing DOM children if needed
 * Reuses (doesn't touch) DOM children if template doesn't change
 * FIXME: this doesn't handle situations where there is no matching template
 * this messes up self healing. check renderObjectByTemplates for a better implementation
 */
function arrayByTemplates(context)
{
    const attribute      = this.options.attribute;
    const attributes     = [attribute+'-field',attribute+'-edit',attribute+'-list',attribute+'-map',attribute+'-value-path'];
    const valueAttribute = attribute+'-value';
    const attrQuery      = '['+[...attributes, valueAttribute].join('],[')+']';
    const keyAttribute   = attribute+'-key';
    const items          = Array.from(context.element.childNodes).filter(node => getItemKey(node, keyAttribute) != null);
    const usedItems      = new Set();
    let cursor           = 0;

    const host = context.element;
    const keyPath = host.getAttribute(attribute + '-list-key');
    const keys = keyPath ? listKeys(context.value, keyPath, host) : null;
    const rowsByKey = keys ? new Map(items.map(item => [stableRowKeys.get(item), item])) : null;
    const focused = keys ? host.getRootNode().activeElement : null;
    const preserveFocus = focused && host.contains(focused);

    context.list = context.value;

    function createRow(binding, key) {
        const fragment = binding.applyTemplate(context);
        if (keys) {
            const root = Array.from(fragment.childNodes).find(node => node[DEP.TEMPLATE]);
            if (root) {
                stableRowKeys.set(root, key);
            }
        }
        return fragment
    }

    for (let index = 0; index < context.value.length; index++) {
        context.index = index;
        const value = context.list[index];
        const item = nextUnusedItem(items, usedItems, cursor);
        const stableKey = keys?.[index];

        if (!item) {
            host.appendChild(createRow(this, stableKey));
            continue
        }

        const newTemplate = this.findTemplate(context.templates, value);
        const reusableItem = rowsByKey
            ? rowsByKey.get(stableKey)
            : item[DEP.VALUE] === value
                ? item
                : findReusableItem(items, usedItems, value, newTemplate, cursor + 1);

        if (reusableItem) {
            const replace = newTemplate !== reusableItem[DEP.TEMPLATE] ||
                (context.refreshTemplate && newTemplate === context.refreshTemplate);
            if (replace) {
                const replacement = createRow(this, stableKey);
                if (keys && reusableItem !== item) {
                    host.insertBefore(replacement, item);
                    reusableItem.remove();
                } else {
                    host.replaceChild(replacement, reusableItem);
                }
            } else {
                if (reusableItem !== item) {
                    if (keys && host.moveBefore) {
                        host.moveBefore(reusableItem, item);
                    } else {
                        host.insertBefore(reusableItem, item);
                    }
                }
                const changed = keys && (getItemKey(reusableItem, keyAttribute) !== String(index) ||
                    reusableItem[DEP.VALUE] !== value);
                updateItemKey(reusableItem, index, context.path, keyAttribute, attributes, attrQuery, valueAttribute);
                reusableItem[DEP.VALUE] = value;
                if (keys && changed && reusableItem.nodeType === Node.ELEMENT_NODE) {
                    this.rebindListItem(reusableItem);
                }
            }
            usedItems.add(reusableItem);
            if (reusableItem === item) {
                cursor++;
            }
            continue
        }

        host.insertBefore(createRow(this, stableKey), item);
    }

    for (const item of items) {
        if (!usedItems.has(item)) {
            item.remove();
        }
    }

    if (preserveFocus && host.contains(focused) && host.getRootNode().activeElement !== focused) {
        focused.focus({ preventScroll: true });
    }

    if (this.options.twoway) {
        trackDomList.call(this, context.element);
    }
}

function nextUnusedItem(items, usedItems, start)
{
    while (start < items.length) {
        const item = items[start];
        if (!usedItems.has(item)) {
            return item
        }
        start++;
    }
}

function findReusableItem(items, usedItems, value, template, start)
{
    for (let i = start; i < items.length; i++) {
        const item = items[i];
        if (!usedItems.has(item) && item[DEP.VALUE] === value && item[DEP.TEMPLATE] === template) {
            return item
        }
    }
}


function updateItemKey(item, key, path, keyAttribute, attributes, attrQuery, valueAttribute)
{
    const oldKey = getItemKey(item, keyAttribute);
    const newKey = ''+key;

    if (oldKey === newKey) {
        return
    }

    setItemKey(item, keyAttribute, newKey);
    if (item.nodeType === Node.COMMENT_NODE) {
        return
    }

    const oldPrefix = path+'.'+oldKey;
    const newPrefix = path+'.'+newKey;
    const bindings = Array.from(item.querySelectorAll(attrQuery));
    if (item.matches(attrQuery)) {
        bindings.unshift(item);
    }

    for (let binding of bindings) {
        const commandPath = commandKeyPaths.get(binding);
        if (commandPath === oldPrefix) {
            binding.setAttribute(valueAttribute, newKey);
            commandKeyPaths.set(binding, newPrefix);
        } else if (commandPath?.startsWith(oldPrefix+'.')) {
            commandKeyPaths.set(binding, newPrefix+commandPath.slice(oldPrefix.length));
        }
        for (let attr of attributes) {
            const bindPath = binding.getAttribute(attr);
            if (!bindPath || bindPath.substr(0,5)===':root') {
                continue
            }
            if (bindPath === oldPrefix) {
                binding.setAttribute(attr, newPrefix);
            } else if (bindPath.startsWith(oldPrefix+'.')) {
                binding.setAttribute(attr, newPrefix+bindPath.substr(oldPrefix.length));
            }
        }
    }
}

/**
 * Renders an object value by applying templates for each entry (Object.entries)
 * Replaces,moves or removes existing DOM children if needed
 * Reuses (doesn't touch) DOM children if template doesn't change
 */
function objectByTemplates(context)
{
    const attribute      = this.options.attribute;
    const attributes     = [attribute+'-field',attribute+'-edit',attribute+'-list',attribute+'-map',attribute+'-value-path'];
    const valueAttribute = attribute+'-value';
    const attrQuery      = '['+[...attributes, valueAttribute].join('],[')+']';
    const keyAttribute   = attribute+'-key';
    const items          = Array.from(context.element.childNodes).filter(node => getItemKey(node, keyAttribute) != null);
    const usedItems      = new Set();
    let cursor           = 0;

    context.list = context.value;

    for (let key in context.list) {
        context.index = key;
        const value = context.list[key];
        let item = nextUnusedItem(items, usedItems, cursor);

        if (!item) {
            context.element.appendChild(this.applyTemplate(context));
            continue
        }

        const newTemplate = this.findTemplate(context.templates, value);
        let reusableItem;

        if (getItemKey(item, keyAttribute) === key) {
            reusableItem = item;
        } else {
            reusableItem = findItemByKey(items, usedItems, key, keyAttribute)
                || findReusableItem(items, usedItems, value, newTemplate, cursor);
        }

        if (reusableItem) {
            if (newTemplate !== reusableItem[DEP.TEMPLATE] || (context.refreshTemplate && newTemplate === context.refreshTemplate)) {
                context.element.replaceChild(this.applyTemplate(context), reusableItem);
            } else {
                if (reusableItem !== item) {
                    context.element.insertBefore(reusableItem, item);
                }
                updateItemKey(reusableItem, key, context.path, keyAttribute, attributes, attrQuery, valueAttribute);
                reusableItem[DEP.VALUE] = value;
            }
            usedItems.add(reusableItem);
            if (reusableItem === item) {
                cursor++;
            }
            continue
        }

        context.element.insertBefore(this.applyTemplate(context), item);
    }

    for (let item of items) {
        if (!usedItems.has(item)) {
            item.remove();
        }
    }
}

function findItemByKey(items, usedItems, key, keyAttribute)
{
    const stringKey = ''+key;
    for (let item of items) {
        if (!usedItems.has(item) && getItemKey(item, keyAttribute) === stringKey) {
            return item
        }
    }
}

/**
 * renders the contents of an html element by rendering
 * a matching template, once.
 */
function fieldByTemplates(context)
{
    const rendered = Array.from(context.element.childNodes).find(node =>
        node[DEP.TEMPLATE] || (node.nodeType === Node.ELEMENT_NODE && node.tagName !== 'TEMPLATE'));
    const template = this.findTemplate(context.templates, context.value);
    context.parent = getParentPath(context.element);
    if (rendered) {
        if (template) {
            if (rendered[DEP.TEMPLATE] !== template || template === context.refreshTemplate) {
                const clone = this.applyTemplate(context);
                context.element.replaceChild(clone, rendered);
            }
        } else {
            context.element.removeChild(rendered);
        }
    } else if (template) {
        const clone = this.applyTemplate(context);
        context.element.appendChild(clone);
    }
}

function getParentPath(el, attribute)
{
    const parentEl  = el.parentElement?.closest(`[${attribute}-list],[${attribute}-map]`);
    if (!parentEl) {
        return ''
    }
    if (parentEl.hasAttribute(`${attribute}-list`)) {
        return parentEl.getAttribute(`${attribute}-list`)+'.'
    }
    return parentEl.getAttribute(`${attribute}-map`)+'.'
}

/**
 * renders a single input type
 * for radio/checkbox inputs it only sets the checked attribute to true/false
 * if the value attribute matches the current value
 * for other inputs the value attribute is updated
 */
function input(context)
{
    const el  = context.element;
    let value = context.value;

    // Inputs display their bound primitive in `value`, not `innerHTML`.
    // Calling element() here would also enable two-way tracking on
    // innerHTML, which would overwrite text input data with an empty string.
    if (value && typeof value === 'object' && !Array.isArray(value)) {
        setProperties(el, value, 'title', 'id', 'className', 'value', 'checked');
        value = value.value;
    }
    if (typeof value == 'undefined') {
        value = '';
    }
    if (el.type=='checkbox') {
        el.checked = checkboxIsChecked(el, value);
    } else if (el.type=='radio') {
        el.checked = matchValue(el.value, value);
    } else if (!matchValue(el.value, value)) {
        el.value = ''+value;
    }

    if (writesFromDom(this, context)) {
        if (el.type=='checkbox') {
            trackDomField.call(this, context.element, ['checked'], true, 'checked', checkboxEditValue, context);
        } else if (el.type=='radio') {
            trackDomField.call(this, context.element, ['checked'], true, 'checked', radioEditValue, context);
        } else {
            trackDomField.call(this, context.element, ['value'], true, 'value', undefined, context);
        }
    }
}

function checkboxIsChecked(el, value)
{
    if (Array.isArray(value)) {
        return value.some(selected => matchValue(el.value, selected))
    }
    if (typeof value === 'boolean') {
        return value
    }
    return matchValue(el.value, value)
}

function checkboxEditValue(el, currentValue)
{
    // An array-bound checkbox toggles its value in that array. Otherwise a
    // checkbox edits a boolean; this keeps the app API simple and predictable.
    // Existing string values are left alone on the initial checked render so
    // lower-level two-way bindings do not immediately rewrite legacy data.
    if (Array.isArray(currentValue)) {
        const value = el.value;
        const values = currentValue.filter(item => !matchValue(item, value));
        if (el.checked) {
            values.push(value);
        }
        return values
    }
    if (typeof currentValue === 'boolean') {
        return el.checked
    }
    if (el.checked && matchValue(el.value, currentValue)) {
        return currentValue
    }
    return el.checked
}

function radioEditValue(el, currentValue)
{
    // Browsers fire the useful change event on the newly checked radio. If this
    // radio is not checked, leave the bound value unchanged.
    if (!el.checked) {
        return undefined
    }
    return el.value
}

/**
 * Sets the value of the button, doesn't touch the innerHTML
 */
function button(context)
{
    element.call(this, context, 'value');
}

/**
 * Sets the selected attribute of select options
 */
function select(context)
{
    const el  = context.element;
    let value = context.value;

    if (value === null) {
        value = '';
    }

    if (Array.isArray(value)) {
        for (let option of el.options) {
            option.selected = value.some(selected => matchValue(option.value, selected));
            if (option.selected) {
                option.setAttribute('selected', true);
            } else {
                option.removeAttribute('selected');
            }
        }
    } else if (typeof value!='object') {
        let option = Array.from(el.options).find(o => matchValue(o.value,value));
        if (option) {
            option.selected = true;
            option.setAttribute('selected', true);
        }
    } else { // value is a non-null object
        if (value.options) {
            setSelectOptions(el, value.options);
        }
        if (typeof value.selected !== 'undefined') {
            select.call(this, Object.assign({}, context, {value:value.selected}));
        }
        setProperties(el, value, 'name', 'id', 'selectedIndex', 'className'); // allow innerHTML? if so call element instead
    }

    if (writesFromDom(this, context)) {
        if (el.multiple) {
            trackDomField.call(this, context.element, ['value'], true, 'value', selectMultipleEditValue, context);
        } else {
            trackDomField.call(this, context.element, ['value'], true, 'value', undefined, context);
        }
    }
}

function selectMultipleEditValue(el)
{
    // Keep multiple-select editing as ordinary data: an array of selected values.
    // Reading `value` registers the DOM dependency; the change listener notifies
    // it whenever the selection changes.
    el.value;
    return Array.from(el.options)
        .filter(option => option.selected)
        .map(option => option.value)
}

/**
 * adds a single option to a select element. The option.text property is optional, if not set option.value is used.
 * @param select The select element
 * @param option An option descriptor, either a string, object with {text,value,defaultSelected,selected} properties or an Option object
 */
function addOption(select, option)
{
    if (!option) {
        return
    }
    if (typeof option !== 'object') {
        select.options.add(new Option(''+option));
    } else if (option.text) {
        select.options.add(new Option(option.text, option.value, option.defaultSelected, option.selected));
    } else if (typeof option.value != 'undefined') {
        select.options.add(new Option(''+option.value, option.value, option.defaultSelected, option.selected));
    }
}

/**
 * This function clears all existing options of a select element, and adds the specified options.
 */
function setSelectOptions(select,options)
{
    //@TODO: only update in case of changes?
    select.innerHTML = '';
    if (Array.isArray(options)) {
        for (const option of options) {
            addOption(select, option);
        }
    } else if (options && typeof options == 'object') {
        for (const option in options) {
            addOption(select, { text: options[option], value: option });
        }
    }
}

/**
 * Sets the innerHTML and href, id, title, target, name, newwindow, nofollow attributes of an anchor
 */
function anchor(context)
{
    element.call(this, context, 'target', 'href', 'name', 'newwindow', 'nofollow');
    if (writesFromDom(this, context)) {
        batch(() => {
            updateProperties.call(this, context, ['target', 'href', 'name', 'newwindow', 'nofollow']);
        });
    }
}

/**
 * Sets the title, id, alt and src attributes of an image.
 */
function image(context)
{
    setProperties(context.element, context.value, 'title', 'alt', 'src', 'id');
    if (writesFromDom(this, context)) {
        batch(() => {
            updateProperties.call(this, context, ['title', 'alt', 'src', 'id']);
        });
    }
}

/**
 * Sets the title, id and src attribute of an iframe
 */
function iframe(context)
{
    setProperties(context.element, context.value, 'title', 'src', 'id');
    if (writesFromDom(this, context)) {
        batch(() => {
            updateProperties.call(this, context, ['title','src','id']);
        });
    }
}

/**
 * Sets the content and id attribute of a meta element
 */
function meta(context)
{
    setProperties(context.element, context.value, 'content', 'id');
    if (writesFromDom(this, context)) {
        batch(() => {
            updateProperties.call(this, context, ['content','id']);
        });
    }
}

/**
 * sets the innerHTML and title and id properties of any HTML element
 */
function element(context, ...extraprops)
{
    const el  = context.element;
    let value = context.value;
    let valueIsString = false;
    if (typeof value!='undefined' && value!==null) {
        let strValue = ''+value;
        if (typeof value!='object' || strValue.substring(0,8)!='[object ') {
            value = { innerHTML: value };
            valueIsString = true;
        }
    }
    const props = ['innerHTML','title','id','className'].concat(extraprops);
    setProperties(el, value, ...props);
    if (writesFromDom(this, context)) {
        trackDomField.call(this, context.element, props, valueIsString, 'innerHTML', undefined, context);
    }
}

/**
 * Sets a list of properties on a dom element, equal to 
 * the string value of a data object
 * only updates the dom element if the property doesn't match
 */
function setProperties(el, data, ...properties) {
    if (!data || typeof data!=='object') {
        return
    }
    for (const property of properties) {
        if (typeof data[property] === 'undefined') {
            continue
        }
        if (matchValue(el[property], data[property])) {
            continue
        }
        if (data[property] === null) {
            el[property] = '';
        } else {
            el[property] = ''+data[property];
        }
    }
}


function updateProperties(context, properties)
{
    trackDomField.call(this, context.element, properties, false, 'innerHTML', undefined, context);
}

function getProperties(el, ...properties) {
    const result = {};
    for (const property of properties) {
        switch(property) {
            default: 
                result[property] = el[property];
            break
        }
    }
    return result
}

/**
 * Returns true if a matches b, either by having the
 * same string value, or matching string :empty against a falsy value
 */
function matchValue(a,b)
{
    if (a==':empty' && !b) {
        return true
    }
    if (b==':empty' && !a) {
        return true
    }
    if (''+a == ''+b) {
        return true
    }
    return false
}

/**
 * DOM-to-data effects owned by mounted editable fields and lists.
 */
const domEffects = new WeakMap();

function releaseDomBinding(element, flush) {
    const effect = domEffects.get(element);
    if (effect) {
        domEffects.delete(element);
        destroy(effect, { flush });
    }
}

/**
 * Tracks element => mutationObservers
 */
const observers = new WeakMap();

/**
 * A dom signal is a Proxy, to track access to properties
 */
const domSignalHandler = {
    get: (target, property, receiver) => {
        const value = target?.[property];
        notifyGet(receiver, property);
        if (typeof value === 'function') {
            return value.bind(target) // make sure element functions are not linked to the proxy
        }
        if (value && typeof value == 'object') {
            return signal$1(value)
        }
        return value
    },
    set: (target, property, value, receiver) => {
        const current = target[property];
        target[property] = value;
        const now = target[property];
        if (!Object.is(current, now)) {
            notifySet(receiver, makeContext(property, { was: current, now }));
        }
        return true
    },
    has: (target, property) => {
        const receiver = getSignal(target);
        if (receiver) {
            notifyGet(receiver, property);
        }
        return Reflect.has(target, property)
    },
    ownKeys: (target) => {
        // The ownKeys trap has no receiver argument. Recover the stable signal
        // proxy so Object.keys(domSignal) can track DOM key iteration.
        const receiver = getSignal(target);
        if (receiver) {
            notifyGet(receiver, DEP.ITERATE);
        }
        return Reflect.ownKeys(target)
    }
};

/**
 * This function returns a dom signal. Using this in an effect() function
 * will automatically trigger the effect if a property of the dom signal 
 * changes.
 * Valid options are any of the mutationObserver options, like characterData, subtree, etc.
 * @param HTMLElement el
 * @param Object options
 * @returns Proxy
 */
function signal(el, options) {
    if (isSignal(el)) {
        return el
    }

    const existing = getSignal(el);
    if (existing) {
        return existing
    }

    return createSignal(el, domSignalHandler, (target, proxy) => {
        domListen(target, proxy, options);
    })
}

/**
 * This sets up the mutationObserver that calls notifySet on changes in the DOM
 */
function domListen(el, signal, options) {
    const defaultOptions = {
        characterData: true,
        subtree: true,
        attributes: true,
        attributesOldValue: true,
        childList: true
    };
    if (!options) {
        options = defaultOptions;
    }
    let oldContentHTML = el.innerHTML;
    let oldContentText = el.innerText;
    if (!observers.has(el)) {
        const observer = new MutationObserver((mutationList, observer) => {
            // collect changes
            const changes = {};
            for (const mutation of mutationList) {
                if (mutation.type==='attributes') {
                    // check if any listeners for each attribute
                    changes[mutation.attributeName] = mutation.attributeOldValue;
                } else if (mutation.type==='subtree' || mutation.type==='characterData') {
                    // change on innerHTML/innerText
                    if (el.innerHTML != oldContentHTML) {
                        changes.innerHTML = oldContentHTML;
                        oldContentHTML = el.innerHTML;
                    }
                    if (el.innerText != oldContentText) {
                        changes.innerText = oldContentText;
                        oldContentText = el.innerText;
                    }
                } else if (mutation.type==='childList') {
                    changes.children = { //FIXME: overwrites changes in this list path if list is rendered multiple times
                        was: Array.from(el.children) //FIXME; fill in 'now'
                    };
                    changes.length = -1; //FIXME: don't do this :)
                    if (el.innerHTML != oldContentHTML) {
                        changes.innerHTML = oldContentHTML;
                        oldContentHTML = el.innerHTML;
                    }
                    if (el.innerText != oldContentText) {
                        changes.innerText = oldContentText;
                        oldContentText = el.innerText;
                    }
                } else {
                    console.log('nothing to do for',el,mutation.type);
                }
            }
            for (const prop in changes) {
                notifySet(signal, makeContext(prop, { was: changes[prop], now: el[prop] }));
            }
        });
        observer.observe(el, options);
        observers.set(el, observer);
        //@TODO: unregister the observer when el is removed from the dom (after a timeout)
        if (el.matches('input, textarea, select')) {
            let prevValue = el.value;
            let prevChecked = el.checked;
            const notifyFormValue = () => {
                notifySet(signal, makeContext('value', { was: prevValue, now: el.value }));
                prevValue = el.value;
                if ('checked' in el) {
                    notifySet(signal, makeContext('checked', { was: prevChecked, now: el.checked }));
                    prevChecked = el.checked;
                }
            };
            el.addEventListener('change', notifyFormValue);
            if (el.matches('input, textarea')) {
                el.addEventListener('input', notifyFormValue);
            }
        }
    }
}

/**
 * This function sets up the dom signal on an element, provided it has a `data-flow-list` attribute
 * @param HTMLElement element - the element to track
 * @returns Proxy
 */
function trackDomList(element)
{
    if (domEffects.has(element)) {
        return getSignal(element)
    }
    if (!this.getBindingPath(element)) {
        throw new Error('🌊 simplyflow/bind: Could not find binding path for element', { cause: element })
    }
    const s = signal(element, {
        childList: true
    });
    const keyAttribute = (this.options.attribute || 'data-flow') + '-key';
    const effect = throttledEffect(() => {
        // Child-list mutations notify this dependency for elements and comments.
        notifyGet(s, 'children');
        untracked(() => { // don't track access to the data, only track dom changes
            batch(() => { // apply all changes in the list as one change
                let key=0;
                const path = this.getBindingPath(element);
                if (!path) {
                    return
                }
                const currentList = getValueByPath(this.options.root, path);
                const source = currentList.slice(); // make sure changes in currentList don't affect the original source
                for (const item of element.childNodes) {
                    if (item.tagName==='TEMPLATE') {
                        continue
                    }
                    const oldKey = getItemKey(item, keyAttribute);
                    if (oldKey != null) {
                        if (oldKey != key) {
                            setValueByPath(this.options.root, path+'.'+key,
                                source[oldKey]);
                        }
                        key++;
                    }
                }
                if (currentList.length>key) {
                    // remove extra values
                    currentList.length = key;
                }
            });
        });
    }, 50, { schedule: this.scheduleUpdate });
    domEffects.set(element, effect);
    return s
}

/**
 * This function sets up the dom signal on an element, provided it has a `data-flow-field` attribute
 * @param HTMLElement element - the element to track
 * @returns Proxy
 */
function trackDomField(element, props, valueIsString, stringProperty = 'innerHTML', getUpdateValue, context) {
    if (domEffects.has(element)) {
        return
    }
    if (!this.getBindingPath(element)) {
        throw new Error('🌊 simplyflow/bind: Could not find binding path for element', { cause: element })
    }
    const s = signal(element);
    batch(() => { // avoids cyclical dependencies - check why
        const effect = throttledEffect(() => {
            let updateValue;
            if (getUpdateValue) {
                // Custom edit extractors often need the current data value, for
                // example to toggle a checkbox value in an array. Read the DOM
                // properties here for dependency tracking, but read the data only
                // in the untracked section below to avoid DOM/data cycles.
                for (const prop of props) {
                    s[prop];
                }
            } else {
                updateValue = s[stringProperty];
                if (!valueIsString) {
                    updateValue = getProperties(s, ...props);
                }
            }
            untracked(() => { // don't track changes in data, only in the dom
                // Rendering a primitive value into the DOM usually turns it into
                // a string. Do not write that string straight back to the data
                // when it still represents the current value. This keeps numbers
                // and booleans stable after one-way rendering in a two-way bind.
                const path = this.getBindingPath(element);
                if (!path) {
                    return
                }
                const currentValue = getValueByPath(this.options.root, path);
                if (getUpdateValue) {
                    updateValue = getUpdateValue.call(this, s, currentValue);
                }
                if (typeof updateValue === 'undefined') {
                    return
                }
                if (context) {
                    context.path = path;
                }
                updateValue = this.extractValue?.(context, updateValue, currentValue) ?? updateValue;
                if (typeof updateValue === 'undefined') {
                    return
                }
                if (valueIsString && !Object.is(currentValue, updateValue) && String(currentValue) === updateValue) {
                    return
                }
                // don't trigger this effect when the data changes (root.path)
                setValueByPath(this.options.root, path, updateValue, { replace: context?.replaceValue });
            });
        }, 50, { schedule: this.scheduleUpdate });
        domEffects.set(element, effect);
    });
    return s
}

const escape_html = {
    render(context, next) {
        if (typeof context.value !== 'string') {
            return next(context)
        }
        if (usesValueProperty(context.element)) {
            context.value = { value: context.value };
        } else {
            context.value = { innerHTML: escapeHTML(context.value) };
        }
        return next(context)
    },

    extract(context, next) {
        if (typeof context.value === 'string') {
            context.value = unescapeHTML(context.value);
        } else if (context.value && typeof context.value === 'object') {
            if (typeof context.value.innerHTML === 'string') {
                context.value = unescapeHTML(context.value.innerHTML);
            } else if (typeof context.value.value === 'string') {
                context.value = context.value.value;
            }
        }
        return next(context)
    }
};

function usesValueProperty(element)
{
    return element?.tagName === 'INPUT' || element?.tagName === 'TEXTAREA'
}

function escapeHTML(value)
{
    return String(value)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;')
}

function unescapeHTML(value)
{
    const textarea = document.createElement('textarea');
    textarea.innerHTML = value;
    return textarea.value
}

function fixed_content(context, next) {
    if (typeof context.value == 'string') {
        context.value = {};
    } else {
        delete context.value?.innerHTML;
    }
    next(context);
}

const attributes = {
    render(context) {
        const names = getAttributeNames.call(this, context);
        setAttributes(context.element, context.value, names);
        if (context.edit) {
            trackDomField.call(
                this,
                context.element,
                names,
                false,
                'innerHTML',
                () => readAttributes(context.element, names),
                context
            );
        }
        return context
    },

    extract(context, next) {
        const names = getAttributeNames.call(this, context);
        context.value = readAttributes(context.element, names);
        context.replaceValue = true;
        return next ? next(context) : context
    }
};

function getAttributeNames(context)
{
    const attribute = this.options.attribute+'-attributes';
    const configured = context.element.getAttribute(attribute);
    if (configured) {
        return configured.split(/[\s,]+/).filter(Boolean)
    }
    if (context.value && typeof context.value === 'object' && !Array.isArray(context.value)) {
        return Object.keys(context.value)
    }
    if (context.currentValue && typeof context.currentValue === 'object' && !Array.isArray(context.currentValue)) {
        return Object.keys(context.currentValue)
    }
    return []
}

function setAttributes(element, data, names)
{
    if (!names.length || !data || typeof data !== 'object' || Array.isArray(data)) {
        return
    }
    for (const name of names) {
        const value = data[name];
        if (typeof value === 'undefined' || value === null) {
            element.removeAttribute(name);
        } else if (element.getAttribute(name) !== ''+value) {
            element.setAttribute(name, ''+value);
        }
    }
}

function readAttributes(element, names)
{
    const data = {};
    for (const name of names) {
        if (element.hasAttribute(name)) {
            data[name] = element.getAttribute(name);
        }
    }
    return data
}

/**
 * Implements one way databinding, updating dom elements with matching attributes
 * to changes in signals (see state.mjs)
 * 
 * @class
 */
class SimplyBind
{
    #pendingUpdates = 0
    #idleWaiters = []
    #idleTimer = null

    
    /**
     * @param Object options - a set of options for this instance, options may include:
     *  - root (signal) (required) - the root data object that contains al signals that can be bound
     *  - container (HTMLElement) - the dom element to use as the root for all bindings
     *  - attribute (string) - the prefix for the field, edit, list and map attributes, e.g. 'data-bind'
     *  - transformers (object name:function) - a map of transformer names and functions
     *  - app (object) - optional owning app, available as this.app in transformers
     *  - render (object with field, list and map properties); edit uses field renderers
     */
    constructor(options)
    {
        /**
         * A map of HTMLElements and the data bindings on each, in the form of 
         * the connectedSignal returned by the (throttled)Effect.
         * @type {Map}
         * @public
         */
        this.bindings = new Map();

        const defaultTransformers = {
                escape_html,
                fixed_content,
                attributes
        };
        const defaultOptions = {
            container: document.body,
            attribute: 'data-flow',
            transformers: defaultTransformers,
            render: {
                field: [field],
                list: [list],
                map: [map]
            },
            renderers: {
                'INPUT':input,
                'TEXTAREA':input,
                'BUTTON':button,
                'SELECT':select,
                'A':anchor,
                'IMG':image,
                'IFRAME':iframe,
                'META':meta,
                'TEMPLATE':null,
                '*':element
            },
            twoway: false
        };
        if (!options?.root) {
            throw new Error('🌊 simplyflow/bind: bind needs at least options.root set')
        }
        this.app = options.app;
        this.options = Object.assign({}, defaultOptions, options);
        if (options.transformers) {
            this.options.transformers = Object.assign({}, defaultTransformers, options?.transformers);
        } else {
            this.options.transformers = defaultTransformers;
        }
        const attribute      = this.options.attribute;
        const bindAttributes = [attribute+'-field',attribute+'-edit',attribute+'-list',attribute+'-map'];

        const getBindingAttribute = (el) => {
            const foundAttribute = bindAttributes.find(attr => el.hasAttribute(attr));
            if (!foundAttribute) {
                console.error('🌊 simplyflow/bind: No matching attribute found',el,bindAttributes);
            }
            return foundAttribute
        };

        // sets up the effect that updates the element if its
        // data binding value changes
        const renderElement = (el, refreshTemplate) => {
            this.bindings.set(el, throttledEffect(() => {
                if (!el.isConnected) {
                    // el is no longer part of this document
                    this.releaseBinding(el);
                    // doing this here instead of in a mutationobserver
                    // allows an element to be temporary removed and then inserted
                    // without the binding having to be reset
                    return
                }
                let context = {
                    templates: Array.from(el.children).filter(child => child.localName === 'template'),
                    attribute: getBindingAttribute(el),
                    refreshTemplate
                };
                refreshTemplate = undefined;
                context.edit = context.attribute === this.options.attribute+'-edit';
                context.path = this.getBindingPath(el);
                context.value = getValueByPath(this.options.root, context.path);
                context.element = el;
                track(el, context);
                runTransformers(context);
            }, 50, { schedule: this.scheduleUpdate }));
        };

        // finds and runs applicable render transformers
        // creates a stack of transformers, calls the topmost
        // each transformer can opt to call the next or not
        // transformers should return the context object (possibly altered)
        const runTransformers = (context) => {
            let transformers;
            switch(context.attribute) {
                case this.options.attribute+'-field':
                case this.options.attribute+'-edit':
                    transformers = Array.from(this.options.render.field);
                    break
                case this.options.attribute+'-list':
                    transformers = Array.from(this.options.render.list);
                    break
                case this.options.attribute+'-map':
                    transformers = Array.from(this.options.render.map);
                    break
                default:
                    throw new Error('🌊 simplyflow/bind: invalid binding attribute ' + context.attribute,
                        { cause: context.element })
            }
            transformers.push(...this.getNamedTransformers(context.element)
                .map(transformer => getTransformerPhase(transformer, 'render'))
                .filter(Boolean));
            runTransformerStack.call(this, transformers, context);
        };

        this.rerender = (element, template) => {
            if (!template || !this.observer || !this.options.container.contains(element)) {
                return false
            }
            const standalone = element[DEP.TEMPLATE] === template && element[DEP.RERENDER];
            const roots = standalone ? [element] :
                Array.from(element.childNodes).filter(child => child[DEP.TEMPLATE] === template);
            if (!roots.length || roots.some(root => root.contains(root.ownerDocument.activeElement))) {
                return false
            }
            if (standalone) {
                standalone();
            } else {
                const previous = this.bindings.get(element);
                if (!previous) {
                    return false
                }
                renderElement(element, template);
                destroy(previous);
            }
            for (const node of this.bindings.keys()) {
                if (!node.isConnected && roots.some(root => root.contains(node))) {
                    this.releaseBinding(node, true);
                }
            }
            return true
        };

        const selector = bindAttributes.map(name => `[${name}]`).join(',');
        this.rebindListItem = item => {
            // Finish moving rows before re-reading their updated binding paths.
            queueMicrotask(() => {
                if (!this.observer || !this.options.container.contains(item)) {
                    return
                }
                for (const node of [item, ...item.querySelectorAll(selector)]) {
                    const previous = this.bindings.get(node);
                    if (previous) {
                        renderElement(node);
                        destroy(previous);
                    }
                }
            });
        };

        // given a set of elements with data bind attribute
        // this renders each of those elements
        const applyBindings = (bindings) => {
            for (let bindingEl of bindings) {
                if (!this.bindings.get(bindingEl)) { // bindingEl may have moved from somewhere else in this document
                    renderElement(bindingEl);
                }
            }
        };

        // this handles the mutation observer changes
        // if any element is added, and has a data bind attribute
        // it applies that data binding
        const updateBindings = (changes) => {
            for (const change of changes) {
                if (change.type=="childList" && change.addedNodes) {
                    for (let node of change.addedNodes) {
                        if (node instanceof HTMLElement) {
                            let bindings = Array.from(node.querySelectorAll(selector));
                            if (node.matches(selector)) {
                                bindings.unshift(node);
                            }
                            if (bindings.length) {
                                applyBindings(bindings);
                            }
                        }
                    }
                }
            }
        };

        // this responds to elements getting added to the dom
        // and if any have data bind attributes, it applies those bindings
        this.observer = new MutationObserver((changes) => {
            updateBindings(changes);
        });

        this.observer.observe(this.options.container, {
            subtree: true,
            childList: true
        });

        // this finds elements with data binding attributes and applies those bindings
        // must come after setting up the observer, or included templates
        // won't trigger their own bindings
        const bindings = this.options.container.querySelectorAll(
            ':is(['+this.options.attribute+'-field]'+
            ',['+this.options.attribute+'-edit]'+
            ',['+this.options.attribute+'-list]'+
            ',['+this.options.attribute+'-map]):not(template)'
        );
        try {
            if (bindings.length) {
                applyBindings(bindings);
            }
        } catch (error) {
            this.destroy();
            throw error
        }

    }

    /**
     * Finds the first matching template and creates a new DocumentFragment
     * with the correct data bind attributes in it (prepends the current path)
     * @param Context context
     * @return DocumentFragment
     */
    applyTemplate(context)
    {
        const path      = context.path;
        const parent    = context.parent;
        const templates = context.templates;
        const list      = context.list;
        const index     = context.index;
        const value     = list ? list[index] : context.value;

        let template = this.findTemplate(templates, value);
        if (!template) {
            let result = new DocumentFragment();
            result.innerHTML = '<!-- no matching template -->';
            return result
        }
        const content = template.content;
        const hasRootText = Array.from(content.childNodes).some(node =>
            node.nodeType === Node.TEXT_NODE && /[^\t\n\f\r ]/.test(node.data)
        );
        if (content.childElementCount > 1 || hasRootText) {
            throw new Error(
                '🌊 simplyflow/bind: template must be empty or contain a single root element',
                { cause: template }
            )
        }

        const clone = content.cloneNode(true);
        const attribute = this.options.attribute;
        let root = clone.firstElementChild;
        if (!root) {
            const params = new URLSearchParams({ 'simply-template': template.id });
            root = template.ownerDocument.createComment(` ${params} `);
            clone.replaceChildren(root);
        } else if (template.id) {
            root.setAttribute(attribute+'-template', template.id);
        } else {
            root.removeAttribute(attribute+'-template');
        }

        const attributes = [attribute+'-field',attribute+'-edit',attribute+'-list',attribute+'-map'];
        const bindings = clone.querySelectorAll(`[${attribute}-field],[${attribute}-edit],[${attribute}-list],[${attribute}-map]`);
        for (let binding of bindings) {
            if (binding.tagName=='TEMPLATE') {
                continue
            }
            const attr = attributes.find(attr => binding.hasAttribute(attr));
            let bind = binding.getAttribute(attr);
            bind = this.applyLinks(template.links, bind);
            if (bind.substring(0, ':root.'.length)==':root.') {
                binding.setAttribute(attr, bind.substring(':root.'.length));
            } else if (bind==':value' && index!=null) {
                binding.setAttribute(attr, path+'.'+index);
            } else if (index!=null) {
                binding.setAttribute(attr, path+'.'+index+'.'+bind);
            } else {
                binding.setAttribute(attr, parent+bind);
            }
        }
        this.applyTemplateCommandValues(clone, template.links, path, index);
        if (typeof index !== 'undefined') {
            setItemKey(root, attribute+'-key', index);
        }
        // keep track of the used template and value reference, so list items can be
        // reused when an array insertion shifts their numeric index.
        root[DEP.TEMPLATE] = template;
        root[DEP.VALUE] = value;

        // return clone, not the firstChild, so that all whitespace is cloned as well
        return clone
    }

    applyTemplateCommandValues(fragment, links, path, index)
    {
        const valueAttribute     = this.options.attribute+'-value';
        const valuePathAttribute = this.options.attribute+'-value-path';
        const valueSelector      = '['+valueAttribute+']';
        const elements           = Array.from(fragment.querySelectorAll(valueSelector));

        for (const element of elements) {
            let value = element.getAttribute(valueAttribute);
            value = this.applyLinks(links, value);
            const resolved = templateCommandValue(value, path, index);
            if (!resolved) {
                continue
            }
            if (Object.hasOwn(resolved, 'path')) {
                element.setAttribute(valuePathAttribute, resolved.path);
            } else {
                if (value === ':key' && index != null) {
                    commandKeyPaths.set(element, templateItemPath(path, index));
                }
                element.setAttribute(valueAttribute, resolved.value);
                element.removeAttribute(valuePathAttribute);
            }
        }
    }

    parseLinks(links)
    {
        let result = {};
        links = links.split(';').map(link => link.trim());
        for (let link of links) {
            link = link.split('=');
            result[link[0].trim()] = link[1].trim();
        }
        return result
    }

    applyLinks(links, value)
    {
        for (let link in links) {
            if (value.startsWith(link+'.')) {
                return links[link] + value.substr(link.length)
            } else if (value==link) {
                return links[link]
            }
        }
        return value
    }

    /**
     * Returns the path referenced in either the field, list or map attribute
     * @param HTMLElement el
     * @return string The path referenced, or void
     */
    getBindingPath(el)
    {
        const attributes = [
            this.options.attribute+'-field', 
            this.options.attribute+'-edit',
            this.options.attribute+'-list',
            this.options.attribute+'-map'
        ];
        for (let attr of attributes) {
            if (el.hasAttribute(attr)) {
                return el.getAttribute(attr)
            }
        }
    }

    getNamedTransformers(el)
    {
        const transformAttribute = this.options.attribute+'-transform';
        if (!el.hasAttribute(transformAttribute)) {
            return []
        }
        const appTransformers = this.app?.transformers;
        return el.getAttribute(transformAttribute)
            .split(' ')
            .filter(Boolean)
            .map(name => {
                const transformer = appTransformers && Object.hasOwn(appTransformers, name)
                    ? appTransformers[name]
                    : this.options.transformers[name];
                if (!transformer) {
                    const guess = this.options.closest?.(name, [
                        ...Object.keys(this.options.transformers),
                        ...Object.keys(appTransformers || {})
                    ]);
                    const hint = guess ? ` Did you mean "${guess}"?` : '';
                    console.warn(diagnostic(
                        `unknown transformer "${name}".${hint} Skipping this transformer.`,
                        'unknown-transformer'
                    ), { cause: el });
                    return null
                }
                return transformer
            })
            .filter(Boolean)
    }

    extractValue(context, value, currentValue)
    {
        if (!context?.element) {
            return value
        }
        const transformers = this.getNamedTransformers(context.element)
            .map(transformer => getTransformerPhase(transformer, 'extract'))
            .filter(Boolean)
            .reverse();
        if (!transformers.length) {
            return value
        }
        delete context.replaceValue;
        const extractContext = Object.assign({}, context, {
            value,
            currentValue,
            originalValue: currentValue
        });
        runTransformerStack.call(this, transformers, extractContext);
        context.replaceValue = extractContext.replaceValue;
        return extractContext.value
    }

    /**
     * Finds the first template from an array of templates that
     * matches the given value. 
     */
    findTemplate(templates, value)
    {
        const templateMatches = t => {
            // find the value to match against (e.g. data-bind="foo")
            let path = this.getBindingPath(t);
            let currentItem;
            if (path) {
                if (path.substr(0,6)==':root.') {
                    currentItem = getValueByPath(this.options.root, path.substring(6));
                } else {
                    currentItem = getValueByPath(value, path);
                }
            } else {
                currentItem = value;
            }

            // then check the value against pattern, if set (e.g. data-bind-match="bar")
            const strItem = ''+currentItem;
            let matches = t.getAttribute(this.options.attribute+'-match');
            if (matches) {
                if (matches===':empty' && !currentItem) {
                    return t
                } else if (matches===':notempty' && currentItem) {
                    return t
                }
                if (strItem == matches) {
                    return t
                }
            }
            if (!matches) {
                // no data-bind-match is set, so return this template
                return t
            }
        };
        let template = Array.from(templates).find(templateMatches);
        let links = null;
        if (template?.hasAttribute(this.options.attribute+'-link')) {
            links = this.parseLinks(template.getAttribute(this.options.attribute+'-link'));
        }
        let rel = template?.getAttribute('rel');
        if (rel) {
            const container = this.options.container;
            const replacement = container.querySelector('template#' + CSS.escape(rel));
            if (!replacement) {
                throw new Error(diagnostic(
                    `Could not find template with id ${rel} inside this binding container. Define it here or in app.templates.`,
                    'missing-template'
                ), { cause: template })
            }
            template = replacement;
        }
        if (template) {
            template.links = links;
        }
        return template
    }

    scheduleUpdate = (run, delay) => {
        this.#pendingUpdates++;
        const finish = () => {
            this.#pendingUpdates--;
            this.#checkIdle();
        };
        const timer = setTimeout(() => {
            try {
                run();
            } finally {
                finish();
            }
        }, delay);
        return () => {
            clearTimeout(timer);
            finish();
        }
    }

    whenIdle()
    {
        if (!this.observer) {
            return Promise.resolve()
        }
        return new Promise(resolve => {
            this.#idleWaiters.push(resolve);
            this.#checkIdle();
        })
    }

    #checkIdle()
    {
        if (this.#pendingUpdates || !this.#idleWaiters.length || this.#idleTimer !== null) {
            return
        }
        // Let mutation observers bind newly rendered children before settling.
        this.#idleTimer = setTimeout(() => {
            this.#idleTimer = null;
            if (!this.#pendingUpdates) {
                this.#resolveIdleWaiters();
            }
        }, 0);
    }

    #resolveIdleWaiters()
    {
        for (const resolve of this.#idleWaiters.splice(0)) {
            resolve();
        }
    }

    releaseBinding(element, flush = false)
    {
        const binding = this.bindings.get(element);
        if (binding) {
            this.bindings.delete(element);
            untrack(element);
            destroy(binding);
            releaseDomBinding(element, flush);
        }
    }

    destroy()
    {
        for (const element of this.bindings.keys()) {
            this.releaseBinding(element);
        }
        this.observer?.disconnect();
        this.observer = null;
        clearTimeout(this.#idleTimer);
        this.#idleTimer = null;
        this.#resolveIdleWaiters();
    }

}

/**
 * Returns a new instance of SimplyBind. This is the normal start
 * of a data bind flow
 */
function bind(options)
{
    return new SimplyBind(options)
}

function getTransformerPhase(transformer, phase)
{
    if (typeof transformer === 'function') {
        return phase === 'render' ? transformer : null
    }
    if (transformer && typeof transformer[phase] === 'function') {
        return transformer[phase]
    }
    return null
}

function runTransformerStack(transformers, context)
{
    let next = context => context;
    for (let transformer of transformers) {
        next = ((next, transformer) => {
            return (context) => {
                return transformer.call(this, context, next)
            }
        })(next, transformer);
    }
    return next?.(context)
}

const contextsByPath = new Map();
// A row can move before its old binding is released. Remember the group
// it actually joined so we never have to scan unrelated paths.
const groupByElement = new WeakMap();

function track(el, context) {
    untrack(el);
    let group = contextsByPath.get(context.path);
    if (!group) {
        group = new Map();
        contextsByPath.set(context.path, group);
    }
    group.set(el, context);
    groupByElement.set(el, group);
}

function untrack(el) {
    const group = groupByElement.get(el);
    if (group) {
        group.delete(el);
        groupByElement.delete(el);
    }
}

function templateCommandValue(value, path, index)
{
    if (!value || value[0] !== ':') {
        return null
    }
    if (value === ':key') {
        return { value: ''+index }
    }
    if (value === ':value') {
        return { path: templateItemPath(path, index) }
    }
    if (value.startsWith(':value.')) {
        return { path: joinPath(templateItemPath(path, index), value.substring(':value'.length)) }
    }
    if (value.startsWith(':root.')) {
        return { path: value.substring(':root.'.length) }
    }
    return null
}

function templateItemPath(path, index)
{
    if (typeof index === 'undefined') {
        return path
    }
    return joinPath(path, '.'+index)
}

function joinPath(path, suffix)
{
    if (!path) {
        return suffix.replace(/^\./, '')
    }
    return path+suffix
}

/**
 * Returns the value by walking the given path as a json pointer, starting at root
 * if you have a property with a '.' in its name urlencode the '.', e.g: %46
 * 
 * @param HTMLElement root
 * @param string path e.g. 'foo.bar'
 * @return mixed the value found by walking the path from the root object or undefined
 */
function getValueByPath(root, path)
{
    let parts = path.split('.');
    let curr = root;
    let part;
    part = parts.shift();
    let prevPart = null;
    while (part && curr) {
        part = decodeURIComponent(part);
        if (part=='0' && !Array.isArray(curr)) ; else if (part==':key') {
            curr = prevPart;
        } else if (part==':value') ; else if (Array.isArray(curr) && typeof curr[part]=='undefined' && curr[0]) {
            curr = curr[0][part]; // so that data-flow-field="array.foo" works
        } else {
            curr = curr[part];
        }
        prevPart = part;
        part = parts.shift();
    }
    return curr
}

function routes(options)
{
    return new SimplyRoute(options)
}

class SimplyRoute
{
    constructor(options={})
    {
        this.options = options;
        this.baseURL = options.baseURL || '/';
        this.app = options.app || {};
        this.addMissingSlash = !!options.addMissingSlash;
        this.matchExact = !!options.matchExact;
        this.hijackLinks = !!options.hijackLinks;
        this.clear();
        if (options.routes) {
            this.load(options.routes);
        }
    }

    load(routes)
    {
        parseRoutes(routes, this.routeInfo, this.matchExact);
    }

    clear()
    {
        this.routeInfo = [];
        this.listeners = {
            match: {},
            call: {},
            goto: {},
            finish: {}
        };
    }

    match(path, options)
    {
        let args = {
            path,
            options
        };
        args = this.runListeners('match',args);
        path = args.path ? args.path : path;

        let searchParams;
        if (!path) {
            const currentPath = document.location.pathname + document.location.hash;
            if (this.has(currentPath)) {
                path = currentPath;
            } else {
                path = document.location.pathname;
            }
            searchParams = new URLSearchParams(document.location.search);
        } else {
            searchParams = searchParamsForPath(path);
        }
        path = getPath(routePath(path), this.baseURL);
        for ( let route of this.routeInfo) {
            let params = route.pattern.match(path);
            if (this.addMissingSlash && !params) {
                if (path && path[path.length-1]!='/') {
                    const pathWithSlash = path + '/';
                    params = route.pattern.match(pathWithSlash);
                    if (params) {
                        path = pathWithSlash;
                        history.replaceState({}, '', getURL(path, this.baseURL));
                    }
                }
            }
            if (params) {
                Object.assign(params, options);
                args.route = route;
                args.params = params;
                args = this.runListeners('call', args);
                params = args.params ? args.params : params;
                args.searchParams = searchParams;
                args.result = callRouteAction(this.app, route, params, searchParams);
                this.runListeners('finish', args);
                return args.result
            }
        }
        return false
    }

    runListeners(action, params)
    {
        if (!this.listeners[action] || !Object.keys(this.listeners[action])) {
            return
        }
        Object.keys(this.listeners[action]).forEach((route) => {
            const pattern = compileRoutePattern(route);
            if (pattern.match(routePath(params.path))) {
                var result;
                for (let callback of this.listeners[action][route]) {
                    result = callback.call(this.app, params);
                    if (result) {
                        params = result;
                    }
                }
            }
        });
        return params
    }

    handleEvents()
    {
        this.removeEvents();
        const popstateHandler = () => {
            this.match();
        };
        const clickHandler = (evt) => {
            if (evt.ctrlKey) {
                return;
            }
            if (evt.which != 1) {
                return; // not a 'left' mouse click
            }
            var link = evt.target;
            while (link && link.tagName!='A') {
                link = link.parentElement;
            }
            if (link 
                && link.pathname 
                && link.hostname==globalThis.location.hostname 
                && !link.link
                && !link.dataset.simplyCommand
            ) {
                let check = [
                    { match: link.hash, goto: link.hash },
                    { match: link.pathname + link.hash, goto: link.pathname + link.search + link.hash },
                    { match: link.pathname, goto: link.pathname + link.search }
                ];
                let target;
                do {
                    target = check.shift();
                    target.match = getPath(target.match, this.baseURL);
                } while(check.length && !this.has(target.match))
                if ( this.has(target.match) ) {
                    let params = this.runListeners('goto', { path: target.goto});
                    if (params.path) {
                        const followLink = this.goto(params.path);
                        if (!followLink || (this.options.hijackLinks && followLink!==false)) {
                            // now cancel the browser navigation, since a route handler was found
                            evt.preventDefault();
                            return false;
                        }
                    }
                }
            }
        };
        globalThis.addEventListener('popstate', popstateHandler);
        this.app.container.addEventListener('click', clickHandler);
        this.eventHandlers = {
            container: this.app.container,
            popstateHandler,
            clickHandler
        };
    }

    removeEvents()
    {
        if (!this.eventHandlers) {
            return
        }
        globalThis.removeEventListener('popstate', this.eventHandlers.popstateHandler);
        this.eventHandlers.container.removeEventListener('click', this.eventHandlers.clickHandler);
        this.eventHandlers = undefined;
    }

    destroy()
    {
        this.removeEvents();
    }

    goto(path)
    {
        history.pushState({},'',getURL(path, this.baseURL));
        return this.match(path)
    }

    has(path)
    {
        path = getPath(routePath(path), this.baseURL);
        for (let route of this.routeInfo) {
            if (route.pattern.match(path)) {
                return true
            }
        }
        return false
    }

    addListener(action, route, callback)
    {
        if (['goto','match','call','finish'].indexOf(action)==-1) {
            throw new TypeError(`🌊 simplyflow/route: unknown listener type "${action}"`)
        }
        if (!this.listeners[action][route]) {
            this.listeners[action][route] = [];
        }
        this.listeners[action][route].push(callback);
    }

    removeListener(action, route, callback)
    {
        if (['goto','match','call','finish'].indexOf(action)==-1) {
            throw new TypeError(`🌊 simplyflow/route: unknown listener type "${action}"`)
        }
        if (!this.listeners[action][route]) {
            return
        }
        this.listeners[action][route] = this.listeners[action][route].filter((listener) => {
            return listener != callback
        });
    }

    init(options)
    {
        if (options.baseURL) {
            this.baseURL = options.baseURL;
        }
    }
}

function callRouteAction(app, route, params, searchParams)
{
    if (typeof route.action === 'function') {
        return route.action.call(app, params, searchParams)
    }

    if (typeof route.action === 'string') {
        // Avoid an additional generic warning from the action proxy.
        const action = app.actions && Object.hasOwn(app.actions, route.action)
            ? app.actions[route.action]
            : undefined;
        if (typeof action === 'function') {
            return action.call(app, routeActionParams(route, params, searchParams))
        }
        throw unknownRouteActionError(route, app.actions)
    }

    throw new TypeError(`🌊 simplyflow/route: route "${route.path}" must use a function or action name`)
}

const warnedRouteQueryConflicts = new Set();

function routeActionParams(route, params, searchParams)
{
    const query = queryParams(searchParams);
    for (const key of Object.keys(query)) {
        if (Object.hasOwn(params, key)) {
            warnRouteQueryConflict(route, key);
        }
    }
    // Query parameters are user-editable, while route params come from the
    // developer-defined route pattern. Route params therefore win on conflicts.
    return Object.assign(query, params)
}

function queryParams(searchParams)
{
    const params = {};
    for (const [key, value] of searchParams.entries()) {
        if (!Object.hasOwn(params, key)) {
            params[key] = value;
        } else if (Array.isArray(params[key])) {
            params[key].push(value);
        } else {
            params[key] = [params[key], value];
        }
    }
    return params
}

function warnRouteQueryConflict(route, key)
{
    const warningKey = `${route.path}\0${key}`;
    if (warnedRouteQueryConflicts.has(warningKey)) {
        return
    }
    warnedRouteQueryConflicts.add(warningKey);
    console.warn(`🌊 simplyflow/route: query parameter "${key}" was ignored because route "${route.path}" already provides a route parameter with that name.`);
}

function unknownRouteActionError(route, actions)
{
    const suggestion = closest(route.action, Object.keys(actions || {}));
    const hint = suggestion ? ` Did you mean "${suggestion}"?` : '';
    return new TypeError(diagnostic$1('route',
        `route "${route.path}" uses unknown action "${route.action}".${hint}`,
        'unknown-action'
    ))
}

function searchParamsForPath(path)
{
    const index = typeof path === 'string' ? path.indexOf('?') : -1;
    if (index === -1) {
        return new URLSearchParams()
    }
    const hashIndex = path.indexOf('#', index);
    const search = hashIndex === -1 ? path.substring(index) : path.substring(index, hashIndex);
    return new URLSearchParams(search)
}

function routePath(path)
{
    const index = typeof path === 'string' ? path.indexOf('?') : -1;
    if (index === -1) {
        return path
    }
    const hashIndex = path.indexOf('#', index);
    if (hashIndex === -1) {
        return path.substring(0, index)
    }
    return path.substring(0, index) + path.substring(hashIndex)
}

function getPath(path, baseURL='/')
{
    if (path.substring(0,baseURL.length)==baseURL
        ||
        ( baseURL[baseURL.length-1]=='/' 
            && path.length==(baseURL.length-1)
            && path == baseURL.substring(0,path.length)
        )
    ) {
        path = path.substring(baseURL.length);
    }
    if (path[0]!='/') {
        path = '/'+path;
    }
    return path
}

function getURL(path, baseURL)
{
    path = getPath(path, baseURL);
    if (baseURL[baseURL.length-1]==='/' && path[0]==='/') {
        path = path.substring(1);
    }
    if (path[0]=='#') {
        return path
    }
    return baseURL + path
}

function compileRoutePattern(path, exact=false)
{
    const params = [];
    const regexp = routeRegexp(path, exact, params);
    return {
        path,
        params,
        regexp,
        match(value) {
            const matches = regexp.exec(value);
            if (!matches) {
                return null
            }
            const result = {};
            params.forEach((name, i) => {
                result[name] = matches[i + 1];
            });
            return result
        }
    }
}

function routeRegexp(route, exact=false, params=[])
{
    if (route.includes(':*')) {
        throw new TypeError(`🌊 simplyflow/route: route "${route}" uses the old wildcard syntax ":*". Use a named wildcard like ":path*" instead.`)
    }
    const prefix = route[0] === '#' ? '' : '^';
    const suffix = exact ? '$' : '';
    return new RegExp(prefix + routeRegexpSource(route, params) + suffix)
}

function routeRegexpSource(route, params)
{
    let source = '';
    let index = 0;
    while (index < route.length) {
        if (route[index] === ':') {
            const match = /^:([A-Za-z_][A-Za-z0-9_]*)(\*)?/.exec(route.substring(index));
            if (!match) {
                throw new TypeError(`🌊 simplyflow/route: invalid route parameter in "${route}"`)
            }
            params.push(match[1]);
            source += match[2] ? '(.*)' : '([^/]+)';
            index += match[0].length;
            continue
        }
        if (route[index] === '*') {
            source += '.*';
            index++;
            continue
        }
        source += escapeRegexp(route[index]);
        index++;
    }
    return source
}

function escapeRegexp(value)
{
    return value.replace(/[\\^$.*+?()[\]{}|]/g, '\\$&')
}

function parseRoutes(routes, routeInfo, exact=false)
{
    const paths = Object.keys(routes);
    for (let path of paths) {
        routeInfo.push({
            path,
            pattern: compileRoutePattern(path, exact),
            action: routes[path]
        });
    }
    return routeInfo
}

const path = {
	get(dataset, pointer) {
		if (typeof pointer !== 'string') {
			return pointer
		}
		if (!pointer) {
			return dataset
		}
		return pointer.split('.').reduce(function(acc, name) {
	        if (acc == null) {
	            return null
	        }
	        if (!Reflect.has(Object(acc), name)) {
	            return null
	        }
	        return acc[name]
	    }, dataset)
	},
	set: function(dataset, pointer, value) {
		const parent = path.get(dataset, path.parent(pointer));
		if (parent == null) {
			throw new TypeError(`🌊 simplyflow/path: cannot set "${pointer}" because its parent path does not exist`)
		}
		parent[path.pop(pointer)] = value;
	},
	pop: function(pointer) {
		return pointer.split('.').pop()
	},
	push: function(pointer, name) {
		return (pointer ? pointer + '.' : '') + name
	},
	parent: function(pointer) {
		const names = pointer.split('.');
		names.pop();
		return names.join('.')
	},
	parents: function(dataset, pointer) {
		let result = [];
		while (pointer) {
			pointer = path.parent(pointer);
			result.unshift(pointer);
		}
		return result
	}
};

const commandState = new WeakMap();
const COMMAND_OPTIONS = [
    'commands',
    'handlers',
    'app',
    'container'
];

class SimplyCommands {
	constructor(options={}) {
		if (!options.app) {
			options.app = {};
		}
		if (!options.app.container) {
			options.app.container = document.body;
		}
        this.app = options.app;
		this.$handlers = options.handlers || [...defaultHandlers];
        Object.defineProperties(this, Object.getOwnPropertyDescriptors(options.commands || {}));

		const commandHandler = (evt) => {
			const command = getCommand(evt, this.$handlers, this.app);
			if (!command) {
				return
			}
			const handler = Object.hasOwn(this, command.name) ? this[command.name] : undefined;
			if (typeof handler !== 'function') {
                warnUnknownCommand(this, command.name, command.source);
                return
			}
            const shouldContinue = handler.call(options.app, command.source, command.value, evt);
            if (shouldContinue!==true) {
                evt.preventDefault();
                evt.stopPropagation();
                return false
            }
		};

        const container = options.app.container;
        container.addEventListener('click', commandHandler);
        container.addEventListener('submit', commandHandler);
        container.addEventListener('change', commandHandler);
        container.addEventListener('input', commandHandler);
        commandState.set(this, { container, commandHandler });
	}

    call(command, el, value, event) {
        if (!this[command]) {
            warnUnknownCommand(this, command, el);
            return
        }
        return this[command].call(this.app, el, value, event)
    }

    appendHandler(handler) {
        this.$handlers.push(handler);
    }

    prependHandler(handler) {
        this.$handlers.unshift(handler);
    }
}

function commands(options={}) {
	return new SimplyCommands(options)
}

function destroyCommands(commandApi)
{
    const state = commandState.get(commandApi);
    if (!state) {
        return
    }
    state.container.removeEventListener('click', state.commandHandler);
    state.container.removeEventListener('submit', state.commandHandler);
    state.container.removeEventListener('change', state.commandHandler);
    state.container.removeEventListener('input', state.commandHandler);
    commandState.delete(commandApi);
}

function getCommand(evt, handlers, app) {
    var el = evt.target.closest('[data-simply-command]');
    if (el) {
        for (let handler of handlers) {
            if (el.matches(handler.match)) {
                if (handler.check(el, evt)) {
                    return {
                        name:   el.dataset.simplyCommand,
                        source: el,
                        value:  handler.get(el, app)
                    }
                }
                return null
            }
        }
    }
    return null
}


function getConfiguredCommandValue(el, app)
{
    const pathAttribute = 'simplyValuePath';
    if (Object.hasOwn(el.dataset, pathAttribute)) {
        return {
            found: true,
            value: path.get(app?.data, el.dataset[pathAttribute])
        }
    }
    if (Object.hasOwn(el.dataset, 'simplyValue')) {
        return { found: true, value: el.dataset.simplyValue }
    }
    return { found: false, value: undefined }
}

const defaultHandlers = [
    {
        match: 'input,select,textarea',
        get: function(el, app) {
            const configuredValue = getConfiguredCommandValue(el, app);
            if (configuredValue.found) {
                return configuredValue.value
            }
            if (el.tagName==='SELECT' && el.multiple) {
                let values = [];
                for (let option of el.options) {
                    if (option.selected) {
                        values.push(option.value);
                    }
                }
                return values
            }
            return el.value
        },
        check: function(el, evt) {
            return evt.type=='change' || (el.dataset.simplyImmediate && evt.type=='input')
        }
    },
    {
        match: 'a,button',
        get: function(el, app) {
            const configuredValue = getConfiguredCommandValue(el, app);
            if (configuredValue.found) {
                return configuredValue.value
            }
            return el.href || el.value
        },
        check: function(el,evt) {
            return evt.type=='click' && evt.ctrlKey==false && evt.button==0
        }
    },
    {
        match: 'form',
        get: function(el) {
            let data = {};
            for (let input of Array.from(el.elements)) {
                if (input.tagName=='INPUT' 
                    && (input.type=='checkbox' || input.type=='radio')
                ) {
                    if (!input.checked) {
                        return;
                    }
                }
                if (data[input.name] && !Array.isArray(data[input.name])) {
                    data[input.name] = [data[input.name]];
                }
                if (Array.isArray(data[input.name])) {
                    data[input.name].push(input.value);
                } else {
                    data[input.name] = input.value;
                }
            }
            return data
        },
        check: function(el,evt) {
            return evt.type=='submit'
        }
    },
    {
    	match: '*',
        get: function(el, app) {
            return getConfiguredCommandValue(el, app).value
        },
        check: function(el, evt) {
            return evt.type=='click' && evt.ctrlKey==false && evt.button==0
        }
    }
];

const unknownCommandWarnings = new WeakMap();

function warnUnknownCommand(commands, command, source)
{
    let warned = unknownCommandWarnings.get(commands);
    if (!warned) {
        warned = new Set();
        unknownCommandWarnings.set(commands, warned);
    }
    if (warned.has(command)) {
        return
    }
    warned.add(command);

    const message = unknown('command', command, commandNames(commands));
    if (source) {
        console.warn(message, { cause: source });
    } else {
        console.warn(message);
    }
}

function commandNames(commands)
{
    return Object.keys(commands).filter(command => {
        return !command.startsWith('$') &&
            !COMMAND_OPTIONS.includes(command) &&
            typeof commands[command] === 'function'
    })
}

const warnedUnknownActions = new WeakMap();

function actions(options) 
{
	if (options.app) {
		const functionHandler = {
			apply(target, thisArg, argumentsList)
			{
				try {
					const result = target(...argumentsList);
					if (result instanceof Promise) {
						return result.catch(err => {
							return options.app.onError(err, target)
						})
					}
					return result
				} catch(err) {
					return options.app.onError(err, target)
				}
			}
		};

		const actionHandler = {
			get(target, property)
			{
				if (!Object.hasOwn(target, property)) {
					warnUnknownAction(target, property);
					return undefined
				}
				if (options.app.onError) {
					return new Proxy(target[property].bind(options.app), functionHandler)
				} else {
					return target[property].bind(options.app)
				}
			}
		};
		return new Proxy(options.actions, actionHandler)
	} else {
		return options
	}
}

function warnUnknownAction(actions, property)
{
	if (typeof property !== 'string') {
		return
	}

	let warned = warnedUnknownActions.get(actions);
	if (!warned) {
		warned = new Set();
		warnedUnknownActions.set(actions, warned);
	}
	if (warned.has(property)) {
		return
	}
	warned.add(property);

	console.warn(unknown('action', property, Object.keys(actions)));
}

const shortcutState = new WeakMap();
const accesskeyState = new WeakMap();

const KEY = Object.freeze({
	Compose: 229,
	Control: 17,
	Meta:    224,
	Alt:     18,
	Shift:   16
});

class SimplyShortcuts
{
	constructor(options = {})
	{
		if (!options.app) {
			options.app = {};
		}
		if (!options.app.container) {
			options.app.container = document.body;
		}
		Object.defineProperties(this, Object.getOwnPropertyDescriptors(options.shortcuts || {}));

		const keyHandler = (e) => {
			let shortcutScopes = [];
			let shortcutElement = e.target.closest('[data-simply-shortcuts]');
			while (shortcutElement) {
				shortcutScopes.push(shortcutElement.dataset.simplyShortcuts);
				shortcutElement = shortcutElement.parentNode.closest('[data-simply-shortcuts]');
			}
			if (shortcutScopes[shortcutScopes.length-1]!='default') {
				shortcutScopes.push('default');
			}

			let shortcutScope;
			let separators = ['+','-'];

			for (let separator of separators) {
				const keyString = getKeyString(e, separator);
				for (let i in shortcutScopes) {
					shortcutScope = shortcutScopes[i];
					if (this[shortcutScope] && (typeof this[shortcutScope][keyString]=='function')) {
						let _continue = this[shortcutScope][keyString].call(options.app, e);
						if (!_continue) {
							e.preventDefault();
							return
						}
					}
					if (typeof this[shortcutScope + '.' + keyString] == 'function') {
						let _continue = this[shortcutScope + '.' + keyString].call(options.app, e);
						if (!_continue) {
							e.preventDefault();
							return
						}					
					}
					if (typeof this[keyString] == 'function') {
						let _continue = this[keyString].call(options.app, e);
						if (!_continue) {
							e.preventDefault();
							return
						}					
					}
				}
			}
		};

		const container = options.app.container;
		container.addEventListener('keydown', keyHandler);
		shortcutState.set(this, { container, keyHandler });
	}
}

function getKeyString(e, separator='+')
{
	if (e.isComposing || e.keyCode === KEY.Compose) {
	    return
	}
	if (e.defaultPrevented) {
	    return
	}
	if (!e.target) {
	    return
	}

	let keyCombination = [];
	if (e.ctrlKey && e.keyCode!=KEY.Control) {
	    keyCombination.push('Control');
	}
	if (e.metaKey && e.keyCode!=KEY.Meta) {
	    keyCombination.push('Meta');
	}
	if (e.altKey && e.keyCode!=KEY.Alt) {
	    keyCombination.push('Alt');
	}
	if (e.shiftKey && e.keyCode!=KEY.Shift) {
	    keyCombination.push('Shift');
	}
	keyCombination.push(e.key.toLowerCase());
	return keyCombination.join(separator)
}

function shortcuts(options={})
{
	return new SimplyShortcuts(options)
}

function destroyShortcuts(shortcutApi)
{
	const state = shortcutState.get(shortcutApi);
	if (!state) {
		return
	}
	state.container.removeEventListener('keydown', state.keyHandler);
	shortcutState.delete(shortcutApi);
}

function accesskeys(options={}) {
	const container = options.container || options.app?.container || document.body;
	const keyHandler = (e) => {
		const separators = ["+", "-"];
		for (const separator of separators) {
			const keyString = getKeyString(e, separator);
			const selector = "[data-simply-accesskey='" + keyString + "']";
			const targets = container.querySelectorAll(selector);
			if (targets.length) {
				targets.forEach(function(target) {
					target.click();
				});
			}
		}
	};
	container.addEventListener('keydown', keyHandler);
	const controller = {};
	accesskeyState.set(controller, { container, keyHandler });
	return controller
}

function destroyAccesskeys(accesskeyApi)
{
	const state = accesskeyState.get(accesskeyApi);
	if (!state) {
		return
	}
	state.container.removeEventListener('keydown', state.keyHandler);
	accesskeyState.delete(accesskeyApi);
}

const sourceSelector = '[data-simply-drag]';
const targetSelector = '[data-simply-drop]';
const handleSelector = '[data-simply-drag-handle]';
const metadataPrefix = 'application/x-simplyflow-drag-meta-v1-';
const maxMetadataBytes = 512;
const nativeEffects = {
    none: [],
    copy: ['copy'],
    move: ['move'],
    link: ['link'],
    copyMove: ['copy', 'move'],
    copyLink: ['copy', 'link'],
    linkMove: ['move', 'link'],
    all: ['copy', 'link', 'move'],
    uninitialized: ['copy', 'link', 'move']
};

function encodeMetadata(meta) {
    const bytes = new TextEncoder().encode(JSON.stringify(meta));
    if (bytes.length > maxMetadataBytes) {
        throw new RangeError('🌊 simplyflow/dragdrop: Drag metadata exceeds 512 UTF-8 bytes')
    }
    return metadataPrefix + Array.from(bytes, byte => byte.toString(16).padStart(2, '0')).join('')
}

function readMetadata(types) {
    const markers = types.filter(type => type.startsWith(metadataPrefix));
    if (markers.length !== 1) return
    const hex = markers[0].slice(metadataPrefix.length);
    if (!hex.length || hex.length > 2 * maxMetadataBytes || hex.length % 2 || /[^0-9a-f]/.test(hex)) return
    try {
        const bytes = Uint8Array.from(hex.match(/../g), byte => Number.parseInt(byte, 16));
        const meta = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes));
        if (meta && typeof meta === 'object' && !Array.isArray(meta)) return meta
    } catch {
        // Invalid or unknown metadata leaves only the advertised payload formats.
    }
}

function dragdrop({ app, container = app.container, drags = {}, drops = {} }) {
    const document = container.ownerDocument;
    const listeners = new AbortController();
    let nativeSource;
    let touch;
    let preview;

    function listen(type, handler, options) {
        container.addEventListener(type, handler, { ...options, signal: listeners.signal });
    }

    function value(element) {
        return element.hasAttribute('data-simply-value-path')
            ? path.get(app.data, element.dataset.simplyValuePath)
            : element.dataset.simplyValue
    }

    function describe(source, event) {
        const name = source.dataset.simplyDrag;
        if (!Object.hasOwn(drags, name)) return
        const description = drags[name].call(app, source, value(source), event);
        if (!description) return
        const { meta, data = {}, effects = ['copy'] } = description;
        const allowed = Object.keys(nativeEffects).find(key =>
            key !== 'uninitialized' &&
            nativeEffects[key].length === effects.length &&
            nativeEffects[key].every(effect => effects.includes(effect)));
        if (!allowed || allowed === 'none') return
        // Normalize type names and serialize before writing to the browser store.
        const formats = Object.fromEntries(Object.entries(data).map(([type, payload]) => {
            type = type.toLowerCase();
            if (type === 'text') type = 'text/plain';
            if (type === 'url') type = 'text/uri-list';
            if (type.startsWith(metadataPrefix) || typeof payload !== 'string') {
                throw new TypeError('🌊 simplyflow/dragdrop: Drag data must map non-reserved formats to strings')
            }
            return [type, payload]
        }));
        if (meta !== undefined) formats[encodeMetadata(meta)] = '1';
        return { formats, allowed }
    }

    function readDrag(types, allowed) {
        return {
            meta: readMetadata(types),
            types: types.filter(type => !type.startsWith(metadataPrefix)),
            effects: nativeEffects[allowed] ?? nativeEffects.uninitialized
        }
    }

    function destination(node, drag, event, source, preferred) {
        let target = node?.closest?.(targetSelector);
        while (target && container.contains(target)) {
            const name = target.dataset.simplyDrop;
            const handler = Object.hasOwn(drops, name) ? drops[name] : undefined;
            if (typeof handler?.drop === 'function') {
                const effects = drag.effects.filter(effect => !handler.effects || handler.effects.includes(effect));
                const effect = [preferred, source ? 'move' : 'copy', ...effects]
                    .find(candidate => effects.includes(candidate));
                if (effect) {
                    const targetValue = value(target);
                    const context = { ...drag, effect };
                    const before = insertion(target, source, event);
                    if (before !== undefined) context.before = before ? value(before) : null;
                    if (!handler.accepts || handler.accepts.call(app, target, targetValue, context, event) === true) {
                        return { target, targetValue, handler, context, before }
                    }
                }
            }
            target = target.parentElement?.closest(targetSelector);
        }
    }

    function insertion(target, source, event) {
        const axis = target.dataset.simplySort;
        if (axis !== 'vertical' && axis !== 'horizontal') return
        const horizontal = axis === 'horizontal';
        for (const card of target.children) {
            if (card === source || !card.matches(sourceSelector) || value(card) == null) continue
            const rect = card.getBoundingClientRect();
            const midpoint = horizontal ? rect.left + rect.width / 2 : rect.top + rect.height / 2;
            if ((horizontal ? event.clientX : event.clientY) < midpoint) return card
        }
        return null
    }

    function show(next) {
        if (preview?.target === next?.target && preview?.before === next?.before) return
        preview?.target.removeAttribute('data-simply-drag-over');
        preview?.target.removeAttribute('data-simply-drop-end');
        preview?.before?.removeAttribute('data-simply-drop-before');
        preview = next;
        next?.target.setAttribute('data-simply-drag-over', '');
        if (next?.before === null) next.target.setAttribute('data-simply-drop-end', '');
        next?.before?.setAttribute('data-simply-drop-before', '');
    }

    function report(error, event) {
        if (app.onError) app.onError.call(app, error, event);
        else console.error(error);
    }

    function commit(match, data, event) {
        const { target, targetValue, handler, context } = match;
        try {
            const result = handler.drop.call(app, target, targetValue, { ...context, data }, event);
            Promise.resolve(result).catch(error => report(error, event));
        } catch (error) {
            report(error, event);
        }
    }

    function nativeTarget(event) {
        const dt = event.dataTransfer;
        if (!dt) return
        const drag = readDrag(Array.from(dt.types), dt.effectAllowed);
        const preferred = event.ctrlKey ? 'copy' : event.shiftKey ? 'move' : dt.dropEffect;
        return destination(event.target, drag, event, nativeSource, preferred)
    }

    function nativeHover(event) {
        const match = nativeTarget(event);
        show(match);
        if (!match) return
        event.preventDefault();
        event.dataTransfer.dropEffect = match.context.effect;
    }

    function cancel() {
        const previous = touch;
        touch = undefined;
        nativeSource = undefined;
        show();
        if (previous?.handle.hasPointerCapture(previous.id)) {
            previous.handle.releasePointerCapture(previous.id);
        }
    }

    listen('dragstart', event => {
        const source = event.target.closest?.(sourceSelector);
        if (!source || !container.contains(source) || !event.dataTransfer) return
        if (!Object.hasOwn(drags, source.dataset.simplyDrag)) return
        cancel();
        try {
            const description = describe(source, event);
            if (!description) {
                event.preventDefault();
                return
            }
            const dt = event.dataTransfer;
            dt.clearData();
            for (const [type, payload] of Object.entries(description.formats)) dt.setData(type, payload);
            dt.effectAllowed = description.allowed;
            nativeSource = source;
        } catch (error) {
            event.preventDefault();
            report(error, event);
        }
    });
    listen('dragenter', nativeHover);
    listen('dragover', nativeHover);
    listen('dragleave', event => {
        if (!preview?.target.contains(event.relatedTarget)) show();
    });
    listen('drop', event => {
        const match = nativeTarget(event);
        cancel();
        if (!match) return
        event.preventDefault();
        event.dataTransfer.dropEffect = match.context.effect;
        const data = Object.fromEntries(match.context.types
            .filter(type => type !== 'Files')
            .map(type => [type, event.dataTransfer.getData(type)]));
        commit(match, data, event);
    });
    // A source may be removed from the app while a native drag is active.
    document.addEventListener('dragend', cancel, { signal: listeners.signal });

    listen('pointerdown', event => {
        if (event.pointerType !== 'touch' || !event.isPrimary || touch) return
        const handle = event.target.closest?.(handleSelector);
        const source = handle?.closest(sourceSelector);
        if (!source || !container.contains(source)) return
        if (!Object.hasOwn(drags, source.dataset.simplyDrag)) return
        handle.setPointerCapture(event.pointerId);
        touch = { handle, source, id: event.pointerId, x: event.clientX, y: event.clientY };
    });

    function touchTarget(event) {
        const node = document.elementFromPoint(event.clientX, event.clientY);
        return destination(node, touch.drag, event, touch.source, 'move')
    }

    listen('pointermove', event => {
        if (touch?.id !== event.pointerId) return
        if (!touch.drag) {
            if (Math.hypot(event.clientX - touch.x, event.clientY - touch.y) < 6) return
            try {
                const description = describe(touch.source, event);
                if (!description) return cancel()
                touch.drag = readDrag(Object.keys(description.formats), description.allowed);
                touch.data = Object.fromEntries(touch.drag.types.map(type => [type, description.formats[type]]));
            } catch (error) {
                cancel();
                report(error, event);
                return
            }
        }
        event.preventDefault();
        show(touchTarget(event));
    });

    listen('pointerup', event => {
        if (touch?.id !== event.pointerId) return
        const match = touch.drag && touchTarget(event);
        const data = touch.data;
        cancel();
        if (match) commit(match, data, event);
    });
    for (const type of ['pointercancel', 'lostpointercapture']) {
        listen(type, event => {
            if (touch?.id === event.pointerId) cancel();
        });
    }
    listen('keydown', event => {
        if (event.key === 'Escape') cancel();
    });

    return {
        cancel,
        destroy() {
            listeners.abort();
            cancel();
        }
    }
}

const BEHAVIOR_SELECTOR = '[data-simply-behavior]';

class SimplyBehaviors
{
    constructor(options = {})
    {
        this.app = options.app;
        this.container = options.container || document.body;
        this.behaviors = options.behaviors || {};
        this.active = new Set();
        this.cleanups = new WeakMap();
        this.unknown = new Set();

        this.observer = new MutationObserver((changes) => this.handleChanges(changes));
        this.observer.observe(this.container, {
            subtree: true,
            childList: true
        });

        for (const node of behaviorNodes(this.container)) {
            this.start(node);
        }
    }

    start(node)
    {
        if (this.active.has(node)) {
            return
        }

        const name = node?.dataset?.simplyBehavior;
        const behavior = this.behaviors[name];
        if (!name || typeof behavior !== 'function') {
            this.warnUnknown(name, node);
            return
        }

        this.active.add(node);
        const cleanup = behavior.call(this.app || node, node);
        if (typeof cleanup === 'function') {
            this.cleanups.set(node, cleanup);
        } else if (typeof cleanup !== 'undefined') {
            console.warn('🌊 simplyflow/behavior: behavior may only return a cleanup function', { cause: cleanup });
        }
    }

    stop(node)
    {
        if (!this.active.has(node)) {
            return
        }
        this.active.delete(node);

        const cleanup = this.cleanups.get(node);
        this.cleanups.delete(node);
        if (cleanup) {
            cleanup.call(this.app || node, node);
        }
    }

    handleChanges(changes)
    {
        const added = [];
        for (const change of changes) {
            if (change.type !== 'childList') {
                continue
            }
            for (const node of change.removedNodes) {
                for (const behaviorNode of behaviorNodes(node)) {
                    this.stop(behaviorNode);
                }
            }
            for (const node of change.addedNodes) {
                added.push(...behaviorNodes(node));
            }
        }
        for (const node of added) {
            this.start(node);
        }
    }

    warnUnknown(name, node)
    {
        if (!name || this.unknown.has(name)) {
            return
        }
        this.unknown.add(name);

        console.warn(unknown('behavior', name, Object.keys(this.behaviors)), { cause: node });
    }

    destroy()
    {
        this.observer.disconnect();
        for (const node of Array.from(this.active)) {
            this.stop(node);
        }
    }
}

function behaviors(options = {})
{
    return new SimplyBehaviors(options)
}

function behaviorNodes(root)
{
    if (!root?.querySelectorAll) {
        return []
    }

    const nodes = Array.from(root.querySelectorAll(BEHAVIOR_SELECTOR));
    if (root.matches?.(BEHAVIOR_SELECTOR)) {
        nodes.unshift(root);
    }
    return nodes
}

function throttle(callbackFunction, intervalTime)
{
    let eventId = 0;
    return function throttledCallback(...params) {
        if (eventId) {
            return
        }
        eventId = globalThis.setTimeout(() => {
            eventId = 0;
            callbackFunction.apply(this, params);
        }, intervalTime);
    }
}

const runWhenIdle = (() => {
    if (globalThis.requestIdleCallback) {
        return (callback) => {
            globalThis.requestIdleCallback(callback, {timeout: 500});
        }
    }
    return globalThis.requestAnimationFrame || ((callback) => globalThis.setTimeout(callback, 0))
})();

function rebaseHref(relative, base, cacheBuster)
{
    const url = new URL(relative, base);
    if (cacheBuster) {
        url.searchParams.set('cb', cacheBuster);
    }
    return url.href
}

function cloneScript(script, base, cacheBuster)
{
    const clone = globalThis.document.createElement('script');
    for (const attr of script.attributes) {
        clone.setAttribute(attr.name, attr.value);
    }
    clone.removeAttribute('data-simply-location');

    if (clone.hasAttribute('src')) {
        clone.src = rebaseHref(clone.getAttribute('src'), base, cacheBuster);
    } else {
        clone.textContent = script.textContent;
    }
    return clone
}

function insertScript(script, placeholder)
{
    placeholder.parentNode.insertBefore(script, placeholder);
    placeholder.parentNode.removeChild(placeholder);
}

function shouldWaitForScript(script)
{
    // Async scripts are explicitly independent. Every other external script from
    // an include is treated as ordered, including scripts that used `defer`;
    // dynamically inserted `defer` scripts do not reliably model parser defer.
    return script.hasAttribute('src') && !script.hasAttribute('async')
}

function insertAndWaitForScript(script, placeholder)
{
    return new Promise((resolve) => {
        const done = () => {
            script.removeEventListener('load', done);
            script.removeEventListener('error', done);
            resolve();
        };
        script.addEventListener('load', done);
        script.addEventListener('error', done);
        insertScript(script, placeholder);
    })
}

function findIncludeLinks(container)
{
    const selector = 'link[rel="simply-include"],link[rel="simply-include-once"]';
    const links = Array.from(container.querySelectorAll(selector));
    if (container.matches?.(selector)) {
        links.unshift(container);
    }
    return links
}

class SimplyIncludes
{
    constructor(options={})
    {
        this.container = options.container || globalThis.document;
        this.cacheBuster = options.cacheBuster ?? defaultCacheBuster;
        this.included = Object.create(null);
        this.scriptLocations = [];
        this.destroyed = false;
        this.handleChanges = throttle(() => {
            runWhenIdle(() => {
                if (!this.destroyed) {
                    this.includeLinks(findIncludeLinks(this.container));
                }
            });
        }, 10);
        if (options.observe !== false) {
            this.observer = new MutationObserver(this.handleChanges);
            this.observer.observe(this.container, {
                subtree: true,
                childList: true,
            });
            this.handleChanges();
        }
    }

    async scripts(scripts, base)
    {
        const arr = scripts.slice();
        for (const script of arr) {
            if (this.destroyed) {
                return
            }
            const clone = cloneScript(script, base, this.cacheBuster);
            const node = this.scriptLocations[script.dataset.simplyLocation];
            if (!node?.parentNode) {
                continue
            }

            // Included scripts should behave like normal document-order scripts by default:
            // each blocking external script must finish loading and running before the next
            // script from the include is inserted. Dynamically inserted scripts are async by
            // default, so async=false and waiting for load are both needed here.
            const waitForLoad = shouldWaitForScript(clone);
            if (waitForLoad) {
                clone.async = false; // important: set the property, not the boolean attribute
                await insertAndWaitForScript(clone, node);
            } else {
                insertScript(clone, node);
            }
        }
    }

    html(html, link)
    {
        const fragment = globalThis.document.createRange().createContextualFragment(html);
        const stylesheets = fragment.querySelectorAll('link[rel="stylesheet"],style');
        for (const stylesheet of stylesheets) {
            const href = stylesheet.getAttribute('href');
            if (href) {
                stylesheet.href = rebaseHref(href, link.href, this.cacheBuster);
            }
            globalThis.document.head.appendChild(stylesheet);
        }

        // Scripts imported through a fragment do not execute reliably in document order.
        // Placeholders preserve their positions while scripts are reinserted sequentially.
        const scriptsFragment = globalThis.document.createDocumentFragment();
        const scripts = fragment.querySelectorAll('script');
        if (scripts.length) {
            for (const script of scripts) {
                const placeholder = globalThis.document.createComment(script.src || 'inline script');
                script.parentNode.insertBefore(placeholder, script);
                script.dataset.simplyLocation = this.scriptLocations.length;
                this.scriptLocations.push(placeholder);
                scriptsFragment.appendChild(script);
            }
            globalThis.setTimeout(() => {
                this.scripts(Array.from(scriptsFragment.children), link ? link.href : globalThis.location.href);
            }, 10);
        }

        link.parentNode.insertBefore(fragment, link);
    }

    async includeLinks(links)
    {
        const remainingLinks = links.reduce((remainder, link) => {
            if (link.rel === 'simply-include-once' && this.included[link.href]) {
                link.parentNode.removeChild(link);
            } else {
                this.included[link.href] = true;
                link.rel = 'simply-include-loading';
                remainder.push(link);
            }
            return remainder
        }, []);

        for (const link of remainingLinks) {
            if (this.destroyed || !link.href) {
                continue
            }
            try {
                const response = await fetch(link.href);
                if (!response.ok) {
                    console.warn(`🌊 simplyflow/include: failed to load "${link.href}" (${response.status})`);
                    link.rel = 'simply-include-error';
                    continue
                }
                const html = await response.text();
                if (this.destroyed || !link.parentNode) {
                    continue
                }
                this.html(html, link);
                link.parentNode?.removeChild(link);
            } catch (error) {
                console.warn(`🌊 simplyflow/include: failed to load "${link.href}"`, { cause: error });
                link.rel = 'simply-include-error';
            }
        }
    }

    destroy()
    {
        this.destroyed = true;
        this.observer?.disconnect();
        this.observer = undefined;
    }
}

function includes(options={})
{
    return new SimplyIncludes(options)
}

let defaultCacheBuster = null;

// Nested components contribute before their parent. A flattened name is a
// convenience for inspection. The hierarchy determines merge order.
function* componentDefinitions(components)
{
    for (const name of Object.keys(components)) {
        if (name === 'app') {
            throw new Error('🌊 simplyflow/app: component name "app" is reserved for the top-level app definition')
        }
        const definition = components[name];
        if (!definition) {
            continue
        }
        if (definition.components) {
            yield* componentDefinitions(definition.components);
        }
        yield [name, definition];
    }
}

function isRecord(value)
{
    if (!value || typeof value !== 'object') {
        return false
    }
    const prototype = Object.getPrototypeOf(value);
    return prototype === null || prototype === Object.prototype
}

// A component and its host may load separate copies of SimplyFlow in one page.
// Share only the opt-in identities. Each app still owns its realized maps.
const registryKey = Symbol.for('@muze-labs/simplyflow.mergeableMaps');
const markedMaps = globalThis[registryKey] ??= new WeakSet();
const sections = new Set([
    'actions', 'behaviors', 'commands', 'drags', 'drops', 'events', 'routes',
    'shortcuts', 'styles', 'templates', 'transformers'
]);
const groupedSections = new Set(['drops', 'events', 'shortcuts', 'transformers']);

function mergeable(object)
{
    if (!isRecord(object)) {
        throw new TypeError('🌊 simplyflow/app: mergeable() expects an object literal or a null-prototype map')
    }
    mapDescriptors(object);
    markedMaps.add(object);
    return object
}

function childShape(shape, key)
{
    if (shape === 'app' && sections.has(key)) {
        return groupedSections.has(key) ? 'groups' : 'map'
    }
    if (shape === 'groups') {
        return 'map'
    }
}

function composes(value, shape)
{
    return markedMaps.has(value) || (shape && isRecord(value))
}

function mapDescriptors(source)
{
    const descriptors = Object.getOwnPropertyDescriptors(source);
    for (const key of Reflect.ownKeys(descriptors)) {
        if (!descriptors[key].configurable) {
            throw new TypeError(`🌊 simplyflow/app: cannot compose non-configurable property "${String(key)}" in an editable map`)
        }
    }
    return descriptors
}

// Merge data properties only where both values opt in. Accessors and opaque
// values are contributed intact by the last definition that supplies them.
function mergeDescriptor(previous, next, shape, seen = new WeakMap())
{
    if (!composes(previous?.value, shape) || !composes(next.value, shape) ||
        previous.value === next.value) {
        return next
    }
    const earlier = previous.value;
    const later = next.value;
    let pairs = seen.get(earlier);
    if (!pairs) {
        pairs = new WeakMap();
        seen.set(earlier, pairs);
    }
    if (pairs.has(later)) {
        return { ...next, value: pairs.get(later) }
    }

    const merged = Object.create(Object.getPrototypeOf(later), mapDescriptors(earlier));
    pairs.set(later, merged);
    markedMaps.add(merged);
    const entries = mapDescriptors(later);
    for (const key of Reflect.ownKeys(entries)) {
        const previous = Object.getOwnPropertyDescriptor(merged, key);
        Object.defineProperty(merged, key,
            mergeDescriptor(previous, entries[key], childShape(shape, key), seen));
    }
    return { ...next, value: merged }
}

function dataProperty(value)
{
    return { value, enumerable: true, writable: true, configurable: true }
}

// structuredClone preserves references inside the data graph. Carry over the
// mergeable markers too, since the registry identifies maps by object identity.
function cloneComponentData(source)
{
    const copy = structuredClone(source);
    function markDataMap(original, cloned) {
        if (markedMaps.has(cloned)) {
            return
        }
        markedMaps.add(cloned);
        for (const key of Object.keys(cloned)) {
            const child = Object.getOwnPropertyDescriptor(original, key)?.value;
            if (markedMaps.has(child)) {
                markDataMap(child, cloned[key]);
            }
        }
    }
    if (isRecord(source)) {
        markDataMap(source, copy);
    }
    return copy
}

// Give each app its own built-in and opted-in maps, including cyclic ones.
function copyMap(source, shape, seen = new WeakMap())
{
    if (seen.has(source)) {
        return seen.get(source)
    }
    const copy = Object.create(Object.getPrototypeOf(source));
    seen.set(source, copy);
    const descriptors = mapDescriptors(source);
    for (const key of Reflect.ownKeys(descriptors)) {
        const descriptor = descriptors[key];
        const nestedShape = childShape(shape, key);
        if (composes(descriptor.value, nestedShape)) {
            descriptor.value = copyMap(descriptor.value, nestedShape, seen);
        }
    }
    seen.delete(source);
    return Object.defineProperties(copy, descriptors)
}

function composeApp(definition)
{
    const { data, components: suppliedComponents } = definition;
    const authored = Object.getOwnPropertyDescriptors(definition);
    delete authored.data;
    const components = { ...suppliedComponents };
    if (suppliedComponents != null) {
        authored.components = dataProperty({ ...components });
    } else {
        delete authored.components;
    }
    const appDefinition = Object.create(Object.getPrototypeOf(definition), authored);
    const definitions = [...componentDefinitions(components), ['app', appDefinition]];
    const descriptors = Object.create(null);
    let initialData;

    for (const [name, source] of definitions) {
        if (!Object.hasOwn(components, name)) {
            Object.defineProperty(components, name, dataProperty(source));
        }
        if (Object.hasOwn(source, 'data')) {
            const defaults = source.data;
            if (defaults != null) {
                initialData = mergeDescriptor(initialData,
                    dataProperty(cloneComponentData(defaults)), 'map');
            }
        }
        for (const key of Reflect.ownKeys(source)) {
            if (['components', 'data', '__proto__', 'prototype'].includes(key) ||
                (name !== 'app' && ['start', 'destroy', 'onError'].includes(key))) {
                continue
            }
            const entry = Object.getOwnPropertyDescriptor(source, key);
            if ((entry.value === null && suppliedComponents) ||
                (sections.has(key) && 'value' in entry && entry.value == null)) {
                continue
            }
            descriptors[key] = mergeDescriptor(descriptors[key], entry, childShape('app', key));
        }
    }

    for (const section of sections) {
        descriptors[section] ??= dataProperty(Object.create(null));
    }
    const container = descriptors.container;
    if (!container || ('value' in container && !container.value)) {
        descriptors.container = dataProperty(document.body);
    }
    if (data != null) {
        initialData = mergeDescriptor(initialData, dataProperty(data), 'map');
    }
    const options = copyMap(Object.create(null, descriptors), 'app');
    return { data: initialData?.value, options, components }
}

const APP_OPTIONS = [
    'container',
    'data',
    'attribute',
    'templates',
    'styles',
    'start',
    'destroy',
    'onError',
    'components',
    'behaviors',
    'baseURL',
    'commands',
    'drags',
    'drops',
    'shortcuts',
    'routes',
    'actions',
    'events',
    'autoStartEvents',
    'transformers'
];

const runtimeProperties = new Set([
    'commands', 'actions', 'shortcuts', 'routes', 'behaviors',
    'binding', 'dragdrop', 'includes', 'accesskeys', 'destroy', 'eventBindings'
]);

class SimplyApp
{
    constructor(definition={})
    {
        const { data, options, components } = composeApp(definition);
        const app = this;
        const { container } = options;
        this.data = signal$1(data || {});
        this.components = components;
        this.destroyed = false;

        for (const key of Reflect.ownKeys(options)) {
            if (runtimeProperties.has(key) || key in this) {
                continue
            }
            if (typeof key === 'string' && !APP_OPTIONS.includes(key)) {
                warnLikelyOptionTypo(key);
            }
            Object.defineProperty(this, key, Object.getOwnPropertyDescriptor(options, key));
        }

        installMarkup(container, options.templates, 'template');
        installMarkup(container, options.styles, 'style');
        this.commands = commands({ app, commands: options.commands });
        this.actions = actions({ app, actions: options.actions });
        this.shortcuts = shortcuts({ app, shortcuts: options.shortcuts });
        this.routes = routes({ app, routes: options.routes });
        this.behaviors = behaviors({ app, container, behaviors: options.behaviors });
        this.binding = bind({
            root: this.data, container, closest, attribute: options.attribute || 'data-simply', app
        });
        this.dragdrop = dragdrop({ app, drags: options.drags, drops: options.drops });
        this.includes = includes({ container });
        this.accesskeys = accesskeys({ app, container });

        // Dispose the installed controllers even if app code replaces a property.
        const { binding, commands: commandApi, shortcuts: shortcutApi, accesskeys: keys,
            routes: router, behaviors: behaviorApi, dragdrop: dragApi, includes: includeApi } = this;
        this.destroy = () => {
            if (this.destroyed) return
            this.destroyed = true;
            const dispose = [
                () => eventBindings.destroy(),
                () => {
                    const destroy = options.destroy;
                    if (typeof destroy === 'function') {
                        destroy.call(this);
                    }
                },
                () => dragApi.destroy(),
                () => binding.destroy(),
                () => destroyCommands(commandApi),
                () => destroyShortcuts(shortcutApi),
                () => destroyAccesskeys(keys),
                () => router.destroy(),
                () => behaviorApi.destroy(),
                () => includeApi.destroy()
            ];
            const errors = [];
            for (const cleanup of dispose) {
                try {
                    cleanup();
                } catch (error) {
                    errors.push(error);
                }
            }
            this.binding = undefined;
            this.routes = undefined;
            this.behaviors = undefined;
            this.includes = undefined;
            this.accesskeys = undefined;
            if (errors.length === 1) throw errors[0]
            if (errors.length > 1) {
                throw new AggregateError(errors, '🌊 simplyflow/app: multiple cleanups failed')
            }
        };
        const eventBindings = installEvents(this);
    }

    get app()
    {
        return this
    }
}

function installMarkup(container, definitions, tag)
{
    for (const name of Object.keys(definitions)) {
        const id = tag === 'style' ? name + '.css' : name;
        let node = Array.from(container.querySelectorAll(tag)).find(node => node.id === id);
        if (!node) {
            node = document.createElement(tag);
            node.id = id;
            container.appendChild(node);
        }
        if (tag === 'template') {
            node.innerHTML = definitions[name];
        } else {
            node.textContent = definitions[name];
        }
    }
}

function warnLikelyOptionTypo(key)
{
    const suggestion = closest(key, APP_OPTIONS);
    if (suggestion) {
        console.warn(diagnostic$1('app',
            `unknown option "${key}". Did you mean "${suggestion}"? ` +
            `The option was still added to the app as "app.${key}".`,
            'unknown-option'
        ));
    }
}

function initRoutes(app) {
    if (app.destroyed) {
        return
    }
    const router = app.routes;
    if (typeof router?.handleEvents === 'function') {
        if (app.baseURL) {
            router.init({ baseURL: app.baseURL });
        }
        router.handleEvents();
        globalThis.setTimeout(() => {
            if (app.destroyed || app.routes !== router) {
                return
            }
            if (router.has(globalThis.location?.hash)) {
                router.match(globalThis.location.hash);
            } else {
                router.match(globalThis.location?.pathname+globalThis.location?.hash);
            }
        });
    }
}


function handleAppError(app, error, context)
{
    if (app.onError) {
        return app.onError.call(app, error, context)
    }
    throw error
}

function activate(app)
{
    if (app.destroyed) return
    if (app.autoStartEvents !== false) {
        try {
            app.eventBindings.start();
        } catch (error) {
            // A failed constructor must not leave the other controllers running.
            try {
                app.destroy();
            } catch (cleanup) {
                throw new AggregateError([error, cleanup], '🌊 simplyflow/app: activation and cleanup failed')
            }
            throw error
        }
    }
    initRoutes(app);
}

function app(options={})
{
    const app = new SimplyApp(options);
    if (app.start) {
        let result;
        try {
            result = app.start.call(app);
        } catch (error) {
            handleAppError(app, error, app.start);
            return app
        }
        if (result instanceof Promise) {
            result.then(() => activate(app)).catch(error => handleAppError(app, error, app.start));
            return app
        }
    }
    activate(app);
    return app
}

const destroyedModels = new WeakSet();
const cleanups = new WeakMap();

/**
 * This class implements a pluggable data model, where you can
 * add effects that are run only when either an option for that
 * effect changes, or when an effect earlier in the chain of
 * effects changes.
 */
class SimplyFlowModel {

	/**
	 * Creates a new datamodel, with a state property that contains
	 * all the data passed to this constructor
	 * @param state	Object with all the data for this model
	 * @throws Error if state is not set
	 */
	constructor(state) {
		if (!state) {
			throw new Error('🌊 simplyflow/model: no options set')
		}
		if (state.data==null || typeof state.data[Symbol.iterator] !== 'function') {
			console.warn('🌊 simplyflow/model: options.data is not iterable');
		}
		this.state = signal$1(state);
		if (!this.state.options) {
			this.state.options = {};
		}
		this.view = effect(() => this.state.data);
		this.effects = [this.view];
	}

	/**
	 * Adds an effect to run whenever a signal it depends on
	 * changes. this.state is the usual signal.
	 * The `fn` function param is not itself an effect, but must return
	 * and effect function. `fn` takes one param, which is the data signal.
	 * This signal will always have at least a `current` property.
	 * The result of the effect function is pushed on to the this.effects
	 * list. And the last effect added is set as this.view
	 */
	addEffect(fn) {
		if (destroyedModels.has(raw(this))) {
			throw new Error('🌊 simplyflow/model: cannot add an effect to a destroyed model')
		}
		if (!fn || typeof fn !=='function') {
			throw new Error('🌊 simplyflow/model: addEffect requires an effect function as its parameter', { cause: fn })
		}
		const dataSignal = this.effects[this.effects.length-1];
		const connectedSignal = fn.call(this, dataSignal);
		if (!isSignal(connectedSignal)) {
			throw new Error('🌊 simplyflow/model: addEffect function parameter must return a Signal', { cause: fn })
		}
		this.view = connectedSignal;
		this.effects.push(this.view);
	}

	destroy() {
		if (destroyedModels.has(raw(this))) {
			return
		}
		destroyedModels.add(raw(this));
		for (const cleanup of cleanups.get(raw(this)) || []) cleanup();
		cleanups.delete(raw(this));
		for (const output of this.effects.toReversed()) {
			destroy(output);
		}
	}
}

function model(options) {
	return new SimplyFlowModel(options)
}

// Only the built-in comparator has a known read set. Custom callbacks
// retain ordinary signal reads unless the caller declares all their fields.
function inputRows(data, options, sortKey) {
	const rows = data.current;
	const mode = options.track;
	if (mode === 'collection') {
		void options.revision;
		return raw(rows)
	}
	// Older state packages still support the ordinary proxy path.
	if (mode === 'field' || !trackRows) return rows

	if (sortKey !== undefined) return trackRows(rows, [sortKey])
	// Filter options are open-ended. Existing callbacks may already use
	// an option called fields for their own purposes.
	if (mode !== 'indexed') return rows
	const fields = options.fields;
	if (!Array.isArray(fields) || !fields.length) return rows
	return trackRows(rows, fields)
}

function comparator(key, direction) {
	const sign = direction === 'asc' ? 1 : -1;
	return (a, b) => {
		const x = a?.[key], y = b?.[key];
		if (x === y) return 0
		if (x === undefined || x > y) return sign
		if (y === undefined || x < y) return -sign
		return 0
	}
}

/**
 * Returns a function for model.addEffect that sorts the input data
 * 
 * Options:
 * - direction (string) default 'asc' - change to 'desc' to sort in descending order
 * - sortBy (string) (optional) - used by the default sorting function to select the property to sort on
 * - Built-in sorts automatically index sortBy. For custom sortFn, supply
 *   track: 'indexed' and fields with all top-level keys.
 * - track: 'field' forces ordinary proxy reads.
 * - track: 'collection' reads raw rows. Replace the array or increment
 *   state.options.sort.revision after changing records in place.
 * - sortFn (function) (required - set by default) - the sort function to use
 */
function sort(options={}) {
	return function(data) {
		// initialize the sort options, only gets called once
		const defaultSort = (a, b) => {
			const sort = this.state.options.sort;
			return sort.sortBy ? comparator(sort.sortBy, sort.sortDirection || sort.direction)(a, b) : 0
		};
		this.state.options.sort = {
			direction: 'asc', sortBy: null, sortFn: defaultSort, revision: 0, ...options
		};
		// then return the effect, which is called when
		// either the data or the sort options change
		return throttledEffect(() => {
			const sort = this.state.options.sort;
			const direction = sort?.sortDirection || sort?.direction;
			if (sort?.sortBy && direction) {
				// Read through the signal proxy so replacing `.sortFn` is tracked,
				// then call the raw comparator with the model as `this`.
				const trackedSortFn = sort.sortFn;
				const sortFn = raw(sort).sortFn || trackedSortFn;
				const compare = sortFn === defaultSort
					? comparator(sort.sortBy, direction)
					: (a, b) => sortFn.call(this, a, b);
				const key = sortFn === defaultSort ? sort.sortBy : undefined;
				return inputRows(data, sort, key).toSorted(compare)
			}
			return data.current
		}, 50)
	}
}

// Use the same public names as SimplyFlow's browser entry.

Object.assign(globalThis.simply ??= {}, {
  app,
  bind,
  getValueByPath,
  mergeable,
  model: Object.assign(model, { model, sort }),
  batch,
  destroy,
  effect,
  signal: signal$1,
  raw,
  untracked,
  installEvents
});

// The public design IDs and corresponding sprite basenames.
const designLanguages = Object.freeze({
  metro: 'feather',
  tokamak: 'tokamak',
  material: 'material',
  pearl: 'pearl',
  fluent: 'fluent'
});

const sprites = Object.values(designLanguages);
// Keep <use href="/assets/feather-icons.svg#name"> portable. All
// sprites live together and implement the same symbol IDs.
// A host and its early preference script can each bundle this module.
// They must share the observer so switching back always disconnects it.
const watching = Symbol.for('solid-design.iconObserver');
const pattern = new RegExp('(^|/)(?:'+sprites.join('|')+')-icons[.]svg(#[-\\w]+)$');
function getIconSet(doc = document) {
  const name = doc.documentElement.dataset.solidIcons;
  return sprites.includes(name) ? name : 'feather';
}
function setIconSet(value, doc = document) {
  const name = sprites.includes(value) ? value : 'feather';
  const root = doc.documentElement;
  const previous = getIconSet(doc);
  root.dataset.solidIcons = name;
  const deferred = doc.querySelector?.('link[data-solid-sheet][data-solid-href]');
  const selector = deferred ? 'use[href], use[data-solid-href]' : 'use[href]';
  const update = use => {
    const href = use.dataset?.solidHref || use.getAttribute('href');
    if (!href) return;
    const next = href.replace(pattern, '$1'+name+'-icons.svg$2');
    if (use.dataset?.solidHref) delete use.dataset.solidHref;
    if (use.getAttribute('href') !== next) use.setAttribute('href',next);
  };
  doc[watching]?.disconnect();
  delete doc[watching];
  if (deferred || name!=='feather' || previous!==name) doc.querySelectorAll(selector).forEach(update);
  // App renderers continue to emit the standard Feather references.
  // Deferred references also need resolving on Metro.
  if (deferred || name!=='feather') {
    const observer = new MutationObserver(records=>{
      for (const change of records) {
        if (change.type==='attributes' && change.target.localName==='use') update(change.target);
        for (const node of change.addedNodes) {
          if (node.nodeType!==1) continue;
          if (node.localName==='use') update(node);
          else node.querySelectorAll(selector).forEach(update);
        }
      }
    });
    observer.observe(root,{childList:true,subtree:true,attributes:true,attributeFilter:['href','data-solid-href']});
    doc[watching] = observer;
  }
  return name;
}

// The early preference script and the application bundle share pending work.
const request = Symbol.for('solid-design.request');
const loading = Symbol.for('solid-design.loading');

function loadSheet(sheet, initial) {
  if (sheet[loading]) return sheet[loading];
  if (sheet.hasAttribute('href')) return;

  // Keep the current design visible during switches. On first paint the
  // selected sheets should block rendering just like ordinary head links.
  if (initial) sheet.setAttribute('blocking', 'render');
  sheet.media = initial ? 'all' : 'not all';
  sheet[loading] = new Promise((resolve, reject) => {
    function finish(event) {
      sheet.removeEventListener('load', finish);
      sheet.removeEventListener('error', finish);
      sheet.removeAttribute('blocking');
      delete sheet[loading];
      if (event.type === 'error') {
        sheet.removeAttribute('href');
        // Chromium can suppress the next load event on a failed link.
        sheet.replaceWith(sheet.cloneNode());
        reject(new Error('Cannot load ' + sheet.dataset.solidHref));
      } else {
        resolve();
      }
    }
    sheet.addEventListener('load', finish);
    sheet.addEventListener('error', finish);
    sheet.href = sheet.dataset.solidHref;
  });
  return sheet[loading];
}

function setDesignLanguage(value, doc = document) {
  const language = typeof value === 'string' && Object.hasOwn(designLanguages, value) ? value : 'metro';
  const root = doc.documentElement;
  const sheets = [...doc.querySelectorAll('link[rel="stylesheet"][data-solid-sheet]')];
  if (sheets.length && !sheets.some(s => s.dataset.solidSheet === language)) {
    throw new Error('Missing stylesheet for ' + language);
  }
  const selected = sheets.filter(s => s.dataset.solidSheet.split(/\s+/).includes(language));
  const current = doc[request] = Symbol();
  function apply() {
    const previous = root.dataset.solidDesign;
    for (const sheet of sheets) {
      const media = selected.includes(sheet) ? 'all' : 'not all';
      // Changing link.media can cause a second HTTP request in Chromium.
      if (sheet.dataset.solidHref && sheet.sheet) {
        sheet.sheet.media.mediaText = media;
      } else if (sheet.media !== media) {
        sheet.media = media;
      }
    }
    root.dataset.solidDesign = language;
    setIconSet(designLanguages[language], doc);
    if (previous !== language) {
      doc.dispatchEvent(new CustomEvent('solid-design-change', { detail: {language, previous} }));
    }
    return language;
  }

  // Existing hosts with ordinary links retain the synchronous API.
  const lazy = selected.filter(sheet => sheet.dataset.solidHref);
  if (!lazy.length) return apply();
  const initial = !root.dataset.solidDesign;
  const ready = Promise.all(lazy.map(sheet => loadSheet(sheet, initial)));
  if (initial) apply();
  return ready.then(() => {
    if (doc[request] !== current) return;
    return initial ? language : apply();
  }, error => {
    if (doc[request] === current) throw error;
  });
}

const capabilityNamespace = 'https://vocab.muze.nl/capability#';
const providerCapabilities = Object.freeze({
  noteBodyProvider: 'https://vocab.muze.nl/capabilities/edit-note-body',
  pdfViewProvider: 'https://vocab.muze.nl/capabilities/view-pdf',
  textViewProvider: 'https://vocab.muze.nl/capabilities/view-text',
  textCreateProvider: 'https://vocab.muze.nl/capabilities/create-text',
  textEditProvider: 'https://vocab.muze.nl/capabilities/edit-text',
  viewProvider: 'https://vocab.muze.nl/capabilities/view-resource',
  shortcutMetadataProvider: 'https://vocab.muze.nl/capabilities/discover-shortcut-metadata',
  browseProvider: 'https://vocab.muze.nl/capabilities/browse',
  recipientProvider: 'https://vocab.muze.nl/capabilities/select-recipient'
});
const browse = providerCapabilities.browseProvider;
const member = 'http://www.w3.org/2000/01/rdf-schema#member';
const launch = 'https://schema.org/url';

function validateProvider(choice) {
  if (choice === null) {
    return choice;
  }
  if (
    !choice ||
    typeof choice.application !== 'string' ||
    typeof choice.url !== 'string' ||
    Object.keys(choice).some((key) => !['application', 'url'].includes(key))
  ) {
    throw new Error('preferences-provider: Choose an application and URL.');
  }
  new URL(choice.application);
  httpUrl(choice.url);
  return { application: choice.application, url: choice.url };
}

function sameProvider(left, right) {
  return (
    left === right ||
    Boolean(
      left &&
        right &&
        left.application === right.application &&
        left.url === right.url
    )
  );
}

// Keep launch configuration on the binding, not on a shared app description.
function providerChoice(graph, node) {
  return validateProvider({
    application: graph.one(
      node,
      capabilityNamespace + 'application',
      'iri',
      true
    ).id,
    url: graph.one(node, launch, 'iri', true).id
  });
}

function setProviderChoice(graph, node, choice) {
  graph.set(
    node,
    capabilityNamespace + 'application',
    choice ? named(choice.application) : undefined
  );
  graph.set(node, launch, choice ? named(choice.url) : undefined);
}

function registryBinding(graph, url, capability) {
  const root = named(url + '#solid-apps');
  const registry = graph.one(root, capabilityNamespace + 'registry', 'iri');
  if (!registry) {
    return { root };
  }
  if (!registry.id.startsWith(url + '#')) {
    throw new Error(
      'preferences-provider: External provider registries are not supported.'
    );
  }
  const bindings = graph
    .values(registry, member)
    .filter((node) =>
      graph
        .values(node, capabilityNamespace + 'provides')
        .some((term) => sameTerm(term, named(capability)))
    );
  if (bindings.length > 1) {
    throw new Error('preferences-provider: Multiple picker bindings.');
  }
  const binding = bindings[0];
  if (binding) {
    const capabilities = graph.values(
      binding,
      capabilityNamespace + 'provides'
    );
    if (
      binding.termType !== 'NamedNode' ||
      !binding.id.startsWith(url + '#') ||
      capabilities.length !== 1
    ) {
      throw new Error('preferences-provider: Unsupported picker binding.');
    }
  }
  return {
    root,
    registry,
    binding,
    choice: binding ? providerChoice(graph, binding) : null
  };
}

function readProvider(graph, url, capability = browse) {
  return registryBinding(graph, url, capability).choice || null;
}

function writeProvider(graph, url, choice, capability = browse) {
  validateProvider(choice);
  let { root, registry, binding } = registryBinding(graph, url, capability);
  if (!choice) {
    if (binding) {
      graph.quads = graph.quads.filter(
        (quad) =>
          !(
            sameTerm(quad.subject, registry) &&
            quad.predicate.id === member &&
            sameTerm(quad.object, binding)
          )
      );
      graph.set(binding, capabilityNamespace + 'provides', undefined);
      setProviderChoice(graph, binding, null);
    }
    return;
  }
  if (!registry) {
    registry = named(url + '#providers-' + crypto.randomUUID());
    graph.set(root, capabilityNamespace + 'registry', registry);
  }
  if (!binding) {
    binding = named(url + '#picker-' + crypto.randomUUID());
    graph.add(registry, member, binding);
    graph.set(binding, capabilityNamespace + 'provides', named(capability));
  }
  setProviderChoice(graph, binding, choice);
}

function shortcutMetadataEndpoint(choice, origin) {
  return choice ? httpUrl(choice.url) : new URL('/shortcut-metadata', origin).href;
}

const accentPalette = Object.freeze([
  ['blue', '#0050ef'],
  ['lime', '#a4c400'],
  ['green', '#60a917'],
  ['emerald', '#008a00'],
  ['teal', '#00aba9'],
  ['cyan', '#1ba1e2'],
  ['cobalt', '#0050ef'],
  ['indigo', '#6a00ff'],
  ['violet', '#aa00ff'],
  ['pink', '#f472d0'],
  ['magenta', '#d80073'],
  ['crimson', '#a20025'],
  ['red', '#e51400'],
  ['orange', '#fa6800'],
  ['amber', '#f0a30a'],
  ['yellow', '#e3c800'],
  ['brown', '#825a2c'],
  ['olive', '#6d8764'],
  ['steel', '#647687'],
  ['mauve', '#76608a'],
  ['taupe', '#87794e']
]);
const accentNames = new Set(accentPalette.map(([name]) => name));
const hexColour = /^#[0-9a-f]{6}$/i;

const defaults = Object.freeze({
  designLanguage: 'metro',
  theme: 'system',
  accent: 'blue',
  noteBodyProvider: null,
  pdfViewProvider: null,
  browseProvider: null,
  shortcutMetadataProvider: null,
  recipientProvider: null,
  viewProvider: null,
  textViewProvider: null,
  textCreateProvider: null,
  textEditProvider: null,
  textScale: '100',
  density: 'comfortable',
  language: 'en',
  launchTarget: 'tab',
  workspaceResource: '',
  contactsResource: '',
  launcherResource: '',
  filesRoot: ''
});
const namespace = prefixes.apps;
function readWorkspaceResource(subject) {
  let value = valueAt(subject, namespace + 'workspaceResource');
  if (value === undefined) {
    return '';
  }
  if (Array.isArray(value)) {
    if (value.length !== 1) {
      throw new Error(
        'solid-preferences: Workspace resource has multiple values.'
      );
    }
    value = value[0];
  }
  if (!value?.id || String(value.id).startsWith('_:')) {
    throw new Error(
      'solid-preferences: Workspace resource must be a named URL.'
    );
  }
  return httpUrl(value.id);
}
function readLaunchTarget(subject) {
  let value = valueAt(subject, namespace + 'launchTarget');
  if (value === undefined) {
    return defaults.launchTarget;
  }
  if (Array.isArray(value)) {
    if (value.length !== 1) {
      throw new Error(
        'solid-preferences: App launch target has multiple values.'
      );
    }
    value = value[0];
  }
  if (
    !(typeof value === 'string' || value instanceof String) ||
    value.language ||
    (value.type &&
      String(value.type) !== 'http://www.w3.org/2001/XMLSchema#string') ||
    !['tab', 'window'].includes(String(value))
  ) {
    throw new Error('solid-preferences: Unsupported app launch target.');
  }
  return String(value);
}
function readPreferences(document) {
  const subject = document.graph.get(document.url + '#solid-apps');
  return Object.fromEntries(
    Object.entries(defaults).map(([key, fallback]) => {
      let value;
      if (Object.hasOwn(providerCapabilities, key)) {
        value = readProvider(
          new StateGraph(
            document.source ?? document.graph.originalSource ?? '',
            document.url
          ),
          document.url,
          providerCapabilities[key]
        );
      }
      else if (key === 'workspaceResource') {
        value = readWorkspaceResource(subject);
      }
      else if (key === 'launchTarget') {
        value = readLaunchTarget(subject);
      }
      else {
        value = idOf(valueAt(subject, namespace + key) ?? fallback);
      }
      return [key, value];
    })
  );
}
function validatePreferences(settings) {
  for (const key of Object.keys(providerCapabilities)) {
    validateProvider(settings[key] ?? null);
  }
  if (!['tab', 'window'].includes(settings.launchTarget)) {
    throw new Error('solid-preferences: Choose new tabs or new windows.');
  }
  if (!Object.hasOwn(designLanguages, settings.designLanguage ?? 'metro')) {
    throw new Error('solid-preferences: Choose a supported interface style.');
  }
  if (!['system', 'light', 'dark'].includes(settings.theme)) {
    throw new Error('solid-preferences: Choose a supported theme.');
  }
  const accent = settings.accent ?? defaults.accent;
  if (!accentNames.has(accent) && !hexColour.test(String(accent))) {
    throw new Error('solid-preferences: Choose a supported accent colour.');
  }
  if (!['90', '100', '110', '120'].includes(settings.textScale)) {
    throw new Error('solid-preferences: Choose a supported text size.');
  }
  if (!['comfortable', 'compact'].includes(settings.density)) {
    throw new Error('solid-preferences: Choose a supported density.');
  }
  if (!/^[a-z]{2,3}(?:-[A-Za-z0-9]{2,8})*$/.test(settings.language)) {
    throw new Error('solid-preferences: Use a language tag such as en or nl.');
  }
  for (const key of [
    'contactsResource',
    'launcherResource',
    'workspaceResource',
    'filesRoot'
  ]) {
    if (!settings[key]) {
      continue;
    }
    const url = new URL(httpUrl(settings[key]));
    if (url.hash) {
      throw new Error(
        'solid-preferences: Storage locations cannot contain a fragment.'
      );
    }
    if (key === 'filesRoot' && !url.pathname.endsWith('/')) {
      throw new Error('solid-preferences: The files root must end with /.');
    }
  }
  return settings;
}
function applyPreferences(settings, root = document.documentElement) {
  const doc = root.ownerDocument;
  let designReady;
  if (doc?.querySelector?.('link[data-solid-sheet]')) {
    // The initial Metro links are already active. Later switches keep the
    // old sheets enabled until the entire requested design is available.
    const language = settings.designLanguage || defaults.designLanguage;
    const initial = !root.dataset.solidDesign;
    root.dataset.solidDesign ??= 'metro';
    if (!initial || language !== 'metro') {
      designReady = Promise.resolve(setDesignLanguage(language, doc))
        .catch((error) => {
          console.warn('solid-preferences: Interface style unavailable.', error);
        });
    }
  }
  root.lang = settings.language;
  root.style.fontSize = settings.textScale + '%';
  root.dataset.density = settings.density;
  root.classList.toggle('solid-density-compact', settings.density === 'compact');
  for (const name of [...root.classList]) {
    if (name.startsWith('solid-accent-')) {
      root.classList.remove(name);
    }
  }
  root.style.removeProperty('--solid-custom-accent');
  const accent = settings.accent || defaults.accent;
  if (hexColour.test(String(accent))) {
    root.classList.add('solid-accent-custom');
    root.style.setProperty('--solid-custom-accent', String(accent).toLowerCase());
  }
  else if (accentNames.has(accent)) {
    root.classList.add('solid-accent-' + accent);
  }
  const body = root.ownerDocument.body;
  body.classList.remove('ds-darkmode-auto', 'ds-lightmode', 'ds-darkmode');
  body.classList.add(
    settings.theme === 'system'
      ? 'ds-darkmode-auto'
      : settings.theme === 'dark'
        ? 'ds-darkmode'
        : 'ds-lightmode'
  );
  return designReady;
}

const presentationKey = 'solid-apps.inspector-presentation';
let presentation = 'dock';

function getInspectorPresentation() {
  try {
    return localStorage.getItem(presentationKey) === 'window' ? 'window' : 'dock';
  }
  catch {
    return presentation;
  }
}

function setInspectorPresentation(value) {
  presentation = value;
  try {
    localStorage.setItem(presentationKey, value);
  }
  catch {
    // The current page can still remember the choice without storage.
  }
}

function requestInspectorWindow(url) {
  return window.open(url, '_blank', 'popup,width=500,height=720');
}

const inspectors = new WeakMap();

async function openInspector(app, shellView = app, opener = document.activeElement) {
  if (window.top !== window || !app) {
    return;
  }
  let inspector = inspectors.get(app);
  if (inspector?.open) {
    return inspector.open(opener);
  }
  let preparedWindow;
  if (!inspector) {
    if (getInspectorPresentation() === 'window') {
      // Reserve the popup while the Inspect click still has user activation.
      preparedWindow = requestInspectorWindow('about:blank');
    }
    inspector = {};
    inspectors.set(app, inspector);
    inspector.ready = import('../inspector/host.js').then(function (n) { return n.h; })
      .then(({ createInspector }) => {
        inspector.open = createInspector(app, shellView);
        return inspector.open;
      })
      .catch((error) => {
        preparedWindow?.close();
        inspectors.delete(app);
        throw error;
      });
  }
  const open = await inspector.ready;
  open(opener, preparedWindow);
}

const profilePalette = [
  ['lime', '#a4c400'],
  ['green', '#60a917'],
  ['emerald', '#008a00'],
  ['teal', '#00aba9'],
  ['cyan', '#1ba1e2'],
  ['cobalt', '#0050ef'],
  ['indigo', '#6a00ff'],
  ['violet', '#aa00ff'],
  ['pink', '#f472d0'],
  ['magenta', '#d80073'],
  ['crimson', '#a20025'],
  ['red', '#e51400'],
  ['orange', '#fa6800'],
  ['amber', '#f0a30a'],
  ['yellow', '#e3c800'],
  ['brown', '#825a2c'],
  ['olive', '#6d8764'],
  ['steel', '#647687'],
  ['mauve', '#76608a'],
  ['taupe', '#87794e']
];

const hexPattern = /^#[0-9a-f]{6}$/i;

function normalizeHex(value) {
  const text = String(value || '').trim().toLowerCase();
  return hexPattern.test(text) ? text : '';
}

function channelLuminance(hex, offset) {
  const value = parseInt(hex.slice(offset, offset + 2), 16) / 255;
  if (value <= 0.03928) {
    return value / 12.92;
  }
  return ((value + 0.055) / 1.055) ** 2.4;
}

function relativeLuminance(hex) {
  return (
    0.2126 * channelLuminance(hex, 1) +
    0.7152 * channelLuminance(hex, 3) +
    0.0722 * channelLuminance(hex, 5)
  );
}

function contrastRatio(first, second) {
  const a = relativeLuminance(first);
  const b = relativeLuminance(second);
  const lighter = Math.max(a, b);
  const darker = Math.min(a, b);
  return (lighter + 0.05) / (darker + 0.05);
}

function pictureColorStyle(backgroundColor, highlightColor) {
  const background = normalizeHex(backgroundColor);
  const highlight = normalizeHex(highlightColor);
  if (!background && !highlight) {
    return null;
  }
  const fill = background || highlight;
  let text = highlight && highlight !== fill ? highlight : '';
  if (!text || contrastRatio(fill, text) < 4.5) {
    text =
      contrastRatio(fill, '#ffffff') >= contrastRatio(fill, '#000000')
        ? '#ffffff'
        : '#000000';
  }
  return (
    '--solid-picture-background: ' +
    fill +
    '; --solid-picture-text: ' +
    text
  );
}

function profileInitials(name) {
  const parts = String(name || '')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (!parts.length) {
    return '?';
  }
  if (parts.length === 1) {
    return parts[0].slice(0, 2).toUpperCase();
  }
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

function colourTiles(fieldName, currentValue) {
  const selected = normalizeHex(currentValue);
  const tiles = profilePalette.map(([label, hex]) => ({
    label,
    hex,
    tileAttributes: {
      class: 'solid-colour',
      style: '--solid-colour: ' + hex,
      title: label
    },
    inputAttributes: {
      name: 'swb_palette_' + fieldName,
      value: hex,
      'aria-label': label,
      checked: selected === hex ? '' : null
    }
  }));
  if (selected && !profilePalette.some(([, hex]) => hex === selected)) {
    tiles.push({
      label: selected,
      hex: selected,
      tileAttributes: {
        class: 'solid-colour solid-colour-added',
        style: '--solid-colour: ' + selected,
        title: selected
      },
      inputAttributes: {
        name: 'swb_palette_' + fieldName,
        value: selected,
        'aria-label': selected,
        checked: ''
      }
    });
  }
  return tiles;
}

function defaultProfileActions(values, addresses, subject) {
  const rows = [];
  const split = (value) =>
    String(value || '')
      .split('\n')
      .map((item) => item.trim())
      .filter(Boolean);
  for (const phone of split(values.phone)) {
    rows.push({
      label: 'call',
      value: phone,
      source: '',
      link: { href: 'tel:' + phone.replace(/\s+/g, '') }
    });
  }
  for (const email of split(values.email)) {
    rows.push({
      label: 'email',
      value: email,
      source: '',
      link: { href: 'mailto:' + email }
    });
  }
  for (const site of split(values.website)) {
    const bare = site.replace(/^https?:\/\//, '').replace(/\/$/, '');
    rows.push({
      label: 'visit website',
      value: bare,
      source: '',
      link: { href: site }
    });
  }
  const firstAddress = addresses?.[0];
  if (firstAddress?.label) {
    rows.push({
      label: 'map',
      value: firstAddress.label,
      source: '',
      link: {
        href:
          'https://www.openstreetmap.org/search?query=' +
          encodeURIComponent(firstAddress.label)
      }
    });
  }
  const webId = split(values.webId)[0];
  if (webId && webId !== subject?.id) {
    rows.push({
      label: 'view public profile',
      value: webId.replace(/^https?:\/\//, ''),
      source: '',
      link: { href: webId }
    });
  }
  return rows;
}

var styles$b = "/* Suite/DS integration: palette and public primitive configuration. */\n@layer theme {\n  :root {\n    --ds-primary: oklch(0.4866 0.1142 255.31);\n    --ds-primary-contrast: white;\n    --ds-box-radius: 0;\n    --ds-dialog-radius: 0;\n    --ds-panels-list-width: 20rem;\n  }\n  .swb-root {\n    --swb-ui-space: var(--ds-space);\n    --swb-ui-space-small: var(--ds-space-d2);\n    --swb-ui-space-tiny: var(--ds-space-d4);\n    --swb-ui-space-large: var(--ds-space-x2);\n    --swb-ui-border: var(--ds-grey-medium);\n  }\n  .swb-control {\n    --swb-control-space: var(--ds-space-d2);\n    --swb-control-inset: var(--ds-space-d4);\n  }\n}\n@layer base {\n  html,\n  body {\n    min-height: 100%;\n  }\n  body {\n    margin: 0;\n    min-height: 100dvh;\n  }\n  button,\n  a[data-simply-command] {\n    cursor: pointer;\n  }\n  /* Public DS primitives: intentional suite integration. */\n  .ds-button {\n    border-radius: 0;\n    text-transform: none;\n  }\n  svg.ds-icon {\n    vertical-align: middle;\n  }\n\n  label {\n    display: block;\n    margin-block: var(--swb-ui-space-small);\n  }\n  textarea {\n    min-height: 2.75rem;\n    resize: vertical;\n  }\n  fieldset {\n    min-width: 0;\n    padding: var(--swb-ui-space-small);\n    border: 1px solid var(--swb-ui-border);\n  }\n}\n@layer component {\n  /* DS primitives need a visible keyboard state in both suite themes. */\n  .ds-button:focus-visible,\n  .swb-control:focus-visible {\n    outline: 2px solid currentColor;\n    outline-offset: -3px;\n  }\n  /* DS button icon sizing belongs to base; this suite variant wins here. */\n  .ds-icon-feather {\n    width: 1.2em;\n    height: 1.2em;\n    fill: none;\n    stroke: currentColor;\n    stroke-width: 2;\n    stroke-linecap: round;\n    stroke-linejoin: round;\n  }\n  .swb-control:not(.solid-control) {\n    padding: var(--swb-control-inset) var(--swb-control-space);\n    font: inherit;\n  }\n  .swb-labeled-control {\n    display: block;\n    width: 100%;\n    box-sizing: border-box;\n    min-width: 0;\n    margin-block: 0;\n  }\n  .swb-app-toolbar,\n  .swb-toolbar,\n  .swb-actions {\n    display: flex;\n    flex-wrap: wrap;\n    align-items: end;\n    gap: var(--swb-ui-space-small);\n  }\n  .swb-app-toolbar {\n    margin-block: var(--swb-ui-space-small) var(--swb-ui-space);\n  }\n  .swb-actions {\n    margin-block: var(--swb-ui-space);\n  }\n  .swb-toolbar {\n    margin: 0;\n  }\n  .swb-toolbar-label {\n    flex: 1;\n    min-width: min(100%, 15rem);\n  }\n  .swb-toolbar-button {\n    margin-block: 0;\n  }\n  .swb-person-list {\n    list-style: none;\n    margin: 0;\n    padding: 0;\n  }\n  .swb-list-item {\n    margin: 0;\n  }\n  .swb-muted {\n    font-size: 0.85em;\n    opacity: 0.8;\n  }\n  .swb-empty {\n    padding-block: var(--swb-ui-space);\n    opacity: 0.8;\n  }\n}\n@layer page {\n  .swb-root {\n    display: flex;\n    flex-direction: column;\n    height: 100dvh;\n    overflow: hidden;\n  }\n  button:disabled {\n    cursor: wait;\n    opacity: 0.6;\n  }\n  .swb-suite-main {\n    flex: 1;\n    min-height: 0;\n    overflow: var(--swb-main-overflow, auto);\n    display: var(--swb-main-display, block);\n    padding: var(\n      --swb-main-padding,\n      var(--swb-ui-space-small) var(--swb-ui-space)\n        var(--swb-main-bottom, var(--swb-ui-space-large))\n    );\n  }\n  .swb-app-content {\n    flex: var(--swb-content-flex, initial);\n    min-height: var(--swb-content-min-height, auto);\n    overflow: var(--swb-content-overflow, visible);\n  }\n  /* Whole-document presentation state belongs to the suite shell. */\n  .swb-root:has(.muze-solid-ui-embedded:not([hidden])) {\n    --swb-main-display: flex;\n    --swb-main-overflow: hidden;\n    --swb-main-bottom: var(--swb-ui-space-small);\n    --swb-content-flex: 1;\n    --swb-content-min-height: 0;\n    --swb-content-overflow: auto;\n  }\n  .swb-root:has([data-muze-solid-ui-content-view]) {\n    --swb-main-padding: 0;\n  }\n  @media (max-width: 720px) {\n    .swb-suite-main {\n      padding-inline: var(--swb-main-padding, var(--swb-ui-space-small));\n    }\n  }\n  @media (max-width: 359px) {\n    .swb-root {\n      --swb-main-bottom: var(--swb-ui-space-small);\n    }\n  }\n}\n@layer utility {\n  .swb-fill-content {\n    height: 100%;\n    min-height: 0;\n  }\n  /* SimplyFlow visibility must win over every component's display rule. */\n  [hidden] {\n    display: none !important;\n  }\n  .swb-visually-hidden {\n    position: absolute;\n    width: 1px;\n    height: 1px;\n    padding: 0;\n    overflow: hidden;\n    clip-path: inset(50%);\n    white-space: nowrap;\n  }\n  .swb-empty:empty,\n  .muze-solid-ui-embedded {\n    display: none;\n  }\n  /* Density affects explicit list actions, not dialogs nested in a list. */\n  [data-density='compact'] .swb-list-action {\n    padding-block: var(--swb-ui-space-tiny);\n  }\n}\n";

var styles$a = "/* DS adapter: resolve host values at this component boundary. */\n@layer theme {\n  .solid-dialog,\n  .swb-dialog-footer-standalone {\n    --swb-dialog-space-small: var(--ds-space-d2);\n    --swb-dialog-space: var(--ds-space);\n    --swb-dialog-surface: var(--ds-color-background);\n    --swb-dialog-hover: var(--ds-grey-low);\n    --swb-dialog-marker: var(--ds-grey-70);\n  }\n}\n\n@layer component {\n  /* the-ds supplies colors, typography and native dialog primitives. */\n  .solid-dialog[open] {\n    display: flex;\n    flex-direction: column;\n    max-height: calc(100dvh - 2rem);\n    overflow: hidden;\n    border-radius: 0;\n    padding: 0;\n  }\n  .swb-dialog-form {\n    display: flex;\n    flex-direction: column;\n    min-height: 0;\n    overflow: hidden;\n  }\n  .solid-dialog-header,\n  .solid-dialog-footer {\n    flex: none;\n    padding: var(--swb-dialog-space-small, 0.5rem) var(--swb-dialog-space, 1rem);\n    background: transparent;\n  }\n  .solid-dialog-header {\n    position: relative;\n    box-sizing: border-box;\n    min-height: 2.75rem;\n    padding-block: 0;\n    padding-inline-end: 4rem;\n    display: flex;\n    align-items: center;\n    justify-content: space-between;\n    gap: var(--swb-dialog-space, 1rem);\n    background: transparent;\n  }\n  .swb-dialog-title {\n    display: flex;\n    align-items: center;\n    min-block-size: 2.75rem;\n    min-inline-size: 0;\n    margin: 0;\n    font: inherit;\n    font-size: var(--solid-title-size, 1.25rem);\n    font-weight: 500;\n    line-height: 1.4;\n    overflow-wrap: anywhere;\n  }\n  .solid-dialog-close {\n    margin: 0;\n    position: absolute;\n    inset-block-start: 0;\n    inset-inline-end: 0;\n    min-width: 2.75rem;\n    min-height: 2.75rem;\n    display: inline-flex;\n    align-items: center;\n    justify-content: center;\n    height: 2.75rem;\n    line-height: 1;\n\n    isolation: isolate;\n    padding: 0 10px 0 25px;\n    background: transparent;\n    color: white;\n    box-shadow: none;\n  }\n  .solid-dialog-content {\n    min-height: 0;\n    overflow: auto;\n    padding: var(--swb-dialog-content-padding, var(--swb-dialog-space, 1rem));\n  }\n  .solid-dialog-content .solid-control {\n    max-inline-size: 100%;\n    box-sizing: border-box;\n  }\n  .solid-dialog-content [role=\"status\"] {\n    overflow-wrap: anywhere;\n  }\n  .solid-dialog-footer {\n    display: flex;\n    flex-wrap: wrap;\n    align-items: center;\n    gap: var(--swb-dialog-space-small, 0.5rem);\n    border-top: 1px solid var(--swb-dialog-hover, ButtonFace);\n    margin: 0;\n  }\n  .swb-dialog-message {\n    flex-basis: 100%;\n  }\n  @media (max-width: 719px) {\n    .solid-dialog[open] {\n      width: 100%;\n      height: 100dvh;\n      max-height: 100dvh;\n      max-width: 100%;\n      margin: 0;\n    }\n  }\n\n  .swb-dialog-title:empty {\n    display: none;\n  }\n\n  .solid-dialog {\n    width: min(90vw, 45rem);\n    min-width: 0;\n    max-height: 90dvh;\n    overflow: auto;\n    padding: var(--swb-dialog-space, 1rem);\n    border-radius: 0;\n  }\n  .solid-dialog::backdrop {\n    background: #0007;\n    backdrop-filter: blur(3px);\n  }\n}\n\n@layer component {\n  .solid-dialog {\n    background: var(--solid-chrome, Canvas);\n    color: var(--solid-text, CanvasText);\n    border: 1px solid var(--solid-divider, GrayText);\n    box-shadow: var(--solid-elevation);\n  }\n\n}\n\n@layer component {\n  .solid-dialog-header > button {\n    box-sizing: border-box;\n    align-self: stretch;\n    min-block-size: 2.75rem;\n    margin-block: 0;\n    padding-block: 0;\n  }\n  .solid-dialog-close {\n    block-size: 100%;\n  }\n}\n";

const solidDialog = {
  api: {
    solidDialogClosing: new WeakMap(),
    solidDialogStacks: new WeakMap()
  },
  styles: { 'solid-dialog': styles$a },
  behaviors: {
    solidDialog(dialog) {
      const cancel = (event) => {
        // A nested app and its shell can both compose this behavior. Let the
        // first handler own cancellation, including its pending close animation.
        if (event.defaultPrevented) {
          return;
        }
        event.preventDefault();
        this.actions.solidCloseDialog(dialog);
      };
      dialog.addEventListener('cancel', cancel);
      return () => {
        dialog.removeEventListener('cancel', cancel);
        for (const animation of dialog.getAnimations()) {
          animation.cancel();
        }
      };
    }
  },
  commands: {
    solidCloseDialog(button) {
      return this.actions.solidCloseDialog(button.closest('dialog'));
    }
  },
  actions: {
    solidOpenDialog(dialog) {
      // Lifecycle belongs to the element even when two composed apps use it.
      const pending = this.api.solidDialogClosing.get(dialog);
      if (pending) {
        return pending.then(() =>
          this.actions.solidOpenDialog(dialog)
        );
      }
      if (dialog.open) {
        return;
      }
      dialog.removeAttribute('data-solid-closing');
      dialog.showModal();
      if (dialog.matches('.solid-form-dialog')) {
        const stacks = this.api.solidDialogStacks;
        const stack = stacks.get(dialog.ownerDocument) || [];
        stacks.set(dialog.ownerDocument, stack);
        const previous = stack.at(-1);
        stack.push(dialog);
        if (previous) {
          previous.setAttribute('data-solid-covered', '');
          dialog.setAttribute('data-solid-stacked', '');
        }
        dialog.addEventListener('close', () => {
          this.actions.solidUnstackDialog(dialog);
          dialog.removeAttribute('data-solid-stacked');
          dialog.removeAttribute('data-solid-covered');
        }, { once: true });
      }
      return this.actions.solidAnimateDialog(dialog, true);
    },
    solidCloseDialog(dialog) {
      if (!dialog.open) {
        return Promise.resolve();
      }
      const closing = this.api.solidDialogClosing;
      if (closing.has(dialog)) {
        return closing.get(dialog);
      }
      this.actions.solidUnstackDialog(dialog);
      const completed = this.actions
        .solidAnimateDialog(dialog, false)
        .then(() => {
          dialog.close();
          closing.delete(dialog);
        });
      closing.set(dialog, completed);
      return completed;
    },
    solidUnstackDialog(dialog) {
      const stack = this.api.solidDialogStacks.get(dialog.ownerDocument);
      const index = stack?.indexOf(dialog) ?? -1;
      if (index === -1) {
        return;
      }
      const top = stack.length - 1;
      stack.splice(index, 1);
      if (index === top) {
        stack.at(-1)?.removeAttribute('data-solid-covered');
      }
    },
    async solidAnimateDialog(dialog, opening) {
      if (dialog.matches('.solid-form-dialog')) {
        // The design sheet owns motion, including the reduced-motion setting.
        dialog.toggleAttribute('data-solid-closing', !opening);
        const animations = dialog.getAnimations();
        if (animations.length) {
          let deadline;
          try {
            await Promise.race([
              Promise.allSettled(animations.map(animation => animation.finished)),
              new Promise(resolve => { deadline = setTimeout(resolve, 350); })
            ]);
          }
          finally {
            clearTimeout(deadline);
          }
        }
        return;
      }
      const surfaceStyle = getComputedStyle(dialog);
      const currentSurface = {
        opacity: surfaceStyle.opacity,
        transform: surfaceStyle.transform
      };
      const backdropColor = getComputedStyle(
        dialog,
        '::backdrop'
      ).backgroundColor;
      for (const animation of dialog.getAnimations()) {
        animation.cancel();
      }
      if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
        return;
      }
      const collapsed = { opacity: 0, transform: 'scale(0.7)' };
      const expanded = { opacity: 1, transform: 'scale(1)' };
      const options = { duration: 300, easing: 'ease', fill: 'both' };
      const surface = dialog.animate(
        opening ? [collapsed, expanded] : [currentSurface, collapsed],
        options
      );
      const backdrop = dialog.animate(
        opening
          ? [
              { backgroundColor: 'transparent' },
              { backgroundColor: backdropColor }
            ]
          : [
              { backgroundColor: backdropColor },
              { backgroundColor: 'transparent' }
            ],
        { ...options, pseudoElement: '::backdrop' }
      );
      let deadline;
      try {
        // Background tabs may defer animation finish events. Always release
        // native modality even when those events are not delivered promptly.
        await Promise.race([
          Promise.all([surface.finished, backdrop.finished]),
          new Promise((resolve) => {
            deadline = setTimeout(resolve, 350);
          })
        ]);
      }
      catch {
        // Closing during entry cancels that entry animation. Native close and
        // focus restoration still complete through the caller's close action.
      }
      finally {
        clearTimeout(deadline);
        surface.cancel();
        backdrop.cancel();
      }
    }
  }
};

var template$3 = "<dialog\n  class=\"solid-form-dialog solid-frame-dialog solid-confirm-dialog\"\n  role=\"alertdialog\"\n  data-simply-behavior=\"solidConfirm\"\n  aria-labelledby=\"solid-confirm-title\"\n  aria-describedby=\"solid-confirm-message\"\n>\n  <div class=\"solid-app solid-app-fit solid-confirm-frame\">\n    <div class=\"solid-app-corner\">\n      <button\n        type=\"button\"\n        class=\"solid-corner-button\"\n        data-simply-command=\"solidCancelConfirm\"\n        aria-label=\"Close confirmation\"\n      >\n        <svg class=\"ds-icon ds-icon-feather solid-close-icon\" aria-hidden=\"true\">\n          <use href=\"../assets/feather-icons.svg#x\"></use>\n        </svg>\n      </button>\n    </div>\n    <div class=\"solid-app-scroll\">\n      <header class=\"solid-app-header\">\n        <p\n          class=\"solid-context solid-confirm-context\"\n          data-simply-field=\"solidConfirm.context\"\n          data-simply-transform=\"escape_html\"\n        ></p>\n        <h2\n          id=\"solid-confirm-title\"\n          class=\"solid-title\"\n          data-simply-field=\"solidConfirm.title\"\n          data-simply-transform=\"escape_html\"\n        ></h2>\n      </header>\n      <div class=\"solid-app-content solid-confirm-body\">\n        <p\n          id=\"solid-confirm-message\"\n          class=\"solid-confirm-message\"\n          data-simply-field=\"solidConfirm.message\"\n          data-simply-transform=\"escape_html\"\n        ></p>\n        <p\n          class=\"solid-confirm-detail\"\n          hidden\n          data-simply-field=\"solidConfirm.detailState\"\n          data-simply-transform=\"attributes\"\n          data-simply-attributes=\"hidden\"\n        ><span\n            data-simply-field=\"solidConfirm.detail\"\n            data-simply-transform=\"escape_html\"\n          ></span></p>\n      </div>\n    </div>\n    <footer class=\"solid-confirm-actions\">\n      <button\n        type=\"button\"\n        class=\"solid-button solid-button-primary solid-confirm-accept\"\n        data-simply-command=\"solidAcceptConfirm\"\n        data-simply-field=\"solidConfirm.accept\"\n        data-simply-transform=\"attributes\"\n        data-simply-attributes=\"class\"\n      ><span\n          data-simply-field=\"solidConfirm.confirmLabel\"\n          data-simply-transform=\"escape_html\"\n        ></span></button>\n      <button\n        type=\"button\"\n        class=\"solid-button solid-confirm-cancel\"\n        data-simply-command=\"solidCancelConfirm\"\n      ><span\n          data-simply-field=\"solidConfirm.cancelLabel\"\n          data-simply-transform=\"escape_html\"\n        ></span></button>\n    </footer>\n  </div>\n</dialog>\n";

var styles$9 = "@layer solid-design {\n  /* Confirmation dialog in the flat Solid Workbench / WP8 frame style. */\n  .solid-confirm-dialog {\n    inline-size: min(30rem, calc(100% - 2rem));\n  }\n  @media (max-width: 480px) {\n    .solid-confirm-dialog {\n      inline-size: 100%;\n    }\n  }\n  .solid-confirm-context:empty {\n    display: none;\n  }\n  .solid-confirm-body {\n    display: grid;\n    gap: 0.5rem;\n    padding-block-end: 0.75rem;\n  }\n  .solid-confirm-message,\n  .solid-confirm-detail {\n    margin: 0;\n    overflow-wrap: anywhere;\n  }\n  .solid-confirm-detail {\n    color: var(--solid-muted);\n    font-size: 0.9375rem;\n  }\n  .solid-confirm-actions {\n    display: flex;\n    flex-wrap: wrap;\n    gap: 0.75rem;\n    padding: 0.75rem var(--solid-inset) var(--solid-inset);\n    background: var(--solid-surface);\n  }\n  .solid-confirm-accept,\n  .solid-confirm-cancel {\n    flex: 1 1 8.5rem;\n  }\n  .solid-confirm-danger {\n    border-color: var(--solid-error);\n    background: var(--solid-error);\n    color: var(--solid-on-accent);\n  }\n  .solid-confirm-danger:hover {\n    background: color-mix(\n      in srgb,\n      var(--solid-error) 85%,\n      oklch(from var(--solid-on-accent) calc(1 - l) 0 0)\n    );\n  }\n  @media (forced-colors: active) {\n    .solid-confirm-danger {\n      border-color: ButtonText;\n    }\n  }\n}\n";

const solidConfirm = {
  templates: { 'solid-confirm': template$3 },
  styles: { 'solid-confirm': styles$9 },
  behaviors: {
    solidConfirm(dialog) {
      this.runtime.solidConfirmDialog = dialog;
      const cancel = (event) => {
        if (event.defaultPrevented) {
          return;
        }
        event.preventDefault();
        this.actions.solidResolveConfirm(false);
      };
      const close = () => {
        const finish = this.runtime.solidConfirmResolve;
        if (finish) {
          this.runtime.solidConfirmResolve = null;
          finish(false);
        }
      };
      dialog.addEventListener('cancel', cancel);
      dialog.addEventListener('close', close);
      return () => {
        dialog.removeEventListener('cancel', cancel);
        dialog.removeEventListener('close', close);
        for (const animation of dialog.getAnimations()) {
          animation.cancel();
        }
        close();
      };
    }
  },
  commands: {
    solidAcceptConfirm() {
      return this.actions.solidResolveConfirm(true);
    },
    solidCancelConfirm() {
      return this.actions.solidResolveConfirm(false);
    }
  },
  actions: {
    async solidConfirm({
      context = '',
      title = 'confirm',
      message = '',
      detail = '',
      confirmLabel = 'Confirm',
      cancelLabel = 'Cancel',
      danger = false,
      focus = danger ? 'cancel' : 'accept'
    } = {}) {
      const dialog = this.runtime.solidConfirmDialog ??
        this.container?.querySelector?.('.solid-confirm-dialog');
      if (!dialog) {
        throw new Error('solid-design: Confirmation dialog is not available.');
      }
      if (this.runtime.solidConfirmResolve) {
        const previous = this.runtime.solidConfirmResolve;
        this.runtime.solidConfirmResolve = null;
        previous(false);
      }
      this.data.solidConfirm = {
        context,
        title,
        message,
        detail,
        detailState: { hidden: detail ? null : '' },
        confirmLabel,
        cancelLabel,
        accept: {
          class: danger
            ? 'solid-button solid-confirm-accept solid-confirm-danger'
            : 'solid-button solid-button-primary solid-confirm-accept'
        }
      };
      if (this.binding?.whenIdle) {
        await this.binding.whenIdle();
      }
      const decision = new Promise((resolve) => {
        this.runtime.solidConfirmResolve = resolve;
      });
      const opening = this.actions.solidOpenDialog(dialog);
      const target = dialog.querySelector(
        focus === 'cancel' ? '.solid-confirm-cancel' : '.solid-confirm-accept'
      );
      target?.focus({ preventScroll: true });
      await opening;
      return decision;
    },
    async solidResolveConfirm(accepted) {
      const finish = this.runtime.solidConfirmResolve;
      this.runtime.solidConfirmResolve = null;
      const dialog = this.runtime.solidConfirmDialog ??
        this.container?.querySelector?.('.solid-confirm-dialog');
      if (dialog?.open) {
        await this.actions.solidCloseDialog(dialog);
      }
      finish?.(Boolean(accepted));
    }
  }
};

var styles$8 = "/* DS adapter: resolve host values at this component boundary. */\n@layer theme {\n  .solid-list-details {\n    --swb-list-details-space: var(--ds-space);\n    --swb-list-details-surface: var(--ds-color-background);\n    --swb-list-details-space-small: var(--ds-space-d2);\n    --swb-list-details-list-width: var(--ds-panels-list-width);\n  }\n}\n\n@layer component {\n  .solid-list-details {\n    display: flex;\n    overflow-x: auto;\n    scroll-snap-type: x mandatory;\n    height: 100%;\n    gap: var(--swb-list-details-space, 1rem);\n  }\n  .swb-list-pane {\n    min-width: 0;\n    height: 100%;\n    overflow: auto;\n    flex: 0 0 100%;\n    scroll-snap-align: start;\n    width: auto;\n    padding: 0;\n  }\n  .swb-list-toolbar {\n    position: var(--swb-list-toolbar-position, sticky);\n    bottom: 0;\n    background: transparent;\n    padding-block: var(--swb-list-details-space-small, 0.5rem);\n    margin-bottom: 0;\n    z-index: 2;\n  }\n  .solid-list-back {\n    display: block;\n  }\n  @media (min-width: 720px) {\n    .solid-list-details {\n      display: grid;\n      grid-template-columns: var(--swb-list-details-list-width, 20rem) minmax(\n          0,\n          1fr\n        );\n      scroll-snap-type: none;\n    }\n    .solid-list-back {\n      display: none;\n    }\n  }\n\n  .swb-section-choice {\n    width: 100%;\n    white-space: normal;\n  }\n  .solid-list-preview {\n    display: block;\n    max-inline-size: 100%;\n    max-block-size: 12rem;\n    object-fit: contain;\n  }\n  @media (max-height: 400px) {\n    /* A sticky toolbar must not fill the whole zoomed/landscape pane. */\n    .solid-list-details {\n      --swb-list-toolbar-position: static;\n    }\n  }\n}\n\n@layer component {\n  .solid-list-row {\n    display: flex;\n    align-items: center;\n    gap: 0.5rem;\n    box-sizing: border-box;\n    inline-size: 100%;\n    min-inline-size: 0;\n    min-block-size: 44px;\n    margin: 0;\n    padding: 0.625rem;\n    border: 0;\n    border-radius: 0;\n    background: transparent;\n    color: var(--solid-text, CanvasText);\n    font: inherit;\n    font-size: 0.875rem;\n    text-align: start;\n    text-decoration: none;\n    white-space: normal;\n    overflow-wrap: anywhere;\n    box-shadow: none;\n  }\n  .solid-list-state {\n    background: transparent;\n  }\n  .solid-list-state:hover {\n    background: var(--solid-chrome, ButtonFace);\n  }\n  .solid-list-state[aria-current='page'],\n  .solid-list-state[aria-current='true'],\n  .solid-list-state[aria-selected='true'] {\n    background: var(--solid-selected, Highlight);\n    color: var(--solid-text, CanvasText);\n  }\n  .solid-list-state:focus-visible {\n    outline: 2px solid var(--solid-focus, Highlight);\n    outline-offset: -3px;\n  }\n}\n\n@layer component {\n  .swb-list-pane.ds-panels-list {\n    background: var(--solid-surface, Canvas);\n    border-inline-end: 1px solid var(--solid-divider, GrayText);\n  }\n  @media (max-width: 719px) {\n    .swb-list-pane.ds-panels-list {\n      border-inline-end: 0;\n    }\n  }\n}\n";

var search = "@layer component {\n  /* Compact list search is an inline field, not a stacked form label. */\n  .solid-list-search {\n    position: relative;\n    display: flex;\n    align-items: center;\n    flex: 1;\n    min-inline-size: 0;\n    margin: 0;\n  }\n  .solid-list-search-label {\n    position: absolute;\n    inline-size: 1px;\n    block-size: 1px;\n    overflow: hidden;\n    clip-path: inset(50%);\n    white-space: nowrap;\n  }\n  .solid-list-search-icon {\n    position: absolute;\n    inset-inline-start: var(--solid-search-icon-inset, 12px);\n    pointer-events: none;\n  }\n  .solid-list-search-input {\n    min-inline-size: 0;\n    inline-size: 100%;\n    background: transparent;\n  }\n  .solid-list-search-icon + .solid-list-search-input {\n    padding-inline-start: var(--solid-search-text-inset, 40px);\n  }\n}\n";

const solidListDetails = {
  styles: {
    'solid-list-details': styles$8,
    'solid-search': search
  },
  shortcuts: {
    'solidSections.arrowdown': function (event) {
      return this.actions.solidMoveSection(event, 1);
    },
    'solidSections.arrowup': function (event) {
      return this.actions.solidMoveSection(event, -1);
    },
    'solidSections.home': function (event) {
      return this.actions.solidMoveSection(event, 'first');
    },
    'solidSections.end': function (event) {
      return this.actions.solidMoveSection(event, 'last');
    },
    'solidSections.tab': function (event) {
      return this.actions.solidSectionControls(event);
    },
    'solidSections.Shift+tab': function (event) {
      return this.actions.solidReturnSection(event);
    }
  },
  actions: {
    solidMoveSection(event, direction) {
      if (!this.container.contains(event.target)) {
        return true;
      }
      const list = event.target.closest('[data-solid-sections]');
      const current = event.target.closest('button');
      if (!list || !current) {
        return true;
      }
      const buttons = [];
      for (const button of list.querySelectorAll('button')) {
        if (!button.matches(':disabled') && button.getClientRects().length) {
          buttons.push(button);
        }
      }
      const index = buttons.indexOf(current);
      if (index === -1 || !buttons.length) {
        return true;
      }
      if (direction === 'first' || direction === 'last') {
        const button = direction === 'first' ? buttons[0] : buttons.at(-1);
        button.focus();
        return;
      }
      let next = index + direction;
      if (next < 0) {
        next = buttons.length - 1;
      }
      else if (next === buttons.length) {
        next = 0;
      }
      buttons[next].focus();
    },
    solidFirstSectionControl(layout) {
      const details = layout.querySelector('.solid-detail, .ds-panels-details');
      const controls =
        details?.querySelectorAll(
          'input, select, textarea, button, a[href], [tabindex]'
        ) || [];
      for (const control of controls) {
        if (
          control.tabIndex >= 0 &&
          !control.matches(':disabled') &&
          !control.classList.contains('solid-list-back') &&
          !control.closest('[inert]') &&
          control.getClientRects().length
        ) {
          return control;
        }
      }
    },
    solidSectionControls(event) {
      if (
        !this.container.contains(event.target) ||
        !event.target.closest('[data-solid-sections] button')
      ) {
        return true;
      }
      const layout = event.target.closest('.solid-list-detail, .solid-list-details');
      const control = this.actions.solidFirstSectionControl(layout);
      if (!control) {
        return true;
      }
      control.closest('.solid-detail')?.scrollIntoView({
        block: 'nearest', inline: 'start', behavior: 'instant'
      });
      control.focus();
    },
    solidReturnSection(event) {
      if (!this.container.contains(event.target)) {
        return true;
      }
      const layout = event.target.closest('.solid-list-detail, .solid-list-details');
      if (!layout) {
        return true;
      }
      const detail = event.target.closest('.solid-detail, .ds-panels-details');
      const back = detail?.querySelector('.solid-list-back');
      const fromHeading = event.target.matches('h2[tabindex="-1"]') &&
        detail && !back?.getClientRects().length;
      if (!fromHeading &&
          event.target !== this.actions.solidFirstSectionControl(layout)) {
        return true;
      }
      const selected = [...layout.querySelectorAll(
        '[data-solid-sections] [aria-current="page"], [data-solid-sections] [aria-current="true"]'
      )].find((item) => item.getClientRects().length);
      if (!selected) {
        return true;
      }
      (selected.closest('.solid-master') || selected).scrollIntoView({
        block: 'nearest', inline: 'start', behavior: 'instant'
      });
      selected.focus({ preventScroll: true });
    }
  },
  commands: {
    solidShowList(button) {
      const layout = button.closest('.solid-list-detail, .solid-list-details');
      const master = layout.querySelector('.solid-master, .ds-panels-list');
      master.scrollIntoView({ block: 'nearest', inline: 'start' });
      const selected = [...master.querySelectorAll('[aria-current="page"], [aria-current="true"]')]
        .find((item) => item.getClientRects().length);
      const fallback = master.querySelector('[role="tab"][aria-selected="true"]') ||
        master.querySelector('input, button, a');
      (selected || fallback)?.focus({
        preventScroll: true
      });
    }
  }
};

var styles$7 = "/* DS adapter: resolve host values at this component boundary. */\n@layer theme {\n  .solid-dropdown {\n    --swb-dropdown-space-small: var(--ds-space-d2);\n    --swb-dropdown-space: var(--ds-space);\n    --swb-dropdown-accent: var(--ds-primary);\n    --swb-dropdown-accent-text: var(--ds-primary-contrast);\n  }\n}\n\n@layer component {\n  .swb-dropdown-menu,\n  .swb-dropdown-list,\n  .swb-dropdown-item {\n    padding: 0;\n    margin: 0;\n    border: 0;\n  }\n  .swb-dropdown-link {\n    display: block;\n    width: 100%;\n    min-height: 2.75rem;\n    text-align: start;\n    padding: var(\n      --swb-dropdown-link-padding,\n      var(--swb-dropdown-space-small, 0.5rem) var(--swb-dropdown-space, 1rem)\n    );\n    margin: 0;\n    border-radius: 0;\n    background: transparent;\n    box-shadow: none;\n  }\n  .swb-dropdown-link:hover,\n  .swb-dropdown-menu:not(:has(.swb-dropdown-link:hover))\n    .swb-dropdown-link:focus-visible,\n  .swb-dropdown-menu:not(:has(.swb-dropdown-link:hover))\n    .swb-dropdown-link[aria-current]:not([aria-current='false']) {\n    background: var(--swb-dropdown-accent, Highlight);\n    color: var(--swb-dropdown-accent-text, HighlightText);\n    outline-offset: -3px;\n  }\n}\n";

const solidDropdown = {
  styles: { 'solid-dropdown': styles$7 },
  shortcuts: {
    'solidDropdown.arrowdown': function (event) {
      return this.actions.solidMoveDropdown(event, 1);
    },
    'solidDropdown.arrowup': function (event) {
      return this.actions.solidMoveDropdown(event, -1);
    }
  },
  actions: {
    solidMoveDropdown(event, direction) {
      if (!this.container.contains(event.target)) {
        return true;
      }
      const dropdown = event.target.closest('.solid-dropdown');
      const menu = dropdown?.querySelector('[popover]');
      const trigger = dropdown?.querySelector('[popovertarget]');
      if (!menu || !trigger ||
          (event.target !== trigger && !menu.contains(event.target))) {
        return true;
      }
      if (!menu.matches(':popover-open')) {
        // The native invoker supplies the popover's implicit anchor and focus.
        trigger.click();
      }
      if (!menu.matches(':popover-open')) {
        return true;
      }
      const items = [];
      for (const item of menu.querySelectorAll('.ds-dropdown-link')) {
        if (!item.matches(':disabled') && item.getClientRects().length) {
          items.push(item);
        }
      }
      if (!items.length) {
        return;
      }
      const current = items.indexOf(document.activeElement);
      let next = current + direction;
      if (current === -1) {
        next = direction > 0 ? 0 : items.length - 1;
      }
      else if (next < 0) {
        next = items.length - 1;
      }
      else if (next >= items.length) {
        next = 0;
      }
      items[next].focus();
    }
  }
};

var template$2 = "<div\n  class=\"solid-toasts\"\n  role=\"status\"\n  aria-live=\"polite\"\n  aria-atomic=\"true\"\n>\n  <aside\n    class=\"ds-toast solid-toast\"\n    data-simply-behavior=\"solidToast\"\n    hidden\n    data-simply-field=\"solidNotice.visibility\"\n    data-simply-transform=\"attributes\"\n    data-simply-attributes=\"hidden inert data-solid-closing data-solid-toast-closing\"\n  >\n    <div class=\"solid-toast-body\">\n      <p\n        class=\"solid-toast-title\"\n        data-simply-field=\"solidNotice.title\"\n        data-simply-transform=\"escape_html\"\n      ></p>\n      <p\n        class=\"swb-toast-text solid-toast-text\"\n        data-simply-field=\"solidNotice.text\"\n        data-simply-transform=\"escape_html\"\n      ></p>\n    </div>\n    <button\n      type=\"button\"\n      class=\"solid-button solid-toast-action\"\n      data-simply-command=\"solidToastAction\"\n      data-simply-field=\"solidNotice.action\"\n      data-simply-transform=\"attributes\"\n      data-simply-attributes=\"hidden\"\n      hidden\n    ><span\n        data-simply-field=\"solidNotice.actionLabel\"\n        data-simply-transform=\"escape_html\"\n      ></span></button>\n    <button\n      type=\"button\"\n      class=\"ds-button ds-button-naked swb-toast-dismiss solid-toast-dismiss\"\n      data-simply-command=\"solidDismissToast\"\n      aria-label=\"Dismiss notification\"\n    >\n      <svg class=\"ds-icon ds-icon-feather\" aria-hidden=\"true\">\n        <use href=\"../assets/feather-icons.svg#x\"></use>\n      </svg>\n    </button>\n    <progress\n      class=\"solid-progress-bar solid-toast-progress\"\n      hidden\n      data-simply-field=\"solidNotice.progressBar\"\n      data-simply-transform=\"attributes\"\n      data-simply-attributes=\"hidden value max\"\n    ></progress>\n    <div\n      class=\"solid-progress solid-toast-progress\"\n      aria-hidden=\"true\"\n      hidden\n      data-simply-field=\"solidNotice.progressDots\"\n      data-simply-transform=\"attributes\"\n      data-simply-attributes=\"hidden\"\n    >\n      <span class=\"solid-progress-dot\"></span>\n      <span class=\"solid-progress-dot\"></span>\n      <span class=\"solid-progress-dot\"></span>\n      <span class=\"solid-progress-dot\"></span>\n      <span class=\"solid-progress-dot\"></span>\n    </div>\n  </aside>\n</div>\n";

var styles$6 = "/* DS adapter: resolve host values at this component boundary. */\n@layer theme {\n  .solid-toast {\n    --swb-toast-space-small: var(--ds-space-d2);\n    --swb-toast-accent: var(--ds-primary);\n  }\n}\n\n@layer component {\n  .solid-toasts {\n    position: fixed;\n    inset: auto 1rem 1rem auto;\n    width: min(26rem, var(--solid-toast-available-width, calc(100vw - 2rem)));\n    z-index: 200;\n    pointer-events: none;\n  }\n  .solid-toast {\n    display: flex;\n    align-items: center;\n    gap: var(--swb-toast-space-small, 0.5rem);\n    float: none;\n    min-width: 0;\n    margin: 0;\n    padding: var(--swb-toast-space-small, 0.5rem);\n    border-inline-start: 4px solid var(--swb-toast-accent, Highlight);\n    pointer-events: auto;\n    opacity: 1;\n    transform: translateY(0);\n    transition:\n      opacity 300ms ease,\n      transform 300ms ease;\n  }\n  @starting-style {\n    .solid-toast {\n      opacity: 0;\n      transform: translateY(calc(100% + 1rem));\n    }\n  }\n  .solid-toast[data-solid-toast-closing] {\n    opacity: 0;\n    transform: translateY(calc(100% + 1rem));\n    pointer-events: none;\n  }\n  @media (prefers-reduced-motion: reduce) {\n    .solid-toast {\n      transition: none;\n    }\n  }\n  .solid-toast-body {\n    flex: 1;\n    min-width: 0;\n    overflow-wrap: anywhere;\n  }\n  .swb-toast-text {\n    margin: 0;\n  }\n  .solid-toast-title:empty {\n    display: none;\n  }\n  .solid-toast-action {\n    flex: none;\n  }\n  /* The button's own display would otherwise override [hidden]. */\n  .solid-toast-action[hidden] {\n    display: none;\n  }\n  .swb-toast-dismiss {\n    display: inline-flex;\n    align-items: center;\n    justify-content: center;\n    flex: none;\n    margin: 0;\n    min-width: 2.75rem;\n    min-height: 2.75rem;\n  }\n}\n\n@layer solid-design {\n  /* Allow a progress bar to span the bottom edge of a toast. */\n  .solid-toast {\n    flex-wrap: wrap;\n  }\n  .solid-toast-progress {\n    flex: 1 0 100%;\n    margin-block-start: 0.25rem;\n  }\n  .solid-toast-progress[hidden] {\n    display: none;\n  }\n  /* Inside a frame dialog, anchor toasts in the same top-right slot. */\n  .solid-frame-dialog .solid-toasts {\n    position: absolute;\n    inset: var(--solid-toast-top, 4rem) auto auto;\n    inset-inline-end: 1rem;\n    inline-size: min(24rem, calc(100% - 2rem));\n  }\n}\n";

const solidToast = {
  templates: { 'solid-toast': template$2 },
  styles: { 'solid-toast': styles$6 },
  behaviors: {
    solidToast(element) {
      this.runtime.solidToastElements ??= new Set();
      this.runtime.solidToastElements.add(element);
      this.runtime.solidToastElement = element;
      const rememberFocus = (event) => {
        if (!element.contains(event.relatedTarget)) {
          this.runtime.solidToastReturn = event.relatedTarget;
        }
      };
      element.addEventListener('focusin', rememberFocus);
      return () => {
        clearTimeout(this.runtime.solidToastTimer);
        element.removeEventListener('focusin', rememberFocus);
        this.runtime.solidToastElements?.delete(element);
        if (this.runtime.solidToastElement === element) {
          this.runtime.solidToastElement =
            [...(this.runtime.solidToastElements || [])].at(-1) ?? null;
        }
      };
    }
  },
  commands: {
    solidDismissToast() {
      this.actions.solidHideToast();
    },
    // Runs the notice's action, such as Undo, once.
    solidToastAction() {
      const run = this.runtime.solidToastAction;
      this.actions.solidHideToast();
      return run?.();
    }
  },
  actions: {
    // action: { label, run } adds a button to the notice, e.g. Undo.
    // progress: true (indeterminate dots) or { value, max } (determinate bar).
    solidNotify(
      text,
      { persistent = false, title = '', action = null, progress = null } = {}
    ) {
      // Keep a failure available while background work reports success.
      if (this.runtime.solidToastPersistent && !persistent && !progress && text) {
        return;
      }
      this.runtime.solidToastPersistent = persistent;
      this.runtime.solidToastProgress = Boolean(progress);
      clearTimeout(this.runtime.solidToastTimer);
      if (!text) {
        this.actions.solidHideToast();
        return;
      }
      const determinate = Boolean(
        progress && typeof progress === 'object' &&
        Number.isFinite(progress.max) && progress.max > 0
      );
      this.data.solidNotice.title = title;
      this.data.solidNotice.text = text;
      this.runtime.solidToastAction = action?.run ?? null;
      this.data.solidNotice.actionLabel = action?.label ?? '';
      this.data.solidNotice.action = { hidden: action ? null : '' };
      this.data.solidNotice.progressBar = determinate
        ? {
            hidden: null,
            value: String(Math.min(progress.value ?? 0, progress.max)),
            max: String(progress.max)
          }
        : { hidden: '', value: '0', max: '1' };
      this.data.solidNotice.progressDots = {
        hidden: progress && !determinate ? null : ''
      };
      this.data.solidNotice.visibility = {
        hidden: null,
        inert: null,
        'data-solid-closing': null,
        'data-solid-toast-closing': null
      };
      if (!persistent && !progress) {
        this.runtime.solidToastTimer = setTimeout(
          () => this.actions.solidExpireToast(),
          8000
        );
      }
    },
    // Hides a progress notice if no completion or error notice replaced it.
    solidClearProgress() {
      if (this.runtime.solidToastProgress) {
        this.actions.solidHideToast();
      }
    },
    solidExpireToast() {
      const elements = this.runtime.solidToastElements?.size
        ? [...this.runtime.solidToastElements]
        : this.runtime.solidToastElement
          ? [this.runtime.solidToastElement]
          : [];
      if (elements.some((element) => element.matches(':hover, :focus-within'))) {
        this.runtime.solidToastTimer = setTimeout(
          () => this.actions.solidExpireToast(),
          1000
        );
        return;
      }
      this.actions.solidHideToast();
    },
    solidHideToast() {
      this.runtime.solidToastPersistent = false;
      this.runtime.solidToastProgress = false;
      clearTimeout(this.runtime.solidToastTimer);
      const elements = this.runtime.solidToastElements?.size
        ? [...this.runtime.solidToastElements]
        : this.runtime.solidToastElement
          ? [this.runtime.solidToastElement]
          : [];
      for (const element of elements) {
        if (element.contains(document.activeElement)) {
          this.runtime.solidToastReturn?.focus({ preventScroll: true });
        }
      }
      const visible = elements.some((element) => !element.hidden);
      if (
        !visible ||
        window.matchMedia('(prefers-reduced-motion: reduce)').matches
      ) {
        this.actions.solidFinishToast();
        return;
      }
      this.data.solidNotice.visibility = {
        hidden: null,
        inert: '',
        'data-solid-closing': '',
        'data-solid-toast-closing': ''
      };
      this.runtime.solidToastTimer = setTimeout(
        () => this.actions.solidFinishToast(),
        300
      );
    },
    solidFinishToast() {
      this.data.solidNotice.visibility = {
        hidden: '',
        inert: null,
        'data-solid-closing': null,
        'data-solid-toast-closing': null
      };
      this.data.solidNotice.title = '';
      this.data.solidNotice.text = '';
      this.runtime.solidToastAction = null;
      this.data.solidNotice.actionLabel = '';
      this.data.solidNotice.action = { hidden: '' };
      this.data.solidNotice.progressBar = { hidden: '', value: '0', max: '1' };
      this.data.solidNotice.progressDots = { hidden: '' };
    }
  }
};

var styles$5 = "@layer theme {\n  .solid-toolbar,\n  .solid-tool {\n    --muze-toolbar-background: var(--solid-surface, var(--ds-color-background, Canvas));\n    --muze-toolbar-color: var(--solid-text, var(--ds-color, CanvasText));\n    --muze-toolbar-hover: color-mix(in srgb, currentColor 12%, transparent);\n    --muze-toolbar-selected: color-mix(in srgb, currentColor 22%, transparent);\n  }\n}\n@layer component {\n  .solid-toolbar {\n    display: flex;\n    align-items: center;\n    flex-wrap: wrap;\n    gap: 0.5rem;\n    padding: 0.25rem;\n    color: var(--muze-toolbar-color, CanvasText);\n    background: transparent;\n    max-inline-size: 100%;\n    box-sizing: border-box;\n  }\n  /* Structural controls, such as phone-only Back, retain display ownership. */\n  :where(.solid-tool) {\n    display: inline-flex;\n  }\n  .solid-tool {\n    align-items: center;\n    justify-content: center;\n    gap: 6px;\n    min-height: 44px;\n    min-width: 44px;\n    padding: 6px 10px;\n    border: 0;\n    border-radius: 0;\n    background: transparent;\n    color: inherit;\n    font: inherit;\n    font-size: 0.875rem;\n    white-space: nowrap;\n  }\n  .solid-tool:hover,\n  .solid-tool[aria-expanded='true'] {\n    background: var(--muze-toolbar-hover);\n  }\n  .solid-tool[aria-pressed='true'] {\n    background: var(--muze-toolbar-selected);\n  }\n  .solid-tool:focus-visible {\n    outline: 2px solid currentColor;\n    outline-offset: -3px;\n  }\n  .solid-tool:disabled {\n    opacity: 0.5;\n  }\n  .solid-tool-stacked {\n    flex-direction: column;\n    font-size: 0.75rem;\n    min-width: 50px;\n    min-height: 52px;\n    gap: 3px;\n  }\n  .solid-toolbar-floating {\n    position: fixed;\n    z-index: 5;\n    box-shadow: var(--solid-elevation, 0 3px 12px #0004);\n    inline-size: fit-content;\n    max-inline-size: 100%;\n    background: var(--muze-toolbar-background, Canvas);\n  }\n}\n\n@layer component {\n  .solid-toolbar-field {\n    display: flex;\n    align-items: center;\n    flex: 1 1 12rem;\n    gap: 8px;\n    min-inline-size: 0;\n    margin: 0;\n  }\n  .solid-toolbar-input {\n    flex: 1;\n    min-inline-size: 0;\n    inline-size: 100%;\n    min-block-size: 44px;\n    margin: 0;\n    box-sizing: border-box;\n  }\n  .solid-toolbar-group {\n    display: flex;\n    flex-wrap: wrap;\n    align-items: center;\n    gap: 2px;\n    margin: 0;\n  }\n}\n\n@layer component {\n  .solid-toolbar-title {\n    min-inline-size: 0;\n    overflow-wrap: anywhere;\n    font-size: var(--solid-title-size, 1.25rem);\n  }\n}\n";

const solidToolbar = {
  styles: { 'solid-toolbar': styles$5 },
  actions: {
    // Geometry only: the owning feature binds these attributes with SimplyFlow.
    // Stay within this document's visual viewport, including phone keyboards.
    solidToolbarPlacement(toolbar, anchor) {
      const viewport = window.visualViewport;
      const left = viewport?.offsetLeft || 0;
      const top = viewport?.offsetTop || 0;
      const width = viewport?.width || innerWidth;
      const height = viewport?.height || innerHeight;
      const size = toolbar.getBoundingClientRect();
      const x = Math.max(
        left + 8,
        Math.min(anchor.left, left + width - size.width - 8)
      );
      const below = anchor.bottom + 8;
      const y = Math.max(
        top + 8,
        Math.min(
          below + size.height <= top + height - 8
            ? below
            : anchor.top - size.height - 8,
          top + height - size.height - 8
        )
      );
      return 'left:' + x + 'px;top:' + y + 'px;';
    }
  }
};

var styles$4 = "/* Muze Workbench theme for the-ds. Opt in with .solid-theme.\n * Load after the-ds. No renderer, font download, or JavaScript dependency.\n * Atomic composition: controls -> fields/actions -> toolbars/dialogs.\n */\n@layer reset, setup, theme, base, component, page, utility;\n\n@layer theme {\n  /* THE DS ADAPTER. Keep all --ds-* references in this section.\n   * Reapply .solid-theme at an independently themed boundary to resolve aliases\n   * against that boundary's host tokens. Override on the same element.\n   */\n  .solid-theme {\n    --solid-font: var(--ds-font-body, Arial, Helvetica, sans-serif);\n    --solid-space: var(--ds-space, 1.6rem);\n    --solid-shadow: var(--ds-shadow-medium, 0 4px 18px #20304233);\n    --solid-popup-glow: var(--ds-glow-medium, 0 0 18px #d7e7ff45);\n    --solid-glow: var(--ds-glow-small, 0 0 14px #d7e7ff38);\n    --solid-surface: light-dark(#ffffff, #22272d);\n    --solid-chrome: light-dark(#f1f4f6, #2d343c);\n    --solid-text: light-dark(#222b35, #eef1f5);\n    --solid-muted: light-dark(#576472, #b5bfca);\n    --solid-marker: var(--ds-grey-70, #707c84);\n    --solid-marker-active: var(--ds-primary, #225d96);\n    --solid-border: light-dark(#83909b, #778593);\n    --solid-divider: light-dark(#d2d9df, #4a535d);\n    --solid-close-surface: light-dark(#e2e8ed, #3a444f);\n    --solid-accent: light-dark(#225d96, #9ccaff);\n    --solid-on-accent: light-dark(#ffffff, #142435);\n    --solid-selected: light-dark(#dfebf6, #384d63);\n    --solid-error: light-dark(#ac2929, #ffaaaa);\n    --solid-focus: var(--solid-accent);\n    --solid-radius: 0;\n    --solid-target: 2.75rem;\n    --solid-title-size: 1.25rem;\n    --solid-main-height: var(--solid-target);\n    --solid-gap: calc(var(--solid-space) * 0.75);\n    --solid-inset: var(--solid-space);\n    --solid-chevron-inset: 0.75rem;\n    --solid-elevation: var(--solid-shadow);\n    --solid-popup-elevation: var(--solid-shadow);\n    color-scheme: light;\n  }\n  @media (prefers-color-scheme: dark) {\n    .solid-theme {\n      color-scheme: dark;\n      --solid-elevation: var(--solid-glow);\n      --solid-popup-elevation: var(--solid-popup-glow);\n    }\n  }\n  .ds-lightmode .solid-theme {\n    color-scheme: light;\n    --solid-elevation: var(--solid-shadow);\n    --solid-popup-elevation: var(--solid-shadow);\n  }\n  .ds-darkmode .solid-theme {\n    color-scheme: dark;\n    --solid-elevation: var(--solid-glow);\n    --solid-popup-elevation: var(--solid-popup-glow);\n  }\n}\n\n@layer base {\n  .solid-theme {\n    font-family: var(--solid-font);\n    font-size: 1rem;\n    font-weight: 400;\n    line-height: 1.45;\n    color: var(--solid-text);\n    background: var(--solid-surface);\n  }\n}\n\n@layer component {\n  /* Atoms. Component layer also wins over the-ds element form defaults. */\n  .solid-button {\n    box-sizing: border-box;\n    display: inline-flex;\n    align-items: center;\n    justify-content: center;\n    gap: 0.5rem;\n    min-block-size: var(--solid-target);\n    min-inline-size: var(--solid-target);\n    padding: 0.5rem 1rem;\n    margin: 0;\n    border: 1px solid transparent;\n    border-radius: var(--solid-radius);\n    background: var(--solid-chrome);\n    color: var(--solid-text);\n    font: inherit;\n    font-size: 0.875rem;\n    font-weight: 500;\n    line-height: 1.4;\n    text-transform: none;\n    text-decoration: none;\n    cursor: pointer;\n  }\n  .solid-button-primary {\n    background: var(--solid-accent);\n    color: var(--solid-on-accent);\n  }\n  .solid-button-quiet {\n    background: transparent;\n  }\n  .solid-button:hover {\n    filter: brightness(0.96);\n  }\n  .solid-button[aria-pressed='true'],\n  .solid-button[aria-expanded='true'] {\n    background: var(--solid-selected);\n    color: var(--solid-text);\n  }\n  .solid-button:disabled {\n    opacity: 0.6;\n    cursor: default;\n    filter: none;\n  }\n  .solid-icon {\n    display: block;\n    inline-size: 1.125rem;\n    block-size: 1.125rem;\n    flex: none;\n    fill: none;\n    stroke: currentColor;\n    stroke-width: 1.8;\n  }\n  .solid-label {\n    display: block;\n    margin: 0;\n    font-size: 0.875rem;\n    font-weight: 500;\n  }\n  .solid-hint,\n  .solid-error,\n  .solid-status {\n    margin: 0;\n    font-size: 0.8125rem;\n    line-height: 1.45;\n    color: var(--solid-muted);\n  }\n  .solid-error {\n    color: var(--solid-error);\n  }\n  .solid-control {\n    box-sizing: border-box;\n    display: block;\n    inline-size: 100%;\n    min-inline-size: 0;\n    min-block-size: var(--solid-target);\n    block-size: auto;\n    padding: 0.5625rem 0.6875rem;\n    margin: 0;\n    border: 1px solid var(--solid-border);\n    border-radius: var(--solid-radius);\n    outline: none;\n    background: var(--solid-surface);\n    color: var(--solid-text);\n    font: inherit;\n    font-size: 1rem;\n    line-height: 1.45;\n  }\n  .solid-control::placeholder {\n    color: var(--solid-muted);\n    opacity: 1;\n  }\n  .solid-control[readonly] {\n    background: var(--solid-chrome);\n  }\n  .solid-control:disabled {\n    opacity: 0.65;\n    cursor: default;\n  }\n  .solid-control[aria-invalid='true'] {\n    border-color: var(--solid-error);\n    box-shadow: inset 0 0 0 1px var(--solid-error);\n  }\n  .solid-textarea {\n    min-block-size: 6rem;\n    resize: vertical;\n  }\n  .solid-select {\n    appearance: none;\n    padding-inline-end: calc(var(--solid-chevron-inset) + 1.75rem);\n    background-image: none;\n  }\n  .solid-select-wrap {\n    display: block;\n    position: relative;\n    min-inline-size: 0;\n  }\n  .solid-chevron {\n    position: absolute;\n    inset-inline-end: var(--solid-chevron-inset);\n    inset-block-start: 50%;\n    transform: translateY(-50%) rotate(45deg);\n    inline-size: 0.4375rem;\n    block-size: 0.4375rem;\n    border-inline-end: 1.5px solid currentColor;\n    border-block-end: 1.5px solid currentColor;\n    color: var(--solid-muted);\n    pointer-events: none;\n  }\n  .solid-menu-button {\n    padding-inline-end: var(--solid-chevron-inset);\n    gap: 0.75rem;\n  }\n  .solid-menu-chevron {\n    display: block;\n    inline-size: 0.4375rem;\n    block-size: 0.4375rem;\n    border-inline-end: 1.5px solid currentColor;\n    border-block-end: 1.5px solid currentColor;\n    transform: translateY(-2px) rotate(45deg);\n    flex: none;\n    margin-inline-end: 2px;\n  }\n  .solid-control:focus-visible,\n  .solid-control:focus,\n  .solid-button:focus-visible,\n  .solid-choice-input:focus-visible,\n  .solid-close:focus-visible {\n    outline: 2px solid var(--solid-focus);\n    outline-offset: 2px;\n  }\n\n  /* Molecules: fields, option groups, actions. */\n  .solid-field {\n    display: grid;\n    gap: 0.375rem;\n    min-inline-size: 0;\n    margin: 0;\n  }\n  .solid-fields {\n    display: grid;\n    gap: var(--solid-gap);\n    min-inline-size: 0;\n  }\n  .solid-field-row {\n    display: grid;\n    grid-template-columns: repeat(auto-fit, minmax(min(100%, 12rem), 1fr));\n    gap: var(--solid-gap);\n  }\n  .solid-choices {\n    min-inline-size: 0;\n    border: 0;\n    padding: 0;\n    margin: 0;\n  }\n  .solid-legend {\n    padding: 0;\n    margin-block-end: 0.375rem;\n    font-size: 0.875rem;\n    font-weight: 500;\n  }\n  .solid-choice {\n    display: flex;\n    align-items: center;\n    gap: 0.625rem;\n    min-block-size: var(--solid-target);\n    margin: 0;\n    font-size: 0.875rem;\n  }\n  .solid-choice-input {\n    flex: none;\n    inline-size: 1.125rem;\n    block-size: 1.125rem;\n    margin: 0;\n    accent-color: var(--solid-accent);\n  }\n  .solid-actions {\n    display: flex;\n    flex-wrap: wrap;\n    align-items: center;\n    justify-content: flex-end;\n    gap: 0.5rem;\n    margin: 0;\n  }\n\n  /* Organisms: main bar, contextual toolbar, dialog and dockable panel. */\n  .solid-mainbar {\n    display: flex;\n    align-items: stretch;\n    gap: 0.25rem;\n    block-size: var(--solid-main-height);\n    min-inline-size: 0;\n    padding: 0;\n    background: transparent;\n    color: var(--solid-text);\n    border: 0;\n  }\n  .solid-main-name {\n    flex: 1;\n    min-inline-size: 0;\n    align-self: center;\n    overflow: hidden;\n    text-overflow: ellipsis;\n    white-space: nowrap;\n    margin: 0;\n    padding-inline: 0.75rem;\n    font-size: 0.875rem;\n  }\n  .solid-main-status {\n    align-self: center;\n    font-size: 0.75rem;\n    color: var(--solid-muted);\n    white-space: nowrap;\n  }\n  .solid-main-button {\n    flex: none;\n    block-size: var(--solid-main-height);\n    min-block-size: 0;\n    padding-block: 0;\n    white-space: nowrap;\n  }\n  .solid-main-button:focus-visible {\n    outline-offset: -3px;\n  }\n  .solid-panel,\n  .solid-form-dialog {\n    box-sizing: border-box;\n    padding: 0;\n    border: 1px solid var(--solid-divider);\n    border-radius: var(--solid-radius);\n    background: var(--solid-chrome);\n    color: var(--solid-text);\n    font: inherit;\n    min-inline-size: 0;\n  }\n  .solid-panel {\n    container-type: inline-size;\n  }\n  .solid-panel-floating {\n    margin: 1rem;\n    border: 0;\n    box-shadow: var(--solid-elevation);\n  }\n  .solid-panel-docked {\n    margin: 0;\n    border-inline: 0;\n    border-block-end: 0;\n    box-shadow: none;\n  }\n  .solid-panel-header {\n    display: flex;\n    align-items: stretch;\n    gap: 0.5rem;\n    min-block-size: 3.625rem;\n    padding-inline-start: var(--solid-inset);\n    background: var(--solid-surface);\n    border-block-end: 1px solid var(--solid-divider);\n  }\n  .solid-panel-title {\n    align-self: center;\n    flex: 1;\n    min-inline-size: 0;\n    overflow-wrap: anywhere;\n    margin: 0;\n    padding-block: 0.75rem;\n    font: inherit;\n    font-size: 1.125rem;\n    font-weight: 500;\n  }\n  .solid-panel-action {\n    align-self: center;\n  }\n  .solid-panel-content {\n    display: grid;\n    gap: var(--solid-gap);\n    min-inline-size: 0;\n    padding: var(--solid-inset);\n  }\n  .solid-panel-footer {\n    padding: calc(var(--solid-inset) * 0.5)\n      var(--solid-inset);\n    border-block-start: 1px solid var(--solid-divider);\n    background: var(--solid-surface);\n  }\n  .solid-close {\n    position: relative;\n    isolation: isolate;\n    display: grid;\n    place-items: center;\n    align-self: stretch;\n    flex: none;\n    min-inline-size: 3.375rem;\n    min-block-size: var(--solid-target);\n    margin: 0;\n    padding: 0.5rem 0.5625rem 0.5rem 1.25rem;\n    border: 0;\n    border-radius: 0;\n    background: transparent;\n    color: var(--solid-text);\n    font: inherit;\n    cursor: pointer;\n  }\n  /* Clip the decorative background, not the button or its focus indicator. */\n  .solid-close::before {\n    content: '';\n    position: absolute;\n    inset: 0;\n    z-index: -1;\n    background: var(--solid-close-surface);\n    clip-path: polygon(0 0, 15px 100%, 100% 100%, 100% 0);\n  }\n  .solid-close:dir(rtl)::before {\n    clip-path: polygon(0 0, 0 100%, calc(100% - 15px) 100%, 100% 0);\n  }\n  .solid-close:focus-visible {\n    outline-offset: -3px;\n  }\n  .solid-form-dialog {\n    inline-size: min(34rem, calc(100% - 2rem));\n    max-inline-size: calc(100% - 2rem);\n    max-block-size: calc(100dvh - 2rem);\n    margin: auto;\n    overflow: auto;\n    box-shadow: var(--solid-elevation);\n  }\n  .solid-form-dialog:not([open]) {\n    display: none;\n  }\n  .solid-form-dialog[open] {\n    display: block;\n  }\n  .solid-form-dialog::backdrop {\n    background: #0007;\n  }\n  @media (max-width: 480px) {\n    .solid-form-dialog {\n      inline-size: calc(100% - 1rem);\n      max-inline-size: calc(100% - 1rem);\n      max-block-size: calc(100dvh - 1rem);\n    }\n  }\n  @media (forced-colors: active) {\n    .solid-select {\n      appearance: auto;\n      padding-inline-end: 0.6875rem;\n    }\n    .solid-chevron {\n      display: none;\n    }\n    .solid-button,\n    .solid-close,\n    .solid-toolbar-floating,\n    .solid-panel-floating {\n      border: 1px solid ButtonText;\n    }\n    .solid-close::before {\n      background: ButtonFace;\n    }\n    .solid-button[aria-pressed='true'],\n    .solid-button[aria-expanded='true'] {\n      border-block-end: 3px solid Highlight;\n    }\n  }\n}\n\n@layer utility {\n  .solid-sr-only {\n    position: absolute;\n    inline-size: 1px;\n    block-size: 1px;\n    padding: 0;\n    margin: -1px;\n    overflow: hidden;\n    clip-path: inset(50%);\n    white-space: nowrap;\n  }\n  /* Native visibility must win over grid/flex component display rules. */\n  :where(.solid-theme) [hidden] {\n    display: none !important;\n  }\n}\n\n@layer component {\n  .solid-label:has(> .solid-choice-input) {\n    display: flex;\n    align-items: center;\n    gap: 0.625rem;\n    min-block-size: var(--solid-target);\n  }\n}\n\n@layer component {\n  /* Existing apps use wrapping labels as their field container. Give that\n     composition the study's label/control gap and space between fields. */\n  .solid-label:has(\n    > .solid-control,\n    > .solid-select-wrap\n  ) {\n    display: grid;\n    gap: 0.375rem;\n    margin-block: 0.75rem;\n    min-inline-size: 0;\n  }\n}\n\n@layer component {\n  .solid-marker-button,\n  .solid-marker-button:hover,\n  .solid-marker-button:focus {\n    isolation: isolate;\n    background: transparent;\n    color: white;\n    box-shadow: none;\n  }\n  .solid-marker-button::before {\n    content: '';\n    position: absolute;\n    inset: 0;\n    z-index: -1;\n    background: var(--solid-marker, GrayText);\n    clip-path: polygon(0 0, 17px 100%, 100% 100%, 100% 0);\n  }\n  .solid-marker-button:hover::before,\n  .solid-marker-button:focus-visible::before {\n    background: var(--solid-marker-active, Highlight);\n  }\n  .solid-marker-button:focus-visible {\n    outline: 2px solid var(--solid-text, CanvasText);\n    outline-offset: -3px;\n  }\n}\n\n@layer component {\n  .solid-insert-before {\n    position: relative;\n  }\n  .solid-insert-inside {\n    --solid-insert-offset: 4px;\n  }\n  .solid-insert-before::before {\n    content: '';\n    position: absolute;\n    inset-inline-start: var(--solid-insert-offset, -8px);\n    inset-block-start: 0;\n    block-size: var(--solid-insert-height, 4rem);\n    inline-size: 4px;\n    background: var(--solid-accent, Highlight);\n    box-shadow: 0 0 0 1px var(--solid-surface, Canvas);\n    pointer-events: none;\n  }\n}\n\n@layer utility {\n  .solid-label-one-line {\n    display: block;\n    white-space: nowrap;\n    overflow: hidden;\n    text-overflow: ellipsis;\n  }\n  .solid-label-two-lines {\n    display: -webkit-box;\n    -webkit-box-orient: vertical;\n    -webkit-line-clamp: 2;\n    overflow: hidden;\n    text-overflow: ellipsis;\n  }\n}\n";

var menu = "@layer page {\n  /* Surface for both anchored and app-positioned popovers. */\n  .solid-popup {\n    border: 0;\n    box-shadow: var(--solid-popup-elevation);\n  }\n}\n\n@layer component {\n  .solid-popup-scope {\n    anchor-scope: var(--solid-popup-anchor, --solid-popup);\n  }\n  .solid-popup-trigger {\n    anchor-name: var(--solid-popup-anchor, --solid-popup);\n  }\n  .solid-popup-scope > .solid-popup-anchored {\n    position-anchor: var(--solid-popup-anchor, --solid-popup);\n  }\n  .solid-popup-anchored {\n    position: fixed;\n    position-anchor: auto;\n    position-area: block-end span-inline-end;\n    position-try-fallbacks:\n      flip-inline,\n      flip-block,\n      flip-inline flip-block,\n      block-end,\n      block-start;\n    justify-self: start;\n    inset: 0;\n    margin: auto;\n    padding: 12px;\n    box-sizing: border-box;\n    width: min(24rem, calc(100vw - 16px));\n    max-block-size: calc(100dvh - 16px);\n    overflow: auto;\n    background: var(--solid-surface, Canvas);\n    color: var(--solid-text, CanvasText);\n  }\n}\n\n@supports (position-area: block-end) {\n  @layer component {\n    .solid-popup-anchored {\n      inset: auto;\n      margin: var(--solid-popup-gap, 4px);\n    }\n  }\n}\n";

const solidTheme = {
  styles: {
    'solid-theme': styles$4,
    'solid-anchored-menu': menu
  }
};

const suiteAppearance = {
  components: { solidTheme },
  styles: { 'swb-foundation': styles$b }
};

var componentSources0$1 = { "suiteAppearance": { url: new URL('../authoring/suite-appearance-suiteAppearance.entries-wxTJGIdk.js', import.meta.url).href } };

function hasLiteralMetadata(value) {
  return Boolean(
    value?.language ||
    (value?.type && value.type !== 'http://www.w3.org/2001/XMLSchema#string')
  );
}

// OLDM interns nodes within a graph. Follow references from its named roots
// so a private contact edit cannot change another record using the same node.
function requireSingleReference(subject, predicate, target) {
  const expectedProperty = subject.graph.propertyName(predicate);
  const pending = [...subject.graph.data];
  const seen = new Set();
  while (pending.length) {
    const node = pending.pop();
    if (seen.has(node)) {
      continue;
    }
    seen.add(node);
    for (const [property, entry] of Object.entries(node)) {
      const values = Array.isArray(entry) ? entry : [entry];
      for (const value of values) {
        if (value === target &&
            (node !== subject || property !== expectedProperty)) {
          throw new Error(
            'solid-profile: This value is shared. Edit it in its source.'
          );
        }
        if (value instanceof oldm.BlankNode || Array.isArray(value)) {
          pending.push(value);
        }
      }
    }
  }
}

const v$2 = prefixes.vcard;
const rdfType = 'http://www.w3.org/1999/02/22-rdf-syntax-ns#type';
const nameFields = [
  { name: 'givenName', label: 'Given name', predicates: [v$2 + 'given-name'] },
  { name: 'familyName', label: 'Family name', predicates: [v$2 + 'family-name'] }
];
function nameSubject(subject) {
  return many(valueAt(subject, v$2 + 'hasName'))[0] || subject;
}
function prepareNameEdits(subject, edits, previous) {
  const changes = nameFields.filter(
    (field) =>
      edits[field.name] !== undefined &&
      edits[field.name] !== previous[field.name]
  );
  if (!changes.length) {
    return () => {};
  }
  const names = many(valueAt(subject, v$2 + 'hasName'));
  const distinct = distinctNames(names, subject.graph);
  // Editors show the other saved names (otherSavedNames) beside the fields,
  // so an edit may replace them, unless they hold details it cannot show.
  if (
    distinct.length > 1 &&
    !distinct.every((name) => isPlainName(name, subject.graph))
  ) {
    throw new Error(
      'solid-profile: This person has more than one name saved, with ' +
        'details People cannot edit, so the name was not changed. ' +
        'Change the full name instead.'
    );
  }
  const replaceOthers = names.length > 1;
  let target = names[0] || subject;
  const create =
    !names.length &&
    !nameFields.some((field) => valueAt(subject, field.predicates[0]));
  if (target !== subject) {
    requireSingleReference(subject, v$2 + 'hasName', target);
  }
  const prepared = changes.map((field) => {
    const predicate = field.predicates[0];
    if (
      many(valueAt(target, predicate)).some(
        (value) =>
          hasLiteralMetadata(value) ||
          value instanceof oldm$1.NamedNode ||
          value instanceof oldm$1.BlankNode
      )
    ) {
      throw new Error(
        'solid-profile: This name has structured or multilingual values.'
      );
    }
    return {
      predicate,
      values: edits[field.name]
        .split('\n')
        .map((value) => value.trim())
        .filter(Boolean)
        .map((value) => oldm$1.literal(value))
    };
  });
  return () => {
    if (create) {
      target = subject.graph.addBlankNode(crypto.randomUUID());
      subject.graph.set(subject, v$2 + 'hasName', target);
    }
    else if (replaceOthers) {
      subject.graph.set(subject, v$2 + 'hasName', target);
    }
    for (const { predicate, values } of prepared) {
      if (values.length) {
        subject.graph.set(target, predicate, values);
      }
      else {
        subject.graph.delete(target, predicate);
      }
    }
  };
}

// The given and family names saved besides the one the editor shows, such as
// a second name left by an earlier device sync. Each is one line of text.
function otherSavedNames(subject) {
  const names = many(valueAt(subject, v$2 + 'hasName'));
  const [shown, ...others] = distinctNames(names, subject.graph);
  // Only values that differ from the name the editor shows.
  const values = (predicate) => {
    const current = new Set(many(valueAt(shown, predicate)).map(String));
    return [
      ...new Set(
        others.flatMap((name) => many(valueAt(name, predicate)).map(String))
      )
    ].filter((value) => !current.has(value));
  };
  return {
    givenName: values(v$2 + 'given-name').join('\n'),
    familyName: values(v$2 + 'family-name').join('\n')
  };
}

// A name the editor can replace without losing anything: only a given name,
// a family name and the vcard:Name type, as plain text.
const plainNameTerms = [rdfType, v$2 + 'given-name', v$2 + 'family-name'];
function isPlainName(name, graph) {
  if (!(name instanceof oldm$1.BlankNode)) {
    return false;
  }
  return Object.entries(name).every(([property, value]) => {
    const iri = property === 'a' ? rdfType : graph.fullURI(property);
    if (!plainNameTerms.includes(iri)) {
      return false;
    }
    return many(value).every((item) =>
      iri === rdfType
        ? (item?.id ?? String(item)) === v$2 + 'Name'
        : !(item instanceof oldm$1.BlankNode) &&
          !(item instanceof oldm$1.NamedNode) &&
          !hasLiteralMetadata(item)
    );
  });
}

// Earlier device syncs could repeat the same structured name. Identical copies
// state one fact, so they count as one name. Names that differ, or that hold
// nested structure, stay distinct.
function distinctNames(names, graph) {
  const byContent = new Map();
  for (const name of names) {
    const key = nameContentKey(name, graph);
    if (!key || !byContent.has(key)) {
      byContent.set(key ?? name, name);
    }
  }
  return [...byContent.values()];
}

function nameContentKey(name, graph) {
  if (!(name instanceof oldm$1.BlankNode)) {
    return null;
  }
  const entries = [];
  for (const [property, value] of Object.entries(name)) {
    const items = many(value);
    if (items.some((item) => item instanceof oldm$1.BlankNode)) {
      return null;
    }
    const terms = items
      .map((item) =>
        JSON.stringify([
          item?.id ?? String(item),
          item?.type || '',
          item?.language || ''
        ])
      )
      .sort();
    entries.push([graph.fullURI(property), terms]);
  }
  entries.sort(([left], [right]) => left.localeCompare(right));
  return JSON.stringify(entries);
}

const addressFields = {
  street: 'street-address',
  city: 'locality',
  region: 'region',
  postalCode: 'postal-code',
  country: 'country-name'
};
const v$1 = prefixes.vcard;

function addressRow(node) {
  const row = {};
  for (const [key, predicate] of Object.entries(addressFields)) {
    row[key] = many(valueAt(node, v$1 + predicate))
      .map(idOf)
      .join('\n');
  }
  // Blank-node labels can change on a Turtle round trip. Match the original
  // address values, and refuse an ambiguous change if two addresses match.
  row.key =
    node.id ||
    'address:' + Object.values(row).map(encodeURIComponent).join('|');
  row.label =
    [row.street, row.city, row.region, row.postalCode, row.country]
      .filter(Boolean)
      .join(', ') ||
    node.id ||
    'Postal address';
  return row;
}
function readAddresses(subject) {
  return many(valueAt(subject, v$1 + 'hasAddress')).map(addressRow);
}

function prepareAddresses(subject, rows) {
  const originals = many(valueAt(subject, v$1 + 'hasAddress'));
  if (
    new Set(originals.map((node) => addressRow(node).key)).size !==
    originals.length
  ) {
    throw new Error(
      'solid-profile: Two addresses share the same details. Review them in the source editor.'
    );
  }
  const changes = [];
  const used = new Set();
  for (const row of rows) {
    const matches = originals.filter(
      (node) => addressRow(node).key === row.key && !used.has(node)
    );
    const node = matches[0];
    if (!node && !row.key.startsWith('new:')) {
      throw new Error('solid-profile: Reopen this address before editing.');
    }
    const changed = Object.entries(addressFields).filter(
      ([key]) => row[key] !== (node ? addressRow(node)[key] : '')
    );
    if (node && changed.length) {
      requireSingleReference(subject, v$1 + 'hasAddress', node);
      if (matches.length !== 1 ||
          (node.id && Object.keys(node).every((key) => key === 'id'))) {
        throw new Error(
          'solid-profile: Cannot safely identify this address to edit.'
        );
      }
      for (const [, predicate] of changed) {
        const values = many(valueAt(node, v$1 + predicate));
        if (
          values.length > 1 ||
          values.some(
            (value) =>
              value instanceof oldm.BlankNode ||
              hasLiteralMetadata(value)
          )
        ) {
          throw new Error(
            'solid-profile: This address has a structured or multilingual value.'
          );
        }
      }
    }
    if (node) {
      used.add(node);
    }
    if (node || changed.length) {
      changes.push({ row, node, changed });
    }
  }
  for (const node of originals.filter((node) => !used.has(node) && !node.id)) {
    const allowed = new Set([
      'a',
      ...Object.values(addressFields).map((part) =>
        subject.graph.propertyName(v$1 + part)
      )
    ]);
    if (Object.keys(node).some((key) => !allowed.has(key))) {
      throw new Error(
        'solid-profile: This address has additional RDF. Remove it in its source editor.'
      );
    }
  }
  return () => {
    const nodes = [];
    for (const { row, node, changed } of changes) {
      const address = node || subject.graph.addBlankNode(crypto.randomUUID());
      if (!node) {
        subject.graph.set(address, 'a', v$1 + 'Address');
      }
      for (const [key, predicate] of changed) {
        if (row[key].trim()) {
          subject.graph.set(
            address,
            v$1 + predicate,
            oldm.literal(row[key].trim())
          );
        }
        else {
          subject.graph.delete(address, v$1 + predicate);
        }
      }
      nodes.push(address);
    }
    if (nodes.length) {
      subject.graph.set(subject, v$1 + 'hasAddress', nodes);
    }
    else {
      subject.graph.delete(subject, v$1 + 'hasAddress');
    }
  };
}

const v = prefixes.vcard,
  f = prefixes.foaf,
  s = prefixes.schema;
const fields = [
  ...nameFields,
  {
    name: 'name',
    label: 'Name',
    predicates: [v + 'fn', f + 'name', s + 'name', 'http://schema.org/name']
  },
  {
    name: 'email',
    label: 'Email addresses',
    predicates: [v + 'hasEmail', f + 'mbox', s + 'email'],
    scheme: 'mailto:'
  },
  {
    name: 'phone',
    label: 'Phone numbers',
    predicates: [v + 'hasTelephone', s + 'telephone'],
    scheme: 'tel:'
  },
  {
    name: 'website',
    label: 'Websites',
    predicates: [v + 'url', f + 'homepage', s + 'url'],
    scheme: 'http'
  },
  {
    name: 'webId',
    label: 'WebID / public profile URL',
    predicates: [s + 'sameAs'],
    scheme: 'http'
  },
  {
    name: 'nickname',
    label: 'Nickname',
    predicates: [v + 'nickname', f + 'nick']
  },
  { name: 'birthday', label: 'Birthday', predicates: [v + 'bday'] },
  {
    name: 'subjectPronoun',
    label: 'Subject pronoun',
    predicates: ['http://www.w3.org/ns/solid/terms#preferredSubjectPronoun']
  },
  {
    name: 'objectPronoun',
    label: 'Object pronoun',
    predicates: ['http://www.w3.org/ns/solid/terms#preferredObjectPronoun']
  },
  {
    name: 'backgroundColor',
    label: 'Profile background color',
    predicates: ['http://www.w3.org/ns/solid/terms#profileBackgroundColor']
  },
  {
    name: 'highlightColor',
    label: 'Profile highlight color',
    predicates: ['http://www.w3.org/ns/solid/terms#profileHighlightColor']
  },
  {
    name: 'relativePronoun',
    label: 'Relative pronoun',
    predicates: ['http://www.w3.org/ns/solid/terms#preferredRelativePronoun']
  },
  {
    name: 'organization',
    label: 'Organization',
    predicates: [v + 'organization-name']
  },
  { name: 'role', label: 'Role', predicates: [v + 'role'] },
  {
    name: 'photos',
    label: 'Photo URLs',
    scheme: 'http',
    predicates: [v + 'hasPhoto', f + 'img', f + 'depiction']
  },
  {
    name: 'publicContacts',
    label: 'Public contacts',
    scheme: 'http',
    predicates: [f + 'knows']
  },
  { name: 'notes', label: 'Notes', predicates: [v + 'note', s + 'description'] }
];
// vCard allows one structured name (RFC 6350 section 6.2.2, cardinality *1).
// Declaring it scalar lets a device sync keep the newest name structure
// instead of adding the older copy beside it.
const scalarPredicates = [
  ...fields.flatMap((field) => field.predicates),
  v + 'hasName'
];
function present(subject, field) {
  return (
    field.predicates.find(
      (predicate) => valueAt(subject, predicate) !== undefined
    ) || field.predicates[0]
  );
}
function structured(value, field) {
  return (
    (value instanceof oldm.BlankNode && !(value instanceof oldm.NamedNode)) ||
    valueAt(value, v + 'value') !== undefined ||
    valueAt(value, v + 'hasValue') !== undefined ||
    (value instanceof oldm.NamedNode &&
      field?.scheme &&
      field.scheme !== 'http' &&
      !value.id.toLowerCase().startsWith(field.scheme))
  );
}
function text(value, field, visited = new Set()) {
  if (visited.has(value)) {
    return '';
  }
  const nested = valueAt(value, v + 'value') ?? valueAt(value, v + 'hasValue');
  if (nested !== undefined) {
    const path = new Set(visited).add(value);
    return jaqt
      .from(many(nested))
      .select((item) => text(item, field, path))
      .where(Boolean)
      .toArray()
      .join('\n');
  }
  // An unresolved contact node is not an email address or telephone number.
  // It stays in the authoritative graph and cannot be flattened by editing.
  if (structured(value, field)) {
    return '';
  }
  const result = idOf(value);
  return field?.scheme &&
    field.scheme !== 'http' &&
    result.toLowerCase().startsWith(field.scheme)
    ? result.slice(field.scheme.length)
    : result;
}
function readProfile(subject, definitions = fields) {
  const profile = Object.fromEntries(
    jaqt
      .from(definitions)
      .select((field) => [
        field.name,
        jaqt
          .from(
            many(
              valueAt(
                ['givenName', 'familyName'].includes(field.name)
                  ? nameSubject(subject)
                  : subject,
                present(subject, field)
              )
            )
          )
          .where((value) => field.name !== 'website' || !isWebIdEntry(value))
          .select((value) => text(value, field))
          .where(Boolean)
          .toArray()
          .join('\n')
      ])
      .toArray()
  );
  profile.webId = contactWebIds(subject).join('\n');
  return profile;
}

function isWebIdEntry(value) {
  return many(value?.a)
    .map(idOf)
    .includes(v + 'WebID');
}

// A contact card, a homepage and a person's WebID can have different IRIs.
function contactWebIds(subject) {
  const identities = new Set();
  const values = many(valueAt(subject, s + 'sameAs'))
    .filter((value) => value instanceof oldm.NamedNode)
    .map(idOf);
  for (const entry of many(valueAt(subject, v + 'url'))) {
    if (isWebIdEntry(entry)) {
      // SolidOS also writes a URL string into this typed value node.
      values.push(...many(valueAt(entry, v + 'value')).map(idOf));
    }
  }
  for (const value of values) {
    const url = URL.parse(value);
    if (
      url &&
      ['https:', 'http:'].includes(url.protocol) &&
      !url.username &&
      !url.password
    ) {
      identities.add(value);
    }
  }
  return [...identities];
}
function profileLabel(subject) {
  return readProfile(subject).name || subject?.id || 'Unnamed person';
}
function contactListLabel(node) {
  const formatted = readProfile(node).name;
  if (formatted) {
    return formatted;
  }
  const name = many(valueAt(node, v + 'hasName'))[0] || node;
  const surname = idOf(many(valueAt(name, v + 'family-name'))[0]);
  const given = idOf(many(valueAt(name, v + 'given-name'))[0]);
  return [surname, given].filter(Boolean).join(', ') || profileLabel(node);
}
function familyNameSortHead(familyName) {
  const trimmed = String(familyName || '').trim();
  if (!trimmed) {
    return '';
  }
  const upper = /\p{Lu}/u.exec(trimmed);
  if (upper && upper.index > 0) {
    const head = trimmed.slice(upper.index);
    const prefix = trimmed.slice(0, upper.index).trim();
    return prefix ? head + ', ' + prefix : head;
  }
  return trimmed;
}
function contactSortKey(node) {
  const formatted = readProfile(node).name;
  if (formatted) {
    return formatted;
  }
  const name = many(valueAt(node, v + 'hasName'))[0] || node;
  const surname = idOf(many(valueAt(name, v + 'family-name'))[0]);
  const given = idOf(many(valueAt(name, v + 'given-name'))[0]);
  if (surname) {
    return [familyNameSortHead(surname), given].filter(Boolean).join(', ');
  }
  return given || profileLabel(node);
}
// Preserve the type and identity of a SolidOS contact point. Match unchanged
// values first so removing one line never transfers its type to another.
function prepareContactPoints(subject, field, current, lines) {
  const kept = [],
    removed = [],
    edits = [];
  const remaining = [...lines];
  for (const node of current) {
    const display = text(node, field);
    const index = remaining.indexOf(display);
    if (index >= 0) {
      kept.push(node);
      remaining.splice(index, 1);
      continue;
    }
    const predicate = [v + 'value', v + 'hasValue'].find(
      (p) => valueAt(node, p) !== undefined
    );
    const values = many(valueAt(node, predicate || v + 'value'));
    const ordinary =
      predicate &&
      values.length === 1 &&
      display &&
      !hasLiteralMetadata(values[0]) &&
      !structured(values[0], field) &&
      Object.keys(node).every(
        (key) =>
          key === 'id' ||
          key === 'a' ||
          key === subject.graph.propertyName(predicate)
      );
    if (!ordinary && structured(node, field)) {
      throw new Error(
        'solid-profile: Cannot safely change this structured RDF contact point.'
      );
    }
    removed.push({ node, predicate, previous: values[0] });
  }
  if (remaining.length && removed.length > 1) {
    throw new Error(
      'solid-profile: Edit one typed email or phone number at a time.'
    );
  }
  if (removed.length === 1 && remaining.length && removed[0].predicate) {
    const entry = removed[0];
    requireSingleReference(subject, present(subject, field), entry.node);
    const value = remaining.shift();
    edits.push(() =>
      subject.graph.set(
        entry.node,
        entry.predicate,
        entry.previous instanceof oldm.NamedNode
          ? subject.graph.addNamedNode(field.scheme + value)
          : oldm.literal(
              idOf(entry.previous).startsWith(field.scheme)
                ? field.scheme + value
                : value
            )
      )
    );
    kept.push(entry.node);
  }
  return () => {
    for (const edit of edits) {
      edit();
    }
    for (const line of remaining) {
      const node = subject.graph.addBlankNode(crypto.randomUUID());
      subject.graph.set(
        node,
        v + 'value',
        subject.graph.addNamedNode(field.scheme + line)
      );
      kept.push(node);
    }
    const predicate = present(subject, field);
    if (kept.length) {
      subject.graph.set(subject, predicate, kept);
    }
    else {
      subject.graph.delete(subject, predicate);
    }
  };
}
function validProfileInput(field, input) {
  const values = String(input)
    .split('\n')
    .map((value) => value.trim())
    .filter(Boolean);
  if (field.name === 'name') {
    return values.length > 0;
  }
  return values.every((value) => {
    if (field.scheme === 'mailto:') {
      return /^[^\s@]+@[^\s@]+\.[^\s@]+$/u.test(value.replace(/^mailto:/i, ''));
    }
    if (field.scheme === 'tel:') {
      return /^\+?[0-9][0-9 ().-]*(?:;ext=[0-9]+)?$/u.test(
        value.replace(/^tel:/i, '')
      );
    }
    if (field.scheme === 'http') {
      if (!URL.canParse(value)) {
        return false;
      }
      const url = new URL(value);
      return (
        ['http:', 'https:'].includes(url.protocol) &&
        !url.username &&
        !url.password
      );
    }
    if (field.name === 'birthday') {
      return (
        /^\d{4}-\d{2}-\d{2}$/u.test(value) &&
        !Number.isNaN(Date.parse(value)) &&
        new Date(value).toISOString().slice(0, 10) === value
      );
    }
    return true;
  });
}

function applyProfileEdits(subject, edits, definitions = fields) {
  const previous = readProfile(subject, definitions);
  const updateName = prepareNameEdits(subject, edits, previous);
  const updateAddresses =
    edits.addresses && prepareAddresses(subject, edits.addresses);
  const changes = [];
  const contactPointEdits = [];
  for (const field of definitions) {
    if (
      ['givenName', 'familyName'].includes(field.name) ||
      edits[field.name] === undefined ||
      edits[field.name] === previous[field.name]
    ) {
      continue;
    }
    if (!validProfileInput(field, edits[field.name])) {
      throw new Error(
        field.scheme === 'http'
          ? 'solid-profile: Use complete HTTP or HTTPS links.'
          : 'solid-profile: Enter a complete, valid value for ' +
            field.label.toLowerCase() +
            '.'
      );
    }
    const predicate = present(subject, field);
    const all = many(valueAt(subject, predicate));
    if (
      field.name === predicate &&
      all.some((value) => {
        const linked = value instanceof oldm.NamedNode;
        return field.scheme === 'http'
          ? !linked
          : linked || value instanceof oldm.BlankNode;
      })
    ) {
      throw new Error(
        'solid-profile: This property has structured or differently typed values.'
      );
    }
    const preserved = field.name === 'website' ? all.filter(isWebIdEntry) : [];
    const current = all.filter((value) => !preserved.includes(value));
    if (
      ['email', 'phone'].includes(field.name) &&
      current.some((value) => structured(value, field))
    ) {
      const lines = edits[field.name]
        .split('\n')
        .map((value) =>
          value.trim().replace(new RegExp('^' + field.scheme, 'i'), '')
        )
        .filter(Boolean);
      contactPointEdits.push(
        prepareContactPoints(subject, field, current, lines)
      );
      continue;
    }
    if (current.some(hasLiteralMetadata)) {
      throw new Error(
        'solid-profile: This field contains typed or multilingual values. Edit them in the source.'
      );
    }
    // Preserve structured values rather than flattening them into a second model.
    if (
      current.some((value) => structured(value, field)) ||
      (field.name === 'webId' &&
        many(valueAt(subject, v + 'url')).some(isWebIdEntry))
    ) {
      throw new Error(
        `solid-profile: ${field.label} uses structured RDF. Editing this field is not available yet.`
      );
    }
    const text = String(edits[field.name]);
    const parts = field.name === 'notes' ? [text] : text.split('\n');
    const strings = parts.map((value) => value.trim()).filter(Boolean);
    const values = strings.map((value) => {
      if (field.scheme === 'http') {
        const url = new URL(value);
        if (!['http:', 'https:'].includes(url.protocol)) {
          throw new Error('solid-profile: Use HTTP or HTTPS links.');
        }
        return { iri: url.href };
      }
      if (field.scheme) {
        return {
          iri: value.startsWith(field.scheme) ? value : field.scheme + value
        };
      }
      return oldm.literal(value);
    });
    changes.push({ predicate, values, preserved });
  }
  updateName();
  for (const { predicate, values: prepared, preserved } of changes) {
    const values = prepared.map((value) =>
      value.iri ? subject.graph.addNamedNode(value.iri) : value
    );
    values.push(...preserved);
    if (values.length) {
      subject.graph.set(
        subject.id,
        predicate,
        values.length === 1 ? values[0] : values
      );
    }
    else {
      subject.graph.delete(subject.id, predicate);
    }
  }
  contactPointEdits.forEach((update) => update());
  updateAddresses?.();
  subject.graph.set(
    subject.id,
    prefixes.dcterms + 'modified',
    new Date().toISOString()
  );
  return subject.graph.get(subject.id);
}

const root = 'urn:muze:preferences:';
const resources = [
  'workspaceResource',
  'contactsResource',
  'launcherResource',
  'filesRoot'
];
const subject = (scope) => named(root + scope);
function term(key, value) {
  return resources.includes(key) && value ? named(value) : literal(value);
}
function value(graph, scope, key) {
  const values = graph.values(subject(scope), apps + key);
  if (values.length > 1) {
    throw new Error('preferences-state: Multiple cached values for ' + key);
  }
  const entry = values[0];
  if (Object.hasOwn(providerCapabilities, key) && scope !== 'draft' &&
      scope !== 'reviewed' && entry) {
    return entry.termType === 'NamedNode' ? providerChoice(graph, entry) : null;
  }
  return entry?.termType === 'NamedNode' ? entry.id : entry?.value;
}
function put(graph, scope, key, text) {
  if (scope === 'reviewed') {
    graph.set(subject(scope), apps + key,
      text === undefined ? undefined : literal(text));
    return;
  }
  if (Object.hasOwn(providerCapabilities, key) && scope !== 'draft') {
    const suffix = key === 'browseProvider' ? 'provider' : key;
    const node = named(root + scope + ':' + suffix);
    setProviderChoice(graph, node, text);
    graph.set(
      subject(scope),
      apps + key,
      text === undefined ? undefined : text === null ? literal('') : node
    );
    return;
  }
  graph.set(
    subject(scope),
    apps + key,
    text === undefined ? undefined : term(key, text)
  );
}
function equal(key, left, right) {
  return Object.hasOwn(providerCapabilities, key)
    ? sameProvider(left, right) : left === right;
}
function lock(name, operation) {
  if (globalThis.navigator?.locks) {
    return navigator.locks.request(name, operation);
  }
  return operation();
}

// These choices are reversible. Never treat a link, provider binding,
// unsupported literal or deletion as an ordinary presentation change.
const reversible = [
  'designLanguage', 'theme', 'accent', 'density', 'textScale', 'language',
  'launchTarget'
];
const confirmed = subject('confirmed');
const presence = apps + 'presentPreference';
const protectedDigest = apps + 'protectedDigest';
async function comparison(graph, url, missing) {
  const rest = graph.clone();
  const node = named(url + '#solid-apps');
  const present = [];
  for (const key of reversible) {
    const field = rest.one(node, apps + key, 'string');
    if (field) {
      validatePreferences({ ...defaults, [key]: field.value });
      present.push(key);
      rest.set(node, apps + key, undefined);
    }
  }
  return {
    present,
    empty: !rest.quads.length,
    digest: missing ? 'missing' : await graphDigest(rest)
  };
}
function rememberComparison(graph, comparison) {
  graph.set(confirmed, protectedDigest, literal(comparison.digest));
  graph.set(confirmed, presence, undefined);
  for (const key of comparison.present) {
    graph.add(confirmed, presence, named(apps + key));
  }
}
function protectedChange(graph, next, rejected) {
  if (rejected && (rejected.digest !== next.digest ||
      rejected.present.some((key) => !next.present.includes(key)))) {
    return true;
  }
  const previous = graph.one(confirmed, protectedDigest, 'string')?.value;
  if (!previous) {
    return false;
  }
  const removed = graph.values(confirmed, presence).some(
    (field) => !next.present.some((key) => apps + key === field.id)
  );
  return removed || (previous !== next.digest &&
    !(previous === 'missing' && next.empty));
}
function declined() {
  const error = new Error(
    'preferences-state: Your Pod declined the update. ' +
      'Your choices are saved here. Retry sync in Preferences.'
  );
  error.status = 412;
  return error;
}

// Cache native fields and baselines; remote graphs retain unknown RDF.
class PreferenceState {
  constructor({ owner, url = '', source, onChange = () => {} }) {
    this.owner = owner || '';
    this.url = url;
    this.key = this.owner + '\n' + url;
    this.source =
      source ||
      local.indexedDB('solid-apps-preferences-native', {
        key: this.key
      });
    this.onChange = onChange;
    this.graph = new StateGraph('', root);
  }
  async open() {
    this.graph = new StateGraph(await this.source.load(), root);
    return this.settings();
  }
  settings() {
    return Object.fromEntries(
      Object.entries(defaults).map(([key, fallback]) => {
        const pending = value(this.graph, 'pending', key);
        const confirmed = value(this.graph, 'confirmed', key);
        const effective = pending === undefined ? confirmed : pending;
        return [key, effective === undefined ? fallback : effective];
      })
    );
  }
  drafts() {
    return Object.fromEntries(
      Object.keys(defaults)
        .filter((key) => value(this.graph, 'draft', key) !== undefined)
        .map((key) => [key, value(this.graph, 'draft', key)])
    );
  }
  confirmed(key) {
    return value(this.graph, 'confirmed', key) ?? defaults[key];
  }
  pending() {
    return Object.keys(defaults).filter(
      (key) => value(this.graph, 'pending', key) !== undefined
    );
  }
  async update(operation) {
    return lock('preferences-data:' + this.key, async () => {
      await this.open();
      const previous = this.graph.clone();
      try {
        await operation();
        await this.source.save(this.graph.write());
      }
      catch (error) {
        this.graph = previous;
        throw error;
      }
      this.onChange(this.settings());
      return this.settings();
    });
  }
  async draft(key, text) {
    if (!Object.hasOwn(defaults, key)) {
      throw new Error('preferences-state: Unknown setting.');
    }
    return this.update(() => {
      this.graph.set(subject('draft'), apps + key, literal(text));
    });
  }
  async change(key, text) {
    if (!Object.hasOwn(defaults, key)) {
      throw new Error('preferences-state: Unknown setting.');
    }
    return this.update(() => {
      validatePreferences({ ...this.settings(), [key]: text });
      if (value(this.graph, 'pending', key) === undefined) {
        const baseline = value(this.graph, 'confirmed', key);
        // No confirmed baseline means this field was not available offline.
        put(this.graph, 'baseline', key, baseline);
      }
      put(this.graph, 'reviewed', key, undefined);
      put(this.graph, 'pending', key, text);
      const draft = value(this.graph, 'draft', key);
      if (draft === text || (Object.hasOwn(providerCapabilities, key) &&
          (text === null || draft === text.url))) {
        this.graph.set(subject('draft'), apps + key, undefined);
      }
    });
  }
  async refresh(session) {
    this.assertOwner(session);
    const document = await loadDocument(session.client, this.url, {
      allowMissing: true
    });
    const settings = readPreferences(document);
    const baseline = await comparison(
      new StateGraph(document.source || '', this.url), this.url, document.missing
    );
    await this.update(() => {
      if (!this.pending().length) {
        rememberComparison(this.graph, baseline);
      }
      for (const [key, text] of Object.entries(settings)) {
        put(this.graph, 'confirmed', key, text);
      }
    });
    return document;
  }
  assertOwner(session) {
    if (
      !session ||
      session.webId !== this.owner ||
      session.preferencesUrl !== this.url
    ) {
      throw new Error('preferences-state: Connect as this preferences owner.');
    }
  }
  async synchronize(session) {
    this.assertOwner(session);
    return lock('preferences-sync:' + this.key, async () => {
      await this.open();
      this.review = null;
      if (!this.pending().length) {
        await this.refresh(session);
        return;
      }
      await this.savePending(session);
    });
  }
  async savePending(session, rejected) {
    const remote = await loadDocument(session.client, this.url, {
      allowMissing: !rejected || rejected.missing,
      cache: 'reload'
    });
    const current = readPreferences(remote);
    const remoteGraph = new StateGraph(remote.source || '', this.url);
    const next = await comparison(remoteGraph, this.url, remote.missing);
    const version = await graphDigest(remoteGraph);
    // A fallback is not evidence of an acknowledged native write.
    const reachedPod = (key, desired) => {
      if (Object.hasOwn(providerCapabilities, key)) {
        return sameProvider(current[key], desired);
      }
      const terms = remoteGraph.values(
        named(this.url + '#solid-apps'),
        apps + key
      );
      if (resources.includes(key) && !desired) {
        return terms.length === 0;
      }
      return terms.length === 1 && sameTerm(terms[0], term(key, desired));
    };
    const patch = {};
    const conflicts = [];
    let needsWrite = false;
    await this.update(() => {
      const unsafe = protectedChange(this.graph, next, rejected?.comparison);
      const known = this.graph.values(confirmed, protectedDigest).length > 0;
      for (const key of this.pending()) {
        const desired = value(this.graph, 'pending', key);
        patch[key] = desired;
        if (reachedPod(key, desired)) {
          continue;
        }
        needsWrite = true;
        const baseline = value(this.graph, 'baseline', key);
        const unchanged = baseline === undefined
          ? remote.missing || equal(key, current[key], defaults[key])
          : equal(key, current[key], baseline);
        const reviewed = value(this.graph, 'reviewed', key) === version;
        const preferLocal = known && reversible.includes(key);
        if (!reviewed && (unsafe || (!unchanged && !preferLocal))) {
          conflicts.push(key);
        }
      }
      for (const [key, text] of Object.entries(current)) {
        put(this.graph, 'confirmed', key, text);
      }
    });
    if (conflicts.length) {
      const error = new Error(
        'preferences-state: Your Pod data changed. ' +
          'Review your choices in Preferences.'
      );
      error.code = 'document_conflict';
      error.preferenceConflicts = conflicts;
      this.review = new Map(conflicts.map((key) => [
        key, { local: patch[key], remote: current[key], version }
      ]));
      throw error;
    }
    const graph = remoteGraph.clone();
    if (needsWrite) {
      if (rejected && rejected.etag === remote.etag &&
          rejected.missing === remote.missing) {
        throw declined();
      }
      for (const [key, text] of Object.entries(patch)) {
        if (reachedPod(key, text)) {
          continue;
        }
        if (Object.hasOwn(providerCapabilities, key)) {
          writeProvider(graph, this.url, text, providerCapabilities[key]);
          continue;
        }
        graph.set(
          named(this.url + '#solid-apps'),
          apps + key,
          resources.includes(key) && !text ? undefined : term(key, text)
        );
      }
      try {
        await saveDocument(session.client, { ...remote, graph });
      }
      catch (error) {
        if (error.status !== 412) {
          throw error;
        }
        // Reconcile once, taking a fresh baseline even for legacy caches.
        if (rejected) {
          throw declined();
        }
        return this.savePending(session, { ...remote, comparison: next });
      }
    }
    const saved = needsWrite ? await comparison(graph, this.url, false) : next;
    await this.update(() => {
      rememberComparison(this.graph, saved);
      for (const [key, text] of Object.entries(patch)) {
        put(this.graph, 'reviewed', key, undefined);
        put(this.graph, 'confirmed', key, text);
        if (equal(key, value(this.graph, 'pending', key), text)) {
          put(this.graph, 'pending', key, undefined);
          put(this.graph, 'baseline', key, undefined);
        }
        else {
          put(this.graph, 'baseline', key, text);
        }
      }
    });
  }
  async resolve(key, keepLocal) {
    const shown = this.review?.get(key);
    return this.update(() => {
      if (
        !shown ||
        !equal(key, shown.local, value(this.graph, 'pending', key)) ||
        !equal(key, shown.remote, value(this.graph, 'confirmed', key))
      ) {
        throw new Error(
          'preferences-state: These choices changed. Review them again.'
        );
      }
      if (keepLocal) {
        put(this.graph, 'reviewed', key, shown.version);
        put(this.graph, 'baseline', key, this.confirmed(key));
      }
      else {
        for (const scope of ['pending', 'baseline', 'draft', 'reviewed']) {
          put(this.graph, scope, key, undefined);
        }
      }
    });
  }
}

function announcePreferences(owner) {
  localStorage.setItem(
    'solid-apps.preferences-change',
    owner + '\n' + crypto.randomUUID()
  );
}

// Hosts consume settings without constructing the editor or loading its UI.
function preferenceConsumer({ getSession, getOwner, onChange }) {
  let state;
  function apply(values) {
    const designReady = applyPreferences(values);
    onChange(values, designReady);
  }
  async function select(session = getSession()) {
    const owner = session?.webId || getOwner() || '';
    const url =
      session?.preferencesUrl ||
      localStorage.getItem('solid-apps.preferences-url:' + owner) ||
      '';
    if (!state || state.owner !== owner || state.url !== url) {
      state = new PreferenceState({ owner, url });
    }
    if (session?.preferencesUrl) {
      localStorage.setItem('solid-apps.preferences-url:' + owner, url);
    }
    await state.open();
    apply(state.settings());
    return state;
  }
  async function load(session = getSession()) {
    const current = await select(session);
    if (session?.preferencesUrl) {
      await current.synchronize(session);
      apply(current.settings());
    }
    return current.settings();
  }
  return {
    load,
    recover: load,
    refresh: select,
    reset() {
      state = undefined;
      apply({ ...defaults });
    },
    get state() {
      return state;
    }
  };
}

var styles$3 = "/* DS adapter: resolve host values at this component boundary. */\n@layer theme {\n  .swb-suite-header,\n  .swb-suite-account-chrome {\n    --swb-header-space-small: var(--ds-space-d2);\n    --swb-header-space: var(--ds-space);\n    --swb-header-surface: var(--ds-color-background);\n    --swb-header-marker: var(--ds-grey-70);\n    --swb-header-accent: var(--ds-primary);\n    --swb-header-space-tiny: var(--ds-space-d4);\n    --swb-header-border: var(--ds-grey-medium);\n    --swb-header-hover: var(--ds-grey-low);\n  }\n}\n\n@layer component {\n  .solid-app-context:empty { display: none; }\n  .swb-suite-account-chrome {\n    display: contents;\n  }\n  .swb-suite-header {\n    position: sticky;\n    top: 0;\n    z-index: 30;\n    display: flex;\n    flex-wrap: wrap;\n    align-items: center;\n    gap: 0;\n    padding: 0;\n    background: var(--swb-header-background, transparent);\n    overflow: visible;\n  }\n  .swb-header-title {\n    color: var(--solid-text, CanvasText);\n    display: var(--swb-header-title-display, flex);\n    align-items: center;\n    flex: 0 1 auto;\n    min-inline-size: 0;\n    min-block-size: 2.75rem;\n    margin: 0;\n    padding-inline: 0.75rem;\n    font: inherit;\n    font-size: var(--swb-header-title-size, 1.25rem);\n    font-weight: 500;\n    line-height: 1.4;\n    background: transparent;\n    text-shadow: var(--swb-header-text-shadow, none);\n  }\n  /* The DS heading mask belongs to horizontally scrolling panel headings. */\n  /* Content views use the host's chrome. Keep their status and request-specific\n     recovery available without allocating an empty toolbar. */\n  .swb-suite-header[data-muze-solid-ui-content-view] {\n    display: contents;\n  }\n  .swb-suite-header::after {\n    content: none;\n  }\n  .swb-account {\n    --swb-dropdown-link-padding: var(--swb-header-space-small, 0.5rem);\n    display: flex;\n    align-items: center;\n    gap: 0;\n    position: static;\n    margin-inline-start: auto;\n    z-index: 100;\n    anchor-scope: --swb-account-menu-trigger;\n  }\n  [data-swb-legacy-design] .muze-solid-ui-account-status {\n    display: inline-grid;\n    place-items: center;\n    padding: 0;\n    min-width: 2.75rem;\n    min-height: 2.75rem;\n    margin: 0;\n    color: var(--swb-header-text, inherit);\n  }\n  .swb-account-button {\n    position: relative;\n    isolation: isolate;\n    display: inline-flex;\n    align-items: center;\n    justify-content: center;\n    height: 2.75rem;\n    padding: 0 15px 0 30px;\n    background: transparent;\n    color: white;\n    margin: 0;\n    min-height: 2.75rem;\n    anchor-name: --swb-account-menu-trigger;\n  }\n  .swb-account-menu {\n    position: fixed;\n    position-anchor: --swb-account-menu-trigger;\n    position-area: none;\n    inset: auto;\n    inset-block-start: 3.25rem;\n    inset-inline-end: calc(var(--swb-app-end-inset, 0px) + 0.5rem);\n    inset-block-start: calc(anchor(bottom, 2.75rem) + 0.5rem);\n    inset-inline-end: calc(anchor(end, var(--swb-app-end-inset, 0px)) + 0.5rem);\n    margin: 0;\n    width: min(14rem, calc(100vw - 1rem));\n    max-height: calc(100dvh - 4rem);\n    overflow: auto;\n  }\n  .swb-suite-status {\n    background: var(--swb-status-background, transparent);\n    color: var(--swb-header-text, inherit);\n    text-shadow: var(--swb-header-text-shadow, none);\n    flex-basis: 100%;\n    box-sizing: border-box;\n    min-inline-size: 0;\n    margin: 0;\n    padding: var(--swb-header-space-tiny, 0.25rem)\n      var(--swb-header-space-small, 0.5rem);\n    border-inline-start: 0.25rem solid var(--swb-header-accent, Highlight);\n    font-size: 0.85em;\n    overflow-wrap: anywhere;\n  }\n  .swb-suite-status:empty {\n    display: none;\n  }\n  /* The compact title width is shared at phone and desktop sizes. */\n  .swb-account-name {\n    display: var(--swb-header-name-display, inline-block);\n    max-width: min(16rem, 35vw);\n    overflow: hidden;\n    white-space: nowrap;\n    text-overflow: ellipsis;\n    font-size: 0.9rem;\n\n    appearance: none;\n    border: 0;\n    border-radius: 0;\n    background: transparent;\n    color: var(--swb-header-text, inherit);\n    text-shadow: var(--swb-header-text-shadow, none);\n    text-decoration: none;\n    font-family: inherit;\n    line-height: 1.4;\n    padding: 0.5rem;\n    margin: 0;\n    min-height: 2.75rem;\n    cursor: pointer;\n  }\n  .swb-suite-header:has(.muze-solid-ui-embedded:not([hidden])) {\n    --swb-header-title-display: none;\n    --swb-header-name-display: none;\n  }\n\n  .swb-account-name:hover {\n    background: var(\n      --swb-header-name-hover,\n      var(--swb-header-hover, ButtonFace)\n    );\n  }\n  .swb-account-name:focus-visible {\n    outline: 2px solid var(--swb-header-focus-color, currentColor);\n    outline-offset: var(--swb-header-focus-offset, -2px);\n    box-shadow: var(--swb-header-focus-shadow, none);\n  }\n\n  @media (max-width: 720px) {\n    .swb-account-name {\n      max-width: 25vw;\n    }\n  }\n}\n\n@layer page {\n  /* Embedded chrome takes only its visible children's space. Keep the header\n     rendered so its status, app actions and recovery dialog remain usable. */\n  .swb-suite-header:has(> .muze-solid-ui-embedded:not([hidden])) {\n    min-block-size: 0;\n    margin: 0;\n    padding: 0;\n  }\n  /* The shared account menu items also carry .solid-button, which centers flex\n     children. Keep menu items start-aligned across migrated apps. */\n  .swb-account-link.solid-menu-item {\n    justify-content: start;\n  }\n}\n";

const profileChangeKey = 'solid-apps.profile-change:';
const signInRequiredKey = 'solid-apps.sign-in-required:';

function signInNoticeKey({ session, host }) {
  // A newer login can arrive before a queued notice is delivered.
  if (!session?.issuer || session.webId !== host.selectedWebId ||
      session.disconnected || session.hasUsableAccessToken) {
    return null;
  }
  return signInRequiredKey + session.issuer + '|' + session.webId;
}

const account = {
  styles: { 'swb-account': styles$3 },
  api: { openInspector },
  commands: {
    swbInspectApp() {
      this.runtime.menu.hidePopover();
      return this.api.openInspector(
        this.runtime.host.inspectApp,
        this,
        this.container.querySelector('[popovertarget="muze-solid-ui-account-menu"]')
      );
    },
    muzeSolidUiOwnProfile() {
      this.runtime.menu?.hidePopover();
      if (this.actions.muzeSolidUiInProfile()) {
        // Profile already shows the profile, so its name opens Account.
        return this.actions.muzeSolidUiOpenAccount();
      }
      return this.actions.run(async () => {
        const session = this.actions.requireSession();
        const provider = this.api.launchUrl(
          new URL('../profile/', location.href).href,
          {
            webId: session.webId,
            resource: session.webId
          }
        );
        const result = await this.actions.muzeSolidUiInvokeCapability(
          this.api.editProfileCapability,
          provider,
          { '@id': session.webId },
          'Your profile'
        );
        if (result?.['@id'] !== session.webId) {
          throw new Error(
            'solid-app-ui: The provider returned a different profile.'
          );
        }
        const document = await session.perform(() =>
          this.api.loadDocument(session.client, session.webId, { cache: 'reload' })
        );
        const subject = document.graph.get(session.webId);
        if (this.actions.muzeSolidUiRefreshAccountProfile(session, subject)) {
          this.actions.notify('Profile saved to Solid.');
        }
      });
    },
    preferences() {
      this.runtime.menu.hidePopover();
      if (this.runtime.host.onOpenPreferences) {
        return this.runtime.host.onOpenPreferences();
      }
      return this.actions.run(async () => {
        const host = this.runtime.host;
        const app = document.body.dataset.swbApp || 'workbench';
        const address = this.api.writeFragmentRoute(
          new URL('../preferences/', location.href).href,
          { app }
        );
        const provider = this.api.launchUrl(
          address,
          { webId: host.selectedWebId }
        );
        const result = await this.actions.muzeSolidUiInvokeCapability(
          this.api.editPreferencesCapability,
          provider,
          {
            owner: host.selectedWebId,
            app,
            workspace: host.workspaceContext?.id || '',
            ...(host.preferenceSections
              ? { sections: host.preferenceSections } : {})
          },
          'Preferences'
        );
        await host.onPreferencesTaskComplete?.(result);
      });
    },
    connectDialog() {
      this.runtime.menu.hidePopover();
      return this.actions.muzeSolidUiOpenAccount();
    },
    closeConnect() {
      this.runtime.accountAttempt = (this.runtime.accountAttempt || 0) + 1;
      if (this.runtime.connecting) {
        this.runtime.session?.cancelSignIn();
      }
      return this.actions.muzeSolidUiCloseAccount();
    },
    muzeSolidUiDisconnect() {
      this.runtime.accountAttempt = (this.runtime.accountAttempt || 0) + 1;
      return this.actions.run(async () => {
        this.runtime.session?.disconnect();
        this.data.muzeSolidUiRecoveryVisibility = { hidden: '' };
        this.actions.muzeSolidUiAccountStatus();
      });
    },
    logout() {
      this.runtime.accountAttempt = (this.runtime.accountAttempt || 0) + 1;
      return this.actions.run(async () => {
        await this.runtime.host.beforeAccountLeave?.();
        await this.runtime.host.capabilityBroker?.closeApps();
        const remembered = localStorage.getItem('solid-apps.webId');
        if (!remembered || remembered === this.runtime.host.selectedWebId) {
          await this.runtime.accountIndex.ensurePlaceholder();
        }
        this.api.logoutAccount(this.runtime.host.selectedWebId);
        this.runtime.session?.logout();
        localStorage.setItem(
          'solid-apps.disconnected:' + this.runtime.host.selectedWebId, 'true'
        );
        const owner = this.runtime.host.selectedWebId;
        if (localStorage.getItem('solid-apps.webId') === owner) {
          localStorage.removeItem('solid-apps.webId');
        }
        localStorage.setItem('solid-apps.logout:' + owner, crypto.randomUUID());
        try {
          localStorage.setItem('solid-apps.onboarding', 'signed-out');
        }
        catch {}
        this.actions.muzeSolidUiSignedOut();
      });
    }
  },
  actions: {
    muzeSolidUiInProfile() {
      return this.runtime.host.showsOwnProfile?.() === true;
    },
    muzeSolidUiAccountBroker() {
      this.runtime.accountBroker ||= new this.api.WorkspaceBroker({
        embeddedProviders: [
          {
            capability: this.api.editProfileCapability,
            url: new URL('../profile/', location.href).href
          },
          {
            capability: this.api.editPreferencesCapability,
            url: new URL('../preferences/', location.href).href
          }
        ]
      });
      return this.runtime.accountBroker;
    },
    muzeSolidUiSignedOut() {
      this.runtime.accountDraft = undefined;
      this.runtime.accountSignedOut = true;
      this.runtime.accountAttempt = (this.runtime.accountAttempt || 0) + 1;
      this.runtime.selectedWebId = this.runtime.host.selectedWebId;
      this.runtime.session?.logout();
      this.runtime.session = null;
      this.runtime.pendingAccountProfile = null;
      this.data.logoutVisibility = { hidden: '' };
      this.runtime.accountName = '';
      this.data.webId = '';
      this.actions.message('');
      this.actions.muzeSolidUiCloseAccount();
      this.data.muzeSolidUiRecoveryVisibility = { hidden: '' };
      this.actions.muzeSolidUiAccountStatus();
    },
    muzeSolidUiAccountStatus() {
      const session = this.runtime.session;
      const owner = this.runtime.host.selectedWebId;
      const signedOut = this.runtime.accountSignedOut || !owner;
      let connection = signedOut ? 'signed-out' : 'not-authorized';
      let status = signedOut ? 'Sign in' : 'Not connected';
      let icon = 'cloud-off';
      if (this.runtime.connecting) {
        status = 'Connecting';
        connection = 'connecting';
      }
      else if (!signedOut && (session?.disconnected ||
          localStorage.getItem('solid-apps.disconnected:' + owner) === 'true')) {
        connection = 'disconnected';
        status = 'Disconnected';
      }
      else if (this.data.muzeSolidUiRecoveryVisibility.hidden === null) {
        connection = 'sign-in-again';
        status = 'Sign in again';
        icon = 'log-in';
      }
      else if (session?.hasUsableAccessToken || session?.hasStoredAuthorization) {
        connection = 'connected';
        status = session.hasUsableAccessToken ? 'Connected' : 'Session available';
        icon = 'cloud';
      }
      else if (session) {
        status = 'Public access';
      }
      if (!navigator.onLine && connection !== 'sign-in-again' && !signedOut) {
        status = 'Offline';
        icon = 'cloud-off';
      }
      this.runtime.accountConnection = connection;
      this.data.muzeSolidUiConnection = {
        permitsPodRequests: Boolean(session) && navigator.onLine &&
          !['signed-out', 'disconnected', 'sign-in-again'].includes(connection)
      };
      this.data.muzeSolidUiAccountStatus = status;
      const name = this.runtime.accountName || owner;
      this.data.accountName = signedOut ? '' : name;
      this.data.muzeSolidUiProfileButton = {
        hidden: signedOut ? '' : null,
        'aria-label': 'View and edit profile for ' + name
      };
      this.data.muzeSolidUiSignInButton = { hidden: signedOut ? null : '' };
      this.data.muzeSolidUiStatusButton = {
        hidden: signedOut ? '' : null,
        'aria-label': status + '. Open account',
        title: status,
        class: 'solid-button-quiet solid-button ds-button ds-button-naked ' +
          'muze-solid-ui-account-status solid-corner-button' +
          (connection === 'sign-in-again' ? ' solid-sync-signin' : '')
      };
      this.data.muzeSolidUiStatusIcon = {
        href: '../assets/feather-icons.svg#' + icon
      };
      if (typeof this.actions.muzeSolidUiMeasureCorner === 'function') {
        this.actions.muzeSolidUiMeasureCorner();
      }
      this.actions.muzeSolidUiPublishAccount?.();
    },
    muzeSolidUiShowAccount(session) {
      const profile = this.api.readProfile(session.profile);
      const name = profile.name.trim();
      this.runtime.accountName = name;
      this.runtime.accountIndex.updateLabel(session.webId, name, profile)
        ?.catch((error) => this.actions.message(error));
      this.actions.muzeSolidUiAccountStatus();
    },
    muzeSolidUiRefreshAccountProfile(session, subject) {
      if (this.runtime.session !== session || subject?.id !== session.webId) {
        return false;
      }
      session.profile = subject;
      this.actions.muzeSolidUiShowAccount(session);
      return true;
    },
    muzeSolidUiProfileSaved(webId) {
      try {
        localStorage.setItem(profileChangeKey + webId, crypto.randomUUID());
      }
      catch {
        // Browser storage failure does not undo the saved profile.
      }
    },
    async muzeSolidUiRefreshPendingProfile() {
      const pending = this.runtime.pendingAccountProfile;
      if (!pending) {
        return;
      }
      const { session } = pending;
      if (this.runtime.session !== session) {
        this.runtime.pendingAccountProfile = null;
        return;
      }
      if (pending.loading || session.disconnected || !navigator.onLine) {
        return;
      }
      pending.loading = true;
      try {
        const document = await session.perform(
          () => this.api.loadDocument(session.client, session.webId, {
            cache: 'reload'
          }),
          { interactive: false }
        );
        if (this.runtime.pendingAccountProfile === pending &&
            !session.disconnected && navigator.onLine &&
            this.actions.muzeSolidUiRefreshAccountProfile(
              session, document.graph.get(session.webId)
            )) {
          this.runtime.pendingAccountProfile = null;
        }
      }
      catch {
        // Keep the header and retry on the next online or visible event.
      }
      finally {
        pending.loading = false;
      }
    },
    async muzeSolidUiResolveSignIn(address, popup, options, requireCurrent) {
      try {
        const session = await this.api.connectSession(address, popup, options);
        if (session.issuer || new URL(address).hash) {
          return session;
        }
      }
      catch (error) {
        requireCurrent();
        if (new URL(address).hash || error.code === 'disconnected') {
          throw error;
        }
      }
      const account = await this.api.authorizeProvider(
        address, popup, requireCurrent, options.onProvider
      );
      const key = 'solid-apps.disconnected:' + account.webId;
      const disconnected = localStorage.getItem(key);
      localStorage.removeItem(key);
      try {
        const session = await this.api.connectSession(account.webId, popup, options);
        requireCurrent();
        if (session.issuer !== address) {
          throw new Error('solid-app-ui: The WebID does not name this provider.');
        }
        const site = address + '|' + session.webId;
        this.actions.muzeSolidUiInstallProviderLogin(site, account);
        return session;
      }
      catch (error) {
        if (disconnected !== null) {
          localStorage.setItem(key, disconnected);
        }
        throw error;
      }
    },
    muzeSolidUiInstallProviderLogin(site, account) {
      const { tokens } = metro.tokenStore(site);
      tokens.set('access_token', account.tokens.get('access_token'));
      if (account.tokens.has('refresh_token')) {
        tokens.set('refresh_token', account.tokens.get('refresh_token'));
      }
      else {
        tokens.delete('refresh_token');
      }
      const identity = metro.oidcStore(site);
      identity.set('id_token', account.identity);
      identity.set('id_token_claims', account.claims);
    },
    async connectAccount(webId, popup) {
      const attempt = (this.runtime.accountAttempt || 0) + 1;
      this.runtime.accountAttempt = attempt;
      const requireCurrent = () => {
        if (attempt !== this.runtime.accountAttempt) {
          const error = new Error('solid-app-ui: Connection cancelled.');
          error.code = 'cancelled';
          throw error;
        }
      };
      this.data.connectButton = { disabled: '' };
      this.runtime.connecting = true;
      this.actions.muzeSolidUiAccountStatus();
      this.actions.message('Reading profile…');
      try {
        const previous = this.runtime.session;
        const ownerBeforeSignIn = this.runtime.host.selectedWebId;
        if (ownerBeforeSignIn && ownerBeforeSignIn !== webId) {
          await this.runtime.host.beforeAccountLeave?.();
        }
        requireCurrent();
        localStorage.removeItem('solid-apps.disconnected:' + webId);
        if (previous?.webId === webId) {
          previous.reconnect();
          await previous.signIn(popup);
          requireCurrent();
          this.actions.muzeSolidUiAuthenticationRestored();
          this.actions.muzeSolidUiRefreshPendingProfile();
          await this.runtime.accountIndex.bindAccount(webId, { promote: false });
          requireCurrent();
          this.actions.muzeSolidUiConnectionConfirmed(webId);
          this.actions.message('');
          return true;
        }
        const options = {
          onProvider: (issuer) => this.runtime.accountPeer?.call(
            'provider', issuer, { timeout: 2000 }
          ).catch(() => {}),
          onAuthenticationRequired: (...args) =>
            this.actions.muzeSolidUiAuthenticationRequired(...args),
          onAuthenticationRestored: (...args) => {
            if (this.runtime.session?.webId === webId) {
              this.actions.muzeSolidUiAuthenticationRestored(...args);
            }
          }
        };
        const session = await this.actions.muzeSolidUiResolveSignIn(
          webId, popup, options, requireCurrent
        );
        requireCurrent();
        // Discovery and initial app reads may all be public. Explicit Connect
        // must finish sign-in before publishing the new session or closing its UI.
        webId = session.webId;
        await session.signIn(popup);
        requireCurrent();
        const owner = this.runtime.host.selectedWebId;
        if (!owner) {
          await this.runtime.host.beforeAccountLeave?.();
        }
        requireCurrent();
        const localAccount = await this.runtime.accountIndex.bindAccount(webId, {
          label: this.api.readProfile(session.profile).name.trim(),
          preferencesUrl: session.preferencesUrl,
          contactsUrl: this.runtime.settings?.contactsResource ||
            (session.storage?.[0]
              ? new URL('apps/solid-apps/contacts.ttl', session.storage[0]).href
              : ''),
          promote: !owner
        });
        requireCurrent();
        this.actions.muzeSolidUiConnectionConfirmed(webId);
        if (owner !== webId && !localAccount.promoted &&
            this.runtime.host.accountChanged) {
          await this.runtime.host.accountChanged(session);
          return true;
        }
        previous?.cancelSignIn();
        this.runtime.accountSignedOut = false;
        this.runtime.session = session;
        this.runtime.selectedWebId = session.webId;
        this.data.webId = session.webId;
        this.data.logoutVisibility = { hidden: null };
        try {
          localStorage.setItem('solid-apps.webId', webId);
          localStorage.removeItem('solid-apps.onboarding');
        }
        catch {}
        this.runtime.preferences.reset();
        this.actions.muzeSolidUiShowAccount(session);
        let preferenceError = '';
        await session.perform(async () => {
          try {
            await this.runtime.preferences.load(session);
          }
          catch (error) {
            preferenceError =
              error.code === 'sign_in_required' ? '' : error;
          }
          await this.runtime.host.onConnect?.(session, localAccount);
          if (this.runtime.pendingWorkspaceOwner === session.webId) {
            this.runtime.pendingWorkspaceOwner = null;
            this.runtime.host.managed?.peer?.close();
            this.runtime.host.managed?.announce();
          }
        });
        this.actions.message(preferenceError);
        this.actions.notify('Connected to Solid.');
        return true;
      }
      catch (error) {
        this.actions.message(error);
        return false;
      }
      finally {
        this.runtime.connecting = false;
        this.data.connectButton = { disabled: null };
        this.actions.muzeSolidUiAccountStatus();
      }
    },
    async restoreAccount(webId) {
      const attempt = this.runtime.accountAttempt || 0;
      if (
        this.runtime.session ||
        localStorage.getItem('solid-apps.disconnected:' + webId) === 'true'
      ) {
        this.data.webId = webId;
        this.data.logoutVisibility = { hidden: null };
        this.actions.muzeSolidUiAccountStatus();
        return;
      }
      const session = await this.api.connectSession(webId, null, {
        interactive: false,
        onAuthenticationRequired: (...args) =>
          this.actions.muzeSolidUiAuthenticationRequired(...args),
        onAuthenticationRestored: (...args) =>
          this.actions.muzeSolidUiAuthenticationRestored(...args)
      });
      if (attempt !== (this.runtime.accountAttempt || 0)) {
        session.cancelSignIn();
        return;
      }
      this.runtime.accountSignedOut = false;
      this.runtime.session = session;
      this.runtime.selectedWebId = session.webId;
      if (webId !== session.webId && localStorage.getItem('solid-apps.webId') === webId) {
        localStorage.setItem('solid-apps.webId', session.webId);
      }
      this.data.webId = session.webId;
      this.data.logoutVisibility = { hidden: null };
      this.actions.muzeSolidUiShowAccount(session);
      await session.perform(
        async () => {
          try {
            await this.runtime.preferences.load(session);
          }
          catch (error) {
            if (error.code !== 'sign_in_required') {
              this.actions.message(error);
            }
          }
          await this.runtime.host.onConnect?.(session);
        },
        { interactive: false }
      );
    },
    muzeSolidUiConnectionConfirmed(webId) {
      // Raw OAuth store events occur during authorization. A sessionless peer
      // must wait for completion before starting its noninteractive restoration.
      localStorage.setItem('solid-apps.connected:' + webId, crypto.randomUUID());
    },
    muzeSolidUiShareSignInRequired() {
      const key = signInNoticeKey(this.runtime);
      if (!key || this.runtime.connecting) {
        return;
      }
      // Only a live event matters. A later startup checks its own session.
      try {
        localStorage.setItem(key, crypto.randomUUID());
      }
      catch {
        // Local recovery still works when storage is full.
      }
    },
    muzeSolidUiRestoreSharedAccount() {
      const host = this.runtime.host;
      const webId = host.selectedWebId;
      if (this.runtime.session || this.runtime.connecting || !webId ||
          localStorage.getItem('solid-apps.disconnected:' + webId) === 'true') {
        return;
      }
      if (this.runtime.sharedAccountRestore) {
        return this.runtime.sharedAccountRestore;
      }
      const attempt = this.runtime.accountAttempt || 0;
      const restoring = this.actions.run(async () => {
        await host.ready;
        if (this.runtime.session || this.runtime.connecting ||
            host.selectedWebId !== webId ||
            attempt !== (this.runtime.accountAttempt || 0) ||
            localStorage.getItem('solid-apps.disconnected:' + webId) === 'true') {
          return;
        }
        // Reuse startup's noninteractive path for this already-selected owner.
        await this.actions.restoreAccount(webId);
        if (this.runtime.session?.hasUsableAccessToken) {
          this.actions.muzeSolidUiSharedAuthorization();
        }
      }).finally(() => {
        if (this.runtime.sharedAccountRestore === restoring) {
          this.runtime.sharedAccountRestore = null;
        }
      });
      this.runtime.sharedAccountRestore = restoring;
      return restoring;
    },
    accountRemoved(event) {
      if (event.key?.startsWith(signInRequiredKey)) {
        if (event.newValue && event.key === signInNoticeKey(this.runtime)) {
          this.actions.muzeSolidUiAuthenticationRequired({
            pending: false, shared: true
          });
        }
        return;
      }
      if (event.key?.startsWith(profileChangeKey)) {
        const session = this.runtime.session;
        if (event.newValue && session &&
            event.key === profileChangeKey + session.webId) {
          this.runtime.pendingAccountProfile = { session, loading: false };
          return this.actions.muzeSolidUiRefreshPendingProfile();
        }
        return;
      }
      if (event.key === 'solid-apps.preferences-change') {
        if (
          event.newValue?.startsWith(
            (this.runtime.host.selectedWebId || '') + '\n'
          )
        ) {
          this.runtime.preferences
            .refresh()
            .catch((error) => this.actions.message(error));
        }
        return;
      }
      if (!this.runtime.session && event.key ===
          'solid-apps.connected:' + this.runtime.host.selectedWebId) {
        return this.actions.muzeSolidUiRestoreSharedAccount();
      }
      if (event.key === 'solid-apps.webId' && event.newValue === null) {
        if (event.oldValue === this.runtime.host.selectedWebId) {
          this.actions.muzeSolidUiSignedOut();
        }
        return;
      }
      if (event.key === 'solid-apps.logout:' + this.runtime.host.selectedWebId) {
        this.actions.muzeSolidUiSignedOut();
        return;
      }
      if (event.key?.startsWith('solid-apps.disconnected:')) {
        if (event.key !==
            'solid-apps.disconnected:' + this.runtime.host.selectedWebId) {
          return;
        }
        if (this.runtime.session?.disconnected) {
          this.runtime.session.cancelSignIn();
          this.data.muzeSolidUiRecoveryVisibility = { hidden: '' };
        }
        if (event.newValue !== 'true' &&
            this.runtime.session?.hasUsableAccessToken) {
          this.actions.muzeSolidUiSharedAuthorization();
        }
        this.actions.muzeSolidUiAccountStatus();
        if (event.newValue !== 'true') {
          return this.actions.muzeSolidUiRefreshPendingProfile();
        }
        return;
      }
      if (
        !this.runtime.session?.disconnected &&
        this.runtime.session?.hasUsableAccessToken
      ) {
        this.actions.muzeSolidUiSharedAuthorization();
      }
    }
  }
};

var styles$2 = "@layer page {\n  /* One main-bar treatment, independent of an app's action count. Each row\n     stays 44px high; narrow layouts retain all actions and can add a row. */\n  .muze-solid-ui-app-toolbar {\n    min-inline-size: 0;\n    padding: 0;\n    gap: 0;\n    background: transparent;\n    align-items: stretch;\n  }\n  .muze-solid-ui-app-toolbar .solid-tool {\n    box-sizing: border-box;\n    min-block-size: 2.75rem;\n    block-size: 2.75rem;\n    margin: 0;\n    padding-block: 0;\n  }\n  .swb-account-name,\n  .muze-solid-ui-account-status,\n  .swb-account-button {\n    box-sizing: border-box;\n    block-size: 2.75rem;\n    min-block-size: 2.75rem;\n    margin-block: 0;\n    padding-block: 0;\n  }\n  .swb-root:not([data-swb-legacy-design]) .swb-account-button {\n    block-size: 3.5rem;\n    min-block-size: 3.5rem;\n  }\n  @media (max-width: 850px) {\n    :where([data-muze-solid-ui-header-layout='compact']) .swb-account-name[data-simply-command='muzeSolidUiOwnProfile'] {\n      display: none;\n    }\n  }\n}\n";

const muzeSolidUiAppToolbar = {
  styles: { 'muze-solid-ui-compact-header': styles$2 },
  components: { solidToolbar },
  commands: {
    muzeSolidUiAppAction(element, command) {
      // Native disclosure buttons keep their default toggle and focus behavior.
      if (element?.hasAttribute('popovertarget')) {
        return true;
      }
      return this.runtime.host.onAppAction?.(command);
    }
  }
};

// Thrown errors start with their module name for developers, such as
// "solid-profile: ". People only need the sentence after it.
function readableErrorMessage(error) {
  return String(error?.message ?? '').replace(/^[a-z][a-z0-9-]*: /, '');
}

const sessionServices = {
  actions: {
    notify(text, options) {
      this.actions.solidNotify(text, options);
    },
    clearProgress() {
      this.actions.solidClearProgress();
    },
    message(text) {
      // Account state is already exposed by the toolbar. Keep unrelated errors.
      if (text?.code === 'sign_in_required' ||
          (text?.code === 'disconnected' &&
            this.runtime.session?.disconnected)) {
        return;
      }
      const review = text?.preferenceConflicts;
      if (review && this.runtime.host.onOpenPreferences) {
        // Preferences already presents both choices inline.
        return;
      }
      this.runtime.messageError = text instanceof Error ? text : null;
      this.data.message = this.runtime.messageError
        ? readableErrorMessage(text)
        : text;
      if (
        review || this.runtime.toastMessages ||
        (this.runtime.errorToasts && this.runtime.messageError)
      ) {
        this.data.headerMessage = '';
        if (this.data.message) {
          this.actions.solidNotify(this.data.message, {
            persistent: Boolean(this.runtime.messageError),
            action: review ? {
              label: 'Review',
              run: () => this.commands.call('preferences')
            } : null
          });
        }
      }
      else {
        this.data.headerMessage = this.data.message;
      }
      this.actions.muzeSolidUiPublishAccount?.();
    },
    async run(operation, { network = false } = {}) {
      try {
        const session = this.runtime.session;
        return await (network && session
          ? session.perform(operation)
          : operation());
      }
      catch (error) {
        if (['cancelled', 'sign_in_required'].includes(error.code)) {
          return undefined;
        }
        this.actions.message(error);
        return undefined;
      }
    },
    resource(name) {
      const key = name + 'Resource';
      const explicit =
        this.runtime.workspaceContext?.settings[key] ??
        this.runtime.settings[key];
      if (explicit) {
        return this.api.httpUrl(explicit);
      }
      const root = this.runtime.session?.storage[0];
      if (!root) {
        throw new Error(
          'solid-app-ui: No storage root found in your profile. Set an app storage location in Preferences.'
        );
      }
      return new URL('apps/solid-apps/' + name + '.ttl', root).href;
    },
    requireSession() {
      if (!this.runtime.session) {
        throw new Error('solid-app-ui: Connect to Solid first.');
      }
      return this.runtime.session;
    },
    manage(options) {
      const host = this.runtime.host;
      host.managed = new this.api.ManagedApp({
        name: document.title,
        ...options,
        beforeCheckpoint: async () => {
          await options.beforeCheckpoint?.();
        },
        onContext: async (context) => {
          await host.ready;
          if (!context) {
            return;
          }
          if (context.owner !== host.selectedWebId) {
            this.runtime.pendingWorkspaceOwner = context.owner;
            throw new Error(
              'solid-app-ui: Connect to the workspace WebID, then retry restoring this app.'
            );
          }
          const previous = this.runtime.workspaceContext;
          if (previous) {
            if (
              previous.id !== context.id ||
              previous.owner !== context.owner
            ) {
              throw new Error(
                'solid-app-ui: Reopen this app in the selected workspace.'
              );
            }
            return;
          }
          const settings = { ...context.settings };
          this.runtime.workspaceContext = {
            ...context,
            settings,
            save: async (values) => {
              const result = await host.managed.peer.call(
                'workspace-preferences',
                { id: context.id, values }
              );
              Object.assign(settings, result);
            }
          };
          Object.assign(this.runtime.settings, settings);

          await host.onContext?.(context);
        },
        getState: async () => {
          await host.ready;
          return options.getState?.() ?? null;
        },
        restoreState: async (state) => {
          await host.ready;
          if (state !== null) {
            return options.restoreState?.(state);
          }
        },
        onState: (message, error) => this.actions.message(error ?? message)
      });
      return host.managed;
    }
  }
};

const accountLifecycle = {
  events: {
    muzeSolidUiOffline: {
      target: 'window',
      type: 'offline',
      action: 'muzeSolidUiAccountStatus'
    },
    swbAccountStorage: {
      target: 'window',
      type: 'storage',
      action: 'accountRemoved'
    },
    swbPreferencesOnline: {
      target: 'window',
      type: 'online',
      action: 'swb_refreshPreferences'
    },
    swbPreferencesVisible: {
      target() {
        return this.container.ownerDocument;
      },
      type: 'visibilitychange',
      action: 'swb_refreshPreferences'
    },
    swbAccountLaunchChange: {
      target: 'window',
      type: 'hashchange',
      action: 'launchChanged',
      when() {
        return this.runtime.acceptLaunch;
      }
    },
    muzeSolidUiCornerResize: {
      subscribe(notify) {
        const corner = this.container?.querySelector?.('.solid-app-corner');
        if (!corner || typeof ResizeObserver === 'undefined') {
          return () => {};
        }
        const observer = new ResizeObserver(notify);
        observer.observe(corner);
        return () => observer.disconnect();
      },
      action: 'muzeSolidUiMeasureCorner'
    }
  },
  actions: {
    muzeSolidUiMeasureCorner() {
      const corner = this.container?.querySelector?.('.solid-app-corner');
      const root = this.runtime.root;
      if (!corner || !root?.style) {
        return;
      }
      const width = Math.ceil(corner.getBoundingClientRect().width);
      root.style.setProperty('--solid-corner-inline-size', width + 'px');
    },
    initialize() {
      const page = this.runtime.root.ownerDocument?.documentElement;
      let showApp;
      if (page?.hasAttribute('data-solid-opening')) {
        this.runtime.opening = new Promise((resolve) => {
          // A stalled store, stylesheet or image must not lock out the app.
          const timeout = setTimeout(() => showApp(), 5000);
          showApp = () => {
            clearTimeout(timeout);
            page.removeAttribute('data-solid-opening');
            showApp = null;
            resolve();
          };
        });
      }
      this.runtime.preferences = this.api.preferenceConsumer({
        getSession: () => this.runtime.session,
        getOwner: () => this.runtime.host.selectedWebId,
        onChange: (values, designReady) => {
          if (showApp) {
            Promise.allSettled([designReady, this.runtime.host.openingContent])
              .then(() => showApp?.());
          }
          this.runtime.settings = {
            ...values,
            ...this.runtime.workspaceContext?.settings
          };
          const error = this.runtime.messageError;
          if (error?.preferenceConflicts &&
              !this.runtime.preferences.state?.pending().length) {
            if (this.data.solidNotice?.text === this.data.message) {
              this.actions.solidHideToast();
            }
            this.actions.message('');
          }
          this.runtime.host.onPreferences?.(this.runtime.settings);
          this.actions.muzeSolidUiPublishAccount?.();
        }
      });
      this.api.applyPreferences(this.runtime.settings);
      this.actions.muzeSolidUiAccountStatus();
      let remembered = '';
      try {
        remembered = localStorage.getItem('solid-apps.webId') || '';
        if (remembered) {
          remembered = this.api.httpUrl(remembered);
        }
      }
      catch {}
      const launch = this.runtime.host.launch;
      const different =
        launch.webId && remembered && launch.webId !== remembered;
      const webId = launch.webId || remembered;
      this.runtime.selectedWebId = remembered || launch.webId || '';
      this.actions.muzeSolidUiAccountStatus();
      this.runtime.preferences
        .refresh()
        .catch((error) => {
          showApp?.();
          this.actions.message(error);
        });

      const localAccount = window.top !== window
        ? Promise.resolve()
        : (remembered
          ? this.runtime.accountIndex.bindAccount(remembered, { promote: false })
          : this.runtime.accountIndex.ensurePlaceholder()
        ).catch((error) => this.actions.message(error));
      this.runtime.host.ready = localAccount;
      if (different) {
        this.actions.message(
          'This link names a different WebID. Open account to connect before opening it.'
        );
      }
      else if (webId && !this.runtime.host.launchError) {
        this.runtime.host.ready = new Promise((resolve) => {
          setTimeout(
            () =>
              localAccount.then(() => this.actions.run(
                () => this.actions.restoreAccount(webId)
              )).finally(resolve),
            0
          );
        });
      }
      this.eventBindings.start();
      this.actions.muzeSolidUiMeasureCorner();
    },
    async swb_refreshPreferences() {
      this.actions.muzeSolidUiAccountStatus();
      this.actions.muzeSolidUiRefreshPendingProfile();
      if (document.visibilityState !== 'hidden') {
        try {
          await this.runtime.preferences.refresh();
          const session = this.runtime.session;
          if (session && navigator.onLine) {
            await session.perform(
              () => this.runtime.preferences.load(session),
              { interactive: false }
            );
          }
        }
        catch (error) {
          this.actions.message(error);
        }
      }
    },
    launchChanged() {
      try {
        const parsed = this.api.parseLaunchUrl(location.href);
        const next = parsed.context;
        const address = this.runtime.addressLaunch;
        if (
          !this.runtime.host.launchError &&
          next.webId === address.webId &&
          next.resource === address.resource
        ) {
          if (parsed.url !== location.href) {
            history.replaceState(history.state, '', parsed.url);
            this.runtime.addressLaunch = { webId: '', resource: '' };
          }
          return;
        }
      }
      catch {}
      window.location.reload();
    },
    cleanup() {
      this.actions.muzeSolidUiCleanupAccount();
      this.actions.muzeSolidUiCleanupCapability();
      this.runtime.accountBroker?.dispose();
    }
  }
};

var styles$1 = "@layer page {\n  .swb-capability-content {\n    display: flex;\n    flex-direction: column;\n    overflow: auto;\n  }\n  .muze-solid-ui-capability-dialog .solid-context:empty {\n    display: none;\n  }\n  .swb-capability-status {\n    margin: var(--solid-gap) var(--solid-inset);\n  }\n  .swb-capability-status:has(.solid-alert-text:empty),\n  .swb-capability-status .solid-alert-title:empty,\n  .swb-capability-status .solid-alert-actions:has(> a[hidden]) {\n    display: none;\n  }\n  .muze-solid-ui-capability-stage {\n    position: relative;\n    flex: 1;\n    min-block-size: 0;\n  }\n  .muze-solid-ui-capability-frame {\n    opacity: 1;\n    transition: opacity 0.3s ease;\n  }\n  .muze-solid-ui-capability-frame[data-muze-solid-ui-loading] {\n    opacity: 0;\n    visibility: hidden;\n    transition: none;\n  }\n  /* Account and Profile read this size across their iframe boundary. */\n  .muze-solid-ui-account-frame,\n  .muze-solid-ui-capability-frame {\n    font-size: var(--solid-title-size);\n  }\n  .muze-solid-ui-capability-loading {\n    position: absolute;\n    inset: 0;\n    align-content: start;\n    transition: opacity 0.3s ease;\n  }\n  .muze-solid-ui-capability-loading[data-muze-solid-ui-fading] {\n    opacity: 0;\n  }\n  .swb-account-stage > .solid-view-loading {\n    padding-block-start: 3.5rem;\n  }\n  .swb-account-stage > .solid-view-failed {\n    margin-block-start: 3.5rem;\n  }\n\n  @media (prefers-reduced-motion: reduce) {\n    .muze-solid-ui-capability-frame,\n    .muze-solid-ui-capability-loading {\n      transition: none;\n    }\n  }\n}\n";

var template$1 = "<div style=\"display:contents\"><dialog\n  class=\"solid-theme solid-form-dialog solid-frame-dialog solid-dialog-wide muze-solid-ui-capability-dialog\"\n  aria-label=\"App task\"\n>\n  <div class=\"solid-app\">\n    <div class=\"solid-app-corner\">\n      <form method=\"dialog\">\n        <button type=\"button\" class=\"solid-corner-button\"\n          aria-label=\"Close dialog\" data-simply-command=\"muzeSolidUiCloseCapability\"\n          data-simply-field=\"muzeSolidUiDialog.close\"\n          data-simply-transform=\"attributes\" data-simply-attributes=\"aria-label\">\n          <svg class=\"ds-icon ds-icon-feather solid-close-icon\" aria-hidden=\"true\">\n            <use href=\"../assets/feather-icons.svg#x\"></use>\n          </svg>\n        </button>\n      </form>\n    </div>\n    <header class=\"solid-app-header\"\n      data-simply-field=\"muzeSolidUiDialog.header\"\n      data-simply-transform=\"attributes\" data-simply-attributes=\"hidden\">\n      <p class=\"solid-context\" data-simply-field=\"muzeSolidUiDialog.context\"\n        data-simply-transform=\"escape_html\"></p>\n      <h2\n        class=\"solid-title\"\n        data-simply-field=\"muzeSolidUiDialog.title\"\n        data-simply-transform=\"escape_html\"\n      ></h2>\n    </header>\n    <div class=\"solid-view swb-capability-content\">\n      <div class=\"solid-alert solid-alert-error swb-capability-status\">\n        <svg class=\"ds-icon ds-icon-feather solid-alert-icon\" aria-hidden=\"true\">\n          <use href=\"../assets/feather-icons.svg#alert-circle\"></use>\n        </svg>\n        <div class=\"solid-alert-body\" role=\"status\">\n          <p class=\"solid-alert-title\" data-simply-field=\"muzeSolidUiDialog.failureTitle\"\n            data-simply-transform=\"escape_html\"></p>\n          <p class=\"solid-alert-text\" data-simply-field=\"muzeSolidUiDialog.message\"\n            data-simply-transform=\"escape_html\"></p>\n        </div>\n        <div class=\"solid-alert-actions\">\n          <a class=\"solid-button\"\n            data-simply-command=\"muzeSolidUiOpenCapabilityTab\"\n            target=\"_blank\" rel=\"opener\"\n            data-simply-field=\"muzeSolidUiDialog.fallback\"\n            data-simply-transform=\"attributes\" data-simply-attributes=\"href hidden\"\n            hidden><span data-simply-field=\"muzeSolidUiDialog.fallbackLabel\"\n              data-simply-transform=\"escape_html\"></span></a>\n        </div>\n      </div>\n      <div class=\"muze-solid-ui-capability-stage\">\n        <div\n          class=\"solid-view-loading muze-solid-ui-capability-loading\"\n          role=\"status\"\n          hidden\n          data-simply-field=\"muzeSolidUiDialog.loading\"\n          data-simply-transform=\"attributes\"\n          data-simply-attributes=\"hidden data-muze-solid-ui-fading aria-hidden\"\n        >\n          <div class=\"solid-progress\" aria-hidden=\"true\">\n  <span class=\"solid-progress-dot\"></span><span class=\"solid-progress-dot\"></span>\n  <span class=\"solid-progress-dot\"></span><span class=\"solid-progress-dot\"></span>\n  <span class=\"solid-progress-dot\"></span>\n</div>\n\n          <p class=\"solid-status\"\n            data-simply-field=\"muzeSolidUiDialog.loadingText\"\n            data-simply-transform=\"escape_html\"\n          ></p>\n        </div>\n        <iframe\n          title=\"Capability provider\"\n          class=\"solid-view-frame muze-solid-ui-capability-frame\"\n          data-simply-field=\"muzeSolidUiDialog.frame\"\n          data-simply-transform=\"attributes\"\n          data-simply-attributes=\"src hidden inert aria-hidden aria-busy data-muze-solid-ui-loading\"\n          src=\"about:blank\"\n          hidden\n        ></iframe>\n      </div>\n    </div>\n    <footer\n      class=\"solid-dialog-footer\"\n      hidden\n      data-simply-field=\"muzeSolidUiDialog.discard\"\n      data-simply-transform=\"attributes\"\n      data-simply-attributes=\"hidden\"\n    >\n      <p class=\"swb-dialog-message\">\n        Closing this task will discard the unsaved edits in it.\n      </p>\n      <button\n        type=\"button\"\n        class=\"solid-button ds-button\"\n        data-simply-command=\"muzeSolidUiKeepCapability\"\n      >\n        Keep editing\n      </button>\n      <button\n        type=\"button\"\n        class=\"solid-button ds-button\"\n        data-simply-command=\"muzeSolidUiDiscardCapability\"\n      >\n        Discard and close\n      </button>\n    </footer>\n  </div>\n</dialog>\n</div>";

const muzeSolidUiCapabilityDialog = {
  styles: { 'swb-capability-dialog': styles$1 },
  templates: { 'muze-solid-ui-capability-dialog': template$1 },
  events: {
    muzeSolidUiCapabilityEscape: {
      target: 'window', type: 'keydown', action: 'muzeSolidUiCapabilityEscape'
    }
  },
  commands: {
    muzeSolidUiOpenCapabilityTab() {
      const call = this.runtime.muzeSolidUiCall;
      if (!call) {
        return true;
      }
      if (!call.chooseTab) {
        this.data.muzeSolidUiDialog.message =
          'Finish or discard this task before opening another.';
        return;
      }
      // Reserve the tab during the user's click, before any asynchronous work.
      const popup = window.open('', '_blank');
      if (!popup) {
        this.data.muzeSolidUiDialog.message =
          'Allow popups to continue in a separate tab.';
        return;
      }
      call.chooseTab(popup);
    },
    muzeSolidUiCloseCapability() {
      return this.actions.run(this.actions.muzeSolidUiCheckCapabilityClose);
    },
    async muzeSolidUiDiscardCapability() {
      const call = this.runtime.muzeSolidUiCall;
      call?.controller.abort();
      if (call?.failed) {
        await this.actions.muzeSolidUiReleaseCapability(call, true);
      }
    },
    muzeSolidUiKeepCapability() {
      this.data.muzeSolidUiDialog.discard = { hidden: '' };
      const call = this.runtime.muzeSolidUiCall;
      if (call?.popup) {
        call.popup.focus();
      }
      else {
        this.runtime.muzeSolidUiFrame.focus();
      }
    }
  },
  actions: {
    muzeSolidUiCapabilityEscape(event) {
      if (event.key !== 'Escape' || event.defaultPrevented ||
          event.isComposing || event.repeat) {
        return;
      }
      // Native inner layers process this key after dispatch. Forwarding it now
      // would close both layers, or bypass an inner dialog's own cancel guard.
      if (this.container.ownerDocument.querySelector(':modal, :popover-open')) {
        return;
      }
      if (this.runtime.host.managed?.requestPresentationClose()) {
        event.preventDefault();
      }
    },
    muzeSolidUiInitializeCapability() {
      const dialog = this.container.querySelector(
        '.muze-solid-ui-capability-dialog'
      );
      const frame = dialog.querySelector('iframe');
      this.runtime.muzeSolidUiDialog = dialog;
      this.runtime.muzeSolidUiFrame = frame;
      this.runtime.muzeSolidUiCancel = (event) => {
        event.preventDefault();
        this.actions.run(this.actions.muzeSolidUiCheckCapabilityClose);
      };
      this.runtime.muzeSolidUiLoad = (event) =>
        this.actions.muzeSolidUiAttachCapability(event);
      dialog.addEventListener('cancel', this.runtime.muzeSolidUiCancel);
      window.addEventListener('message', this.runtime.muzeSolidUiLoad);
      this.runtime.muzeSolidUiFrameLoad = (event) =>
        this.actions.muzeSolidUiCapabilityLoaded(event);
      frame.addEventListener('load', this.runtime.muzeSolidUiFrameLoad);
      // SimplyFlow removes inert after its bound attributes render. Focus must
      // wait for that native state, rather than race the visibility binding.
      this.runtime.muzeSolidUiFocusObserver = new MutationObserver(() =>
        this.actions.muzeSolidUiFocusPresentation()
      );
      this.runtime.muzeSolidUiFocusObserver.observe(frame, {
        attributes: true,
        attributeFilter: ['inert', 'hidden', 'aria-busy']
      });
    },
    muzeSolidUiFocusPresentation() {
      const call = this.runtime.muzeSolidUiCall;
      const frame = this.runtime.muzeSolidUiFrame;
      if (
        !call?.presented ||
        call.popup ||
        call.close ||
        call.focusRequested ||
        (call.waitForPresentation && !call.presentationReady) ||
        call.capability !== this.api.editPreferencesCapability ||
        call.controller.signal.aborted ||
        !this.runtime.muzeSolidUiDialog.open ||
        frame.inert ||
        frame.hidden ||
        frame.getAttribute('aria-busy') !== 'false'
      ) {
        return;
      }
      if (this.container.ownerDocument.activeElement === frame) {
        const document = frame.contentDocument;
        // Native dialog focus can enter the iframe before its controls exist.
        if (!document || document.activeElement !== document.body) {
          return;
        }
      }
      call.focusRequested = true;
      call.window.postMessage(
        {
          type: 'solid-apps:presentation-focus',
          ...call.ticket
        },
        new URL(call.url).origin
      );
    },
    muzeSolidUiAttachCapability(event) {
      const call = this.runtime.muzeSolidUiCall;
      if (
        !call?.ticket ||
        event.source !== call.window ||
        event.origin !== new URL(call.url).origin
      ) {
        return;
      }
      if (event.data?.type === 'solid-apps:presentation-close') {
        if (call.attached && !call.popup && !call.interrupted && !call.close &&
            !call.controller.signal.aborted &&
            this.runtime.muzeSolidUiDialog.open &&
            !this.runtime.muzeSolidUiFrame.hidden &&
            event.data.id === call.ticket.id &&
            event.data.key === call.ticket.key) {
          this.actions.run(this.actions.muzeSolidUiCheckCapabilityClose);
        }
        return;
      }
      if (event.data?.type === 'solid-apps:presentation-ready') {
        if (call.attached && event.data.id === call.ticket.id) {
          call.presentationReady = true;
          this.actions.muzeSolidUiRevealCapability(call);
          if (call.presented && !call.interrupted &&
              call.capability === this.api.editProfileCapability &&
              event.data.ownHeader === true) {
            this.data.muzeSolidUiDialog.header = { hidden: '' };
          }
          this.actions.muzeSolidUiFocusPresentation();
        }
        return;
      }
      if (event.data?.type !== 'solid-apps:embedded-ready') {
        return;
      }
      if (call.attached) {
        if (typeof event.data.generation === 'string' &&
            event.data.generation !== call.generation) {
          this.actions.muzeSolidUiInterruptCapability(call);
        }
        return;
      }
      call.generation = event.data.generation;
      call.attached = true;
      call.waitForPresentation = event.data.presentation === 'explicit';
      if (call.waitForPresentation && !call.popup) {
        call.presentationTimer = setTimeout(
          () => this.actions.muzeSolidUiRevealCapability(call),
          5000
        );
      }
      else if (call.frameLoaded) {
        this.actions.muzeSolidUiRevealCapability(call);
      }
      const channel = new MessageChannel();
      const brokerWindow = call.broker.target || call.broker.parent;
      const brokerOrigin = call.broker.target
        ? location.origin
        : call.broker.resume.origin;
      brokerWindow.postMessage(
        {
          type: 'solid-apps:embed-port',
          ...call.ticket
        },
        brokerOrigin,
        [channel.port1]
      );
      call.window.postMessage(
        {
          type: 'solid-apps:offer',
          ...call.ticket,
          state: null
        },
        new URL(call.url).origin,
        [channel.port2]
      );
    },
    muzeSolidUiCapabilityLoaded() {
      const call = this.runtime.muzeSolidUiCall;
      const frame = this.runtime.muzeSolidUiFrame;
      if (!call || call.popup || frame.src !== call.url) {
        return;
      }
      // An initial about:blank load can arrive after assigning the provider URL.
      if (!call.frameLoaded && frame.contentDocument?.URL === 'about:blank') {
        return;
      }
      if (call.frameLoaded) {
        this.actions.muzeSolidUiInterruptCapability(call);
        return;
      }
      call.frameLoaded = true;
      if (call.attached && !call.waitForPresentation) {
        this.actions.muzeSolidUiRevealCapability(call);
      }
    },
    muzeSolidUiInterruptCapability(call) {
      if (this.runtime.muzeSolidUiCall !== call || call.close ||
          call.interrupted || call.controller.signal.aborted) {
        return;
      }
      call.interrupted = true;
      this.actions.muzeSolidUiShowInterruption(call);
      // Ending this ticket rejects its pending call; it never starts another.
      this.actions.run(() => this.actions.muzeSolidUiEndConnection(call));
    },
    muzeSolidUiShowInterruption(call) {
      this.data.muzeSolidUiDialog.header = { hidden: null };
      this.data.muzeSolidUiDialog.loading = { hidden: '' };
      this.data.muzeSolidUiDialog.frame = {
        src: call.url, hidden: '', inert: ''
      };
      this.data.muzeSolidUiDialog.fallback = { hidden: '' };
      this.data.muzeSolidUiDialog.discard = { hidden: '' };
      this.data.muzeSolidUiDialog.failureTitle = '';
      this.data.muzeSolidUiDialog.message =
        'The app reloaded or navigated away. Close this dialog and ' +
        'start the task again. It has not been restarted automatically.';
    },
    muzeSolidUiRevealCapability(call) {
      if (
        this.runtime.muzeSolidUiCall !== call ||
        call.popup ||
        call.presented ||
        call.close ||
        call.interrupted ||
        call.controller.signal.aborted
      ) {
        return;
      }
      clearTimeout(call.presentationTimer);
      call.presented = true;
      const reduceMotion = window.matchMedia(
        '(prefers-reduced-motion: reduce)'
      ).matches;
      this.data.muzeSolidUiDialog.loading = {
        hidden: reduceMotion ? '' : null,
        'data-muze-solid-ui-fading': '',
        'aria-hidden': 'true'
      };
      if (!reduceMotion) {
        call.fadeTimer = setTimeout(() => {
          if (this.runtime.muzeSolidUiCall === call) {
            this.data.muzeSolidUiDialog.loading = { hidden: '' };
          }
        }, 300);
      }
      this.data.muzeSolidUiDialog.frame = {
        src: call.url,
        hidden: null,
        inert: null,
        'aria-hidden': null,
        'aria-busy': 'false',
        'data-muze-solid-ui-loading': null
      };
      this.actions.muzeSolidUiFocusPresentation();
    },
    async muzeSolidUiInvokeCapability(
      capability,
      providerUrl,
      input,
      title = ''
    ) {
      if (this.runtime.muzeSolidUiCall) {
        throw new Error('solid-app-ui: Finish the current dialog task first.');
      }
      providerUrl = this.api.httpUrl(providerUrl);
      const profile = capability === this.api.editProfileCapability;
      const preferences = capability === this.api.editPreferencesCapability;
      const { host } = this.runtime;
      const managed = host.managed?.ready ? host.managed : null;
      const call = {
        broker: ((profile || preferences) && managed) ||
          host.capabilityBroker || managed,
        controller: new AbortController(),
        capability,
        attached: false
      };
      this.runtime.muzeSolidUiCall = call;
      const dialog = this.runtime.muzeSolidUiDialog;
      const heading = profile ? 'profile' : preferences ? 'preferences' : title;
      const context = profile ? 'account' :
        preferences ? this.data.muzeSolidUiTitle : '';
      const failureTitle = profile ? 'Your profile did not load' :
        preferences ? 'Preferences did not load' : '';
      dialog.classList.toggle('solid-dialog-wide', !profile);
      dialog.setAttribute('aria-label', title || 'App task');
      Object.assign(this.data.muzeSolidUiDialog, {
        title: heading,
        context,
        header: { hidden: null },
        close: { 'aria-label': profile || preferences ? 'Close ' + heading : 'Close dialog' },
        failureTitle: '',
        message: '',
        loading: {
          hidden: null,
          'data-muze-solid-ui-fading': null,
          'aria-hidden': null
        },
        loadingText: 'loading ' + (profile ? 'your profile' : heading || 'app') + '…',
        frame: { src: 'about:blank', hidden: '' },
        fallbackLabel: profile ? 'Open Profile' : preferences ? 'Open preferences' :
          'Open the app in a separate tab',
        fallback: { href: providerUrl, hidden: '' },
        discard: { hidden: '' }
      });
      this.actions.solidOpenDialog(dialog);
      try {
        let provider;
        const builtInAccountTask = (profile || preferences) &&
          !this.runtime.host.managed?.ready;
        if (call.broker?.target || call.broker?.ready) {
          try {
            provider = await call.broker.embeddedProvider(capability);
          }
          catch (error) {
            if (!builtInAccountTask || error.code !== 'denied') {
              throw error;
            }
          }
        }
        if (!provider && builtInAccountTask) {
          call.broker = this.actions.muzeSolidUiAccountBroker();
          provider = call.broker.embeddedProvider(capability);
        }
        if (!provider) {
          throw new Error(
            'solid-app-ui: Open this app through Launcher for embedded tasks, or open the app separately.'
          );
        }
        const configured = new URL(provider);
        if (call.controller.signal.aborted) {
          throw this.api.capabilityError('Task cancelled.', 'cancelled');
        }
        // Preserve routes when transferring launch context.
        const source = this.api.parseLaunchUrl(providerUrl).context;
        const selected = this.api.launchUrl(configured.href, {
          ...source,
          resource: source.resource ||
            this.api.parseLaunchUrl(configured.href).context.resource
        });
        configured.href = selected;
        call.fallback = configured.href;
        configured.searchParams.set('solid-apps-task', '');
        call.url = configured.href;
        let result;
        try {
          result = await this.actions.muzeSolidUiRunTask(call, input);
        }
        catch (error) {
          if (
            call.attached ||
            call.interrupted ||
            call.controller.signal.aborted ||
            error.code === 'cancelled'
          ) {
            throw error;
          }
          await this.actions.muzeSolidUiEndConnection(call);
          this.data.muzeSolidUiDialog.loading = { hidden: '' };
          this.data.muzeSolidUiDialog.frame = {
            src: 'about:blank',
            hidden: ''
          };
          this.data.muzeSolidUiDialog.message =
            'The app could not open here. You can continue the same task in a separate tab.';
          this.data.muzeSolidUiDialog.failureTitle = failureTitle;
          this.data.muzeSolidUiDialog.fallback = {
            href: call.fallback,
            hidden: null
          };
          call.popup = await this.actions.muzeSolidUiWaitForTab(call);
          result = await this.actions.muzeSolidUiRunTask(call, input);
        }
        call.close = true;
        return result;
      }
      catch (error) {
        if (error.code === 'cancelled' || call.controller.signal.aborted) {
          call.close = true;
        }
        else if (call.interrupted) {
          call.failed = true;
          await this.actions.muzeSolidUiEndConnection(call);
          this.actions.muzeSolidUiShowInterruption(call);
        }
        else {
          call.failed = call.attached;
          if (call.attached) {
            this.actions.muzeSolidUiRevealCapability(call);
          }
          this.data.muzeSolidUiDialog.loading = { hidden: '' };
          const didNotLoad = !call.attached && failureTitle;
          this.data.muzeSolidUiDialog.failureTitle = didNotLoad || '';
          this.data.muzeSolidUiDialog.message = didNotLoad
            ? 'Open it in a separate tab instead.' : error.message;
          this.data.muzeSolidUiDialog.fallback = {
            href: call.fallback || providerUrl,
            hidden: null
          };
        }
        throw error;
      }
      finally {
        // Keep a running provider visible after a routing failure: it may still
        // contain an unsaved draft. Explicit close/discard releases it later.
        if (!call.failed) {
          await this.actions.muzeSolidUiReleaseCapability(
            call,
            Boolean(call.close)
          );
        }
      }
    },
    async muzeSolidUiRunTask(call, input) {
      call.ticket = await call.broker.beginEmbedded(call.url, call.capability);
      call.attached = false;
      call.frameLoaded = false;
      call.presented = false;
      call.waitForPresentation = false;
      this.data.muzeSolidUiDialog.failureTitle = '';
      this.data.muzeSolidUiDialog.message = call.popup
        ? 'Continue in the app tab.'
        : '';
      this.data.muzeSolidUiDialog.fallback = {
        href: call.fallback,
        hidden: ''
      };
      if (call.popup) {
        this.data.muzeSolidUiDialog.loading = { hidden: '' };
        call.window = call.popup;
        call.popup.location.href = call.url;
        call.popupTimer = setInterval(() => {
          if (call.popup.closed && !call.close) {
            call.controller.abort();
            if (call.failed) {
              this.actions.run(() =>
                this.actions.muzeSolidUiReleaseCapability(call, true)
              );
            }
          }
        }, 400);
      }
      else {
        call.window = this.runtime.muzeSolidUiFrame.contentWindow;
        this.data.muzeSolidUiDialog.loading = {
          hidden: null,
          'data-muze-solid-ui-fading': null,
          'aria-hidden': null
        };
        this.data.muzeSolidUiDialog.frame = {
          src: call.url,
          hidden: null,
          inert: '',
          'aria-hidden': 'true',
          'aria-busy': 'true',
          'data-muze-solid-ui-loading': ''
        };
      }
      return call.broker.requestEmbedded(call.ticket.id, input, {
        signal: call.controller.signal
      });
    },
    muzeSolidUiWaitForTab(call) {
      return new Promise((resolve, reject) => {
        const cancel = () => {
          call.chooseTab = null;
          reject(this.api.capabilityError('Task cancelled.', 'cancelled'));
        };
        call.chooseTab = (popup) => {
          call.controller.signal.removeEventListener('abort', cancel);
          call.chooseTab = null;
          resolve(popup);
        };
        call.controller.signal.addEventListener('abort', cancel, {
          once: true
        });
        if (call.controller.signal.aborted) {
          cancel();
        }
      });
    },
    async muzeSolidUiEndConnection(call) {
      clearTimeout(call.presentationTimer);
      clearTimeout(call.fadeTimer);
      if (call.ticket) {
        const ticket = call.ticket;
        call.ticket = null;
        try {
          await call.broker.endEmbedded(ticket.id);
        }
        catch {
          // The workspace may already have released this transient instance.
        }
      }
    },
    async muzeSolidUiReleaseCapability(call, close) {
      await this.actions.muzeSolidUiEndConnection(call);
      clearInterval(call.popupTimer);
      call.popup?.close();
      if (close) {
        await this.actions.solidCloseDialog(
          this.runtime.muzeSolidUiDialog
        );
      }
      this.data.muzeSolidUiDialog.frame = { src: 'about:blank', hidden: '' };
      this.data.muzeSolidUiDialog.loading = { hidden: '' };
      this.runtime.muzeSolidUiCall = null;
    },
    async muzeSolidUiCheckCapabilityClose() {
      const call = this.runtime.muzeSolidUiCall;
      if (!call?.ticket) {
        call?.controller.abort();
        if (call?.failed) {
          await this.actions.muzeSolidUiReleaseCapability(call, true);
        }
        else {
          await this.actions.solidCloseDialog(
            this.runtime.muzeSolidUiDialog
          );
        }
        return;
      }
      let status;
      try {
        status = await call.broker.canCloseEmbedded(call.ticket.id);
      }
      catch (error) {
        if (this.runtime.muzeSolidUiCall !== call) {
          return;
        }
        this.data.muzeSolidUiDialog.message =
          'The app is not responding. Closing may discard unsaved edits.';
        this.data.muzeSolidUiDialog.discard = { hidden: null };
        return;
      }
      if (this.runtime.muzeSolidUiCall !== call) {
        return;
      }
      if (status.saving) {
        this.data.muzeSolidUiDialog.message = 'Wait for the save to finish.';
      }
      else if (!status.allowed) {
        this.data.muzeSolidUiDialog.message = '';
        this.data.muzeSolidUiDialog.discard = { hidden: null };
      }
      else {
        call.controller.abort();
        if (call.failed) {
          await this.actions.muzeSolidUiReleaseCapability(call, true);
        }
      }
    },
    muzeSolidUiCleanupCapability() {
      this.runtime.muzeSolidUiFocusObserver?.disconnect();
      const call = this.runtime.muzeSolidUiCall;
      call?.controller.abort();
      if (call?.failed) {
        this.actions.run(() =>
          this.actions.muzeSolidUiReleaseCapability(call, true)
        );
      }
      this.runtime.muzeSolidUiDialog.removeEventListener(
        'cancel',
        this.runtime.muzeSolidUiCancel
      );
      window.removeEventListener('message', this.runtime.muzeSolidUiLoad);
      this.runtime.muzeSolidUiFrame.removeEventListener(
        'load',
        this.runtime.muzeSolidUiFrameLoad
      );
    }
  }
};

var styles = "@layer component {\n  /* The sign-in recovery dialog is a solid-design frame dialog with two\n   * actions, laid out like the shared confirmation dialog. Its styles live\n   * here because not every app composes that dialog. */\n  .swb-recovery-content {\n    display: grid;\n    gap: 0.5rem;\n    padding-block-end: 0.75rem;\n  }\n  .swb-recovery-content > p {\n    margin: 0;\n    overflow-wrap: anywhere;\n  }\n  .swb-recovery-content > p:empty {\n    display: none;\n  }\n  .muze-solid-ui-recovery-actions {\n    display: flex;\n    flex-wrap: wrap;\n    gap: 0.75rem;\n    padding: 0.75rem var(--solid-inset) var(--solid-inset);\n    background: var(--solid-surface);\n  }\n  .muze-solid-ui-recovery-actions > .solid-button {\n    flex: 1 1 8.5rem;\n  }\n}\n";

const sessionRecovery = {
  styles: { 'swb-session-recovery': styles },
  behaviors: {
    muzeSolidUiRecoveryDialog(dialog) {
      const cancelled = (event) => {
        this.runtime.session?.cancelSignIn();
        // CloseWatcher can emit a non-cancellable request without prior user
        // activation. Native close then owns completion; do not queue a second
        // close that could dismiss a subsequently reopened recovery dialog.
        if (event.cancelable) {
          event.preventDefault();
          this.actions.solidCloseDialog(dialog);
        }
      };
      dialog.addEventListener('cancel', cancelled);
      return () => {
        dialog.removeEventListener('cancel', cancelled);
        this.runtime.session?.cancelSignIn();
      };
    }
  },
  commands: {
    async muzeSolidUiSignInAgain() {
      // Reserve the window in the click handler, before any asynchronous work.
      const popup = window.open(
        '',
        '_blank',
        'popup,width=520,height=720'
      );
      this.data.muzeSolidUiRecoveryButton = { disabled: '' };
      this.data.muzeSolidUiRecoveryError = '';
      try {
        if (!popup) {
          throw new Error(
            'solid-app-ui: Allow the sign-in popup, then try again.'
          );
        }
        await this.runtime.session.signIn(popup);
        this.actions.muzeSolidUiAuthenticationRestored();
        await this.actions.solidCloseDialog(
          this.runtime.root.querySelector('.muze-solid-ui-recovery-dialog')
        );
        this.actions.notify('Signed in again. Your edits are retained.');
        try {
          await this.runtime.preferences.recover(this.runtime.session);
        }
        catch (error) {
          this.actions.message(error);
        }
      }
      catch (error) {
        if (error.code !== 'cancelled') {
          this.data.muzeSolidUiRecoveryError = error.message;
        }
      }
      finally {
        popup?.close();
        this.data.muzeSolidUiRecoveryButton = { disabled: null };
      }
    },
    muzeSolidUiCancelSignIn() {
      this.runtime.session?.cancelSignIn();
      return this.actions.solidCloseDialog(
        this.runtime.root.querySelector('.muze-solid-ui-recovery-dialog')
      );
    }
  },
  actions: {
    muzeSolidUiAuthenticationRestored() {
      this.data.muzeSolidUiRecoveryVisibility = { hidden: '' };
      const error = this.runtime.messageError;
      if (error?.code === 'sign_in_required' &&
          this.data.message === readableErrorMessage(error)) {
        this.actions.message('');
      }
      this.actions.muzeSolidUiAccountStatus();
      this.runtime.host.onAuthenticationRestored?.();
    },
    muzeSolidUiSharedAuthorization() {
      const session = this.runtime.session;
      const resumed = session.useSharedAuthorization();
      const wasRequired =
        this.data.muzeSolidUiRecoveryVisibility.hidden === null;
      if (resumed) {
        this.actions.solidCloseDialog(
          this.runtime.root.querySelector('.muze-solid-ui-recovery-dialog')
        );
      }
      this.actions.muzeSolidUiAuthenticationRestored();
      if (wasRequired) {
        this.actions.run(() =>
          session.perform(() => this.runtime.preferences.recover(session), {
            interactive: false
          })
        );
      }
    },
    muzeSolidUiAuthenticationRequired({ pending, shared = false }) {
      const wasRequired =
        this.data.muzeSolidUiRecoveryVisibility.hidden === null;
      this.data.muzeSolidUiRecoveryVisibility = { hidden: null };
      this.actions.muzeSolidUiAccountStatus();
      if (!wasRequired && !shared) {
        this.actions.muzeSolidUiShareSignInRequired();
        this.actions.notify('Sign in again to continue with Solid. ' +
          'Your edits are retained.');
      }
      if (pending) {
        this.data.muzeSolidUiRecoveryError = '';
        this.actions.solidOpenDialog(
          this.runtime.root.querySelector('.muze-solid-ui-recovery-dialog')
        );
      }
    }
  }
};

var template = "<div style=\"display:contents\"><dialog class=\"solid-theme solid-form-dialog solid-frame-dialog connect-dialog muze-solid-ui-account-dialog\"\n  data-simply-behavior=\"muzeSolidUiConnectionDialog\" aria-label=\"Account\">\n  <div class=\"solid-app\">\n    <div class=\"solid-app-corner\">\n      <form method=\"dialog\">\n        <button type=\"button\" class=\"solid-corner-button\"\n          data-simply-command=\"closeConnect\" aria-label=\"Close account\">\n          <svg class=\"ds-icon ds-icon-feather solid-close-icon\" aria-hidden=\"true\">\n            <use href=\"../assets/feather-icons.svg#x\"></use>\n          </svg>\n        </button>\n      </form>\n    </div>\n    <div class=\"solid-view swb-account-stage\" data-solid-view=\"loading\"\n      data-simply-field=\"muzeSolidUiAccountView\" data-simply-transform=\"attributes\"\n      data-simply-attributes=\"data-solid-view\">\n      <iframe class=\"solid-view-frame muze-solid-ui-account-frame\"\n        title=\"Account controls\" data-simply-behavior=\"muzeSolidUiAccountFrame\"\n        data-simply-field=\"muzeSolidUiAccountFrame\" data-simply-transform=\"attributes\"\n        data-simply-attributes=\"src hidden\" src=\"about:blank\" hidden></iframe>\n      <div class=\"solid-view-loading\" role=\"status\">\n        <div class=\"solid-progress\" aria-hidden=\"true\">\n  <span class=\"solid-progress-dot\"></span><span class=\"solid-progress-dot\"></span>\n  <span class=\"solid-progress-dot\"></span><span class=\"solid-progress-dot\"></span>\n  <span class=\"solid-progress-dot\"></span>\n</div>\n\n        <p class=\"solid-status\">loading account…</p>\n      </div>\n      <div class=\"solid-alert solid-alert-error solid-view-failed\" role=\"status\">\n        <svg class=\"ds-icon ds-icon-feather solid-alert-icon\" aria-hidden=\"true\">\n          <use href=\"../assets/feather-icons.svg#alert-circle\"></use>\n        </svg>\n        <div class=\"solid-alert-body\">\n          <p class=\"solid-alert-title\">Account did not load</p>\n          <p class=\"solid-alert-text\">Your edits are kept on this device.</p>\n        </div>\n        <div class=\"solid-alert-actions\">\n          <button type=\"button\" class=\"solid-button\"\n            data-simply-command=\"connectDialog\">try again</button>\n        </div>\n      </div>\n    </div>\n  </div>\n</dialog>\n</div>";

const muzeSolidUiAccountPresenter = {
  templates: { 'muze-solid-ui-account-dialog': template },
  behaviors: {
    muzeSolidUiAccountFrame(frame) {
      const observer = new MutationObserver(() =>
        this.actions.muzeSolidUiFocusAccount()
      );
      observer.observe(frame, {
        attributes: true, attributeFilter: ['hidden']
      });
      return () => observer.disconnect();
    },
    muzeSolidUiConnectionDialog(dialog) {
      const cancel = (event) => {
        if (event.cancelable) {
          event.preventDefault();
        }
        this.commands.call('closeConnect');
      };
      dialog.addEventListener('cancel', cancel);
      return () => dialog.removeEventListener('cancel', cancel);
    }
  },
  actions: {
    muzeSolidUiInitializeAccount() {
      const frame = this.runtime.root.querySelector(
        '.muze-solid-ui-account-frame'
      );
      this.runtime.accountFrame = frame;
      this.runtime.accountUrl = new URL('../account/?dialog', location.href).href;
      this.runtime.accountListener = (event) =>
        this.actions.muzeSolidUiAttachAccount(event);
      window.addEventListener('message', this.runtime.accountListener);
      // A MessagePort cannot transfer a popup WindowProxy. Reserve it directly
      // in the trusted frame's click stack, so Metro receives a real user gesture.
      this.runtime.accountHost = {
        focusSignIn: (source) => {
          const popup = this.runtime.accountActivePopup;
          if (this.actions.muzeSolidUiAccountSource(source) && popup && !popup.closed) {
            popup.focus();
            return true;
          }
          return false;
        },
        reserveSignIn: (source) => {
          if (!this.actions.muzeSolidUiAccountSource(source) ||
              !this.runtime.accountPeer) {
            throw new Error('solid-app-ui: Account controls are unavailable.');
          }
          this.runtime.accountPopup?.close();
          this.runtime.accountPopup = window.open(
            '', '_blank', 'popup,width=520,height=720'
          );
          return Boolean(this.runtime.accountPopup);
        }
      };
      globalThis.muzeSolidUiAccountHost = this.runtime.accountHost;
    },
    muzeSolidUiAccountSource(source) {
      const frame = this.runtime.accountFrame;
      return this.runtime.dialog.open && source === frame.contentWindow &&
        frame.src === this.runtime.accountUrl;
    },
    muzeSolidUiAccountSnapshot() {
      const session = this.runtime.session;
      const profile = session?.profile
        ? this.api.readProfile(session.profile) : {};
      let onboarding = '';
      try {
        onboarding = localStorage.getItem('solid-apps.onboarding') || '';
      }
      catch {}
      return {
        owner: this.runtime.host.selectedWebId,
        signedOut: Boolean(this.runtime.accountSignedOut) ||
          (!this.runtime.host.selectedWebId && onboarding === 'signed-out'),
        webId: this.runtime.accountDraft ?? this.data.webId,
        status: this.data.muzeSolidUiAccountStatus,
        statusIcon: this.data.muzeSolidUiStatusIcon?.href || '',
        connection: this.runtime.accountConnection || 'signed-out',
        name: this.runtime.accountName || '',
        backgroundColor: profile.backgroundColor || '',
        highlightColor: profile.highlightColor || '',
        hasSession: Boolean(session),
        storage: session?.storage?.[0] || '',
        issuer: session?.issuer || '',
        controls: { hidden: this.data.logoutVisibility.hidden },
        settings: {
          designLanguage: this.runtime.settings.designLanguage,
          theme: this.runtime.settings.theme,
          textScale: this.runtime.settings.textScale,
          density: this.runtime.settings.density,
          language: this.runtime.settings.language,
          accent: this.runtime.settings.accent
        }
      };
    },
    muzeSolidUiPublishAccount() {
      this.runtime.accountPeer?.call(
        'state', this.actions.muzeSolidUiAccountSnapshot(), { timeout: 2000 }
      ).catch(() => {});
    },
    async muzeSolidUiOpenAccount() {
      this.runtime.accountPeer?.close();
      this.runtime.accountPeer = null;
      clearTimeout(this.runtime.accountLoadTimer);
      this.runtime.accountPresented = false;
      this.runtime.accountFocusRequested = false;
      this.data.muzeSolidUiAccountView = { 'data-solid-view': 'loading' };
      const generation = (this.runtime.accountGeneration || 0) + 1;
      this.runtime.accountGeneration = generation;
      // Workbench can request controls while a previous presentation is closing.
      await Promise.all([this.runtime.accountClosing, this.runtime.opening]);
      if (generation !== this.runtime.accountGeneration) {
        return;
      }
      this.data.muzeSolidUiAccountFrame = { src: 'about:blank', hidden: '' };
      this.actions.solidOpenDialog(this.runtime.dialog);
      // Commit the blank binding before reloading, including on Retry.
      await new Promise((resolve) => setTimeout(resolve, 0));
      if (generation !== this.runtime.accountGeneration) {
        return;
      }
      this.data.muzeSolidUiAccountFrame = {
        src: this.runtime.accountUrl, hidden: ''
      };
      this.runtime.accountLoadTimer = setTimeout(() => {
        if (!this.runtime.accountPresented && this.runtime.dialog.open) {
          this.data.muzeSolidUiAccountView = { 'data-solid-view': 'failed' };
        }
      }, 8000);
    },
    muzeSolidUiAttachAccount(event) {
      if (event.origin !== location.origin ||
          event.data?.type !== 'solid-apps:account-ready' ||
          !this.actions.muzeSolidUiAccountSource(event.source) ||
          this.runtime.accountPeer) {
        return;
      }
      const channel = new MessageChannel();
      const peer = new this.api.PortConnection(channel.port1,
        (method, input) => this.actions.muzeSolidUiAccountRequest(
          peer, method, input
        ));
      this.runtime.accountPeer = peer;
      event.source.postMessage(
        { type: 'solid-apps:account-port' }, location.origin, [channel.port2]
      );
    },
    muzeSolidUiFocusAccount() {
      if (!this.runtime.accountPresented ||
          this.runtime.accountFocusRequested ||
          !this.runtime.accountPeer || this.runtime.accountFrame.hidden ||
          !this.runtime.dialog.open) {
        return;
      }
      this.runtime.accountFocusRequested = true;
      this.runtime.accountPeer.call('focus', null).catch(() => {});
    },
    async muzeSolidUiAccountRequest(peer, method, input) {
      if (peer !== this.runtime.accountPeer || !this.runtime.dialog.open) {
        throw new Error('solid-app-ui: Account dialog is no longer active.');
      }
      if (method === 'ready') {
        const accounts = await this.runtime.accountIndex.listAccounts()
          .catch(() => []);
        if (peer !== this.runtime.accountPeer || !this.runtime.dialog.open) {
          return null;
        }
        return {
          ...this.actions.muzeSolidUiAccountSnapshot(),
          accounts: accounts.map(({ webId, label, backgroundColor, highlightColor }) => ({
            webId, label, pictureStyle: pictureColorStyle(backgroundColor, highlightColor)
          }))
        };
      }
      if (method === 'present') {
        // Keep the loading view until Account has rendered its first step.
        this.runtime.accountPresented = true;
        clearTimeout(this.runtime.accountLoadTimer);
        this.data.muzeSolidUiAccountView = { 'data-solid-view': 'ready' };
        this.data.muzeSolidUiAccountFrame = {
          src: this.runtime.accountUrl, hidden: null
        };
        this.actions.muzeSolidUiFocusAccount();
        return null;
      }
      if (method === 'draft' && typeof input === 'string') {
        this.runtime.accountDraft = input;
        return null;
      }
      if (method === 'close') {
        // Reply before disposing the port/frame that owns this request.
        setTimeout(() => {
          if (peer === this.runtime.accountPeer) {
            this.commands.call('closeConnect');
          }
        }, 0);
        return null;
      }
      if (method === 'local') {
        try {
          localStorage.setItem('solid-apps.onboarding', 'local');
        }
        catch {}
        setTimeout(async () => {
          if (peer === this.runtime.accountPeer) {
            await this.commands.call('closeConnect');
            this.actions.notify(
              'Working on this device. Sign in when you want your things in a pod.'
            );
          }
        }, 0);
        return null;
      }
      if (input?.owner !== this.runtime.host.selectedWebId) {
        throw new Error('solid-app-ui: Account changed. Reopen account controls.');
      }
      if (method === 'connect') {
        const popup = this.runtime.accountPopup;
        this.runtime.accountPopup = null;
        this.runtime.accountActivePopup = popup;
        if (!popup) {
          throw new Error('solid-app-ui: Allow the sign-in popup, then retry.');
        }
        try {
          const webId = this.api.accountAddress(input.webId);
          const host = this.runtime.host;
          if (host.selectedWebId && webId !== host.selectedWebId &&
              host.managed?.peer) {
            await host.managed.peer.call('account-controls', {});
            return {
              ...this.actions.muzeSolidUiAccountSnapshot(),
              feedback: 'Switch accounts in Workbench. Your edits are retained.'
            };
          }
          const previousError = this.runtime.messageError;
          if (!await this.actions.connectAccount(webId, popup)) {
            const error = this.runtime.messageError;
            return {
              ...this.actions.muzeSolidUiAccountSnapshot(),
              feedback: (error !== previousError && readableErrorMessage(error)) ||
                'Could not connect. Try again.'
            };
          }
          this.runtime.accountDraft = undefined;
          setTimeout(() => {
            if (peer === this.runtime.accountPeer) {
              this.commands.call('closeConnect');
            }
          }, 0);
        }
        finally {
          popup.close();
          this.runtime.accountActivePopup = null;
        }
      }
      else if (method === 'profile' && this.data.logoutVisibility.hidden === null) {
        if (this.actions.muzeSolidUiInProfile?.()) {
          // Profile is the page behind Account: closing Account shows it.
          setTimeout(() => {
            if (peer === this.runtime.accountPeer) {
              this.commands.call('closeConnect');
            }
          }, 0);
        }
        else {
          // Profile opens over Account; closing it returns here.
          this.commands.call('muzeSolidUiOwnProfile');
        }
      }
      else if (method === 'disconnect') {
        await this.commands.call('muzeSolidUiDisconnect');
      }
      else if (method === 'logout') {
        this.runtime.accountDraft = undefined;
        await this.commands.call('logout');
      }
      else {
        throw new Error('solid-app-ui: Unsupported account operation.');
      }
      return this.actions.muzeSolidUiAccountSnapshot();
    },
    async muzeSolidUiCloseAccount() {
      const generation = (this.runtime.accountGeneration || 0) + 1;
      this.runtime.accountGeneration = generation;
      clearTimeout(this.runtime.accountLoadTimer);
      this.runtime.accountPeer?.close();
      this.runtime.accountPeer = null;
      this.runtime.accountPopup?.close();
      this.runtime.accountActivePopup?.close();
      this.runtime.accountPopup = null;
      // Keep the focused child document until native close restores its caller.
      const closing = this.actions.solidCloseDialog(this.runtime.dialog);
      this.runtime.accountClosing = closing;
      await closing;
      if (this.runtime.accountClosing === closing) {
        this.runtime.accountClosing = null;
      }
      if (generation === this.runtime.accountGeneration) {
        this.data.muzeSolidUiAccountFrame = { src: 'about:blank', hidden: '' };
      }
    },
    muzeSolidUiCleanupAccount() {
      this.actions.muzeSolidUiCloseAccount();
      window.removeEventListener('message', this.runtime.accountListener);
      if (globalThis.muzeSolidUiAccountHost === this.runtime.accountHost) {
        delete globalThis.muzeSolidUiAccountHost;
      }
    }
  }
};

const muzeSolidUiPopoverLifecycle = {
  events: {
    muzeSolidUiFrameFocus: {
      target: 'window',
      type: 'blur',
      action: 'muzeSolidUiDismissPopoversForFrame'
    }
  },
  actions: {
    muzeSolidUiDismissPopoversForFrame() {
      // Iframe pointer events do not reach the parent's native light dismiss.
      // Wait until the browser has moved focus to the frame element.
      requestAnimationFrame(() => {
        const root = this.runtime.root;
        const focused = root.ownerDocument.activeElement;
        if (focused?.tagName !== 'IFRAME' || !root.contains(focused)) {
          return;
        }
        for (const popup of root.querySelectorAll('[popover]:popover-open')) {
          if (popup.popover === 'auto' && !popup.contains(focused)) {
            popup.hidePopover();
          }
        }
      });
    }
  }
};

var componentSources1 = { "account": { url: new URL('../authoring/account-account.entries-CLBXhTiR.js', import.meta.url).href } };

var componentSources2$1 = { "muzeSolidUiAppToolbar": { url: new URL('../authoring/app-toolbar-muzeSolidUiAppToolbar.entries-D7kbqHK_.js', import.meta.url).href } };

var componentSources3$1 = { "sessionServices": { url: new URL('../authoring/session-services-sessionServices.entries-Bg7USct0.js', import.meta.url).href } };

var componentSources4$2 = { "accountLifecycle": { url: new URL('../authoring/account-lifecycle-accountLifecycle.entries-DIKY8Rfx.js', import.meta.url).href } };

var componentSources5$1 = { "muzeSolidUiCapabilityDialog": { url: new URL('../authoring/capability-dialog-muzeSolidUiCapabilityDialog.entries-BEvty01L.js', import.meta.url).href } };

var componentSources0 = { "solidDialog": { url: new URL('../authoring/dialog-solidDialog.entries-lTYBaj6S.js', import.meta.url).href } };

var componentSources2 = { "solidListDetails": { url: new URL('../authoring/list-details-solidListDetails.entries-BF50_9CI.js', import.meta.url).href } };

var componentSources3 = { "solidDropdown": { url: new URL('../authoring/dropdown-solidDropdown.entries-D_6N8WWB.js', import.meta.url).href } };

var componentSources4$1 = { "solidToast": { url: new URL('../authoring/toast-solidToast.entries-djzL6rFL.js', import.meta.url).href } };

var componentSources5 = { "solidToolbar": { url: new URL('../authoring/toolbar-solidToolbar.entries-B4J9BybV.js', import.meta.url).href } };

var componentSources4 = { "solidDialog": componentSources0["solidDialog"], "solidListDetails": componentSources2["solidListDetails"], "solidDropdown": componentSources3["solidDropdown"], "solidToast": componentSources4$1["solidToast"], "solidToolbar": componentSources5["solidToolbar"]};

var componentSources7 = { "sessionRecovery": { url: new URL('../authoring/session-recovery-sessionRecovery.entries-DpU4u9My.js', import.meta.url).href } };

var componentSources8 = { "muzeSolidUiAccountPresenter": { url: new URL('../authoring/account-presenter-muzeSolidUiAccountPresenter.entries-CY_CiLOb.js', import.meta.url).href } };

var componentSources9 = { "muzeSolidUiPopoverLifecycle": { url: new URL('../authoring/popover-lifecycle-muzeSolidUiPopoverLifecycle.entries-UzfdLCxJ.js', import.meta.url).href } };

var sources = { "suiteAppearance": componentSources0$1["suiteAppearance"], "account": componentSources1["account"], "muzeSolidUiAppToolbar": componentSources2$1["muzeSolidUiAppToolbar"], "sessionServices": componentSources3$1["sessionServices"], "accountLifecycle": componentSources4$2["accountLifecycle"], "muzeSolidUiCapabilityDialog": componentSources5$1["muzeSolidUiCapabilityDialog"], "solidDialog": componentSources4["solidDialog"], "solidToast": componentSources4["solidToast"], "solidDropdown": componentSources4["solidDropdown"], "solidListDetails": componentSources4["solidListDetails"], "sessionRecovery": componentSources7["sessionRecovery"], "muzeSolidUiAccountPresenter": componentSources8["muzeSolidUiAccountPresenter"], "muzeSolidUiPopoverLifecycle": componentSources9["muzeSolidUiPopoverLifecycle"] };

function shell({
  acceptLaunch = false,
  embeddedContentOnly = false,
  errorToasts = false,
  toastMessages = false,
  overrides = {},
  templates = {},
  accountOptions = {},
  preferenceOptions = {}
} = {}) {
  const root = document.querySelector('#app');
  const task = new URL(location.href).searchParams.has('solid-apps-task');
  let launch = { webId: '', resource: '' };
  let addressLaunch = launch;
  let launchError = '';
  if (acceptLaunch || task) {
    try {
      let parsed = parseLaunchUrl(location.href);
      const current = new URL(location.href);
      const legacyLaunch =
        !parsed.context.webId &&
        !parsed.context.resource &&
        (current.searchParams.has('webid') ||
          current.searchParams.has('resource'));
      if (legacyLaunch) {
        parsed = parseLaunchUrl(location.href, { parameterLocation: 'query' });
        parsed = {
          context: parsed.context,
          url: launchUrl(location.href, {
            webId: parsed.context.webId,
            resource: parsed.context.resource
          })
        };
      }
      launch = parsed.context;
      addressLaunch = launch;
      // Consume task context before Metro examines the URL for OAuth responses.
      // The provider keeps the validated context in host.launch.
      const address = task ? launchUrl(parsed.url) : parsed.url;
      if (address !== location.href) {
        history.replaceState(history.state, '', address);
        addressLaunch =
          legacyLaunch && !task ? launch : { webId: '', resource: '' };
      }
    }
    catch (error) {
      launchError = error.message;
    }
  }
  const runtime = {
    root,
    errorToasts,
    toastMessages,
    acceptLaunch: acceptLaunch || task,
    addressLaunch,
    session: null,
    accountIndex: new LocalAccountIndex(),
    settings: { ...defaults },
    templates,
    preferenceOptions
  };
  const host = {
    main: root.querySelector('.swb-app-content'),
    task,
    embedded: task && window.parent !== window,
    launch,
    launchError,
    get session() {
      return runtime.session;
    },
    get connection() {
      return host.view.data.muzeSolidUiConnection;
    },
    get preferences() {
      return runtime.settings;
    },
    // Selection scopes local data; only session authorizes Pod requests.
    get selectedWebId() {
      return runtime.session?.webId || runtime.selectedWebId || '';
    },
    onConnect: null,
    onPreferences: null,
    onContext: null,
    get workspaceContext() {
      return runtime.workspaceContext;
    },
    set workspaceContext(value) {
      runtime.workspaceContext = value;
    }
  };
  runtime.host = host;
  const definition = {
    container: root.querySelector('.swb-suite-account-owner'),
    components: {
      solidDialog,
      solidDropdown,
      solidToast,
      muzeSolidUiAppToolbar,
      account: templates.account === undefined
        ? account
        : { ...account, templates: { 'suite-account': templates.account } },
      sessionServices,
      sessionRecovery,
      accountLifecycle,
      muzeSolidUiAccountPresenter,
      muzeSolidUiPopoverLifecycle,
      muzeSolidUiCapabilityDialog,
      suiteAppearance,
      ...accountOptions.components
    },
    data: {
      muzeSolidUiAppTools: [],
      muzeSolidUiAppToolbar: { hidden: '' },
      muzeSolidUiConnection: { permitsPodRequests: false },
      // Capture the app heading before its tab follows the active content.
      muzeSolidUiTitle: document.title,
      solidNotice: {
        title: '', text: '', visibility: { hidden: '' },
        action: { hidden: '' }, actionLabel: '',
        progressBar: { hidden: '', value: '0', max: '1' },
        progressDots: { hidden: '' }
      },
      muzeSolidUiEmbedded: { hidden: host.embedded ? null : '' },
      muzeSolidUiHeader: {
        'data-muze-solid-ui-content-view':
          embeddedContentOnly && host.embedded ? '' : null
      },
      muzeSolidUiMenuVisibility: { hidden: host.embedded ? '' : null },
      swbInspectVisibility: { hidden: window.top === window ? null : '' },
      muzeSolidUiDialog: {
        title: '',
        context: '',
        header: { hidden: null },
        close: { 'aria-label': 'Close dialog' },
        failureTitle: '',
        message: '',
        loading: { hidden: '' },
        loadingText: '',
        frame: { src: 'about:blank', hidden: '' },
        fallbackLabel: '',
        fallback: { href: '', hidden: '' },
        discard: { hidden: '' }
      },
      muzeSolidUiRecoveryVisibility: { hidden: '' },
      muzeSolidUiRecoveryButton: { disabled: null },
      muzeSolidUiRecoveryError: '',
      muzeSolidUiAccountView: { 'data-solid-view': 'loading' },
      muzeSolidUiAccountFrame: { src: 'about:blank', hidden: '' },
      accountName: '',
      muzeSolidUiProfileButton: { 'aria-label': 'View and edit your profile' },
      webId: launch.webId,
      logoutVisibility: { hidden: '' },
      message: launchError,
      headerMessage: errorToasts || toastMessages ? '' : launchError,
      connectButton: { disabled: null }
    },
    api: {
      PortConnection,
      readProfile,
      editProfileCapability,
      editPreferencesCapability,
      capabilityError,
      launchUrl,
      loadDocument,
      connectSession,
      accountAddress,
      authorizeProvider,
      logoutAccount,
      httpUrl,
      applyPreferences,
      preferenceConsumer,
      WorkspaceBroker,
      parseLaunchUrl,
      writeFragmentRoute,
      ManagedApp
    },
    runtime,
    ...overrides
  };
  const view = simply.app(prepareDefinition(definition));
  exposeDefinition(view, {
    ...sources,
    ...accountOptions.sources,
    account: {
      ...sources.account,
      templates: {
        'suite-account': { origin: 'packages/solid-app-ui/src/account.html' }
      }
    }
  });
  for (const name of [
    'manage',
    'message',
    'notify',
    'clearProgress',
    'run',
    'resource',
    'requireSession'
  ]) {
    host[name] = (...args) => view.actions[name](...args);
  }
  host.view = view;
  host.openAccount = () => view.actions.muzeSolidUiOpenAccount();
  host.readLocalPreferences = async () => {
    const state = await runtime.preferences.refresh();
    return { owner: state.owner, values: state.settings() };
  };
  runtime.dialog = root.querySelector('.connect-dialog');
  runtime.menu = root.querySelector('#muze-solid-ui-account-menu');
  view.actions.muzeSolidUiInitializeAccount();
  view.actions.muzeSolidUiInitializeCapability();
  host.muzeSolidUiInvoke = (...args) =>
    view.actions.muzeSolidUiInvokeCapability(...args);
  if (launchError && (errorToasts || toastMessages)) {
    view.actions.message(new Error(launchError));
  }
  view.actions.initialize();

  return host;
}

var breadcrumbs = "@layer page {\n  .solid-scrollable-breadcrumbs {\n    container-type: inline-size;\n  }\n  .solid-scrollable-breadcrumbs > ol {\n    justify-content: start;\n    overflow-x: auto;\n    scrollbar-width: none;\n  }\n  .solid-scrollable-breadcrumbs .solid-crumb {\n    max-inline-size: min(20ch, calc(100cqi - 1.25rem));\n    white-space: nowrap;\n  }\n  .solid-chevron-breadcrumbs > ol > li:not([hidden]) ~ li::before,\n  .solid-chevron-breadcrumbs.solid-crumbs-after-pod::before {\n    content: \"\";\n    flex: none;\n    inline-size: 0.375rem;\n    block-size: 0.375rem;\n    margin-inline: 0.375rem 0.5rem;\n    padding: 0;\n    border-inline-end: 1px solid var(--solid-muted);\n    border-block-start: 1px solid var(--solid-muted);\n    rotate: 45deg;\n  }\n  .solid-chevron-breadcrumbs:dir(rtl) > ol > li::before,\n  .solid-chevron-breadcrumbs.solid-crumbs-after-pod:dir(rtl)::before {\n    rotate: -45deg;\n  }\n}\n";

// Incomplete workspace text is separate from effective workspace configuration.
class PreferenceDrafts {
  constructor(owner, source) {
    this.owner = owner || '';
    this.source =
      source ||
      local.indexedDB('solid-apps-preference-drafts', {
        key: this.owner || 'anonymous'
      });
    this.work = Promise.resolve();
  }
  async open() {
    this.graph = new StateGraph(
      await this.source.load(),
      'urn:muze:preferences:drafts:'
    );
  }
  subject(workspace) {
    return named('urn:muze:preferences:draft:' + encodeURIComponent(workspace));
  }
  read(workspace, key) {
    return this.graph.one(this.subject(workspace), apps + key, 'string')?.value;
  }
  write(workspace, key, text) {
    const operation = async () => {
      await this.open();
      this.graph.set(
        this.subject(workspace),
        apps + key,
        text === undefined ? undefined : literal(text)
      );
      await this.source.save(this.graph.write());
    };
    this.work = this.work
      .catch(() => {})
      .then(() => {
        if (globalThis.navigator?.locks) {
          return navigator.locks.request(
            'preferences-drafts:' + this.owner,
            operation
          );
        }
        return operation();
      });
    return this.work;
  }
}

function simplySolid(config = {}) {
  return new SimplySolid(config)
}

class SimplySolid {
  constructor(config = {}) {
    if (!config || typeof config !== 'object') {
      throw new TypeError('simplysolid: config must be an object')
    }

    const normalized = normalizeConfig(config);

    this.solid = normalized.client ?? config.workspace?.solid ?? null;
    this.conventions = normalized.conventions;
    this.settings = normalized.settings;
    this.registrations = normalized.registrations;
    this.status = {
      state: 'idle',
      error: null,
      profile: config.profile ?? null,
      storage: normalizeStorage(config.storage),
      setup: setupStatus('unknown', normalized.conventions, normalized.registrations),
      collections: {},
      resources: {}
    };
    this.workspace = config.workspace ?? workspace({
      context: config.context,
      solid: normalized.client,
      sources: normalized.sources,
      resources: normalized.resources,
      collections: normalized.collections
    });
    this.status.resources = this.workspace.status.resources;
    this.data = Object.fromEntries(
      Object.entries(this.workspace.collections).map(([name, collection]) => [
        name,
        new SimplySolidCollection(this, name, collection)
      ])
    );

    for (const name of Object.keys(this.data)) {
      this.status.collections[name] = this.data[name].status;
    }
  }

  install(app) {
    app.solid = this;

    if (app.data && typeof app.data === 'object') {
      app.data.solid = this.status;
    }

    return this
  }

  async open(options = {}) {
    this.status.state = 'opening';
    this.status.error = null;

    try {
      await this.workspace.open(options);

      for (const handle of Object.values(this.data)) {
        handle.refresh();
      }

      this.acceptOpenedWorkspace();
      this.status.lastOpen = new Date();
      return this.data
    } catch (error) {
      this.status.state = 'error';
      this.status.error = error;
      throw error
    }
  }

  async connect(options = {}) {
    this.status.state = 'connecting';
    this.status.error = null;

    try {
      const client = options.solid;
      if (client) {
        this.solid = client;
        this.workspace.setClient(client);
      }

      const resources = connectionResources(options);
      const opened = [];
      for (const [name, descriptor] of Object.entries(resources)) {
        const part = remoteResourcePart(name, descriptor, this);
        this.workspace.add(part);
        opened.push(name);
      }

      if (options.open !== false && opened.length > 0) {
        await this.workspace.open({ resources: opened });
      }

      for (const handle of Object.values(this.data)) {
        handle.refresh();
      }

      this.acceptOpenedWorkspace();
      this.status.lastConnect = new Date();
      return this
    } catch (error) {
      this.status.state = 'error';
      this.status.error = error;
      throw error
    }
  }

  async sync(resourceOrId, options = {}) {
    this.status.state = 'syncing';
    this.status.error = null;

    try {
      const status = await this.workspace.sync(resourceOrId, options);

      for (const handle of Object.values(this.data)) {
        handle.refresh();
      }

      this.status.state = status.ok === false || status.status === 'sync-pending'
        ? this.workspace.status.resources[status.resource?.id]?.state ?? 'error'
        : 'ready';
      this.status.error = status.error ?? null;
      if (this.status.state === 'ready') this.status.lastSync = new Date();
      return status
    } catch (error) {
      this.status.state = 'error';
      this.status.error = error;
      throw error
    }
  }

  acceptOpenedWorkspace() {
    const sources = Object.values(this.workspace.status.sources);
    const localFailure = sources.find(source => source.local && source.error);
    if (localFailure || this.workspace.status.state === 'error') {
      throw localFailure?.error ?? this.workspace.status.error ?? new Error('simplysolid: workspace could not be opened')
    }
    const remoteFailure = sources.find(source => source.error);
    this.status.state = remoteFailure ? 'sync-pending' : 'ready';
    this.status.error = remoteFailure?.error ?? null;
  }

  async checkSetup() {
    if (!this.solid) {
      this.status.setup = setupStatus('unknown', this.conventions, this.registrations, {
        error: new Error('simplysolid: setup checks require a Solid API client')
      });
      return this.status.setup
    }

    const checks = [];

    for (const url of this.conventions.requiredContainers) {
      checks.push(await checkContainer(this.solid, url));
    }

    const missing = checks.filter(check => check.status === 'missing');
    const repair = checks.filter(check => check.status === 'error');
    const state = repair.length > 0 ? 'repair-needed' : missing.length > 0 ? 'setup-needed' : 'ready';

    this.status.setup = setupStatus(state, this.conventions, this.registrations, {
      checks,
      needed: missing,
      repair
    });

    return this.status.setup
  }

  async setup() {
    const setup = await this.checkSetup();

    if (setup.state === 'ready') {
      return setup
    }

    if (setup.state === 'repair-needed') {
      return setup
    }

    this.status.setup = {
      ...setup,
      state: 'creating'
    };

    const created = [];
    const repair = [];

    for (const item of setup.needed) {
      try {
        const response = await this.solid.createContainer(item.url);
        created.push({ ...item, response });
      } catch (error) {
        repair.push({ ...item, status: 'error', error });
      }
    }

    if (repair.length > 0) {
      this.status.setup = setupStatus('repair-needed', this.conventions, this.registrations, {
        created,
        repair
      });
      return this.status.setup
    }

    return this.checkSetup()
  }
}

class SimplySolidCollection {
  constructor(service, name, collection) {
    this.solid = service;
    this.name = name;
    this.collection = collection;
    this.items = [];
    this.status = {
      state: 'idle',
      error: null,
      lastSync: null,
      lastSave: null
    };
  }

  refresh() {
    this.items = this.collection.list();
    if (this.status.state === 'idle') this.status.state = 'ready';
    this.status.lastSync = new Date();
    return this.items
  }

  async open() {
    this.status.state = 'syncing';
    this.status.error = null;

    try {
      await this.solid.workspace.open(this.collection.descriptor.sources);
      this.solid.acceptOpenedWorkspace();
      this.status.state = this.solid.status.state;
      this.status.error = this.solid.status.error;
      return this.refresh()
    } catch (error) {
      this.status.state = 'error';
      this.status.error = error;
      throw error
    }
  }

  list() {
    return this.refresh()
  }

  get(id) {
    return this.collection.get(id)
  }

  async create(data = {}, options = {}) {
    return this.write('creating', async () => {
      const object = await this.collection.create(data, {
        ...options,
        save: false
      });

      if (options.save === false) {
        this.refresh();
        return object
      }

      const status = await this.collection.save(object, options);
      this.status.lastSave = status;
      if (!status.ok) throw status.error ?? new Error(`simplysolid: ${this.name} save failed: ${status.status}`, { cause: status })
      this.refresh();
      return object
    })
  }

  async update(idOrObject, changes = {}, options = {}) {
    return this.write('saving', async () => {
      const object = this.resolve(idOrObject);
      this.collection.update(object, changes);

      if (options.save === false) {
        this.refresh();
        return object
      }

      const status = await this.collection.save(object, options);
      this.status.lastSave = status;
      if (!status.ok) throw status.error ?? new Error(`simplysolid: ${this.name} save failed: ${status.status}`, { cause: status })
      this.refresh();
      return object
    })
  }

  async delete(idOrObject, options = {}) {
    return this.write('deleting', async () => {
      const object = this.resolve(idOrObject);
      const status = await this.collection.delete(object, {
        ...options,
        save: options.save ?? true
      });
      this.status.lastSave = status;
      if (!status.ok) throw status.error ?? new Error(`simplysolid: ${this.name} save failed: ${status.status}`, { cause: status })
      this.refresh();
      return status
    })
  }

  async save(idOrObject, options = {}) {
    return this.write('saving', async () => {
      const object = this.resolve(idOrObject);
      const status = await this.collection.save(object, options);
      this.status.lastSave = status;
      if (!status.ok) {
        throw status.error ?? new Error(
          `simplysolid: ${this.name} save failed: ${status.status}`,
          { cause: status }
        )
      }
      this.refresh();
      return status
    })
  }

  async saveAll() {
    return this.write('saving', async () => {
      const statuses = await this.collection.saveAll();
      this.status.lastSave = statuses;
      this.refresh();
      return statuses
    })
  }

  async write(state, fn) {
    this.status.state = state;
    this.status.error = null;

    try {
      const result = await fn();
      this.status.state = 'ready';
      return result
    } catch (error) {
      this.status.state = 'error';
      this.status.error = error;
      throw error
    }
  }

  resolve(idOrObject) {
    if (typeof idOrObject === 'string') {
      const object = this.get(idOrObject);

      if (!object) {
        throw new Error(`simplysolid: ${this.name} item ${idOrObject} was not found`)
      }

      return object
    }

    if (!idOrObject || typeof idOrObject !== 'object') {
      throw new TypeError(`simplysolid: ${this.name} item must be an object or id`)
    }

    return idOrObject
  }
}

function normalizeConfig(config) {
  if (config.workspace) {
    const conventions = setupConventions(config, {
      sources: config.workspace.sources ?? [],
      resources: config.workspace.resources ?? [],
      collections: config.workspace.collections ?? {}
    });

    return {
      client: null,
      sources: [],
      resources: [],
      collections: {},
      conventions,
      settings: settingsFor(config, conventions),
      registrations: registrationsFor(config, conventions)
    }
  }

  const client = config.solid;

  const explicitSources = config.sources ?? [];
  const explicitResources = config.resources ?? [];
  const data = config.data ?? {};
  const generatedSources = [];
  const generatedResources = [];
  const collections = {};
  const hasLocalFirstData = Object.values(data).some(descriptor => isLocalFirstDescriptor(null, descriptor, config));

  if (!client && explicitSources.length === 0 && explicitResources.length === 0 && !hasLocalFirstData) {
    throw new TypeError('simplysolid: a Solid API client, workspace, source, resource, or local-first data config is required')
  }

  for (const [name, descriptor] of Object.entries(data)) {
    const normalized = normalizeCollection(name, descriptor, config);
    collections[name] = normalized.collection;

    if (normalized.source) {
      generatedSources.push(normalized.source);
    }
    if (normalized.resource) {
      generatedResources.push(normalized.resource);
    }
  }

  const sources = [...explicitSources, ...generatedSources];
  const resources = [...explicitResources, ...generatedResources];
  const conventions = setupConventions(config, { sources});

  return {
    client,
    sources,
    resources,
    collections,
    conventions,
    settings: settingsFor(config, conventions),
    registrations: registrationsFor(config, conventions)
  }
}

function normalizeCollection(name, descriptor = {}, config = {}) {
  if (!descriptor || typeof descriptor !== 'object') {
    throw new TypeError(`simplysolid: collection ${name} must be an object`)
  }

  if (descriptor.kind === 'collection' && !descriptor.path) {
    return {
      collection: descriptor,
      source: null,
      resource: null
    }
  }

  if (isLocalFirstDescriptor(name, descriptor, config)) {
    const resourceId = descriptor.resourceId ?? descriptor.resource ?? descriptor.source ?? name;
    const resource$1 = resource(resourceId, {
      scalarPredicates: descriptor.scalarPredicates ?? [],
      ownedPredicates: descriptor.ownedPredicates ?? [],
      baseURI: descriptor.baseURI,
      prefixes: descriptor.prefixes,
      local: localSourceForResource(name, descriptor, config),
      remote: remoteSourceForResource(name, descriptor, config, resourceId)
    });

    return {
      source: null,
      resource: resource$1,
      collection: collection({
        ...descriptor,
        sources: descriptor.sources ?? [resourceId],
        createIn: descriptor.createIn ?? resourceId
      })
    }
  }

  const source = descriptor.path
    ? sourceFromPath(name, descriptor, config)
    : null;
  const sourceId = descriptor.source ?? source?.id;
  const sources = descriptor.sources ?? (sourceId ? [sourceId] : []);
  const createIn = descriptor.createIn ?? sourceId ?? sources[0];

  return {
    source,
    resource: null,
    collection: collection({
      ...descriptor,
      sources,
      createIn
    })
  }
}

function isLocalFirstDescriptor(_name, descriptor = {}, config = {}) {
  if (!descriptor || typeof descriptor !== 'object') {
    return false
  }

  return Boolean(
    descriptor.local
    || descriptor.localFirst
    || (
      config.localFirst
      && (
        descriptor.kind === 'resource'
        || descriptor.resource === true
        || (descriptor.path && !String(descriptor.path).endsWith('/'))
      )
    )
  )
}

function localSourceForResource(name, descriptor = {}, config = {}) {
  const localConfig = descriptor.local === true
    ? {}
    : descriptor.local ?? {};

  if (localConfig?.workspacePart === 'source') {
    return localConfig
  }

  const databaseName = localConfig.indexedDB
    ?? config.local?.indexedDB
    ?? slugFrom(config.app?.slug ?? config.app?.id ?? defaultAppId());

  return local.indexedDB(databaseName, {
    ...localConfig,
    id: localConfig.id ?? `${descriptor.resourceId ?? descriptor.resource ?? descriptor.source ?? name}:local`,
    key: localConfig.key ?? name,
    prefixes: localConfig.prefixes ?? descriptor.prefixes,
    turtle: localConfig.turtle,
    indexedDB: localConfig.indexedDBFactory
  })
}

function remoteSourceForResource(name, descriptor = {}, config = {}, resourceId = name) {
  if (descriptor.remote === false) {
    return null
  }

  const remoteConfig = descriptor.remote === true
    ? {}
    : descriptor.remote ?? {};

  if (remoteConfig?.workspacePart === 'source') {
    return remoteConfig
  }

  const url = remoteConfig.url
    ?? remoteConfig.resourceUrl
    ?? (descriptor.path && firstStorage(config.storage) ? new URL(descriptor.path, firstStorage(config.storage)).href : null);

  if (!url) {
    return null
  }

  return solid.resource(url, {
    id: remoteConfig.id ?? descriptor.remoteSource ?? `${resourceId}:solid`,
    readOnly: Boolean(remoteConfig.readOnly ?? descriptor.readOnly),
    shape: remoteConfig.shape ?? descriptor.shape ?? null,
    load: remoteConfig.load ?? descriptor.load,
    save: remoteConfig.save ?? descriptor.save,
    options: remoteConfig.options ?? descriptor.options ?? {},
    writeOptions: remoteConfig.writeOptions ?? descriptor.writeOptions
  })
}

function connectionResources(options = {}) {
  if (options.resourceUrl) {
    return {
      [options.resource ?? options.name ?? 'default']: {
        ...options,
        url: options.resourceUrl
      }
    }
  }

  return options.resources ?? options.data ?? {}
}

function remoteResourcePart(name, descriptor = {}, service) {
  const config = typeof descriptor === 'string'
    ? { url: descriptor }
    : descriptor;
  const resourceId = config.resourceId ?? config.resource ?? name;
  const url = config.url
    ?? config.resourceUrl
    ?? (config.path && firstStorage(service.status.storage) ? new URL(config.path, firstStorage(service.status.storage)).href : null);

  if (!url) {
    throw new TypeError(`simplysolid: connected resource ${name} needs a url, resourceUrl, or path`)
  }

  return resource(resourceId, {
    remote: solid.resource(url, {
      id: config.id ?? config.source ?? `${resourceId}:solid`,
      readOnly: Boolean(config.readOnly),
      shape: config.shape ?? null,
      load: config.load,
      save: config.save,
      options: config.options ?? {},
      writeOptions: config.writeOptions
    })
  })
}

function sourceFromPath(name, descriptor, config) {
  const storage = firstStorage(config.storage);

  if (!storage) {
    throw new TypeError(`simplysolid: collection ${name} uses path but no storage root was configured`)
  }

  const url = new URL(descriptor.path, storage).href;
  const options = {
    id: descriptor.source ?? name,
    readOnly: Boolean(descriptor.readOnly),
    shape: descriptor.shape ?? null,
    options: descriptor.options ?? {},
    writeOptions: descriptor.writeOptions
  };

  return descriptor.kind === 'resource' || descriptor.resource === true || !url.endsWith('/')
    ? solid.resource(url, options)
    : solid.container(url, options)
}

function normalizeStorage(storage) {
  if (!storage) {
    return []
  }

  if (Array.isArray(storage)) {
    return storage.map(storageUrl)
  }

  return [storageUrl(storage)]
}

function firstStorage(storage) {
  return normalizeStorage(storage)[0] ?? null
}

function storageUrl(storage) {
  const url = typeof storage === 'string' ? storage : storage?.url ?? storage?.id;
  return url && !String(url).endsWith('/') ? `${url}/` : url
}

function setupConventions(config, normalized) {
  const storage = firstStorage(config.storage);
  const appId = config.app?.id ?? config.id ?? defaultAppId();
  const appSlug = config.app?.slug ?? config.slug ?? slugFrom(appId);
  const appStorage = ensureSlash(config.appStorage ?? config.setup?.appStorage ?? (
    storage ? new URL(`apps/${appSlug}/`, storage).href : null
  ));
  const settingsUrl = config.settings?.url ?? config.setup?.settingsUrl ?? (
    appStorage ? new URL('settings.ttl', appStorage).href : null
  );
  const sourceContainers = (normalized.sources ?? [])
    .filter(source => source.kind === 'container')
    .map(source => source.url);
  const requiredContainers = unique([
    appStorage,
    ...sourceContainers,
    ...(config.setup?.containers ?? [])
  ].filter(Boolean).map(ensureSlash));

  return {
    appId,
    appSlug,
    appStorage,
    settingsUrl,
    requiredContainers
  }
}

function settingsFor(config, conventions) {
  return {
    url: conventions.settingsUrl,
    data: config.settings?.data ?? {},
    shape: config.settings?.shape ?? null
  }
}

function registrationsFor(config, conventions) {
  if (config.registrations) {
    return config.registrations
  }

  const data = config.data ?? {};

  return Object.entries(data)
    .map(([name, descriptor]) => {
      const forClass = descriptor.shape?.for;
      if (!forClass) {
        return null
      }

      const sourceUrl = descriptor.path && conventions.appStorage
        ? new URL(descriptor.path, firstStorage(config.storage)).href
        : descriptor.url ?? null;

      return {
        collection: name,
        forClass,
        instanceContainer: sourceUrl?.endsWith('/') ? sourceUrl : null,
        instance: sourceUrl && !sourceUrl.endsWith('/') ? sourceUrl : null,
        private: descriptor.private ?? true,
        registered: false
      }
    })
    .filter(Boolean)
}

function setupStatus(state, conventions, registrations, options = {}) {
  return {
    state,
    needed: options.needed ?? [],
    repair: options.repair ?? [],
    checks: options.checks ?? [],
    created: options.created ?? [],
    error: options.error ?? null,
    appStorage: conventions.appStorage,
    settingsUrl: conventions.settingsUrl,
    registrations
  }
}

async function checkContainer(client, url) {
  try {
    const response = await client.head(url);
    const status = response?.status ?? 200;

    if (status === 404) {
      return { url, status: 'missing', response }
    }

    if (status >= 400) {
      return { url, status: 'error', response }
    }

    return { url, status: 'ready', response }
  } catch (error) {
    const status = error.cause?.status ?? error.response?.status;

    if (status === 404) {
      return { url, status: 'missing', error }
    }

    return { url, status: 'error', error }
  }
}

function defaultAppId() {
  const location = globalThis.location?.href;

  if (!location) {
    return 'app'
  }

  const url = new URL(location);
  url.hash = '';
  return url.href
}

function slugFrom(value) {
  const input = String(value);
  let source = input;

  try {
    const url = new URL(input);
    source = url.pathname.split('/').filter(Boolean).at(-1) ?? url.hostname;
  } catch {
    source = input;
  }

  return source
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '') || 'app'
}

function ensureSlash(url) {
  return url && !String(url).endsWith('/') ? `${url}/` : url
}

function unique(values) {
  return [...new Set(values)]
}

(globalThis.simply ??= {}).solid = simplySolid;

// One native RDF resource with an IndexedDB replica; shared by both people apps.
async function openCollection(
  name,
  { scalarPredicates = [], indexedDBFactory, localKey = name } = {}
) {
  const service = simply.solid({
    context: oldm.context({ prefixes }),
    localFirst: true,
    app: { slug: 'solid-apps' },
    data: {
      [name]: {
        kind: 'resource',
        local: { indexedDB: 'solid-apps', key: localKey, indexedDBFactory },
        prefixes,
        scalarPredicates
      }
    }
  });
  await service.open();
  return {
    service,
    localKey,
    collection: service.data[name],
    async connect(session, url) {
      await service.connect({
        solid: session.solid,
        resources: { [name]: { url } }
      });
      const status = await service.sync(name);
      if (status?.ok === false || status?.status === 'sync-pending') {
        throw new Error('collection: Synchronization is pending. Local changes are retained.');
      }
      return status;
    },
    async sync() {
      return service.sync(name);
    },
    pending() {
      return service.status.resources;
    }
  };
}
function isPerson(node) {
  const personTypes = [
    'http://www.w3.org/2006/vcard/ns#Individual',
    'http://xmlns.com/foaf/0.1/Person',
    'https://schema.org/Person',
    'http://schema.org/Person'
  ];
  if (personTypes.some((type) => [].concat(node.a || []).includes(type))) {
    return true;
  }
  const fullName = 'http://www.w3.org/2006/vcard/ns#fn';
  const nameProperty = node.graph?.propertyName(fullName) ?? fullName;
  return node[nameProperty] !== undefined;
}

// Earlier releases used origin-wide collection keys with no recorded owner.
// Only an explicit recovery action may associate that data with a selected app.
async function recoverCollection(name, localKey) {
  if (name === localKey) {
    throw new Error('collection: Choose an isolated destination for recovery.');
  }
  const source = local.indexedDB('solid-apps', { key: name });
  const destination = local.indexedDB('solid-apps', { key: localKey });
  const previous = await source.load();
  if (!previous) {
    throw new Error('collection: No previous device collection was found.');
  }
  const graph = new StateGraph(await destination.load());
  const recovered = new StateGraph(previous);
  const occupied = new Set(
    graph.quads
      .flatMap((quad) => [quad.subject, quad.object])
      .filter((term) => term.termType === 'BlankNode')
      .map((term) => term.id)
  );
  const blanks = new Map();
  function remap(term) {
    if (term.termType !== 'BlankNode') {
      return term;
    }
    if (!blanks.has(term.id)) {
      let id = 'recovered' + blanks.size;
      while (occupied.has(id)) {
        id += 'x';
      }
      occupied.add(id);
      blanks.set(term.id, { ...term, id });
    }
    return blanks.get(term.id);
  }
  for (const quad of recovered.quads) {
    const next = {
      ...quad,
      subject: remap(quad.subject),
      object: remap(quad.object)
    };
    if (
      !graph.quads.some(
        (existing) =>
          sameTerm(existing.subject, next.subject) &&
          sameTerm(existing.predicate, next.predicate) &&
          sameTerm(existing.object, next.object)
      )
    ) {
      graph.quads.push(next);
    }
  }
  await destination.save(graph.write());
}

export { solidToast as A, solidConfirm as B, announcePreferences as C, PreferenceState as D, shortcutMetadataEndpoint as E, recoverCollection as F, openCollection as G, providerCapabilities as H, requireSingleReference as I, applyProfileEdits as J, contactWebIds as K, scalarPredicates as L, validProfileInput as M, contactSortKey as N, contactListLabel as O, PreferenceDrafts as P, isPerson as Q, defaults as R, accentPalette as S, setDesignLanguage as T, solidTheme as U, profileInitials as a, profileLabel as b, colourTiles as c, defaultProfileActions as d, readProfile as e, fields as f, addressFields as g, getInspectorPresentation as h, requestInspectorWindow as i, setInspectorPresentation as j, componentSources0$1 as k, openInspector as l, applyPreferences as m, normalizeHex as n, otherSavedNames as o, pictureColorStyle as p, suiteAppearance as q, readAddresses as r, solidListDetails as s, shell as t, solidDropdown as u, solidToolbar as v, solidDialog as w, breadcrumbs as x, componentSources4 as y, readableErrorMessage as z };
//# sourceMappingURL=ui.js.map
