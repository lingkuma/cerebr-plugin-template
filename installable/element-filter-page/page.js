import { definePlugin } from '/src/plugin/shared/define-plugin.js';
import { createPickerUI } from './picker-ui.js';
import { bestChild, buildSelector, buildXPath, childByIndex, childChoices, cleanText, elementLabel, findByRule, fingerprint, metricsOf, owned, parentOf, rectOf } from './selector-tools.js';

const PLUGIN_ID = 'template.page.element-filter';
const CMD = 'element-filter';
const runtime = { api: null, ui: null, bucket: { activeRuleId: null, items: [] }, extractor: null, visible: false, picking: false, current: null, message: '请从设置页打开选择器。' };

function activeRule() { return runtime.bucket.items.find((item) => item.id === runtime.bucket.activeRuleId) ?? null; }
function choose(element, lock = false, message = '已更新当前元素') { if (element instanceof Element) runtime.current = element; if (lock) runtime.picking = false; runtime.message = message; syncUI(); }
function applyExtractor() {
    runtime.extractor?.dispose?.(); runtime.extractor = null;
    const rule = activeRule(); if (!rule?.selector) return;
    runtime.extractor = runtime.api.page.registerExtractor({ id: `${PLUGIN_ID}:${location.host}:${rule.id}`, matches: [`*://${location.host}/*`], includeSelectors: [rule.selector], strategy: 'replace', priority: 100, maxTextLength: 50000, collapseWhitespace: true });
}
async function refreshBucket(message = '') {
    try {
        const result = await runtime.api.bridge.send('background', `${CMD}.get-bucket`, { host: location.host });
        runtime.bucket = result?.bucket ?? { activeRuleId: null, items: [] };
        runtime.current = findByRule(activeRule()) ?? runtime.current;
        applyExtractor(); runtime.message = message || '已同步当前站点规则';
    } catch { runtime.message = '未检测到 background companion'; }
    syncUI();
}
async function saveRule() {
    if (!(runtime.current instanceof Element)) return choose(runtime.current, false, '请先选中一个元素');
    const rule = { id: `rule-${Date.now()}`, label: elementLabel(runtime.current), selector: buildSelector(runtime.current), xpath: buildXPath(runtime.current), fingerprint: fingerprint(runtime.current), updatedAt: new Date().toISOString() };
    const result = await runtime.api.bridge.send('background', `${CMD}.save-rule`, { host: location.host, rule });
    runtime.bucket = result?.bucket ?? runtime.bucket; runtime.current = findByRule(activeRule()) ?? runtime.current; applyExtractor(); choose(runtime.current, true, '已保存规则');
}
async function setActive(ruleId) { const result = await runtime.api.bridge.send('background', `${CMD}.set-active`, { host: location.host, ruleId }); runtime.bucket = result?.bucket ?? runtime.bucket; runtime.current = findByRule(activeRule()) ?? runtime.current; applyExtractor(); choose(runtime.current, true, ruleId ? '已启用规则' : '已停用规则'); }
async function importText() { const text = cleanText(runtime.current ?? findByRule(activeRule())); if (!text) return choose(runtime.current, false, '当前元素没有可导入内容'); runtime.api.shell.importText(`请仅基于以下网页筛选内容回答，不要补入页面其他区域：\n\n${text}`, { focus: true }); choose(runtime.current, true, '已导入筛选内容'); }
function syncUI() {
    const metrics = metricsOf(runtime.current); const rule = activeRule();
    runtime.ui?.update({ visible: runtime.visible, picking: runtime.picking, status: runtime.picking ? '选择中' : runtime.visible ? '已打开' : '已隐藏', label: elementLabel(runtime.current), selector: buildSelector(runtime.current) || rule?.selector || '', xpath: buildXPath(runtime.current) || rule?.xpath || '', textLength: metrics.textLength, childCount: metrics.childCount, message: runtime.message, children: childChoices(runtime.current), rect: rectOf(runtime.current) });
}

export default definePlugin({
    id: PLUGIN_ID,
    displayName: 'Element Filter Page',
    setup(api) {
        runtime.api = api; runtime.ui = createPickerUI(async (action, value) => {
            try {
                if (action === 'pick') return choose(runtime.current, false, (runtime.picking = !runtime.picking) ? '进入选择模式' : '已停止选择');
                if (action === 'close') return choose(runtime.current, true, (runtime.visible = false, '已关闭面板'));
                if (action === 'parent') return choose(parentOf(runtime.current), true, '已切换到上一级');
                if (action === 'child') return choose(bestChild(runtime.current), true, '已进入最佳子层');
                if (action === 'child-pick') return choose(childByIndex(runtime.current, value), true, '已切换到指定子层');
                if (action === 'save') return saveRule();
                if (action === 'import') return importText();
            } catch { choose(runtime.current, false, '操作失败，请检查 background companion'); }
        });
        const onMove = (event) => { if (!runtime.picking) return; const node = document.elementFromPoint(event.clientX, event.clientY); if (node && !owned(node)) choose(node, false, '悬停预览中'); };
        const onClick = (event) => { if (!runtime.picking) return; const node = document.elementFromPoint(event.clientX, event.clientY); if (!node || owned(node)) return; event.preventDefault(); event.stopPropagation(); choose(node, true, '已锁定元素'); };
        const onKey = (event) => { if (event.key === 'Escape') { runtime.picking = false; syncUI(); } };
        document.addEventListener('mousemove', onMove, true); document.addEventListener('click', onClick, true); window.addEventListener('keydown', onKey, true); window.addEventListener('scroll', syncUI, true); window.addEventListener('resize', syncUI, true);
        refreshBucket(); syncUI();
        return () => { document.removeEventListener('mousemove', onMove, true); document.removeEventListener('click', onClick, true); window.removeEventListener('keydown', onKey, true); window.removeEventListener('scroll', syncUI, true); window.removeEventListener('resize', syncUI, true); runtime.extractor?.dispose?.(); runtime.ui?.dispose?.(); runtime.api = null; };
    },
    async onBridgeMessage(message) {
        if (message?.command === `${CMD}.open-picker`) { runtime.visible = true; runtime.picking = true; runtime.message = '请在网页中移动鼠标并点击目标元素'; syncUI(); return; }
        if (message?.command === `${CMD}.state-changed` && message?.payload?.host === location.host) { runtime.bucket = message.payload.bucket ?? runtime.bucket; runtime.current = findByRule(activeRule()) ?? runtime.current; applyExtractor(); syncUI(); }
    },
});
