function readAll(storageKey) {
    try {
        return JSON.parse(localStorage.getItem(storageKey) || '{}');
    } catch {
        return {};
    }
}

function writeAll(storageKey, value) {
    localStorage.setItem(storageKey, JSON.stringify(value));
}

function normalizeBucket(bucket) {
    return {
        activeRuleId: bucket?.activeRuleId ?? null,
        items: Array.isArray(bucket?.items) ? bucket.items : [],
    };
}

export function getRuleBucket(storageKey, host) {
    return normalizeBucket(readAll(storageKey)[host]);
}

export function saveRule(storageKey, host, rule) {
    const all = readAll(storageKey);
    const bucket = normalizeBucket(all[host]);
    const items = bucket.items.filter((item) => item.id !== rule.id);
    items.unshift(rule);
    all[host] = {
        activeRuleId: rule.id,
        items: items.slice(0, 8),
    };
    writeAll(storageKey, all);
    return all[host];
}

export function removeRule(storageKey, host, ruleId) {
    const all = readAll(storageKey);
    const bucket = normalizeBucket(all[host]);
    const items = bucket.items.filter((item) => item.id !== ruleId);
    if (!items.length) {
        delete all[host];
    } else {
        all[host] = {
            activeRuleId: bucket.activeRuleId === ruleId ? items[0]?.id ?? null : bucket.activeRuleId,
            items,
        };
    }
    writeAll(storageKey, all);
    return normalizeBucket(all[host]);
}

export function setActiveRule(storageKey, host, ruleId = null) {
    const all = readAll(storageKey);
    const bucket = normalizeBucket(all[host]);
    if (!bucket.items.length) {
        delete all[host];
    } else {
        all[host] = {
            activeRuleId: ruleId,
            items: bucket.items,
        };
    }
    writeAll(storageKey, all);
    return normalizeBucket(all[host]);
}

export function updateRule(storageKey, host, ruleId, updater) {
    const all = readAll(storageKey);
    const bucket = normalizeBucket(all[host]);
    const items = bucket.items.map((item) => (item.id === ruleId ? { ...item, ...updater(item) } : item));
    all[host] = {
        activeRuleId: bucket.activeRuleId,
        items,
    };
    writeAll(storageKey, all);
    return normalizeBucket(all[host]);
}

export function buildRuleLabel(rule) {
    if (!rule) return '未命名规则';
    return `${rule.label || rule.selector} · S${rule.score ?? 0}`;
}
