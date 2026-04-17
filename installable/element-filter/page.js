import { definePlugin } from '/src/plugin/shared/define-plugin.js';
import { createPickerUI } from './picker-ui.js';
import { buildRuleLabel, getRuleBucket, removeRule, saveRule, setActiveRule, updateRule } from './rule-store.js';
import {
    COMMON_EXCLUDE_SELECTORS,
    buildElementFingerprint,
    buildStableSelector,
    buildXPath,
    describeElement,
    findElementByFingerprint,
    findElementByXPath,
    getChildByIndex,
    getChildCandidates,
    getElementMetrics,
    getElementText,
    getHighlightRect,
    inspectSelector,
    isPickerOwned,
    pickChild,
} from './selector-tools.js';

const PLUGIN_ID = 'template.page.element-filter';
const STORAGE_KEY = `${PLUGIN_ID}:rules`;
const HOST_MATCH = `*://${location.host}/*`;

function findElementBySelector(selector) {
    if (!selector) return null;
    try {
        return document.querySelector(selector);
    } catch {
        return null;
    }
}

function resolveRuleElement(rule) {
    return findElementBySelector(rule?.selector) ?? findElementByXPath(rule?.xpath) ?? findElementByFingerprint(rule?.fingerprint) ?? null;
}

function getBreadcrumbItems(element, limit = 5) {
    const chain = [];
    let current = element;
    let stepsUp = 0;
    while (current instanceof Element && chain.length < limit) {
        chain.unshift({ label: describeElement(current), stepsUp, active: stepsUp === 0 });
        current = current.parentElement;
        stepsUp += 1;
    }
    return chain;
}

