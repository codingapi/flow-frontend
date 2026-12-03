---
name: flow-core/http-client
module: flow-core
description: 基于 axios 封装的 HTTP 客户端，提供请求/响应拦截器、token 自动管理、分页查询、文件下载等能力
status: 已实现
scope: 前端
source: 项目自有
import: "@coding-flow/flow-core"
symbols:
  - HttpClient
  - MessageBox
  - Response
  - DefaultHeadersProvider
  - DefaultQueryParamsProvider
  - mergeDefaultHeaders
content_hash: c263693f4b69b45dfe5f44117f3c8736e01a4d42d10acb7bc9f8ab3a9bbb023b
---

## 解决什么问题

项目中所有 API 请求需要统一处理以下关注点：

- Token 鉴权：自动在请求头中注入 Authorization，响应中自动刷新 token
- 错误处理：统一的 token 过期、权限不足、业务错误的提示处理
- 分页查询：支持 Base64 编码的排序、过滤、匹配参数
- 文件下载：支持 GET/POST 方式的 blob 下载

`HttpClient` 将这些通用逻辑封装在拦截器中，业务代码只需关注请求 URL 和参数。

## 如何使用

### 1. 创建实例

```typescript
import { HttpClient } from "@coding-flow/flow-core";

const http = new HttpClient(
    30000,  // timeout
    { success: (msg) => message.success(msg), error: (msg) => message.error(msg) },
    '/api'  // baseUrl
);
```

### 2. 发起请求

```typescript
// GET 请求
const res: Response = await http.get('/users', { page: 1 });

// POST 请求
const res: Response = await http.post('/users', { name: 'test' });

// PUT / DELETE
await http.put('/users/1', { name: 'updated' });
await http.delete('/users/1');

// 分页查询（排序、过滤参数自动 Base64 编码）
const page = await http.page('/users', { current: 1, pageSize: 10 }, sort, filter, match);

// 文件下载
await http.download('/export/csv', 'data.csv');
await http.postDownload('/export/csv', params, 'data.csv');
```

### 3. Response 类型

```typescript
type Response = {
    success: boolean;
    errCode?: string;
    errMessage?: string;
    data?: any;
    total?: number;
}
```

## 全局扩展点

`HttpClient` 有三个**静态**属性，宿主在应用启动时设置一次，对所有实例、所有包生效（`packages/flow-core/src/http.ts`）。它们是宿主注入公共上下文的唯一入口，不需要每个页面各自拼参数。

| 静态属性 | 类型 | 默认值 | 作用 |
|---|---|---|---|
| `defaultHeaders` | `() => Record<string, string \| undefined>` | `() => ({})` | 每次请求合并到请求头 |
| `defaultQueryParams` | `() => Record<string, any>` | `() => ({})` | 每次请求合并到 query 参数 |
| `defaultQueryParamsPathPrefixes` | `string[]` | `['/api/']` | `defaultQueryParams` 生效的路径前缀白名单 |

### 合并规则

| 规则 | 请求头 | query 参数 |
|---|---|---|
| 值为 `undefined` / `null` | 跳过（本次不携带） | 跳过 |
| 值为空字符串 | **保留**，用于表达「显式选择默认身份」 | 保留 |
| 与已有同名参数冲突 | 默认值覆盖 | 默认值覆盖 |
| 生效范围 | 全部请求 | 仅 `defaultQueryParamsPathPrefixes` 命中的请求 |

```typescript
import { HttpClient } from "@coding-flow/flow-core";

// 启动时设置一次（示例见 apps/app-pc/src/api/index.ts）
HttpClient.defaultHeaders = () => {
    const identity = getOperatorIdentity();
    // null 表示「未选择」→ 不携带该头，由后端回退到登录用户自身身份
    return identity === null ? {} : {"X-Operator-Identity": identity};
};
```

### 为什么身份必须走请求头

引擎的部分查询接口（如 `/api/query/workflow/list`）用 `SearchRequest` 接收请求，会把**所有** query 参数当作实体过滤字段解析。多带一个 `operatorIdentity` 就会抛 `Field operatorIdentity not found in class hierarchy`，待办 / 已办 / 抄送 / 流程列表全部 500。

因此：**请求上下文（当前操作身份等）放 `defaultHeaders`，不要放 `defaultQueryParams`。** `defaultQueryParams` 只用于确实需要以 query 形式传递、且只作用于流程引擎接口的公共参数。

### 前缀白名单不要放宽

`defaultQueryParamsPathPrefixes` 默认只含 `/api/`（流程引擎接口）。**不要**改成「所有请求」或 `['/']`：宿主自有接口常把 query 参数直接映射成查询条件（`SearchRequest` / `FastRepository`），多一个未声明的参数同样会 500。

补充规则（实现层）：

- 绝对地址（`http://` / `https://` 开头）的请求即使命中前缀也不注入，避免把身份发给第三方；
- 白名单为空数组时**显式关闭**注入；
- 匹配时把 `baseURL` 与 `url` 拼成完整路径再比较，宿主配置了 `baseURL` 也不会失效。

## 使用实例

各业务模块的 API 层均通过 `HttpClient` 实例封装后端接口调用，如审批 API、设计面板 API 等。

宿主接入身份的具体做法（注入方式、切换入口、列表展示口径）见 [多身份接入](../../integration/operator-identity.md)。
