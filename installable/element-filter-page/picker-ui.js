function btn(label, action, value = '', accent = false) {
    return `<button type="button" data-action="${action}" data-value="${value}" style="border:1px solid rgba(148,163,184,.18);background:${accent ? 'rgba(59,130,246,.92)' : 'rgba(15,23,42,.72)'};color:#e2e8f0;border-radius:10px;padding:7px 9px;font-size:12px;cursor:pointer">${label}</button>`;
}

export function createPickerUI(onAction) {
    const overlay = document.createElement('div');
    overlay.dataset.elementFilterOwned = 'true';
    overlay.setAttribute('data-element-filter-owned', 'true');
    overlay.style.cssText = 'position:fixed;pointer-events:none;z-index:2147483646;border:2px solid #38bdf8;background:rgba(56,189,248,.12);border-radius:10px;display:none';
    const badge = document.createElement('div');
    badge.dataset.elementFilterOwned = 'true';
    badge.setAttribute('data-element-filter-owned', 'true');
    badge.style.cssText = 'position:fixed;pointer-events:none;z-index:2147483647;background:#0f172a;color:#f8fafc;padding:4px 8px;border-radius:999px;font-size:11px;display:none;max-width:50vw;overflow:hidden;text-overflow:ellipsis;white-space:nowrap';
    const launcher = document.createElement('button');
    launcher.type = 'button';
    launcher.dataset.elementFilterOwned = 'true';
    launcher.setAttribute('data-element-filter-owned', 'true');
    launcher.setAttribute('data-action', 'toggle-panel');
    launcher.style.cssText = 'position:fixed;right:16px;bottom:16px;z-index:2147483647;border:1px solid rgba(148,163,184,.18);background:rgba(59,130,246,.96);color:#eff6ff;border-radius:999px;padding:10px 12px;font:600 12px ui-sans-serif,system-ui,sans-serif;cursor:pointer;box-shadow:0 12px 30px rgba(15,23,42,.35)';
    launcher.textContent = 'Element Filter';
    const panel = document.createElement('section');
    panel.dataset.elementFilterOwned = 'true';
    panel.setAttribute('data-element-filter-owned', 'true');
    panel.style.cssText = 'position:fixed;right:16px;bottom:64px;z-index:2147483647;width:360px;max-height:78vh;overflow:auto;background:rgba(2,6,23,.94);color:#e2e8f0;border:1px solid rgba(148,163,184,.16);border-radius:16px;padding:14px;font-family:ui-sans-serif,system-ui,sans-serif;box-shadow:0 20px 50px rgba(2,6,23,.35);display:none';
    panel.innerHTML = `<div style="display:flex;justify-content:space-between;align-items:center"><strong>Element Filter</strong><span data-role="status" style="font-size:11px;color:#93c5fd">待机</span></div><div data-role="actions" style="display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px;margin-top:10px">${btn('开始选择','pick','',true)}${btn('上一级','parent')}${btn('最佳子层','child')}${btn('导入内容','import')}${btn('保存规则','save','',true)}${btn('关闭面板','close')}</div><div style="margin-top:10px;font-size:12px;line-height:1.55"><div data-role="element">元素：未选择</div><div data-role="selector" style="margin-top:6px;color:#cbd5e1">CSS：-</div><div data-role="xpath" style="margin-top:6px;color:#94a3b8">XPath：-</div><div data-role="metrics" style="margin-top:6px;color:#94a3b8">文本：0 字 / 子元素：0</div><div data-role="message" style="margin-top:6px;color:#86efac">请从设置页打开选择器，或直接点击右下角按钮。</div></div><div style="margin-top:10px"><div style="font-size:11px;color:#94a3b8">子层候选</div><div data-role="children" style="margin-top:6px"></div></div>`;
    const onClick = (event) => {
        const target = event.target.closest('[data-action]');
        if (target) onAction(target.dataset.action, target.dataset.value || '');
    };
    panel.addEventListener('click', onClick);
    launcher.addEventListener('click', onClick);
    document.documentElement.append(overlay, badge, launcher, panel);
    return {
        dispose() { overlay.remove(); badge.remove(); launcher.remove(); panel.remove(); },
        update(state) {
            panel.style.display = state.visible ? 'block' : 'none';
            launcher.textContent = state.picking ? '选择中…' : state.visible ? '隐藏 Filter' : 'Element Filter';
            panel.querySelector('[data-role="status"]').textContent = state.status;
            panel.querySelector('[data-role="element"]').textContent = `元素：${state.label}`;
            panel.querySelector('[data-role="selector"]').textContent = `CSS：${state.selector || '-'}`;
            panel.querySelector('[data-role="xpath"]').textContent = `XPath：${state.xpath || '-'}`;
            panel.querySelector('[data-role="metrics"]').textContent = `文本：${state.textLength} 字 / 子元素：${state.childCount}`;
            panel.querySelector('[data-role="message"]').textContent = state.message;
            panel.querySelector('[data-action="pick"]').textContent = state.picking ? '停止选择' : '开始选择';
            panel.querySelector('[data-role="children"]').innerHTML = state.children.length
                ? state.children.map((item) => `<button type="button" data-action="child-pick" data-value="${item.index}" style="width:100%;margin-top:6px;text-align:left;border:1px solid rgba(148,163,184,.18);background:rgba(15,23,42,.56);color:#e2e8f0;border-radius:10px;padding:8px;cursor:pointer">${item.label}<div style="margin-top:4px;font-size:11px;color:#94a3b8">${item.textLength} 字</div></button>`).join('')
                : '<div style="color:#64748b">暂无候选子层</div>';
            overlay.style.display = state.rect ? 'block' : 'none';
            badge.style.display = state.rect ? 'block' : 'none';
            if (state.rect) {
                overlay.style.top = `${state.rect.top}px`; overlay.style.left = `${state.rect.left}px`; overlay.style.width = `${state.rect.width}px`; overlay.style.height = `${state.rect.height}px`;
                badge.style.top = `${Math.max(state.rect.top - 30, 8)}px`; badge.style.left = `${state.rect.left}px`; badge.textContent = state.label;
            }
        },
    };
}
