# @coding-flow/flow-approval-presenter

## 0.4.3

### Patch Changes

- 版本号升级至 0.4.3（Fixed 模式全组同步，配合 0.4.3 发布，本包无对外功能变更）

- Updated dependencies
  - @coding-flow/flow-core@0.4.3
  - @coding-flow/flow-types@0.4.3

## 0.4.2

### Patch Changes

- 「请选择操作人」自定义视图升级为内容级统一契约（issue codingapi/flow-engine#351）

  - `OperatorSelectViewPlugin` 改为内容级 props：`context` / `groups` / `value` / `initialValue` / `errors` / `errorMessage` / `disabled` / `onChange`；同一 `OperatorSelectViewPluginKey` 同时作用于独立选人弹框（含兜底、批量兜底）与合并确认弹框操作人区，弹框壳仍由框架控制。
  - 分组携带原始记录信息 `records: [{recordId, title}]`（标题保留原始 HTML 字符串，缺失回退「流程记录 {recordId}」），并适配 `buildOperatorFieldName` / `extractGroupSelection` / `validatePlanValues` / `stripPlanOperatorFields` / `submitApprovalPlan`。
  - 新增默认值、对账、校验与提交适配工具（`buildOperatorSelectionInitialValue` / `reconcileOperatorSelectionValue` / `validateOperatorSelectionValue` / `buildOperatorSelectionFormValues` / `toStandaloneOperatorSelectionMap` 等），必填/人数上限/候选范围校验与错误文案由框架统一执行。
  - 新增操作人展示与分组差异工具 `formatOperatorDisplayLabel` / `describeOperatorSelectGroupDifferences`：非默认身份显示为 `姓名(userId)[identity]`，合并批量异签分组说明明确指出节点、候选范围、候选人身份与人数上限差异。
- **迁移提示**：`OperatorSelectViewPlugin` 旧整弹框契约（`options` + `onChange({nodeId: userIds})` + 自带弹框壳）已升级，按旧契约注册的宿主组件需迁移为按 `groups` / `value` 渲染内容并回传完整分组值，详见 `docs/integration/plugin-customization.md` §3.3.1。

- Updated dependencies
  - @coding-flow/flow-core@0.4.2
  - @coding-flow/flow-types@0.4.2

## 0.4.1

### Patch Changes

- 合并审批支持批量预检分组与一次提交（#343）

  - 新增只读预检 `FlowApprovalApi.precheck`（可选方法，兼容未实现预检的旧宿主）。
  - 按选人需求签名（节点 / 候选范围 / 人数上限）分组合并审批动作：同签共享选人，异签分组选人并注明差异。
  - 一次性提交批量动作并逐条收集失败明细；修复合并分支丢弃响应导致误报成功的问题。
  - 人工节点未选分支的记录不参与批量选人，并提示逐条处理。
  - `OperatorSelectViewPlugin` 支持 `title` / `description`。

- Updated dependencies
  - @coding-flow/flow-core@0.4.1
  - @coding-flow/flow-types@0.4.1

## 0.4.0

### Patch Changes

- Updated dependencies
  - @coding-flow/flow-core@0.4.0
  - @coding-flow/flow-types@0.4.0

## 0.3.0

### Minor Changes

- 版本号升级至 0.3.0（配合后端 0.3.0「操作者身份标识」issue #288，本包无对外功能变更）

## 0.2.22

### Patch Changes

- 版本号升级至 0.2.22（配合后端版本升级，本包无对外功能变更）

## 0.2.21

### Patch Changes

- 0b9b8d6: fix: 退回候选节点改为后端按执行历史下发（issue #270）

  - 详情响应新增 `backNodes`：只包含当前记录真实执行过的历史节点，按“最近优先”排序（例如停留在 C 节点时为 B、A），`nodes` 仍保留流程定义全量节点不受影响。
  - PC / 移动端退回弹框改用 `backNodes`（`buildReturnNodeOptions`），不再从流程定义节点中截取，避免列出未走过、甚至位于当前节点之后的节点；`backNodes` 为空时不展示退回入口。
  - 兼容旧版后端：缺少 `backNodes` 字段时回退到原有按定义顺序截取的逻辑。

