const PLUGIN_ID = 'template.background.element-filter';
const STORAGE_KEY = `${PLUGIN_ID}:rules`;
const CMD = 'element-filter';

function norm(bucket) {
    return { activeRuleId: bucket?.activeRuleId ?? null, items: Array.isArray(bucket?.items) ? bucket.items : [] };
}

async function readAll(storage) {
    const data = await storage.get(STORAGE_KEY);
    return data?.[STORAGE_KEY] ?? {};
}

async function writeAll(storage, all) {
    await storage.set({ [STORAGE_KEY]: all });
    return all;
}

async function currentTab(browser) {
    try {
        const tab = await browser.getCurrentTab();
        if (tab?.id != null) return tab;
    } catch {}
    try {
        const tabs = await browser.queryTabs({ active: true, currentWindow: true });
        return Array.isArray(tabs) ? tabs[0] ?? null : null;
    } catch {
        return null;
    }
}

async function queryTabsSafe(browser, query = {}) {
    try {
        const tabs = await browser.queryTabs(query);
        return Array.isArray(tabs) ? tabs : [];
    } catch {
        return [];
    }
}

function parseUrl(value) {
    try {
        return new URL(String(value || ''));
    } catch {
        return null;
    }
}

function isSupportedPageUrl(value) {
    const url = parseUrl(value);
    return ['http:', 'https:'].includes(url?.protocol || '');
}

async function findTargetTab(browser, preferredHost = '') {
    const direct = await currentTab(browser);
    const directHost = parseUrl(direct?.url)?.host || '';
    if (direct?.id != null && isSupportedPageUrl(direct?.url) && (!preferredHost || directHost === preferredHost)) {
        return direct;
    }

    const activeTabs = await queryTabsSafe(browser, { active: true, currentWindow: true });
    const supportedActive = activeTabs.filter((tab) => isSupportedPageUrl(tab?.url));
    const matchedActive = supportedActive.find((tab) => (parseUrl(tab?.url)?.host || '') === preferredHost);
    if (matchedActive) return matchedActive;
    if (supportedActive[0]) return supportedActive[0];

    const allTabs = await queryTabsSafe(browser, {});
    const supportedTabs = allTabs.filter((tab) => isSupportedPageUrl(tab?.url));
    const matchedTab = supportedTabs.find((tab) => (parseUrl(tab?.url)?.host || '') === preferredHost);
    return matchedTab ?? null;
}

async function currentHost(browser) {
    try {
        const tab = await currentTab(browser);
        return parseUrl(tab?.url)?.host || '';
    } catch {
        return '';
    }
}

async function broadcast(ctx, host, bucket) {
    await ctx.bridge.broadcast('page', `${CMD}.state-changed`, { host, bucket });
    await ctx.bridge.broadcast('shell', `${CMD}.state-changed`, { host, bucket });
}

export default {
    id: PLUGIN_ID,
    displayName: 'Element Filter Background',
    setup() {},
    async onBridgeMessage(message, ctx) {
        const command = message?.command;
        const payload = message?.payload ?? {};
        const all = await readAll(ctx.storage);
        if (command === `${CMD}.get-overview`) {
            const host = await currentHost(ctx.browser);
            return { activeHost: host, hosts: Object.keys(all).sort(), bucket: norm(all[host]) };
        }
        if (command === `${CMD}.open-picker`) {
            const preferredHost = String(payload.host || '').trim();
            const tab = await findTargetTab(ctx.browser, preferredHost);
            const tabId = Number(tab?.id);
            const tabUrl = String(tab?.url || '');
            if (!Number.isFinite(tabId)) {
                return { ok: false, message: preferredHost ? `没有找到站点 ${preferredHost} 对应的可用网页标签页。` : '当前没有可用网页标签页，无法打开选择器。' };
            }
            if (!isSupportedPageUrl(tabUrl)) {
                return { ok: false, tabId, message: `当前目标页不是普通网页（${tabUrl || 'unknown'}），请选择 http/https 页面后再打开选择器。` };
            }
            try {
                await ctx.bridge.sendToTab(tabId, 'page', `${CMD}.open-picker`, payload);
                return { ok: true, tabId, host: parseUrl(tabUrl)?.host || '' };
            } catch {
                return { ok: false, tabId, message: '目标网页标签页尚未连接 page 插件，请先刷新该网页并确认已加载 element-filter-page。' };
            }
        }
        if (command === `${CMD}.get-bucket`) {
            return { host: payload.host || '', bucket: norm(all[payload.host]) };
        }
        if (command === `${CMD}.save-rule`) {
            const host = payload.host || '';
            const bucket = norm(all[host]);
            const items = bucket.items.filter((item) => item.id !== payload.rule.id);
            all[host] = { activeRuleId: payload.rule.id, items: [payload.rule, ...items].slice(0, 12) };
            await writeAll(ctx.storage, all);
            await broadcast(ctx, host, all[host]);
            return { host, bucket: all[host] };
        }
        if (command === `${CMD}.set-active`) {
            const host = payload.host || '';
            all[host] = { ...norm(all[host]), activeRuleId: payload.ruleId ?? null };
            await writeAll(ctx.storage, all);
            await broadcast(ctx, host, all[host]);
            return { host, bucket: all[host] };
        }
        if (command === `${CMD}.delete-rule`) {
            const host = payload.host || '';
            const bucket = norm(all[host]);
            const items = bucket.items.filter((item) => item.id !== payload.ruleId);
            all[host] = { activeRuleId: bucket.activeRuleId === payload.ruleId ? items[0]?.id ?? null : bucket.activeRuleId, items };
            if (!items.length) delete all[host];
            await writeAll(ctx.storage, all);
            await broadcast(ctx, host, norm(all[host]));
            return { host, bucket: norm(all[host]) };
        }
        if (command === `${CMD}.rename-rule`) {
            const host = payload.host || '';
            const bucket = norm(all[host]);
            all[host] = { ...bucket, items: bucket.items.map((item) => item.id === payload.ruleId ? { ...item, label: String(payload.label || '').trim() || item.label, updatedAt: new Date().toISOString() } : item) };
            await writeAll(ctx.storage, all);
            await broadcast(ctx, host, all[host]);
            return { host, bucket: all[host] };
        }
        return null;
    },
};
