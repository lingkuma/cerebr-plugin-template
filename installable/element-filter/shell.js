const PLUGIN_ID = 'template.shell.element-filter';
const PAGE_ID = `${PLUGIN_ID}:manager`;
const CMD = 'element-filter';
let refreshSettings = async () => {};

function ruleSection(rule, activeRuleId) {
    return {
        kind: 'card',
        title: rule.label || '未命名规则',
        description: rule.id === activeRuleId ? '当前启用规则' : '已保存规则',
        body: [
            { kind: 'text', text: `CSS: ${rule.selector || '-'}`, tone: 'muted' },
            { kind: 'text', text: `XPath: ${rule.xpath || '-'}`, tone: 'muted' },
            {
                kind: 'actions',
                actions: [
                    { id: `apply:${rule.id}`, label: rule.id === activeRuleId ? '已启用' : '启用', variant: rule.id === activeRuleId ? 'primary' : 'secondary' },
                    { id: `delete:${rule.id}`, label: '删除', variant: 'secondary' },
                ],
            },
        ],
    };
}

function buildPageModel(state) {
    return {
        id: PAGE_ID,
        title: 'Element Filter',
        subtitle: '管理网页筛选规则并打开页面选择器',
        viewStateKey: `${state.activeHost}:${state.activeRuleId || 'none'}:${state.rules.length}:${state.status}`,
        view: {
            sections: [
                {
                    kind: 'card',
                    title: '概览',
                    variant: state.status === '已连接' ? 'highlight' : 'default',
                    body: [
                        {
                            kind: 'stats',
                            items: [
                                { label: '状态', value: state.status, tone: state.status === '已连接' ? 'success' : 'warning' },
                                { label: '当前页面', value: state.activeHost || '未识别', tone: 'primary' },
                                { label: '规则数', value: String(state.rules.length), tone: 'muted' },
                            ],
                        },
                        { kind: 'note', icon: 'ℹ️', tone: state.status === '已连接' ? 'primary' : 'warning', title: '说明', text: state.message },
                        {
                            kind: 'actions',
                            actions: [
                                { id: 'refresh', label: '刷新', variant: 'secondary' },
                                { id: 'open-picker', label: '打开页面选择器', variant: 'primary' },
                                { id: 'clear-active', label: '停用当前规则', variant: 'secondary' },
                                { id: 'close', label: '关闭', variant: 'secondary' },
                            ],
                        },
                    ],
                },
                ...(state.rules.length
                    ? state.rules.map((rule) => ruleSection(rule, state.activeRuleId))
                    : [{ kind: 'card', title: '当前站点规则', body: [{ kind: 'note', icon: '🧭', tone: 'muted', title: '还没有规则', text: '请先点击“打开页面选择器”，切回网页后选择目标元素并保存。' }] }]),
            ],
        },
    };
}

export default {
    id: PLUGIN_ID,
    displayName: 'Element Filter',
    setup(api) {
        const state = { activeHost: '', hostCount: 0, activeRuleId: null, rules: [], status: '等待加载', message: '请先安装 background + page companion。' };
        let pageOpen = false;

        const syncPage = async () => {
            if (!pageOpen) return;
            await api.shell.updatePage(buildPageModel(state));
        };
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
            await syncPage();
        };
        refreshSettings = refresh;

        const handleAction = async (actionId) => {
            try {
                if (actionId === 'refresh') return refresh('已刷新设置状态');
                if (actionId === 'open-picker') {
                    const result = await api.bridge.send('background', `${CMD}.open-picker`, { source: 'settings-menu', host: state.activeHost || '' });
                    return refresh(result?.ok ? '已通知目标网页打开选择器，请切回网页操作。' : result?.message || '当前没有可用网页标签页，无法打开选择器');
                }
                if (actionId === 'close') { pageOpen = false; return api.shell.closePage('button'); }
                if (!state.activeHost) return refresh('当前没有可管理的网页站点。');
                if (actionId === 'clear-active') {
                    await api.bridge.send('background', `${CMD}.set-active`, { host: state.activeHost, ruleId: null });
                    return refresh('已停用当前站点规则');
                }
                if (actionId.startsWith('apply:')) {
                    await api.bridge.send('background', `${CMD}.set-active`, { host: state.activeHost, ruleId: actionId.slice(6) });
                    return refresh('已启用规则');
                }
                if (actionId.startsWith('delete:')) {
                    await api.bridge.send('background', `${CMD}.delete-rule`, { host: state.activeHost, ruleId: actionId.slice(7) });
                    return refresh('已删除规则');
                }
            } catch {
                state.message = '操作失败，请确认 page/background companion 已安装且可用。';
                await syncPage();
            }
        };

        const stopMenuActions = api.shell.onMenuAction((event) => {
            if (event?.itemId !== 'page') return;
            pageOpen = true;
            void refresh().then(() => api.shell.openPage(buildPageModel(state)));
        });
        const stopPageEvents = api.shell.onPageEvent((event) => {
            if (event?.type === 'action' && event?.actionId) void handleAction(event.actionId);
            if (event?.type === 'close') pageOpen = false;
        });

        api.shell.setMenuItems([{ id: 'page', label: 'Element Filter', icon: '🧩', title: 'Open the Element Filter manager', order: 60 }]);
        void refresh();
        return () => {
            if (refreshSettings === refresh) refreshSettings = async () => {};
            pageOpen = false;
            stopMenuActions?.();
            stopPageEvents?.();
            api.shell.clearMenuItems();
            void api.shell.closePage('plugin-stop');
        };
    },
    async onBridgeMessage(message) {
        if (message?.command === `${CMD}.state-changed`) await refreshSettings('规则已同步更新');
    },
};
