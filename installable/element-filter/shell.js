import { definePlugin } from '/src/plugin/shared/define-plugin.js';
import { createSettingsUI } from './shell-ui.js';

const PLUGIN_ID = 'template.shell.element-filter';
const CMD = 'element-filter';
let refreshSettings = async () => {};

export default definePlugin({
    id: PLUGIN_ID,
    displayName: 'Element Filter',
    setup(api) {
        let ui = null;
        let slotHandle = null;
        const state = { activeHost: '', hostCount: 0, activeRuleId: null, rules: [], status: '等待加载', message: '请先安装 background + page companion。' };

        const sync = () => ui?.update({ ...state });
        const refresh = async (message = '') => {
            try {
                const overview = await api.bridge.send('background', `${CMD}.get-overview`, {});
                state.activeHost = overview?.activeHost ?? '';
                state.hostCount = overview?.hosts?.length ?? 0;
                state.activeRuleId = overview?.bucket?.activeRuleId ?? null;
                state.rules = overview?.bucket?.items ?? [];
                state.status = '已连接';
                state.message = message || '设置页已连接到 background。';
            } catch {
                state.status = '未连接';
                state.message = '未检测到 background companion，请一并安装 element-filter-background 与 element-filter-page。';
                state.activeHost = '';
                state.hostCount = 0;
                state.activeRuleId = null;
                state.rules = [];
            }
            sync();
        };
        refreshSettings = refresh;

        const onAction = async (action, value) => {
            try {
                if (action === 'refresh') return refresh('已刷新设置状态');
                if (action === 'open-picker') {
                    await api.bridge.send('page', `${CMD}.open-picker`, { source: 'settings' });
                    return refresh('已通知网页打开选择器，请切回网页操作。');
                }
                if (!state.activeHost) return refresh('当前没有可管理的网页站点。');
                if (action === 'clear-active') {
                    await api.bridge.send('background', `${CMD}.set-active`, { host: state.activeHost, ruleId: null });
                    return refresh('已停用当前站点规则');
                }
                if (action === 'apply') {
                    await api.bridge.send('background', `${CMD}.set-active`, { host: state.activeHost, ruleId: value });
                    return refresh('已启用规则');
                }
                if (action === 'delete') {
                    await api.bridge.send('background', `${CMD}.delete-rule`, { host: state.activeHost, ruleId: value });
                    return refresh('已删除规则');
                }
                if (action === 'rename') {
                    const target = state.rules.find((rule) => rule.id === value);
                    const label = window.prompt('请输入规则名称', target?.label || target?.selector || '');
                    if (label == null) return refresh('已取消重命名');
                    await api.bridge.send('background', `${CMD}.rename-rule`, { host: state.activeHost, ruleId: value, label });
                    return refresh('已重命名规则');
                }
            } catch {
                state.message = '操作失败，请确认 page/background companion 已安装且可用。';
                sync();
            }
        };

        slotHandle = api.ui.mountSlot('shell.settings.section', () => ((ui = createSettingsUI(onAction)), sync(), ui));
        refresh();
        return () => {
            if (refreshSettings === refresh) refreshSettings = async () => {};
            slotHandle?.dispose?.();
            ui?.dispose?.();
        };
    },
    async onBridgeMessage(message) {
        if (message?.command === `${CMD}.state-changed`) await refreshSettings('规则已同步更新');
    },
});
