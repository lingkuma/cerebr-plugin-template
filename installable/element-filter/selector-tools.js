const PREFERRED_ATTRS = ['data-testid', 'data-test', 'data-qa', 'name', 'aria-label', 'role', 'title', 'alt'];
export const COMMON_EXCLUDE_SELECTORS = ['nav', 'header', 'footer', 'aside', '[role="navigation"]', '.sidebar', '.ads', '.advertisement', '.promo', '.toc', '.breadcrumbs'];

function escapeCss(value) {
    if (globalThis.CSS?.escape) return globalThis.CSS.escape(String(value));
    return String(value).replace(/[^a-zA-Z0-9_-]/g, (char) => `\\${char}`);
}

function cleanText(value) {
    return String(value ?? '').replace(/\s+/g, ' ').trim();
}

function isVisible(element) {
    if (!(element instanceof Element)) return false;
    const rect = element.getBoundingClientRect();
    if (!rect.width || !rect.height) return false;
    const style = window.getComputedStyle(element);
    return style.visibility !== 'hidden' && style.display !== 'none';
}

function stableClassList(element) {
    return [...element.classList]
        .filter((name) => /^[a-zA-Z][-_a-zA-Z0-9]{0,40}$/.test(name) && !/[0-9]{3,}/.test(name))
        .slice(0, 2);
}

function buildSegment(element) {
    const tag = element.tagName.toLowerCase();
    if (element.id && document.querySelectorAll(`#${escapeCss(element.id)}`).length === 1) return `#${escapeCss(element.id)}`;
    for (const attr of PREFERRED_ATTRS) {
        const value = cleanText(element.getAttribute(attr));
        if (!value || value.length > 60) continue;
        const segment = `${tag}[${attr}="${escapeCss(value)}"]`;
        if (document.querySelectorAll(segment).length === 1) return segment;
    }
    const classes = stableClassList(element);
    if (classes.length) {
        const segment = `${tag}.${classes.map(escapeCss).join('.')}`;
        if (document.querySelectorAll(segment).length === 1) return segment;
    }
    const siblings = [...(element.parentElement?.children ?? [])].filter((node) => node.tagName === element.tagName);
    return `${tag}:nth-of-type(${Math.max(siblings.indexOf(element) + 1, 1)})`;
}

function cloneWithoutNoise(element) {
    const clone = element.cloneNode(true);
    clone.querySelectorAll(COMMON_EXCLUDE_SELECTORS.join(',')).forEach((node) => node.remove());
    return clone;
}

function getSiblingIndex(element) {
    const siblings = [...(element.parentElement?.children ?? [])].filter((node) => node.tagName === element.tagName);
    return Math.max(siblings.indexOf(element) + 1, 1);
}

export function buildStableSelector(element) {
    if (!(element instanceof Element)) return '';
    const chain = [];
    let current = element;
    while (current && current !== document.documentElement) {
        chain.unshift(buildSegment(current));
        const selector = chain.join(' > ');
        try {
            if (document.querySelectorAll(selector).length === 1) return selector;
        } catch {}
        current = current.parentElement;
    }
    return chain.join(' > ');
}

export function buildXPath(element) {
    if (!(element instanceof Element)) return '';
    if (element.id && document.querySelectorAll(`#${escapeCss(element.id)}`).length === 1) {
        return `//*[@id=${JSON.stringify(element.id)}]`;
    }
    const segments = [];
    let current = element;
    while (current && current.nodeType === Node.ELEMENT_NODE) {
        segments.unshift(`${current.tagName.toLowerCase()}[${getSiblingIndex(current)}]`);
        current = current.parentElement;
        if (current === document.documentElement) {
            segments.unshift('html[1]');
            break;
        }
    }
    return `/${segments.join('/')}`;
}

export function findElementByXPath(xpath) {
    if (!xpath) return null;
    try {
        return document.evaluate(xpath, document, null, XPathResult.FIRST_ORDERED_NODE_TYPE, null).singleNodeValue;
    } catch {
        return null;
    }
}

