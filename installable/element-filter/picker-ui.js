function createButton(label, action, accent = false) {
    const button = document.createElement('button');
    button.type = 'button';
    button.dataset.action = action;
    button.textContent = label;
    button.style.cssText = [
        'border:1px solid rgba(148,163,184,0.28)',
        `background:${accent ? 'rgba(59,130,246,0.92)' : 'rgba(15,23,42,0.78)'}`,
        'color:#f8fafc',
        'border-radius:10px',
        'padding:8px 10px',
        'font-size:12px',
        'cursor:pointer',
    ].join(';');
    return button;
}

function renderBreadcrumbList(items = []) {
    if (!items.length) return '<div style="color:#64748b">暂无祖先路径</div>';
    return items.map((item) => `<button type="button" data-action="ancestor-pick" data-value="${item.stepsUp}" style="margin:4px 6px 0 0;border:1px solid rgba(148,163,184,.18);background:rgba(15,23,42,.56);color:${item.active ? '#93c5fd' : '#e2e8f0'};border-radius:999px;padding:5px 8px;font-size:11px;cursor:pointer">${item.label}</button>`).join('');
}

function renderCandidateList(items = []) {
    if (!items.length) return '<div style="color:#64748b">暂无可选子层</div>';
    return items.map((item) => `<button type="button" data-action="child-pick" data-value="${item.index}" style="width:100%;margin-top:6px;text-align:left;border:1px solid rgba(148,163,184,.18);background:rgba(15,23,42,.56);color:#e2e8f0;border-radius:10px;padding:8px;cursor:pointer"><div>${item.label}</div><div style="margin-top:4px;font-size:11px;color:#94a3b8">${item.textLength} 字 / ${item.childCount} 个子节点</div></button>`).join('');
}

function renderRuleList(items = [], activeRuleId = null) {
    if (!items.length) return '<div style="color:#64748b">当前站点尚未保存规则</div>';
    return items.map((item) => `<div style="margin-top:6px;border:1px solid rgba(148,163,184,.16);border-radius:12px;padding:8px;background:${item.id === activeRuleId ? 'rgba(59,130,246,.18)' : 'rgba(15,23,42,.4)'}"><div style="font-size:12px">${item.label}</div><div style="margin-top:4px;font-size:11px;color:#93c5fd">CSS: ${item.selector}</div><div style="margin-top:2px;font-size:11px;color:#64748b">XPath: ${item.xpath || '-'}</div><div style="margin-top:6px;display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:6px"><button type="button" data-action="rule-apply" data-value="${item.id}" style="border:1px solid rgba(148,163,184,.16);background:rgba(15,23,42,.76);color:#e2e8f0;border-radius:8px;padding:6px;cursor:pointer">启用</button><button type="button" data-action="rule-rename" data-value="${item.id}" style="border:1px solid rgba(148,163,184,.16);background:rgba(30,41,59,.86);color:#e2e8f0;border-radius:8px;padding:6px;cursor:pointer">重命名</button><button type="button" data-action="rule-delete" data-value="${item.id}" style="border:1px solid rgba(248,113,113,.26);background:rgba(127,29,29,.34);color:#fecaca;border-radius:8px;padding:6px;cursor:pointer">删除</button></div></div>`).join('');
}

