import { definePlugin } from '/src/plugin/shared/define-plugin.js';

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

async function currentHost(browser) {
    try {
        const tab = await browser.getCurrentTab();
        return new URL(tab?.url || '').host || '';
    } catch {
        return '';
    }
}

async function broadcast(ctx, host, bucket) {
    await ctx.bridge.broadcast('page', `${CMD}.state-changed`, { host, bucket });
    await ctx.bridge.broadcast('shell', `${CMD}.state-changed`, { host, bucket });
}

export default definePlugin({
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
});