export function buildElementFingerprint(element) {
    if (!(element instanceof Element)) return null;
    return {
        tag: element.tagName.toLowerCase(),
        textSample: cleanText(element.innerText || element.textContent).slice(0, 120),
        classNames: stableClassList(element),
        childCount: element.children.length,
        selector: buildStableSelector(element),
    };
}

export function findElementByFingerprint(fingerprint) {
    if (!fingerprint?.tag) return null;
    const candidates = [...document.querySelectorAll(fingerprint.tag)].filter(isVisible).slice(0, 300);
    let best = null;
    let bestScore = -1;
    for (const candidate of candidates) {
        let score = 0;
        const text = cleanText(candidate.innerText || candidate.textContent);
        if (fingerprint.textSample && text.includes(fingerprint.textSample.slice(0, 48))) score += 50;
        if (fingerprint.selector && buildStableSelector(candidate) === fingerprint.selector) score += 35;
        const classes = stableClassList(candidate);
        score += fingerprint.classNames.filter((name) => classes.includes(name)).length * 12;
        score -= Math.min(Math.abs((candidate.children?.length ?? 0) - (fingerprint.childCount ?? 0)), 10) * 2;
        if (score > bestScore) {
            best = candidate;
            bestScore = score;
        }
    }
    return bestScore >= 20 ? best : null;
}

export function inspectSelector(selector) {
    if (!selector) return { selector: '', count: 0, score: 0, flags: ['empty'] };
    try {
        const count = document.querySelectorAll(selector).length;
        const flags = [];
        if (selector.includes('#')) flags.push('id');
        if (selector.includes('data-') || selector.includes('aria-') || selector.includes('[role=')) flags.push('attr');
        if (selector.includes(':nth-of-type')) flags.push('nth');
        if (selector.includes('.')) flags.push('class');
        const score = Math.max(5, Math.min(100, 50 + (count === 1 ? 25 : -20) + (flags.includes('id') ? 20 : 0) + (flags.includes('attr') ? 12 : 0) - (flags.includes('nth') ? 18 : 0) - Math.max(0, selector.split('>').length - 4) * 4));
        return { selector, count, score, flags };
    } catch {
        return { selector, count: 0, score: 0, flags: ['invalid'] };
    }
}

export function describeElement(element) {
    if (!(element instanceof Element)) return '未选择';
    const tag = element.tagName.toLowerCase();
    const id = element.id ? `#${element.id}` : '';
    const classes = stableClassList(element).map((name) => `.${name}`).join('');
    return `${tag}${id}${classes}`;
}

export function getElementPath(element, limit = 5) {
    const items = [];
    let current = element;
    while (current instanceof Element && items.length < limit) {
        items.unshift(describeElement(current));
        current = current.parentElement;
    }
    return items;
}

export function getChildCandidates(element, limit = 4) {
    if (!(element instanceof Element)) return [];
    return [...element.children]
        .filter((child) => isVisible(child))
        .map((child, index) => ({ index, label: describeElement(child), textLength: cleanText(child.innerText || child.textContent).length, childCount: child.children.length }))
        .sort((left, right) => (right.textLength - left.textLength) || (right.childCount - left.childCount))
        .slice(0, limit);
}

export function getChildByIndex(element, index) {
    return element?.children?.[Number(index)] ?? null;
}

export function pickChild(element) {
    const candidate = getChildCandidates(element, 1)[0];
    return candidate ? getChildByIndex(element, candidate.index) : null;
}

export function getElementText(element, limit = 12000) {
    if (!(element instanceof Element)) return '';
    const clone = cloneWithoutNoise(element);
    return cleanText(clone.innerText || clone.textContent).slice(0, limit);
}

export function getElementMetrics(element) {
    const text = getElementText(element, 60000);
    return { text, textLength: text.length, childCount: element?.children?.length ?? 0 };
}

export function getHighlightRect(element) {
    if (!(element instanceof Element)) return null;
    const rect = element.getBoundingClientRect();
    return { top: Math.max(rect.top, 0), left: Math.max(rect.left, 0), width: Math.max(rect.width, 0), height: Math.max(rect.height, 0) };
}

export function isPickerOwned(node) {
    return node instanceof Element && Boolean(node.closest('[data-cerebr-picker-owned="true"]'));
}
