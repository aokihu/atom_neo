# Configure UI 实施文件与示例

| 文件或组件 | 实施内容 |
|---|---|
| `ConfigForm.tsx`、`ProviderFieldRow.tsx` | 复用字段列与值列，对选项、导航和输入使用对应标记。原生 Select 位于字段滚动区的同级浮层，按滚动视口计算位置与可见行数 |
| `menu/configure-view.tsx`、`menu-frame.tsx` | 激活右栏后由编辑器处理返回键。页脚显示当前编辑器的快捷键 |
| `ProfilesModal.tsx`、`DecisionsModal.tsx`、`ThemeModal.tsx` | Model Profiles 和 Decisions 接入下拉。Theme 使用常驻列表、预览和按钮。首启独立路径保留 |
| `ProviderEditor.tsx`、`GatewayInstanceForm.tsx` | Type、Thinking、manifest 枚举接入共享控件。复用文本输入、密钥遮罩和业务校验 |
| `GatewayModal.tsx`、`GatewayClientCatalog.tsx`、`menu-diff.tsx` | 对齐端口表单、模拟安装、保存差异页的按钮栏与焦点 |
| `wizard-commit.ts` | 支持从已写入的配置清除 Fast override，保留其他配置字段 |
| OpenTUI 渲染测试 | 验证选择与取消、窄屏、持久化、外层焦点隔离和原有 Gateway 流程 |

```tsx
const field = {
  label: "Advanced",
  value: draft.advanced,
  choices: modelIds.map(value => ({ value })),
  onChoose: (value: string) => setDraft(previous => ({ ...previous, advanced: value })),
};
```

选项移动由原生 Select 处理。选择器确认后调用 `onChoose` 更新表单，表单 Apply 再提交 Configure 草稿。
