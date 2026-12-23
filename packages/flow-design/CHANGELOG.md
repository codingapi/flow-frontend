# @coding-flow/flow-design

## 0.4.3

### Patch Changes

- 版本号升级至 0.4.3（Fixed 模式全组同步，配合 0.4.3 发布，本包无对外功能变更）

- Updated dependencies
  - @coding-flow/flow-core@0.4.3
  - @coding-flow/flow-types@0.4.3
  - @coding-flow/flow-icons@0.4.3
  - @coding-flow/flow-pc-ui@0.4.3

## 0.4.2

### Patch Changes

- 版本号升级至 0.4.2（Fixed 模式全组同步，配合 0.4.2 发布，本包无对外功能变更）

- Updated dependencies
  - @coding-flow/flow-core@0.4.2
  - @coding-flow/flow-types@0.4.2
  - @coding-flow/flow-icons@0.4.2
  - @coding-flow/flow-pc-ui@0.4.2

## 0.4.1

### Patch Changes

- 版本号升级至 0.4.1（Fixed 模式全组同步，配合 0.4.1 发布，本包无对外功能变更）

- Updated dependencies
  - @coding-flow/flow-core@0.4.1
  - @coding-flow/flow-types@0.4.1
  - @coding-flow/flow-icons@0.4.1
  - @coding-flow/flow-pc-ui@0.4.1

## 0.4.0

### Minor Changes

- 0.4.0：脚本状态改为 `{key, content}`，设计器请求显式使用 `scriptView=REF`；loader 不再按 key 即时保存，脚本正文随流程定义统一提交；`FlowScriptRef` 类型与后端 0.4.0 REF 契约对齐。

### Patch Changes

- Updated dependencies
  - @coding-flow/flow-core@0.4.0
  - @coding-flow/flow-types@0.4.0
  - @coding-flow/flow-icons@0.4.0
  - @coding-flow/flow-pc-ui@0.4.0

## 0.3.0

### Minor Changes

- 版本号升级至 0.3.0（配合后端 0.3.0「操作者身份标识」issue #288，本包无对外功能变更）

## 0.2.22

### Patch Changes

- 版本号升级至 0.2.22（配合后端版本升级，本包无对外功能变更）

## 0.2.21

### Patch Changes

- Updated dependencies [0b9b8d6]
  - @coding-flow/flow-types@0.2.21
  - @coding-flow/flow-core@0.2.21
  - @coding-flow/flow-icons@0.2.21
  - @coding-flow/flow-pc-ui@0.2.21

## 0.2.20

### Patch Changes

- 版本升级至 0.2.20（配合 flow-engine 后端版本升级，本包无功能变更）
- feat: 支持减签动作 REDUCE_AUDIT（PC / 移动端 / 设计器），新增 ReduceAuditViewPlugin 扩展点
- fix: 合并审批必须先勾选流程记录才能提交；设计器「相同人员提交配置」未配置时默认展示手动审批

## 0.2.17

### Patch Changes

- 修复动作按钮样式保存不生效：背景色、边框色、圆角、边框大小统一保存到 `display.style`，并兼容历史平铺数据，重新进入设计器后可正确回显（codingapi/flow-engine#244）
- 修复动作按钮图标保存不生效：图标写入 `display.icon` 并在编辑弹窗回显，修改按钮名称时同步 `display.title`（codingapi/flow-engine#244）
- @coding-flow/flow-icons@0.2.17
- @coding-flow/flow-pc-ui@0.2.17
- @coding-flow/flow-types@0.2.17

## 0.2.16

### Patch Changes

- @coding-flow/flow-core@0.2.16
- @coding-flow/flow-icons@0.2.16
- @coding-flow/flow-pc-ui@0.2.16
- @coding-flow/flow-types@0.2.16

## 0.2.15

### Patch Changes

- Updated dependencies
  - @coding-flow/flow-core@0.2.15
  - @coding-flow/flow-icons@0.2.15
  - @coding-flow/flow-pc-ui@0.2.15
  - @coding-flow/flow-types@0.2.15

## 0.2.14

### Patch Changes

- Updated dependencies
  - @coding-flow/flow-core@0.2.14
  - @coding-flow/flow-icons@0.2.14
  - @coding-flow/flow-pc-ui@0.2.14
  - @coding-flow/flow-types@0.2.14

## 0.2.13

### Patch Changes

- 修复拒绝动作的脚本存储：动作 script 字段保存脚本 key，脚本正文由脚本接口按 key 加载与保存，兼容历史内联脚本（codingapi/flow-engine#235）

## 0.2.11

### Patch Changes

- 取消路由节点仅可添加到条件分支的限制：路由节点现可在主流程、条件分支等任意可添加节点处添加（codingapi/flow-engine#230）

## 0.2.10

### Patch Changes

- 取消路由节点仅可添加到条件分支的限制：路由节点现可在主流程、条件分支等任意可添加节点处添加（codingapi/flow-engine#230）

## 0.2.9

### Patch Changes

- 取消路由节点仅可添加到条件分支的限制：路由节点现可在主流程、条件分支等任意可添加节点处添加（codingapi/flow-engine#230）

## 0.2.8

### Patch Changes

