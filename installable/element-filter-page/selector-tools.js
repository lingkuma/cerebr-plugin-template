const NOISE = ['nav', 'header', 'footer', 'aside', '[role="navigation"]', '.sidebar', '.ads', '.advertisement', '.promo', '.toc', '.breadcrumbs'];

const esc = (value) => globalThis.CSS?.escape ? CSS.escape(String(value)) : String(value).replace(/[^a-zA-Z0-9_-]/g, (char) => `\\${char}`);
const text = (value) => String(value ?? '').replace(/\s+/g, ' ').trim();
const visible = (element) => element instanceof Element && element.getBoundingClientRect().width > 0 && element.getBoundingClientRect().height > 0 && getComputedStyle(element).display !== 'none' && getComputedStyle(element).visibility !== 'hidden';
const classes = (element) => [...element.classList].filter((name) => /^[a-zA-Z][-_a-zA-Z0-9]{0,40}$/.test(name) && !/[0-9]{3,}/.test(name)).slice(0, 2);
const siblingIndex = (element) => Math.max([...(element.parentElement?.children ?? [])].filter((node) => node.tagName === element.tagName).indexOf(element) + 1, 1);

function segment(element) {
    const tag = element.tagName.toLowerCase();
    if (element.id && document.querySelectorAll(`#${esc(element.id)}`).length === 1) return `#${esc(element.id)}`;
    for (const attr of ['data-testid', 'data-test', 'data-qa', 'name', 'aria-label', 'role', 'title']) {
        const value = text(element.getAttribute(attr));
        if (!value || value.length > 60) continue;
        const next = `${tag}[${attr}="${esc(value)}"]`;
        if (document.querySelectorAll(next).length === 1) return next;
    }
    const picked = classes(element);
    if (picked.length) {
        const next = `${tag}.${picked.map(esc).join('.')}`;
        if (document.querySelectorAll(next).length === 1) return next;
    }
    return `${tag}:nth-of-type(${siblingIndex(element)})`;
}

export function buildSelector(element) {
    if (!(element instanceof Element)) return '';
    const chain = [];
    for (let current = element; current && current !== document.documentElement; current = current.parentElement) {
        chain.unshift(segment(current));
        const selector = chain.join(' > ');
        try { if (document.querySelectorAll(selector).length === 1) return selector; } catch {}
    }
    return chain.join(' > ');
}

export function buildXPath(element) {
    if (!(element instanceof Element)) return '';
    if (element.id && document.querySelectorAll(`#${esc(element.id)}`).length === 1) return `//*[@id=${JSON.stringify(element.id)}]`;
    const parts = [];
    for (let current = element; current && current.nodeType === Node.ELEMENT_NODE; current = current.parentElement) {
        parts.unshift(`${current.tagName.toLowerCase()}[${siblingIndex(current)}]`);
        if (current.parentElement === document.documentElement) { parts.unshift('html[1]'); break; }
    }
    return `/${parts.join('/')}`;
}

export function findByXPath(xpath) {
    try { return xpath ? document.evaluate(xpath, document, null, XPathResult.FIRST_ORDERED_NODE_TYPE, null).singleNodeValue : null; } catch { return null; }
}

export function fingerprint(element) {
    return !(element instanceof Element) ? null : { tag: element.tagName.toLowerCase(), text: text(element.innerText || element.textContent).slice(0, 80), classes: classes(element), childCount: element.children.length };
}

export function findByFingerprint(fp) {
    if (!fp?.tag) return null;
    let best = null; let score = -1;
    for (const node of [...document.querySelectorAll(fp.tag)].filter(visible).slice(0, 300)) {
        let next = 0; const nodeText = text(node.innerText || node.textContent);
        if (fp.text && nodeText.includes(fp.text.slice(0, 32))) next += 50;
        next += fp.classes.filter((name) => classes(node).includes(name)).length * 12;
        next -= Math.min(Math.abs(node.children.length - (fp.childCount ?? 0)), 8) * 2;
        if (next > score) { best = node; score = next; }
    }
    return score >= 20 ? best : null;
}

export function findByRule(rule) {
    try { return document.querySelector(rule?.selector || ''); } catch {}
    return findByXPath(rule?.xpath) ?? findByFingerprint(rule?.fingerprint) ?? null;
}

export function elementLabel(element) {
    return !(element instanceof Element) ? '未选择' : `${element.tagName.toLowerCase()}${element.id ? `#${element.id}` : ''}${classes(element).map((name) => `.${name}`).join('')}`;
}

export function childChoices(element) {
    return !(element instanceof Element) ? [] : [...element.children].filter(visible).map((child, index) => ({ index, label: elementLabel(child), textLength: text(child.innerText || child.textContent).length })).sort((a, b) => b.textLength - a.textLength).slice(0, 4);
}

export function cleanText(element, limit = 12000) {
    if (!(element instanceof Element)) return '';
    const clone = element.cloneNode(true); clone.querySelectorAll(NOISE.join(',')).forEach((node) => node.remove());
    return text(clone.innerText || clone.textContent).slice(0, limit);
}

export const parentOf = (element) => element?.parentElement ?? null;
export const childByIndex = (element, index) => element?.children?.[Number(index)] ?? null;
export const bestChild = (element) => childByIndex(element, childChoices(element)[0]?.index);
export const rectOf = (element) => !(element instanceof Element) ? null : ((rect) => ({ top: Math.max(rect.top, 8), left: Math.max(rect.left, 8), width: rect.width, height: rect.height }))(element.getBoundingClientRect());
export const metricsOf = (element) => ({ text: cleanText(element, 50000), textLength: cleanText(element, 50000).length, childCount: element?.children?.length ?? 0 });
export const owned = (node) => node instanceof Element && Boolean(node.closest('[data-element-filter-owned="true"]'));
