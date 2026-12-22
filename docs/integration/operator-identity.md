# 多身份接入（Operator Identity）

> 面向集成方：如何让前端把「当前操作身份」正确传给流程引擎，以及列表上的身份与办理人怎么展示。
> 后端语义（匹配模式、落库列、查询范围）见 flow-engine 仓库的 `docs/Integration/operator-identity.md`。

## 1. 核心约定

| 约定 | 说明 |
|---|---|
| 身份走**请求头** | `X-Operator-Identity`，由 `HttpClient.defaultHeaders` 统一注入 |
| 禁止走 query | 引擎查询接口用 `SearchRequest` 接收请求，多一个 query 参数就抛 `Field xxx not found in class hierarchy` → 列表 500 |
| 身份**不决定可见范围** | 待办 / 已办 / 抄送默认按人员跨身份返回，身份只影响取人脚本分支与留痕 |
| `null` 与空串不同 | `null` = 未选择（不携带该头，后端回退到登录用户自身身份）；`''` = 显式选择默认身份 |

## 2. 注入方式

在应用启动时设置一次，所有包、所有实例生效：

```typescript
import { HttpClient } from "@coding-flow/flow-core";
import { getOperatorIdentity } from "@/config/identity";

HttpClient.defaultHeaders = () => {
    const identity = getOperatorIdentity();
    return identity === null ? {} : {"X-Operator-Identity": identity};
};
```

要点：

- 返回 `{}` 表示本次不携带，后端按登录用户自身身份处理；
- 返回 `{"X-Operator-Identity": ""}` 表示**显式默认身份**，与「未携带」是两个语义，不要合并；
- 不要把身份放进 `HttpClient.defaultQueryParams`，原因见 `Capabilities/flow-core/http-client` 的「为什么身份必须走请求头」。

示例工程实现见 `apps/app-pc/src/api/index.ts` 与 `apps/app-mobile/src/api/index.ts`，身份读写封装在各自的 `src/config/identity.ts`。

## 3. 身份存储与切换

| 项 | 位置 | 说明 |
|---|---|---|
| 存储键 | `localStorage['flow_operator_identity']` | 空串表示默认身份 |
| 读取 | `getOperatorIdentity(): string \| null` | 未设置返回 `null` |
| 写入 | `setOperatorIdentity(identity: string)` | 传空串即切回默认身份 |
| 选项 | `IDENTITY_OPTIONS` | 示例值：默认身份 / `department1` / `department2` |

示例工程的切换入口（**仅作参考实现**，真实项目按自己的组织模型替换）：

| 端 | 组件 | 位置 |
|---|---|---|
| PC | `apps/app-pc/src/components/identity-switch` | 右下角悬浮卡片 |
| 移动端 | `apps/app-mobile/src/components/identity-switch` | 首页卡片 + 底部选择层 |

两个实现的共同约束：

- 切换后**整页刷新**：身份同时影响审批面板的可用动作、取人脚本上下文与本次提交的留痕身份，重新拉取是最可靠的方式；
- 展示值必须随 `storage` / `hashchange` 事件同步，否则会出现「界面显示 `department1`、请求其实按默认身份发出」的假象。

## 4. 列表展示口径（办理人）

待办 / 已办 / 抄送 / 全部流程的列表使用**一列「办理人」**展示，单元格内容为「姓名 + 身份」，身份为空时显示「默认身份」。

取值规则（`apps/app-pc/src/pages/todo.tsx`、`apps/app-mobile/src/pages/todo.tsx`）：

| 列表 | 姓名来源 | 身份来源 |
|---|---|---|
| 待办 / 抄送 / 全部 | `currentOperatorName`（待办归属人） | `currentOperatorIdentity` |
| 已办 | `handleOperatorName` → 回退 `currentOperatorName` | `handleOperatorIdentity` → 回退 `currentOperatorIdentity` |

- 已办优先取 `handleOperator*`：它记录的是**谁实际办理了这条记录**（通过 / 拒绝 / 退回 / 转办 / 委派），比「待办归属人」准确；
- `handleOperator*` 为空时回退到归属人；
- **列表本身不按身份过滤**，同一人员的所有身份记录都会出现，因此不做「按身份隐藏」的交互。

## 5. 锁定身份查看（可选）

默认跨身份。需要「只看当前身份的待办」时，显式传查询参数：

```
identityScope=LOCKED     // 或 lockIdentity=true
```

只接受 `ALL` / `LOCKED`，其他值在入口即报参数错误。该参数只影响查询范围，不改变「能否办理」的判定。

## 6. 操作人选择与合并审批展示口径

同一 `userId` 的不同 `identity` 是两个不同的参与人：

- 合并审批按包含 `userId` 与 `identity` 的选人需求签名分组，同一用户不同身份不会合并为同一组；
- 操作人展示文案使用 `formatOperatorDisplayLabel`：默认身份（`null` / 空串 / 缺省）显示 `姓名(userId)`，非默认身份追加 `[identity]`（如 `admin(1)[department2]`）；默认内容视图的分组说明、默认字段可选范围 `extra` 与控件选项 label 均按此口径展示；
- 异签分组说明由 `describeOperatorSelectGroupDifferences` 明确列出差异项（节点 / 候选范围 / 候选人身份 / 人数上限），避免同用户不同身份的分组显示相同文案；
- 提交参数保持现有契约：`operatorSelectMap` 始终传人员 id；候选范围含非默认身份的分组额外生成 `operatorSelectOperators`，按 `{operatorId, identity}` 携带身份；不改变后端字段。
- 选人内容视图的 `value` / `initialValue` 按节点保存 `userId[]`，**同一 `NodeOption.operators` 内不支持同一 `userId` 多身份独立选择**：若候选范围出现同 `userId` 不同 `identity`，控件无法区分且提交按候选顺序取首个匹配身份生成 `operatorSelectOperators`。取人脚本应保证单个节点候选范围内 `userId` 唯一；跨节点或跨记录的同 `userId` 不同 `identity` 拆分不受此限制。

## 7. 常见问题

| 现象 | 原因 | 处理 |
|---|---|---|
| 流程列表 / 待办 500，报 `Field operatorIdentity not found in class hierarchy` | 身份被放进了 query 参数 | 改用 `HttpClient.defaultHeaders` |
| 界面显示某身份，记录落库却是默认身份 | 切换后未重新拉取，或注入点未生效 | 确认切换后刷新，并检查 `defaultHeaders` 是否在启动时设置 |
| 切换身份后待办条数没变 | 符合预期：身份不改变可见范围 | 需要隔离时用 `identityScope=LOCKED` |
| 找不到「审批人是自己」的待办 | 发起时指定审批人只带人员 id、身份为默认身份 | 见后端集成说明的「为什么审批人是 admin 却找不到」 |