- Updated dependencies [0b9b8d6]

  - @coding-flow/flow-types@0.2.21
  - @coding-flow/flow-core@0.2.21

- feat: presenter 新增 `reissue()`，封装已完成流程二次发起接口并补充单测（issue #272）

## 0.2.20

### Patch Changes

- 版本升级至 0.2.20（配合 flow-engine 后端版本升级，本包无功能变更）
- fix: 合并审批查看非首条流程后提交表单数据为空——新增 ActiveFormAction，让表单保存/校验动作跟随当前查看或提交的记录切换，并按待办记录复用表单实例，修复减签等动作被 formData 必填校验拦截
- feat: 支持减签动作 REDUCE_AUDIT（PC / 移动端 / 设计器），新增 ReduceAuditViewPlugin 扩展点
- fix: 合并审批必须先勾选流程记录才能提交；设计器「相同人员提交配置」未配置时默认展示手动审批

## 0.2.17

### Patch Changes

- @coding-flow/flow-types@0.2.17

## 0.2.16

### Patch Changes

- 4d2d4d8: feat: 新增审批意见扩展点（codingapi/flow-engine#242、codingapi/flow-engine#243）

  - `AdvicePolicyProvider`：宿主可按动作类型配置意见是否隐藏、是否必填、默认意见、快捷模板与长度上限，未配置时沿用节点策略；隐藏意见时必填自动放宽，并支持以默认意见静默提交。
  - `APPROVAL_ADVICE_VIEW_KEY`：仅替换审批意见输入框（受控组件，保留提交、校验、签名、选人等默认逻辑）。
  - PC / 移动端的通过、驳回动作视图接入上述扩展点。
  - 示例：`apps/app-pc` 新增自定义意见输入框与策略配置示例。
  - 新增 `isAdviceVisible` / `withDefaultAdvice` 纯函数，统一意见框展示规则与默认意见补齐逻辑。
  - `AdvicePolicyContext.flow` 可读取 `workCode` / `workTitle`，用于按流程区分模板与策略。
  - 默认意见长度上限 500 字符（`DEFAULT_ADVICE_MAX_LENGTH`），与后端校验保持一致。
  - @coding-flow/flow-core@0.2.16
  - @coding-flow/flow-types@0.2.16

## 0.2.15

### Patch Changes

- Updated dependencies
  - @coding-flow/flow-core@0.2.15
  - @coding-flow/flow-types@0.2.15

## 0.2.14

### Patch Changes

- Updated dependencies
  - @coding-flow/flow-core@0.2.14
  - @coding-flow/flow-types@0.2.14

## 0.2.13

### Patch Changes

- 版本升级至 0.2.13（配合 flow-design 拒绝脚本 key 存储修复发布，本包无功能变更）

## 0.2.11

### Patch Changes

- 版本升级至 0.2.11（配合 flow-design 路由节点摆放限制取消发布，本包无功能变更）

## 0.2.10

### Patch Changes

- 版本升级至 0.2.10（配合 flow-design 路由节点摆放限制取消发布，本包无功能变更）

## 0.2.9

### Patch Changes

- 版本升级至 0.2.9（配合 flow-design 路由节点摆放限制取消发布，本包无功能变更）

## 0.2.8

### Patch Changes

- 版本升级至 0.2.8（配合 flow-engine 后端 issue #226 相同人员自动通过记录留痕修复发布，本包无功能变更）

## 0.2.7

### Patch Changes

- 版本升级至 0.2.7（配合 flow-mobile-form 合并待办字段映射修复发布，本包无功能变更）

## 0.2.6

### Patch Changes

