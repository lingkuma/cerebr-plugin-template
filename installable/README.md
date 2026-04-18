# Element Filter 安装说明

这一版已经拆成 3 个独立插件，请 3 个都加载：

1. `installable/element-filter`
   - Shell 管理入口
   - 通过 Cerebr 的原生菜单项打开 `Element Filter` 管理页

2. `installable/element-filter-background`
   - 统一存储与同步层
   - 负责 page / shell 之间共享规则

3. `installable/element-filter-page`
   - 网页元素选择器
   - 负责在网页里高亮、选择、保存规则、应用 extractor

## 推荐加载顺序

1. 先加载 `element-filter-background`
2. 再加载 `element-filter-page`
3. 最后加载 `element-filter`

## 使用方式

1. 打开 Cerebr
2. 在插件/菜单入口里打开 `Element Filter`
3. 进入宿主原生渲染的管理页
4. 点击 `打开页面选择器`
5. 切回网页进行元素选择并保存规则
6. 返回管理页查看规则并执行启用 / 删除 / 停用
