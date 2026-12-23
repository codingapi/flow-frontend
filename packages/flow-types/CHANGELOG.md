# @coding-flow/flow-types

## 0.4.3

### Patch Changes

- 版本号升级至 0.4.3（Fixed 模式全组同步，配合 0.4.3 发布，本包无对外功能变更）

- Updated dependencies
  - @coding-flow/flow-core@0.4.3

## 0.4.2

### Patch Changes

- 版本号升级至 0.4.2（Fixed 模式全组同步，配合 0.4.2 发布，本包无对外功能变更）

- Updated dependencies
  - @coding-flow/flow-core@0.4.2

## 0.4.1

### Patch Changes

- 版本号升级至 0.4.1（Fixed 模式全组同步，配合 0.4.1 发布，本包无对外功能变更）

- Updated dependencies
  - @coding-flow/flow-core@0.4.1

## 0.4.0

### Minor Changes

- 0.4.0：脚本状态改为 `{key, content}`，设计器请求显式使用 `scriptView=REF`；loader 不再按 key 即时保存，脚本正文随流程定义统一提交；`FlowScriptRef` 类型与后端 0.4.0 REF 契约对齐。

### Patch Changes

- Updated dependencies
  - @coding-flow/flow-core@0.4.0

## 0.3.0

### Minor Changes

- feat: 支持操作者身份标识（issue #288）

  - `FlowOperator`、`ProcessNodeOperator` 新增可选字段 `identity`：同一人员的不同身份是不同的参与人（例如同时隶属两个部门），由后端按 `(id, identity)` 区分。
  - `identity` 取值由业务侧定义（部门 id、岗位编码等），框架只透传、不解释语义；空串或字段缺省表示默认身份，0.3.0 之前的后端响应不含该字段。
  - 展示仍使用 `name`，不冻结身份名称；需要区分身份时由宿主自行渲染（后端详情/列表响应同步下发 `identity`）。
  - @coding-flow/flow-types@0.3.0

## 0.2.22

### Patch Changes

- 版本号升级至 0.2.22（配合后端版本升级，本包无对外功能变更）

## 0.2.21

### Patch Changes

- 0b9b8d6: fix: 退回候选节点改为后端按执行历史下发（issue #270）

  - 详情响应新增 `backNodes`：只包含当前记录真实执行过的历史节点，按“最近优先”排序（例如停留在 C 节点时为 B、A），`nodes` 仍保留流程定义全量节点不受影响。
  - PC / 移动端退回弹框改用 `backNodes`（`buildReturnNodeOptions`），不再从流程定义节点中截取，避免列出未走过、甚至位于当前节点之后的节点；`backNodes` 为空时不展示退回入口。
  - 兼容旧版后端：缺少 `backNodes` 字段时回退到原有按定义顺序截取的逻辑。
  - @coding-flow/flow-core@0.2.21

- feat: 已办详情支持已完成流程「重新发起」（issue #272）：`FlowContent` 新增 `reissue` 标识，新增 `FlowReissueRequest` 请求类型

## 0.2.20

### Patch Changes

- 版本升级至 0.2.20（配合 flow-engine 后端版本升级，本包无功能变更）
- feat: 支持减签动作 REDUCE_AUDIT（PC / 移动端 / 设计器），新增 ReduceAuditViewPlugin 扩展点
- fix: 合并审批必须先勾选流程记录才能提交；设计器「相同人员提交配置」未配置时默认展示手动审批

## 0.2.17

## 0.2.16

### Patch Changes

- `ProcessNode` 新增 `rejected` / `terminated` 可选字段：用于区分「审批通过」与「拒绝终止」，旧版后端不返回时前端行为保持不变。
- @coding-flow/flow-core@0.2.16

## 0.2.15

### Patch Changes

- Updated dependencies
  - @coding-flow/flow-core@0.2.15

## 0.2.14

### Patch Changes

- Updated dependencies
  - @coding-flow/flow-core@0.2.14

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

- 子流程节点视图类型同步后端新增字段：聚合组 `superseded`、实例 `inherited`/`sourceProcessId`（codingapi/flow-engine#219）

- 版本升级至 0.2.6（仅版本号升级，无功能变更）

## 0.2.5

### Patch Changes

- FlowContent 详情新增 `resetSubProcess` 子流程重置能力标识，新增 `FlowSubProcessResetRequest` 重置请求类型（issue #219）

## 0.2.4

### Patch Changes

- @coding-flow/flow-core@0.2.4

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

## 0.1.9

### Patch Changes

- @coding-flow/flow-core@0.1.9

## 0.1.8

### Patch Changes

- @coding-flow/flow-core@0.1.8

## 0.1.7

### Patch Changes

- @coding-flow/flow-core@0.1.7

## 0.1.6

### Patch Changes

- 发布 0.1.6 补丁版本：与后端 flow-engine 0.1.6 版本对齐
- Updated dependencies
  - @coding-flow/flow-core@0.1.6

## 0.1.5

### Patch Changes

- **feat**: 审批节点支持操作人最大可选人数限制（maxOperatorCount）。节点配置可选操作人范围与最大数量后，审批挑选操作人时按限制自动适配单选 / 多选 / 文本输入，并校验数量不超限
- **fix**: 审批意见弹框与节点选择弹框重合时高度区分。审批意见框内容区增加 padding 撑高，避免被后续弹出的节点选择框完全遮挡

### Patch Changes

- @coding-flow/flow-core@0.1.5

## 0.1.4

### Patch Changes

- @coding-flow/flow-core@0.1.4

## 0.1.3

### Patch Changes

- - feat: 节点级隐藏审批意见能力（前端）
  - feat: 流程设计支持修改开始节点标题
  - feat: 流程更多参数增加最大嵌套深度配置（循环防护）
  - feat: 子流程视角主流程历史记录统一展示为已完成（对号）
  - fix: 优化子流程配置界面输入体验
- Updated dependencies
  - @coding-flow/flow-core@0.1.3

## 0.1.2

### Patch Changes

- 支持子流程配置与子流程记录展示：

  - 设计器支持子流程节点配置（子流程选择、结果变量配置），并优化异常触发策略配置交互
  - PC 端与移动端审批时间线支持展示子流程实例列表及执行摘要（总数/完成数/状态/时间）
  - 主流程记录来源统一以紧凑蓝色 Tag「主流程」标识展示，不改变节点主体布局
  - flow-types 补充子流程相关类型定义（ProcessNode.subProcess、parentProcessRecord 等）
  - @coding-flow/flow-core@0.1.2

## 0.1.1

### Patch Changes

- 优化构建分包：所有包补充 sideEffects 声明（样式文件白名单），修复 barrel 导入导致 @ant-design/icons 等依赖被打进首屏 chunk 的问题；flow-icons 移除未使用的整包动态导入
- Updated dependencies
  - @coding-flow/flow-core@0.1.1