- 审批上下文可直达子流程重置能力：ApprovalPresenter/FlowActionPresenter 暴露 `resetSubProcess`（codingapi/flow-engine#219）

- 版本升级至 0.2.6（仅版本号升级，无功能变更）

## 0.2.5

### Patch Changes

- FlowApprovalApi 审批接口新增 `resetSubProcess` 子流程数据重置方法（独立接口，非审批动作）（issue #219）

## 0.2.4

### Patch Changes

- @coding-flow/flow-core@0.2.4
- @coding-flow/flow-types@0.2.4

## 0.2.3

### Patch Changes

- 版本升级至 0.2.3（配合后端 springboot-framework 升级至 17.3.0，仅版本号升级，无功能变更）

## 0.2.2

### Patch Changes

- 版本升级至 0.2.2（仅版本号升级，无功能变更）

## 0.2.0

### Patch Changes

- Updated dependencies
  - @coding-flow/flow-core@0.2.0
  - @coding-flow/flow-types@0.2.0

## 0.1.9

### Patch Changes

- @coding-flow/flow-core@0.1.9
- @coding-flow/flow-types@0.1.9

## 0.1.8

### Patch Changes

- 审批弹框标题/内容自定义能力（DialogContentProvider）+ 设计器按钮 ID 可复制
  - @coding-flow/flow-core@0.1.8
  - @coding-flow/flow-types@0.1.8

## 0.1.7

### Patch Changes

- @coding-flow/flow-core@0.1.7
- @coding-flow/flow-types@0.1.7

## 0.1.6

### Patch Changes

- 发布 0.1.6 补丁版本：与后端 flow-engine 0.1.6 版本对齐
- Updated dependencies
  - @coding-flow/flow-core@0.1.6
  - @coding-flow/flow-types@0.1.6

## 0.1.5

### Patch Changes

- **feat**: 审批节点支持操作人最大可选人数限制（maxOperatorCount）。节点配置可选操作人范围与最大数量后，审批挑选操作人时按限制自动适配单选 / 多选 / 文本输入，并校验数量不超限
- **fix**: 审批意见弹框与节点选择弹框重合时高度区分。审批意见框内容区增加 padding 撑高，避免被后续弹出的节点选择框完全遮挡

- Updated dependencies
  - @coding-flow/flow-types@0.1.5
  - @coding-flow/flow-core@0.1.5

## 0.1.4

### Patch Changes

- - fix: 审批记录操作人展示自动跳过(autoSkip)标记
  - fix: 统一审批弹框大小并支持拖拽调整宽高
  - fix: 修复表单字段保存时 crypto.randomUUID 不可用报错
  - fix: 审批节点字段只读权限不生效（READ 权限使用表单引擎标准 readOnly 属性）
  - chore: 升级 @coding-form/form-engine 至 0.0.19 支持字段级只读
  - @coding-flow/flow-core@0.1.4
  - @coding-flow/flow-types@0.1.4

## 0.1.3

### Patch Changes

- - feat: 节点级隐藏审批意见能力（前端）
  - feat: 流程设计支持修改开始节点标题
  - feat: 流程更多参数增加最大嵌套深度配置（循环防护）
  - feat: 子流程视角主流程历史记录统一展示为已完成（对号）
  - fix: 优化子流程配置界面输入体验
- Updated dependencies
  - @coding-flow/flow-core@0.1.3
  - @coding-flow/flow-types@0.1.3

## 0.1.2

### Patch Changes

- Updated dependencies
  - @coding-flow/flow-types@0.1.2
  - @coding-flow/flow-core@0.1.2

## 0.1.1

### Patch Changes

- 优化构建分包：所有包补充 sideEffects 声明（样式文件白名单），修复 barrel 导入导致 @ant-design/icons 等依赖被打进首屏 chunk 的问题；flow-icons 移除未使用的整包动态导入
- Updated dependencies
  - @coding-flow/flow-types@0.1.1
  - @coding-flow/flow-core@0.1.1
