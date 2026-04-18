function btn(label, action, value = '', accent = false) {
    return `<button type="button" data-action="${action}" data-value="${value}" style="border:1px solid rgba(148,163,184,.18);background:${accent ? 'rgba(59,130,246,.92)' : 'rgba(15,23,42,.72)'};color:#e2e8f0;border-radius:10px;padding:7px 10px;font-size:12px;cursor:pointer">${label}</button>`;
}

function ruleCard(rule, activeRuleId) {
    return `<div style="margin-top:8px;border:1px solid rgba(148,163,184,.16);border-radius:12px;padding:10px;background:${rule.id === activeRuleId ? 'rgba(59,130,246,.14)' : 'rgba(15,23,42,.35)'}"><div style="font-size:12px;font-weight:600">${rule.label}</div><div style="margin-top:4px;font-size:11px;color:#93c5fd">${rule.selector || '-'}</div><div style="margin-top:4px;font-size:11px;color:#64748b">XPath: ${rule.xpath || '-'}</div><div style="margin-top:8px;display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:6px">${btn('启用', 'apply', rule.id, true)}${btn('重命名', 'rename', rule.id)}${btn('删除', 'delete', rule.id)}</div></div>`;
}

export function createSettingsUI(onAction) {
    const panel = document.createElement('section');
    panel.style.cssText = 'font-family:ui-sans-serif,system-ui,sans-serif;padding:14px;border:1px solid rgba(148,163,184,.16);border-radius:16px;background:rgba(15,23,42,.3);display:flex;flex-direction:column;gap:10px';
    panel.innerHTML = '<div style="display:flex;justify-content:space-between;align-items:center;gap:8px"><strong>Element Filter</strong><span data-role="status" style="font-size:11px;color:#93c5fd">等待加载</span></div><div data-role="summary" style="font-size:12px;color:#cbd5e1">-</div><div style="display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px" data-role="actions"></div><div><div style="font-size:11px;color:#94a3b8">当前站点规则</div><div data-role="rules" style="margin-top:6px"></div></div><div data-role="message" style="font-size:12px;color:#86efac">请先安装 background + page companion。</div>';
    const actions = panel.querySelector('[data-role="actions"]');
    [
        btn('刷新', 'refresh', '', true),
        btn('打开页面选择器', 'open-picker'),
        btn('停用当前规则', 'clear-active'),
        btn('重新读取当前页', 'refresh')
    ].forEach((html) => actions.insertAdjacentHTML('beforeend', html));
    panel.addEventListener('click', (event) => {
        const target = event.target.closest('[data-action]');
        if (target) onAction(target.dataset.action, target.dataset.value || '');
    });
    return {
        element: panel,
        dispose() { panel.remove(); },
        update(state) {
            panel.querySelector('[data-role="status"]').textContent = state.status;
            panel.querySelector('[data-role="summary"]').textContent = `当前页面：${state.activeHost || '未识别'} ｜ 已保存站点：${state.hostCount}`;
            panel.querySelector('[data-role="rules"]').innerHTML = state.rules.length
                ? state.rules.map((rule) => ruleCard(rule, state.activeRuleId)).join('')
                : '<div style="margin-top:6px;color:#64748b">当前站点还没有规则，点击“打开页面选择器”后去网页里选元素。</div>';
            panel.querySelector('[data-role="message"]').textContent = state.message;
        },
    };
}