export default definePlugin({
    id: PLUGIN_ID,
    displayName: 'Element Filter',
    setup(api) {
        let ui = null;
        let slotHandle = null;
        let extractorHandle = null;
        let picking = false;
        let currentElement = null;
        let messageLabel = '准备就绪';
        let bucket = getRuleBucket(STORAGE_KEY, location.host);

        const activeRule = () => bucket.items.find((item) => item.id === bucket.activeRuleId) ?? null;
        const setMessage = (value) => {
            messageLabel = value;
        };
        const notify = (value) => {
            setMessage(value);
            syncUI();
            return null;
        };
        const applyExtractor = (rule = activeRule()) => {
            extractorHandle?.dispose?.();
            extractorHandle = null;
            if (!rule?.selector) return;
            extractorHandle = api.page.registerExtractor({
                id: `${PLUGIN_ID}:${location.host}:${rule.id}`,
                matches: [HOST_MATCH],
                includeSelectors: [rule.selector],
                excludeSelectors: COMMON_EXCLUDE_SELECTORS,
                strategy: 'replace',
                priority: 100,
                maxTextLength: 50000,
                collapseWhitespace: true,
            });
        };

        const syncUI = () => {
            if ((!currentElement || !document.contains(currentElement)) && activeRule()) currentElement = resolveRuleElement(activeRule());
            const selector = currentElement ? buildStableSelector(currentElement) : activeRule()?.selector ?? '';
            const xpath = currentElement ? buildXPath(currentElement) : activeRule()?.xpath ?? '';
            const metrics = getElementMetrics(currentElement);
            const preview = inspectSelector(selector);
            ui?.update({
                active: picking,
                activeRuleId: bucket.activeRuleId,
                statusLabel: picking ? '选择中' : currentElement ? '已锁定' : '待机',
                elementLabel: describeElement(currentElement),
                breadcrumbItems: getBreadcrumbItems(currentElement),
                selector,
                xpath,
                textLength: metrics.textLength,
                childCount: metrics.childCount,
                previewLabel: `命中：${preview.count} / 稳定性：${preview.score} / 特征：${preview.flags.join(',') || '-'}`,
                snippetLabel: `预览：${metrics.text ? `${metrics.text.slice(0, 96)}${metrics.text.length > 96 ? '…' : ''}` : '-'}`,
                messageLabel,
                childCandidates: getChildCandidates(currentElement),
                rules: bucket.items.map((item) => ({ ...item, label: buildRuleLabel(item) })),
                rect: getHighlightRect(currentElement),
            });
        };

        const choose = (element, lock = false, message = '已更新当前元素') => {
            if (element instanceof Element) currentElement = element;
            if (lock) picking = false;
            setMessage(message);
            syncUI();
        };

        const saveCurrentRule = () => {
            if (!(currentElement instanceof Element)) return notify('请先选中一个元素');
            const selector = buildStableSelector(currentElement);
            const preview = inspectSelector(selector);
            const existing = bucket.items.find((item) => item.selector === selector);
            const rule = {
                id: existing?.id ?? `rule-${Date.now()}`,
                label: existing?.label ?? describeElement(currentElement),
                selector,
                xpath: buildXPath(currentElement),
                fingerprint: buildElementFingerprint(currentElement),
                score: preview.score,
                matchCount: preview.count,
                createdAt: existing?.createdAt ?? new Date().toISOString(),
                updatedAt: new Date().toISOString(),
            };
            bucket = saveRule(STORAGE_KEY, location.host, rule);
            applyExtractor(rule);
            choose(resolveRuleElement(rule) ?? currentElement, true, `已保存规则：${buildRuleLabel(rule)}`);
        };

        const renameRule = (ruleId) => {
            const rule = bucket.items.find((item) => item.id === ruleId);
            if (!rule) return notify('找不到要重命名的规则');
            const nextLabel = window.prompt('请输入规则名称', rule.label || describeElement(currentElement));
            if (nextLabel == null) return notify('已取消重命名');
            const label = String(nextLabel).trim() || rule.label || rule.selector;
            bucket = updateRule(STORAGE_KEY, location.host, ruleId, () => ({ label, updatedAt: new Date().toISOString() }));
            return notify(`已重命名规则：${label}`);
        };

        const importCurrent = () => {
            const source = currentElement ?? resolveRuleElement(activeRule());
            const text = getElementText(source, 12000);
            if (!text) return notify('当前元素没有可导入的正文内容');
            api.shell.importText(`请仅基于以下网页筛选内容回答，不要补入页面其他区域：\n\n${text}`, { focus: true });
            choose(source, true, '已导入筛选内容到输入框');
        };

        const onAction = (action, value) => {
            if (action === 'toggle-pick') return choose(currentElement, false, (picking = !picking) ? '进入选择模式' : '已停止选择');
            if (action === 'parent' && currentElement?.parentElement) return choose(currentElement.parentElement, true, '已切换到上一级');
            if (action === 'ancestor-pick' && currentElement) {
                let target = currentElement;
                for (let step = 0; step < Number(value || 0) && target?.parentElement; step += 1) target = target.parentElement;
                return choose(target, true, '已通过面包屑切换层级');
            }
            if (action === 'child') return choose(pickChild(currentElement), true, '已进入最佳子层');
            if (action === 'child-pick') return choose(getChildByIndex(currentElement, value), true, '已切换到指定子层');
            if (action === 'save') return saveCurrentRule();
            if (action === 'import') return importCurrent();
            if (action === 'clear-active') {
                bucket = setActiveRule(STORAGE_KEY, location.host, null);
                applyExtractor(null);
                return choose(currentElement, true, '已停用当前站点规则');
            }
            if (action === 'rule-apply') {
                bucket = setActiveRule(STORAGE_KEY, location.host, value);
                applyExtractor();
                return choose(resolveRuleElement(activeRule()), true, '已启用规则');
            }
            if (action === 'rule-rename') return renameRule(value);
            if (action === 'rule-delete') {
                bucket = removeRule(STORAGE_KEY, location.host, value);
                applyExtractor();
                return choose(resolveRuleElement(activeRule()) ?? currentElement, true, '已删除规则');
            }
        };

        const onMove = (event) => {
            if (!picking) return;
            const element = document.elementFromPoint(event.clientX, event.clientY);
            if (!element || isPickerOwned(element)) return;
            choose(element, false, '悬停预览中');
        };
        const onClick = (event) => {
            if (!picking) return;
            const element = document.elementFromPoint(event.clientX, event.clientY);
            if (!element || isPickerOwned(element)) return;
            event.preventDefault();
            event.stopPropagation();
            choose(element, true, '已锁定元素');
        };
        const onKeydown = (event) => {
            if (event.key === 'Escape') {
                picking = false;
                return notify('已退出选择模式');
            }
            if (event.altKey && event.key === 'ArrowUp' && currentElement?.parentElement) {
                event.preventDefault();
                return choose(currentElement.parentElement, true, '快捷键：上一级');
            }
            if (event.altKey && event.key === 'ArrowDown') {
                event.preventDefault();
                return choose(pickChild(currentElement), true, '快捷键：进入子层');
            }
        };

        slotHandle = api.ui.mountSlot('page.floating', () => ((ui = createPickerUI(onAction)), syncUI(), ui));
        currentElement = resolveRuleElement(activeRule());
        applyExtractor();
        document.addEventListener('mousemove', onMove, true);
        document.addEventListener('click', onClick, true);
        window.addEventListener('keydown', onKeydown, true);
        window.addEventListener('scroll', syncUI, true);
        window.addEventListener('resize', syncUI, true);
        const observer = new MutationObserver(syncUI);
        observer.observe(document.documentElement, { subtree: true, childList: true, attributes: true });
        return () => {
            observer.disconnect();
            document.removeEventListener('mousemove', onMove, true);
            document.removeEventListener('click', onClick, true);
            window.removeEventListener('keydown', onKeydown, true);
            window.removeEventListener('scroll', syncUI, true);
            window.removeEventListener('resize', syncUI, true);
            extractorHandle?.dispose?.();
            slotHandle?.dispose?.();
            ui?.dispose?.();
        };
    },
});