export function createPickerUI(onAction) {
    const overlay = document.createElement('div');
    overlay.dataset.cerebrPickerOwned = 'true';
    overlay.setAttribute('data-cerebr-picker-owned', 'true');
    overlay.style.cssText = 'position:fixed;pointer-events:none;z-index:2147483646;border:2px solid #38bdf8;background:rgba(56,189,248,.12);border-radius:8px;box-shadow:0 0 0 99999px rgba(15,23,42,.08);display:none';

    const badge = document.createElement('div');
    badge.dataset.cerebrPickerOwned = 'true';
    badge.setAttribute('data-cerebr-picker-owned', 'true');
    badge.style.cssText = 'position:fixed;pointer-events:none;z-index:2147483647;padding:4px 8px;background:#0f172a;color:#f8fafc;border-radius:999px;font-size:11px;display:none;max-width:60vw;white-space:nowrap;overflow:hidden;text-overflow:ellipsis';

    const panel = document.createElement('section');
    panel.dataset.cerebrPickerOwned = 'true';
    panel.setAttribute('data-cerebr-picker-owned', 'true');
    panel.style.cssText = 'font-family:ui-sans-serif,system-ui,sans-serif;width:380px;max-height:78vh;overflow:auto;background:rgba(2,6,23,.92);color:#e2e8f0;border:1px solid rgba(148,163,184,.2);border-radius:16px;padding:14px;box-shadow:0 20px 50px rgba(2,6,23,.35);backdrop-filter:blur(10px)';
    panel.innerHTML = '<div style="display:flex;justify-content:space-between;align-items:center;gap:8px"><strong>Element Filter</strong><span data-role="status" style="font-size:11px;color:#93c5fd">待机</span></div><div data-role="controls" style="margin-top:10px;display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px"></div><div style="margin-top:12px;font-size:12px;line-height:1.55"><div data-role="element">元素：未选择</div><div style="margin-top:6px;color:#94a3b8">祖先面包屑</div><div data-role="breadcrumbs"></div><div data-role="selector" style="margin-top:6px;color:#cbd5e1">CSS：-</div><div data-role="xpath" style="margin-top:6px;color:#94a3b8">XPath：-</div><div data-role="metrics" style="margin-top:6px;color:#94a3b8">文本：0 字 / 子元素：0</div><div data-role="preview" style="margin-top:6px;color:#fcd34d">命中：0 / 稳定性：0</div><div data-role="snippet" style="margin-top:6px;color:#bfdbfe">预览：-</div><div data-role="message" style="margin-top:6px;color:#86efac">准备就绪</div></div><div style="margin-top:12px"><div style="font-size:11px;color:#94a3b8">子层候选</div><div data-role="children" style="margin-top:6px"></div></div><div style="margin-top:12px"><div style="font-size:11px;color:#94a3b8">当前站点规则</div><div data-role="rules" style="margin-top:6px"></div></div>';
    const controls = panel.querySelector('[data-role="controls"]');
    [
        createButton('开始选择', 'toggle-pick', true),
        createButton('上一级', 'parent'),
        createButton('进入最佳子层', 'child'),
        createButton('导入内容', 'import'),
        createButton('保存新规则', 'save', true),
        createButton('停用规则', 'clear-active'),
    ].forEach((button) => controls.appendChild(button));

    panel.addEventListener('click', (event) => {
        const target = event.target.closest('[data-action]');
        const action = target?.dataset?.action;
        if (action) onAction(action, target?.dataset?.value ?? null);
    });

    document.documentElement.append(overlay, badge);

    return {
        element: panel,
        dispose() {
            overlay.remove();
            badge.remove();
            panel.remove();
        },
        update(state) {
            panel.querySelector('[data-role="status"]').textContent = state.statusLabel;
            panel.querySelector('[data-role="element"]').textContent = `元素：${state.elementLabel}`;
            panel.querySelector('[data-role="breadcrumbs"]').innerHTML = renderBreadcrumbList(state.breadcrumbItems);
            panel.querySelector('[data-role="selector"]').textContent = `CSS：${state.selector || '-'}`;
            panel.querySelector('[data-role="xpath"]').textContent = `XPath：${state.xpath || '-'}`;
            panel.querySelector('[data-role="metrics"]').textContent = `文本：${state.textLength} 字 / 子元素：${state.childCount}`;
            panel.querySelector('[data-role="preview"]').textContent = state.previewLabel;
            panel.querySelector('[data-role="snippet"]').textContent = state.snippetLabel;
            panel.querySelector('[data-role="message"]').textContent = state.messageLabel;
            panel.querySelector('[data-role="children"]').innerHTML = renderCandidateList(state.childCandidates);
            panel.querySelector('[data-role="rules"]').innerHTML = renderRuleList(state.rules, state.activeRuleId);
            panel.querySelector('[data-action="toggle-pick"]').textContent = state.active ? '停止选择' : '重新选择';
            overlay.style.display = state.rect ? 'block' : 'none';
            badge.style.display = state.rect ? 'block' : 'none';
            if (state.rect) {
                overlay.style.top = `${state.rect.top}px`;
                overlay.style.left = `${state.rect.left}px`;
                overlay.style.width = `${state.rect.width}px`;
                overlay.style.height = `${state.rect.height}px`;
                badge.style.top = `${Math.max(state.rect.top - 30, 8)}px`;
                badge.style.left = `${state.rect.left}px`;
                badge.textContent = state.elementLabel;
            }
        },
    };
}
