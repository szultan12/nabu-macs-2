import vm from 'node:vm';
import fs from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

export const root = new URL('../custom_components/nabu_macs/www/', import.meta.url);
export const tick = async () => { for (let i = 0; i < 20; i++) await Promise.resolve(); };
export const deferred = () => {
    let resolve, reject;
    const promise = new Promise((yes, no) => { resolve = yes; reject = no; });
    return { promise, resolve, reject };
};
export function clock() {
    let id = 0;
    const tasks = new Map();
    return {
        tasks,
        setTimeout(fn, delay) { tasks.set(++id, { fn, delay }); return id; },
        clearTimeout(key) { tasks.delete(key); },
        async next() {
            const entry = tasks.entries().next().value;
            if (!entry) return;
            tasks.delete(entry[0]);
            await entry[1].fn(); await tick();
        },
        async drain() { for (let i = 0; tasks.size && i < 30; i++) await this.next(); }
    };
}
export function element() {
    return {
        style: { setProperty() {}, removeProperty() {} }, classList: { add() {}, remove() {}, toggle() {} },
        hidden: false, innerHTML: '', setAttribute() {}, removeAttribute() {},
        addEventListener() {}, removeEventListener() {}, getAttribute() { return null; }
    };
}
export async function harness(extraMocks = {}, globals = {}) {
    const time = clock();
    const listeners = new Map();
    const window = {
        location: { origin: 'http://ha.test', search: '' },
        addEventListener(type, fn) {
            if (!listeners.has(type)) listeners.set(type, new Set());
            listeners.get(type).add(fn);
        },
        removeEventListener(type, fn) { listeners.get(type)?.delete(fn); },
        postMessage() {},
    };
    window.parent = {};
    const messages = element();
    const document = {
        scripts: [], body: element(), documentElement: element(),
        querySelector() { return null; },
        getElementById(id) { return id === 'messages' ? messages : null; },
        createElement: element,
    };
    class HTMLElement {
        constructor() { this.style = {}; }
        closest() { return null; }
        attachShadow() {
            const iframe = { ...element(), contentWindow: { postMessage() {} } };
            const thumb = element();
            return this.shadowRoot = { ...element(), querySelector: s => s === 'iframe' ? iframe : thumb };
        }
        dispatchEvent(event) { this.lastEvent = event; }
    }
    const context = vm.createContext({
        URL, URLSearchParams, console, window, document, HTMLElement,
        CustomEvent: class { constructor(type, options) { this.type = type; Object.assign(this, options); } },
        location: { search: '' },
        setTimeout: time.setTimeout, clearTimeout: time.clearTimeout,
        ...globals,
    });
    const mocks = {
        'shared/debugger.js': { createDebugger: () => () => {}, setDebugOverride() {} },
        ...extraMocks,
    };
    const cache = new Map();
    const links = new Map();
    function load(url) {
        const key = url.href;
        if (cache.has(key)) return cache.get(key);
        const pending = create(url);
        cache.set(key, pending);
        return pending;
    }
    async function create(url) {
        const key = url.href;
        const relative = fileURLToPath(url).replaceAll('\\', '/').split('/www/')[1];
        const mock = mocks[relative];
        let module;
        if (mock) {
            module = new vm.SyntheticModule(Object.keys(mock), function () {
                for (const [key, value] of Object.entries(mock)) this.setExport(key, value);
            }, { context, identifier: key });
        } else {
            module = new vm.SourceTextModule(await fs.readFile(url, 'utf8'), {
                context, identifier: key,
                initializeImportMeta(meta) { meta.url = key; },
                importModuleDynamically: async (specifier, owner) => {
                    const dependency = await load(new URL(specifier, owner.identifier));
                    await link(dependency);
                    if (dependency.status === 'linked') await dependency.evaluate();
                    return dependency;
                },
            });
        }
        return module;
    }
    async function link(module) {
        if (module.status === 'unlinked' && !links.has(module.identifier)) {
            links.set(module.identifier, module.link((specifier, owner) => load(new URL(specifier, owner.identifier))));
        }
        await links.get(module.identifier);
    }
    return {
        time, window, document, messages, context, listeners,
        async import(path) {
            const module = await load(new URL(path, root));
            await link(module);
            if (module.status === 'linked') await module.evaluate();
            return module.namespace;
        },
        emit(payload, source = window.parent) {
            for (const handler of listeners.get('message') || []) handler({ data: payload, source, origin: window.location.origin });
        }
    };
}