- 版本升级至 0.2.8（配合 flow-engine 后端 issue #226 相同人员自动通过记录留痕修复发布，本包无功能变更）

## 0.2.7

### Patch Changes

- 版本升级至 0.2.7（配合 flow-mobile-form 合并待办字段映射修复发布，本包无功能变更）

## 0.2.6

### Patch Changes

- 子流程节点配置面板新增「允许重置子流程」开关（`SubProcessStrategy.resettable`，默认关闭），历史节点未配置时按关闭处理（codingapi/flow-engine#219）

## 0.2.5

### Patch Changes

- 版本升级至 0.2.5（配合子流程数据重置能力发布，本包无功能变更）

## 0.2.4

### Patch Changes

- 优化流程导入与导出交互：导入文件后展示流程名称和编码，仅在编码冲突时确认创建新流程；设计器新增带编码校验和覆盖确认的重置流程入口，并调整导入导出按钮的名称、图标与布局。
  - @coding-flow/flow-core@0.2.4
  - @coding-flow/flow-icons@0.2.4
  - @coding-flow/flow-pc-ui@0.2.4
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
  - @coding-flow/flow-icons@0.2.0
  - @coding-flow/flow-pc-ui@0.2.0
  - @coding-flow/flow-types@0.2.0

## 0.1.9

### Patch Changes

- @coding-flow/flow-core@0.1.9
- @coding-flow/flow-icons@0.1.9
- @coding-flow/flow-pc-ui@0.1.9
- @coding-flow/flow-types@0.1.9

## 0.1.8

### Patch Changes

- 审批弹框标题/内容自定义能力（DialogContentProvider）+ 设计器按钮 ID 可复制
  - @coding-flow/flow-core@0.1.8
  - @coding-flow/flow-icons@0.1.8
  - @coding-flow/flow-pc-ui@0.1.8
  - @coding-flow/flow-types@0.1.8

## 0.1.7

### Patch Changes

- @coding-flow/flow-core@0.1.7
- @coding-flow/flow-icons@0.1.7
- @coding-flow/flow-pc-ui@0.1.7
- @coding-flow/flow-types@0.1.7

## 0.1.6

### Patch Changes

- 发布 0.1.6 补丁版本：与后端 flow-engine 0.1.6 版本对齐
- Updated dependencies
  - @coding-flow/flow-core@0.1.6
  - @coding-flow/flow-icons@0.1.6
  - @coding-flow/flow-types@0.1.6
  - @coding-flow/flow-pc-ui@0.1.6

## 0.1.5

### Patch Changes

- **feat**: 子流程节点配置支持手动传入子流程标题（workTitle，issue #197）。子流程配置弹窗每个子流程配置项新增"子流程标题"输入框，配置后生成 5 参 `toCreateRequest(..., workTitle)` 脚本调用；未配置时保持 4 参调用兼容旧脚本。创建的子流程实例（含审批/后续节点记录）以自定义标题展示，不填则回落流程定义标题
- **feat**: 审批节点支持操作人最大可选人数限制（maxOperatorCount）。节点配置可选操作人范围与最大数量后，审批挑选操作人时按限制自动适配单选 / 多选 / 文本输入，并校验数量不超限
- **fix**: 审批意见弹框与节点选择弹框重合时高度区分。审批意见框内容区增加 padding 撑高，避免被后续弹出的节点选择框完全遮挡

- Updated dependencies
  - @coding-flow/flow-types@0.1.5
  - @coding-flow/flow-core@0.1.5
  - @coding-flow/flow-icons@0.1.5
  - @coding-flow/flow-pc-ui@0.1.5

## 0.1.4

### Patch Changes

- @coding-flow/flow-core@0.1.4
- @coding-flow/flow-icons@0.1.4
- @coding-flow/flow-pc-ui@0.1.4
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
  - @coding-flow/flow-icons@0.1.3
  - @coding-flow/flow-pc-ui@0.1.3

## 0.1.2

### Patch Changes

- 支持子流程配置与子流程记录展示：

  - 设计器支持子流程节点配置（子流程选择、结果变量配置），并优化异常触发策略配置交互
  - PC 端与移动端审批时间线支持展示子流程实例列表及执行摘要（总数/完成数/状态/时间）
  - 主流程记录来源统一以紧凑蓝色 Tag「主流程」标识展示，不改变节点主体布局
  - flow-types 补充子流程相关类型定义（ProcessNode.subProcess、parentProcessRecord 等）

- Updated dependencies
  - @coding-flow/flow-types@0.1.2
  - @coding-flow/flow-core@0.1.2
  - @coding-flow/flow-icons@0.1.2
  - @coding-flow/flow-pc-ui@0.1.2

## 0.1.1

### Patch Changes

- 优化构建分包：所有包补充 sideEffects 声明（样式文件白名单），修复 barrel 导入导致 @ant-design/icons 等依赖被打进首屏 chunk 的问题；flow-icons 移除未使用的整包动态导入
- Updated dependencies
  - @coding-flow/flow-pc-ui@0.1.1
  - @coding-flow/flow-icons@0.1.1
  - @coding-flow/flow-types@0.1.1
  - @coding-flow/flow-core@0.1.1
