# 插件定制机制

> 本文面向集成方，系统介绍 Flow Frontend 提供的全部扩展点。文档内容均对应实际源码，可按章节标注的源码路径核对。
>
> 涉及包：
> - `@coding-flow/flow-core` — 无 UI 内核（packages/flow-core）
> - `@coding-flow/flow-types` — 全局类型（packages/flow-types）
> - `@coding-flow/flow-approval-presenter` — 审批展示器框架（packages/flow-approval-presenter）
> - `@coding-flow/flow-pc-approval` — PC 审批组件（packages/flow-pc/flow-pc-approval）
> - `@coding-flow/flow-mobile-approval` — 移动审批组件（packages/flow-mobile/flow-mobile-approval）
> - `@coding-flow/flow-design` — 流程设计器（packages/flow-design）

---

## 1. 扩展点总览

前端框架的扩展点按**分层**组织，越靠下层越通用：

| 层级 | 包 | 扩展点 | 能力 |
|------|-----|--------|------|
| 内核层 | flow-core | ViewBindPlugin | 全局视图组件注册中心（替换任意 UI） |
| 内核层 | flow-core | EventBus | 全局发布-订阅事件总线 |
| 内核层 | flow-core | BasePresenter / PresenterHooks | Presenter 模式（业务逻辑与视图分离） |
| 内核层 | flow-core | HttpClient / MessageBox | HTTP 客户端与消息提示 |
| 内核层 | flow-core | FlowMessageRegistry / FlowMessageKey | 全局消息文案 |
| 内核层 | flow-core | GroovyScriptConvertorUtil | Groovy 脚本解析工具 |
| 审批领域层 | flow-approval-presenter | FlowApprovalApi 接口 | 替换审批后端 API 实现 |
| 审批领域层 | flow-approval-presenter | 通过确认计划 API | 预检构建单条/合并确认计划、统一提交与回退 |
| 审批领域层 | flow-approval-presenter | 8 个子视图插件 | 替换选人/减签/签名/节点选择视图（见 §3.3） |
| 审批领域层 | flow-approval-presenter | `OperatorSelectViewPluginKey`（内容级契约） | 同一自定义视图替换独立选人弹框与合并确认弹框的操作人选择内容区（见 §3.3.1） |
| 审批领域层 | flow-approval-presenter | ActionInterceptor | 审批动作拦截器（提交前拦截） |
| 审批领域层 | flow-approval-presenter | DialogContentProvider | 审批弹框标题与中间内容自定义 |
| 审批领域层 | flow-approval-presenter | AdvicePolicyProvider | 审批意见策略（按动作隐藏/必填/默认意见/快捷模板） |
| 审批领域层 | flow-approval-presenter | FlowMockContext / mockKey | Mock 模式支持 |
| 审批领域层 | flow-approval-presenter | operator-count 工具 | 选人数量限制适配 |
| 审批领域层 | flow-types | FormActionContext | 自定义表单数据注入 |
| 表面层(P端) | flow-pc-approval | 布局/动作 key + ActionFactory | 替换审批页布局与按钮 |
| 表面层(移动端) | flow-mobile-approval | 布局/动作 key + ActionFactory | 同上（移动端实现） |
| 表面层 | flow-pc-approval / flow-mobile-approval | `APPROVAL_ADVICE_VIEW_KEY` | 仅替换审批意见输入框 |
| 表面层 | flow-pc-approval / flow-mobile-approval | registerFormItems | 注册自定义表单字段类型 |
| 设计器 | flow-design | FlowNodeRegistry | 节点类型注册（19 种内置） |
| 设计器 | flow-design | 11 个视图插件 key | 替换脚本编辑器/导入视图等 |
| 设计器 | flow-design | ActionFactory | 动作表单注册 |
| 设计器 | flow-design | Strategy 策略组件 | 节点配置策略 |

所有机制遵循 **「注册即覆盖，不注册用默认」** 原则，对现有行为零影响。

---

## 2. 内核层扩展点（@coding-flow/flow-core）

### 2.1 ViewBindPlugin — 全局视图组件注册中心

**源码**：`packages/flow-core/src/view-plugin.ts`

ViewBindPlugin 是框架最核心的定制入口，几乎所有 UI 组件都可以通过它被替换。它是一个**单例**，通过 `register(name, component)` 注册、`get(name)` 获取。

```typescript
export class ViewBindPlugin {
    public static getInstance(): ViewBindPlugin;
    public register(name: string, view: React.ComponentType<any>): void;
    public unregister(name: string): void;   // 注销已注册视图，回退默认实现
    public get(name: string): React.ComponentType<any> | undefined;
}
```

**工作原理**：框架在每个关键组件渲染前，都会先通过 `ViewBindPlugin.get(key)` 查找是否已有注册组件。若找到则直接渲染该组件（`<XxxComponent {...props} />`），否则渲染框架默认实现。这是各插件视图组件（见 §2.1 之后的各章）的统一定制模式：

```tsx
// 框架内部逻辑示例（任一插件视图组件）
const XxxComponent = ViewBindPlugin.getInstance().get(VIEW_KEY);
if (XxxComponent) {
    return <XxxComponent {...props} />;  // 已注册 → 渲染自定义组件
}
// 未注册 → 渲染内置默认 UI
```

**注册示例**（真实案例，`apps/app-pc/src/hooks/register-plugin-view.tsx`）：

```tsx
import { ViewBindPlugin } from "@coding-flow/flow-core";
import { IMPORT_FORM_VIEW_KEY } from "@coding-flow/flow-design";

export const registerPluginView = () => {
    if (!registerRef) {   // 建议用模块级标记保证只注册一次
        registerRef = new RegisterRef();
        ViewBindPlugin.getInstance().register(IMPORT_FORM_VIEW_KEY, ImportFormView);
    }
}
```

> **注意**：`register` 以 key 为索引，后注册的组件会覆盖先注册的。key 常量与 Props 契约见后续各章。

### 2.2 EventBus — 全局事件总线

**源码**：`packages/flow-core/src/event.ts`

EventBus 提供发布-订阅模式的事件通信，允许集成方监听框架内部事件，也可用于自定义动作的前端事件触发。

```typescript
export class EventBus {
    public static getInstance(): EventBus;
    public on(eventName: string, callback: Function): void;
    public emit(eventName: string, ...args: any[]): void;
    public off(eventName: string, callback?: Function): void;  // 不传 callback 则移除该事件全部监听
}
```

**使用场景一：自定义动作的前端事件触发**

后端可通过 `FlowAction.triggerFrontEvent` 字段配置一个事件名。当该动作按钮被点击时，框架会自动 `emit` 该事件：

```typescript
// 后端配置 flowAction.triggerFrontEvent = 'compile' 后，前端 App 层监听：
EventBus.getInstance().on('compile', () => {
    // 处理前端事件
});
```

**使用场景二：自定义组件中与其他模块通信**

```typescript
// 自定义 Header 组件中发送事件
const MyHeader = () => {
    const handleClick = () => {
        EventBus.getInstance().emit('header:refresh');
    };
    return <button onClick={handleClick}>刷新</button>;
};
```

> **注意**：`emit` 会逐个执行回调，单个回调抛出的异常会被捕获并 `console.error`，不会中断后续回调的执行。

### 2.3 BasePresenter / PresenterHooks — Presenter 模式

**源码**：`packages/flow-core/src/presenter.ts`、`packages/flow-core/src/hooks.ts`、`packages/flow-core/src/dispatch.ts`

Presenter 模式是框架业务逻辑与视图分离的核心机制：业务类（class）持有 `state + dispatch + model` 三要素，通过 `PresenterHooks.create()` 桥接 React useState，自动同步 state。

```typescript
// dispatch 类型
export type Dispatch<T> = (updater: ((prevState: T) => T) | T) => void;

// 基类
export class BasePresenter<S, M> {
    protected state: S;
    protected readonly dispatch: Dispatch<S>;
    protected readonly model: M;
    public constructor(state: S, dispatch: Dispatch<S>, model: M);
    public syncState(state: S): void;   // 外部 state 变化后同步内部快照
}

// 构造器类型
export type PresenterConstructor<P extends BasePresenter<S, M>, S, M> = {
    new(state: S, dispatch: Dispatch<S>, model: M): P;
};

// 桥接 React（注意：参数名源码拼写为 initStata）
export class PresenterHooks {
    public static create<P, S, M>(
        PresenterClass: PresenterConstructor<P, S, M>,
        initStata: S,
        model: M
    ): { state: S; presenter: P };
}
```

**使用方式**：

```typescript
import { BasePresenter, PresenterHooks } from "@coding-flow/flow-core";

interface MyState { count: number }
interface MyModel { api: MyApi }

class MyPresenter extends BasePresenter<MyState, MyModel> {
    public increment() {
        this.dispatch(prev => ({ ...prev, count: prev.count + 1 }));
    }
}

// 在 React 组件中：
const { state, presenter } = PresenterHooks.create(MyPresenter, { count: 0 }, { api });
```

**ContextScope 模式**：业务模块还会用 `ContextScope` 类封装 Presenter 并注入 React Context。审批模块的 `ApprovalContextScope`（见 §3）与设计器的 `NodeScope` 均采用此模式，集成方**无需自行实现**，只需通过对外 hook（如 `useApprovalContext()`）访问。

> **扩展场景**：Presenter 模式的扩展点在于——集成方可以**继承框架的 Presenter 类**（如 `FlowActionPresenter`）或**自定义 Presenter + ContextScope** 注入自己的 Context，从而在不改视图的前提下扩展业务逻辑。

### 2.4 HttpClient / MessageBox — HTTP 层

**源码**：`packages/flow-core/src/http.ts`

框架通过 `HttpClient` 封装 HTTP 请求。集成方可自定义超时、消息提示盒子与基础路径。

```typescript
export interface MessageBox {
    success: (msg: string) => void;
    error: (msg: string) => void;
}

export class HttpClient {
    public constructor(timeout: number, messageBox: MessageBox, baseUrl?: string);
    public setMessageBox(messageBox: MessageBox): void;   // 动态替换消息提示
    public get<T>(url: string, params?: any): Promise<Response<T>>;
    public post<T>(url: string, data: any): Promise<Response<T>>;
    public page<T>(url: string, params: any, sort: any, filter: any, match: any): Promise<...>;
    public postDownload(url: string, data: any, filename?: string): Promise<...>;
}
```

**使用方式**：

```typescript
import { HttpClient } from "@coding-flow/flow-core";

const myMessageBox: MessageBox = {
    success: (msg) => Notify.success(msg),
    error: (msg) => Notify.error(msg),
};

// 方式一：构造时注入
const httpClient = new HttpClient(30000, myMessageBox, '/api');

// 方式二：动态替换
httpClient.setMessageBox(myMessageBox);
```

> **提示**：message 文案本身可以通过 [FlowMessageRegistry 消息提示定制](./message-customization.md) 进一步自定义。审批模块的默认 `httpClient` 实现见 `flow-pc-approval/src/api/index.ts` / `flow-mobile-approval/src/api/index.ts`。

### 2.5 FlowMessageRegistry / FlowMessageKey — 消息文案

**源码**：`packages/flow-core/src/message.ts`

框架所有消息提示（HTTP 错误、审批成功/失败、设计器编译等）的文案都通过 `FlowMessageRegistry` 管理。`FlowMessageKey` 共 29 个常量，如：

- `FlowMessageKey.HTTP_TOKEN_EXPIRED`（`'http.token.expired'`）
- `FlowMessageKey.APPROVAL_PASS`（`'approval.pass'`）
- 设计器脚本编译：`DESIGN_SCRIPT_COMPILE_SUCCESS / FAILED / ERROR`

```typescript
export class FlowMessageRegistry {
    public static getInstance(): FlowMessageRegistry;
    public register(key: string, value: string | ((data?: any) => string)): void;
    public registerAll(messages: Record<string, string | ((data?: any) => string)>): void;
    public get(key: string, data?: any): string;
}
```

**使用方式**（支持函数式文案，接收 `FlowActionPresenter.buildActionContext()` 构建的上下文）：

```typescript
import { FlowMessageRegistry, FlowMessageKey } from "@coding-flow/flow-core";

FlowMessageRegistry.getInstance().registerAll({
    [FlowMessageKey.APPROVAL_PASS]: '审批通过',
    [FlowMessageKey.APPROVAL_SAVE]: (data) =>
        data.isStartNode ? '流程已发起' : '已保存',
});
```

> 详细清单见 [消息提示定制](./message-customization.md)。

### 2.6 GroovyScriptConvertorUtil — Groovy 脚本工具

**源码**：`packages/flow-core/src/groovy.ts`

设计器与审批的动作脚本都是 Groovy 字符串，脚本头部带 `// @SCRIPT_TITLE`、`// @SCRIPT_META`、`// @CUSTOM_SCRIPT` 标记。`GroovyScriptConvertorUtil` 提供解析与转换工具：

```typescript
export class GroovyScriptConvertorUtil {
    public static isCustomScript(script: string): boolean;   // 是否为高级（自定义）脚本
    public static toCustomScript(script: string): string;    // 给脚本加 @CUSTOM_SCRIPT 标记
    public static getScriptTitle(script: string): string;    // 读取 @SCRIPT_TITLE
    public static getScriptMeta(script: string): string;     // 读取 @SCRIPT_META（JSON 字符串）
    public static formatScript(script: string): string;      // 格式化脚本
}
```

典型用法（设计器 `useScriptMetaData` hook，`flow-design/src/script-components/hooks/use-script-meta-data.ts`）：

```typescript
export const useScriptMetaData = (script: string) => {
    const meta = GroovyScriptConvertorUtil.getScriptMeta(script);
    if (meta) { return JSON.parse(meta); } else { return {}; }
};
```

---

## 3. 审批领域扩展点（@coding-flow/flow-approval-presenter）

### 3.1 FlowApprovalApi — 替换后端 API 实现

**源码**：`packages/flow-approval-presenter/src/typings/index.ts`

审批模块的所有后端调用都经由 `FlowApprovalApi` 接口。默认实现为 `FlowApprovalApiImpl`（底层调用 `HttpClient` 请求 `/api/cmd/record/*` 与 `/api/query/record/*`）。集成方实现该接口即可适配自有后端。

```typescript
export interface FlowActionPrecheckResult {
    recordId: number;
    manualNodeSelectRequired?: boolean;   // 本次提交第一步需先人工选择下级分支
    manualNodeOptions?: NodeOption[];     // 人工分支选项
    options: NodeOption[];                // 下游需设定操作人的节点
    confirmationUndetermined?: boolean;   // 无法静态判定确认需求，不得当作无需确认
}

export interface FlowApprovalApi {
    create(body: Record<string, any>, mockKey: string): Promise<number>;
    processNodes(body: Record<string, any>, mockKey: string): Promise<ProcessNode[]>;
    action(body: Record<string, any>, mockKey: string): Promise<any>;
    /**
     * 动作只读预检（可选）：返回每条记录本次提交的操作人/人工分支需求。
     * 未实现（旧后端）或预检失败时，通过动作自动回退到原有独立弹框提交流程。
     */
    precheck?(body: Record<string, any>, mockKey: string): Promise<FlowActionPrecheckResult[]>;
    revoke(id: any, mockKey: string): Promise<any>;
    urge(id: any, mockKey: string): Promise<any>;
    resetSubProcess(body: Record<string, any>, mockKey: string): Promise<any>;
    reissue(body: Record<string, any>, mockKey: string): Promise<any>;
}
```

**注入方式**：`createApprovalContext(props, api)` 是一个 **React Hook**（内含 `useRef`/`useDispatch`/`useSelector`），必须在组件内调用。框架内部通过 `useApprovalContext()` 返回的 ContextScope 访问 Presenter。

```tsx
import { createApprovalContext } from "@coding-flow/flow-approval-presenter";

const myApi: FlowApprovalApi = {
    create: async (body, mockKey) => { /* 自定义实现 */ },
    processNodes: async (body, mockKey) => { /* ... */ },
    action: async (body, mockKey) => { /* ... */ },
    revoke: async (id, mockKey) => { /* ... */ },
    urge: async (id, mockKey) => { /* ... */ },
    resetSubProcess: async (body, mockKey) => { /* 子流程数据重置 */ },
    reissue: async (body, mockKey) => { /* 已完成流程二次发起 */ },
};

// 在 React 组件中（不能脱离组件调用）：
const { state, context } = createApprovalContext(props, myApi);
```

**替换默认实现**：框架默认在 `layout/index.tsx` 中调用 `createApprovalContext(props, new FlowApprovalApiImpl())`。集成方若要替换，需自行实现 `ApprovalLayout`/`ApprovalPanel` 的等价入口（参考 `flow-pc-approval/src/components/flow-approval/layout/index.tsx` 与 `view.tsx`），将自定义 API 传入。

### 3.2 审批上下文 hooks

**源码**：`packages/flow-approval-presenter/src/hooks/use-approval-context.ts`、`packages/flow-approval-presenter/src/hooks/use-mock-context.tsx`

审批模块通过 `Provider store={approvalStore}` + `ApprovalContext.Provider` 注入全局状态，向集成方暴露两个 hook：

```typescript
// 审批上下文：state 为 Redux 响应式状态，context 为 ContextScope（含 Presenter 访问入口）
export const useApprovalContext = () => {
    // 返回 { state, context }
    // state: ApprovalState = { flow?: FlowContent; review?: boolean; actionLoading?: boolean; mergeSingleRecordId?: number }
    // context.getPresenter().getFlowActionPresenter() / getFormActionContext() 等
}

// Mock 上下文：返回 FlowMockContext 注入的 mockKey（默认为 undefined）
export const useMockContext = () => { ... }
```

**在自定义组件中访问框架业务逻辑**：

```tsx
const MyCustomView = () => {
    const { state, context } = useApprovalContext();
    const actionPresenter = context.getPresenter().getFlowActionPresenter();
    // 提交审批
    const res = await actionPresenter.action(actionId, params);
    // 校验动作可见性
    const hidden = FlowActionPresenter.isActionHidden(state.flow?.actions || [], actionId);
    return null;
};
```

### 3.3 审批子视图插件（8 个）

**源码**：`packages/flow-approval-presenter/src/plugins/*-type.ts`（key 常量与 Props 接口）、`flow-pc-approval/src/plugins/view/*.tsx` 与 `flow-mobile-approval/src/plugins/view/*.tsx`（默认实现）

审批动作的**人员选择、签名、节点选择**等子视图均为可替换插件。key 常量与 Props 接口定义在 `@coding-flow/flow-approval-presenter`，默认实现组件在 PC/移动端各有一份。**注册即替换默认实现**；其中 `OperatorSelectViewPluginKey` 为内容级契约（只替换操作人选择内容区，弹框壳仍由框架控制，详见 §3.3.1），其余为整体视图替换。

| key 常量（导出名） | key 值 | 默认 UI（PC） | 默认 UI（移动端） | 使用位置 |
|---|---|---|---|---|
| `AddAuditViewPluginKey` | `'AddAuditViewPlugin'` | antd Select | antd-mobile Selector | 加签动作 |
| `ReduceAuditViewPluginKey` | `'ReduceAuditViewPlugin'` | antd Select（候选人来自 `currentNodeOperators`） | antd-mobile Selector | 减签动作 |
| `DelegateViewPluginKey` | `'DelegateViewPlugin'` | antd Select | Selector | 委托动作 |
| `TransferViewPluginKey` | `'TransferViewPlugin'` | antd Select | Selector | 转办动作 |
| `ReturnViewPluginKey` | `'ReturnViewPlugin'` | antd Select（退回节点） | Selector | 退回动作 |
| `SignKeyViewPluginKey` | `'SignKeyViewPlugin'` | antd Input.TextArea | antd-mobile TextArea | 通过/驳回动作（签名） |
| `OperatorSelectViewPluginKey` | `'OperatorSelectViewPlugin'` | `OperatorSelectContentView`（antd 受控字段） | `OperatorSelectContentView`（antd-mobile 受控字段） | 独立选人弹框（含兜底、批量兜底）与合并确认弹框的操作人选择内容区 |
| `ManualViewPluginKey` | `'ManualViewPlugin'` | ResizableModal + antd Select | PopupModal + Selector | 独立人工分支弹框（合并确认弹框默认内嵌字段；兜底路径使用本插件） |

**组件 Props 契约**（自定义组件必须兼容）：

```typescript
// 选人类（加签/委托/转办）— 三个接口字段完全一致
interface AddAuditViewPlugin {   // DelegateViewPlugin / TransferViewPlugin 同构
    onChange?: (value: string | string[]) => void;   // 返回用户
    value?: string | string[];
    action?: React.Ref<ApprovalViewPluginAction>;    // 动作控制
    maxOperatorCount?: number;                       // 最大可选人数，-1/缺省=不限制
}

// 减签（候选人为详情响应的 currentNodeOperators）
interface ReduceAuditViewPlugin {
    onChange?: (value: string | string[]) => void;
    value?: string | string[];
    action?: React.Ref<ApprovalViewPluginAction>;
}

// 退回节点选择（无 maxOperatorCount）
interface ReturnViewPlugin {
    onChange?: (value: string | string[]) => void;
    value?: string | string[];
    action?: React.Ref<ApprovalViewPluginAction>;
}

// 签名
interface SignKeyViewPlugin {
    current: FlowOperator;                            // 当前用户
    onChange?: (value: string) => void;
    value?: string;
    action?: React.Ref<ApprovalViewPluginAction>;
}

// 指定操作人（内容级契约：独立选人弹框与合并确认弹框操作人区共用，详见 §3.3.1）
interface OperatorSelectViewPlugin {
    context: OperatorSelectViewContext;                    // standalone | plan
    title?: string;
    description?: string;
    groups: OperatorSelectViewGroup[];
    value: Record<string, Record<string, number[]>>;       // groupKey -> nodeId -> userId[]
    initialValue: Record<string, Record<string, number[]>>;
    errors: Record<string, Record<string, string>>;        // groupKey -> nodeId -> 错误文案
    errorMessage?: string;
    disabled?: boolean;
    onChange: (value: Record<string, Record<string, number[]>>) => void;
}

// 手动节点走向选择（独立弹框）
interface ManualViewPlugin {
    onChange: (value: string) => void;   // 返回下级节点 id；取消返回 ''
    options: NodeOption[];
    action?: React.Ref<ApprovalViewPluginAction>;
}

// 动作控制接口：暴露验证方法给框架在提交前调用
interface ApprovalViewPluginAction {
    onValidate: () => Promise<boolean>;
}
```

`NodeOption`（`flow-types/src/types/flow-approval.ts`）：

```typescript
export interface NodeOption {
    id: string;
    name: string;
    type: string;
    display: boolean;
    operators?: ProcessNodeOperator[];   // 可选人员范围；为空/缺省表示不限范围
    maxOperatorCount?: number;           // 最大可选人数，-1/缺省=不限制，1=单选
}
```

**注册示例**：

```tsx
import { ViewBindPlugin } from "@coding-flow/flow-core";
import { SignKeyViewPluginKey } from "@coding-flow/flow-approval-presenter";

const MySignatureView: React.FC<SignKeyViewPlugin> = (props) => (
    <div>
        <input value={props.value} onChange={e => props.onChange?.(e.target.value)} />
    </div>
);

ViewBindPlugin.getInstance().register(SignKeyViewPluginKey, MySignatureView);
```

> **重要**：`maxOperatorCount` 由框架从 `FlowAction.maxOperatorCount` 透传给选人视图（`add-audit.tsx`/`delegate.tsx`/`transfer.tsx` 中 `maxOperatorCount={action.maxOperatorCount}`）。自定义选人组件**必须**据此限制可选人数：`maxOperatorCount === 1` 时单选，正整数时限制多选上限，`-1`/缺省不限制。

### 3.3.1 `OperatorSelectViewPluginKey` — 内容级操作人选择视图（issue #351）

**源码**：`flow-approval-presenter/src/plugins/operator-select-type.ts`（key 常量与 Props 接口）、`flow-approval-presenter/src/utils/operator_select_view.ts`（默认值/校验/适配工具）；PC 默认实现 `flow-pc-approval/src/components/flow-approval/components/operator_select_content_view.tsx`，移动端默认实现 `flow-mobile-approval/src/components/flow-approval/components/operator_select_content_view.tsx`，两包入口均导出 `OperatorSelectContentView` 与 `OperatorSelectField`。

**同一注册点、两处界面**：宿主只注册一次 `ViewBindPlugin.getInstance().register(OperatorSelectViewPluginKey, MyView)`，PC 与移动端、独立「请选择操作人」弹框（含兜底与批量兜底）以及通过动作合并确认弹框的操作人选择区都渲染该组件。外围弹框壳（标题、取消/确定按钮、校验触发）与合并弹框的审批意见、签名、人工分支 `ManualSelectField`、阻塞提示、失败明细、提交按钮仍由框架控制。

**Props 契约**（`OperatorSelectViewPlugin`，PC/移动端一致）：

| 字段 | 类型 | 语义 |
|---|---|---|
| `context` | `OperatorSelectViewContext` | `mode: 'standalone' \| 'plan'`；`plan` 时另有 `planMode: 'single' \| 'batch'`、`actionId`，已选人工分支时另有 `manualNodeId` |
| `title` / `description` | `string`（可选） | 顶层标题/说明：独立弹框为弹框标题与兜底说明；合并弹框缺省（分组标题/说明在 `groups[]`） |
| `groups` | `OperatorSelectViewGroup[]` | 分组列表：`key`（独立弹框固定 `'standalone'`，合并弹框为计划分组键 `group-0`…）、`options: NodeOption[]`、`records: OperatorSelectRecordInfo[]`、可选 `title` / `description`。`records` 的 `title` 为原始待办标题，**可能含 HTML**，由视图自行渲染或清洗；合并弹框缺失标题时框架回退「流程记录 {recordId}」。独立弹框在拿不到当前记录 id（无 `recordId` 且无 `mergeSingleRecordId`）时 `records` 为空数组 `[]` |
| `value` | `Record<string, Record<string, number[]>>` | 当前选中值（受控）：分组键 → 节点 id → 操作人 userId 数组；单选也用数组 |
| `initialValue` | 同上 | 初始/默认选中值：有候选范围时默认全选并截断到 `maxOperatorCount`（无候选范围默认空） |
| `errors` | `Record<string, Record<string, string>>` | 字段级错误：分组键 → 节点 id → 统一错误文案，无错误为 `{}` |
| `errorMessage` | `string`（可选） | 最近一次确认/提交被框架拦截时的整体错误文案 |
| `disabled` | `boolean`（可选） | 提交中或人工分支二次预检刷新中为 `true` |
| `onChange` | `(value) => void` | 每次回传**完整新值**，框架整体替换、不做增量合并 |

**最小注册示例**（宿主只画 UI，不复制业务规则）：

```tsx
import React from "react";
import { ViewBindPlugin } from "@coding-flow/flow-core";
import {
    OperatorSelectViewPlugin,
    OperatorSelectViewPluginKey,
} from "@coding-flow/flow-approval-presenter";

const MyOperatorSelectContent: React.FC<OperatorSelectViewPlugin> = (props) => {
    const { groups, value, errors, errorMessage, disabled, onChange } = props;

    const update = (groupKey: string, optionId: string, ids: number[]) => {
        onChange({
            ...value,
            [groupKey]: {
                ...(value[groupKey] ?? {}),
                [optionId]: ids,
            },
        });
    };

    return (
        <div>
            {groups.map((group) => (
                <section key={group.key}>
                    {group.title && <h4>{group.title}</h4>}
                    {group.description && <p>{group.description}</p>}
                    {/* group.records[].title 可能含 HTML，此处按纯文本展示；需要富文本时由宿主自行清洗 */}
                    {group.records.length > 0 && (
                        <p>适用记录：{group.records.map((record) => record.title).join("、")}</p>
                    )}
                    {group.options.map((option) => {
                        const ids = value[group.key]?.[option.id] ?? [];
                        const error = errors[group.key]?.[option.id];
                        return (
                            <div key={option.id}>
                                <label>{option.name} - 操作人</label>
                                {(option.operators ?? []).length > 0 ? (
                                    <select
                                        multiple
                                        disabled={disabled}
                                        value={ids.map(String)}
                                        onChange={(event) => {
                                            const nextIds = Array.from(event.target.selectedOptions)
                                                .map((item) => Number(item.value));
                                            update(group.key, option.id, nextIds);
                                        }}
                                    >
                                        {(option.operators ?? []).map((operator) => (
                                            <option key={operator.userId} value={String(operator.userId)}>
                                                {operator.name}({operator.userId})
                                            </option>
                                        ))}
                                    </select>
                                ) : (
                                    <input
                                        disabled={disabled}
                                        placeholder="请输入操作人ID，多个用逗号分隔"
                                        value={ids.join(",")}
                                        onChange={(event) => {
                                            const nextIds = event.target.value
                                                .split(",")
                                                .map((item) => Number(item.trim()))
                                                .filter((item) => !Number.isNaN(item) && item > 0);
                                            update(group.key, option.id, nextIds);
                                        }}
                                    />
                                )}
                                {error && <p role="alert">{error}</p>}
                            </div>
                        );
                    })}
                </section>
            ))}
            {errorMessage && <p role="alert">{errorMessage}</p>}
        </div>
    );
};

ViewBindPlugin.getInstance().register(OperatorSelectViewPluginKey, MyOperatorSelectContent);
```

**框架承担的数据与校验契约**：

- 校验（必填 / `maxOperatorCount` 上限 / 候选范围）由框架在独立弹框点确定、合并弹框点 OK 与提交时统一执行，单字段规则复用 `validateOperatorOptionSelection`，错误文案经 `errors` / `errorMessage` 回传并沿用现有 `message.error`（PC）/ `Toast`（移动端）提示；默认视图在字段下展示字段级错误。自定义视图无需重复实现校验规则。
- 默认选中值由 `buildOperatorSelectionInitialValue` 基于 `buildOperatorInitialValues` 生成；人工分支二次预检或分组变化后通过 `reconcileOperatorSelectionValue` 保留仍合法选择、清理过期分组/选项与超范围选择、为新选项补默认值并清空旧错误，刷新期间 `disabled=true`，`context.manualNodeId` 同步更新。
- 合并弹框提交经 `buildOperatorSelectionFormValues` 生成 `buildOperatorFieldName(group.key, option.id)` 字段，与意见/签名/人工分支合并后仍走 `validatePlanValues` / `extractGroupSelection` / `stripPlanOperatorFields` / `submitApprovalPlan`；独立弹框确认时框架把 `value.standalone` 转为 `Record<nodeId, number[]>`（仅非空）沿用现有提交与兜底批量流程，取消由弹框壳回调 `{}`。
- 可用 `ViewBindPlugin.getInstance().unregister(OperatorSelectViewPluginKey)` 注销并恢复默认实现。

**优先级与兼容性**：

| 场景 | 优先级（从高到低） |
|---|---|
| 独立 `OperatorSelectView`（含兜底、批量兜底） | `OperatorSelectViewPluginKey` 内容视图 → 默认内容（弹框壳始终由框架控制） |
| 合并确认弹框 | `APPROVAL_ACTION_PASS_KEY` 整体接管 → `DialogContentProvider` 返回 `content` 的纯确认框 → `OperatorSelectViewPluginKey` 内容视图 → 默认内容 |
| 其他扩展点 | `APPROVAL_ADVICE_VIEW_KEY`、`AdvicePolicyProvider`、`ManualViewPluginKey` 行为不变 |

> **升级注意（0.4.1 → 0.4.2）**：`OperatorSelectViewPlugin` 由「替换整个独立选人弹框」升级为上述内容级契约。旧组件需去掉自带的 `ResizableModal` / `PopupModal` 壳，把 `options` 改为 `groups`（独立场景为 `groups[0].options`），并把 `onChange({nodeId: userIds})` 改为基于 `value` 回传完整分组值 `onChange({groupKey: {nodeId: userIds}})`；取消操作由弹框壳统一处理，无需在内容组件内回调。旧整弹框组件不能再沿用：框架仍会按新契约渲染已注册组件，但旧组件读取 `props.options` 会得到 `undefined`，直接遍历/渲染 `options` 会在渲染阶段抛错（旧壳还会与外层框架弹框叠加）。必须移除旧组件自带的弹框壳，并按本节示例迁移为读取 `groups` / `value` 的内容视图。

### 3.4 maxOperatorCount — 选人数量限制能力

**说明**：`maxOperatorCount` 不仅作用于业务层，还会传递到前端组件，使前端据此适配组件呈现（单选 / 多选上限 / 不限制）。

**取值语义**（全框架统一）：

| 值 | 语义 |
|----|------|
| `-1` 或缺省 | 不限制可选人数 |
| `1` | 单人选 |
| `正整数 n` | 最多可选 n 人 |

**出现位置**：

| 位置 | 类型 | 说明 |
|------|------|------|
| `FlowAction.maxOperatorCount` | 审批动作 | 加签/委托/转办动作的选人上限 |
| `NodeOption.maxOperatorCount` | 节点选项 | 指定操作人节点、手动节点选项的选人上限 |
| `OperatorLoadStrategy.maxOperatorCount` | 设计器策略 | 操作人配置（仅 `INITIATOR_SELECT`/`APPROVER_SELECT` 范围模式显示） |
| 动作表单 `maxOperatorCount` 字段 | 设计器动作配置 | 加签/委托/转办动作表单顶部「最大可选人数」 |

**前端适配工具**（`flow-approval-presenter/src/utils/operator-count.ts`）：

```typescript
export const normalizeOperatorIds = (val: unknown): number[];
export const buildOperatorInitialValues = (options: NodeOption[]): Record<string, any>;
export const isSingleOperatorMode = (maxOperatorCount?: number): boolean;   // (max ?? -1) === 1
export const hasOperatorCountLimit = (maxOperatorCount?: number): boolean;  // (max ?? -1) >= 0
```

**自定义选人组件适配示例**：

```tsx
import { isSingleOperatorMode, hasOperatorCountLimit } from "@coding-flow/flow-approval-presenter";

const MyUserSelect: React.FC<AddAuditViewPlugin> = (props) => {
    const single = isSingleOperatorMode(props.maxOperatorCount);
    const limited = hasOperatorCountLimit(props.maxOperatorCount);
    // single → 单选组件；limited → multiple + maxCount={props.maxOperatorCount}；否则多选不限
    return <MySelect mode={single ? undefined : 'multiple'} maxCount={props.maxOperatorCount} />;
};
```

### 3.5 ActionInterceptor — 审批动作拦截器

**源码**：`packages/flow-approval-presenter/src/interceptor/action-interceptor.ts`、`packages/flow-approval-presenter/src/presenters/action.ts`

所有审批操作按钮（通过/驳回/暂存/加签/减签/委托/退回/转办/自定义）点击后、真正提交前会按订阅顺序执行拦截器。**任一拦截器返回 `false` 即短路**，终止本次操作。

```typescript
export interface ActionInterceptorContext {
    actionId: string;
    action: FlowAction | null;
    params?: any;
}
export type ActionInterceptor = (context: ActionInterceptorContext) => boolean | Promise<boolean>;

export class ActionInterceptorManager {
    public add(interceptor: ActionInterceptor): () => void;   // 返回取消订阅函数
    public remove(interceptor: ActionInterceptor): void;
    public clear(): void;
    public size(): number;
    public async intercept(context: ActionInterceptorContext): Promise<boolean>;  // 任一 false 短路
}
```

**注入入口** — `FlowActionPresenter`：

```typescript
public addActionInterceptor(interceptor: ActionInterceptor): () => void;      // 订阅
public removeActionInterceptor(interceptor: ActionInterceptor): void;        // 取消
public async interceptAction(actionId: string, params?: any): Promise<boolean>; // 手动触发拦截
public async validateActionForm(actionId: string): Promise<boolean>;         // 手动触发通过动作的业务表单校验
public async validateActionFormData(actionId: string): Promise<{valid: boolean; formData?: Record<string, any>}>; // 校验并返回表单数据
public async action(actionId: string, params?: any): Promise<any>;            // 提交（自动先拦截）
public async prepareApprovalPlan(actionId: string, params?: any, formData?: Record<string, any>): Promise<ApprovalPlanPreparation>;
public async prepareManualBranchPlan(plan: ApprovalConfirmationPlan, manualNodeId: unknown, params?: Record<string, any>): Promise<ApprovalPlanPreparation>;
public async submitApprovalPlan(plan: ApprovalConfirmationPlan, values: Record<string, any>): Promise<ApprovalPlanSubmitResult>;
public setSubmitRecordIds(recordIds: number[]): void;                        // 合并审批：勾选的流程记录
public getSubmitRecordIds(): number[];                                       // 合并审批：读取勾选
public isBatchable(actionId: string): boolean;                               // 动作是否支持合并批量提交
```

- `action()` 提交前自动调用 `interceptAction(actionId, params)`，被拦截时返回 `{ success: false, intercepted: true }`。
- `validateActionForm()` 仅对通过动作（PASS 及其 triggerType = PASS 的自定义动作）校验业务表单，其他动作直接返回 `true`；点击「通过」时框架会在打开审批意见框**之前**调用它，校验失败由表单展示错误且不弹框（issue-246）。自定义拦截器可用同一方法手动触发表单校验。
- 拦截器与业务表单校验的相对顺序不变：拦截器仍在**提交阶段**的 `FormActionContext.validate()` 之前执行。
- 配置了 `triggerFrontEvent` 的自定义按钮不经过 `action()`，但框架默认路径**已在派发事件前自动执行拦截器**：PC 端 `custom.tsx` 与移动端 `dispatchApprovalFrontEvent`（`flow-approval-actions.tsx` 的 `handlerAction` / footer / 更多按钮）都先调用 `interceptAction`，全部放行后才 `emit`。仅当集成方用 ViewBindPlugin **完全替换**整个自定义按钮并自行处理 `emit` 时，才需在自定义组件内手动调用 `interceptAction` 以保持「点击即拦截」语义。

**使用方式**：

```tsx
const MyActionView = () => {
    const { context } = useApprovalContext();
    useEffect(() => {
        // 在提交前校验自定义表单，不通过则拦截
        const unsubscribe = context.getPresenter()
            .getFlowActionPresenter()
            .addActionInterceptor(async ({ actionId }) => {
                const form = await myFormRef.current?.validateFields().catch(() => null);
                return form !== null;
            });
        return unsubscribe;   // 组件卸载时务必取消订阅
    }, []);
    return null;
};
```

### 3.6 FormActionContext — 表单数据注入

**源码**：`packages/flow-types/src/types/form-action.ts`

当自定义表单视图（通过 ViewBindPlugin 注册）需要把自己的数据注入框架提交流程时，使用 FormActionContext。提交时框架会合并所有已注册表单的数据。

```typescript
export interface IFormAction {
    save(): any;                 // 返回表单数据
    key(): string;               // 唯一标识，用于去重
    validate(): Promise<any>;    // 表单校验
}

export class FormActionContext {
    public addAction(submit: IFormAction): void;   // 按 key 去重，重复注册忽略
    public removeAction(key: string): void;
    public save(): any;                            // 合并所有已注册表单数据（顺序 Object.assign）
    public async validate(): Promise<any>;         // 串行校验所有已注册表单
}
```

**使用方式**：

```tsx
const MyCustomFormView = () => {
    const { context } = useApprovalContext();
    const formActionContext = context.getPresenter().getFormActionContext();

    useEffect(() => {
        const formActionKey = 'my-custom-form';
        formActionContext.addAction({
            key: () => formActionKey,
            save: () => myFormRef.current?.getFieldsValue(),
            validate: () => myFormRef.current?.validateFields(),
        });
        return () => formActionContext.removeAction(formActionKey);
    }, []);

    return <MyForm ref={myFormRef} />;
};
```

> **关键点**：`FlowActionPresenter.action()` 内，通过动作（PASS 及其 triggerType = PASS 的自定义动作）会先 `FormActionContext.validate()` 再提交；其他动作 `save()` 直接提交。点击「通过」时，视图层还会在打开审批意见框前调用 `validateActionForm()` 做一次预校验，避免「先弹意见框、后提示表单必填」的交互错位（issue-246）；提交阶段的校验继续保留，防止弹框期间表单被修改。组件卸载时务必 `removeAction()` 清理。

### 3.7 FlowMockContext / mockKey — Mock 模式

**源码**：`packages/flow-approval-presenter/src/context/mock.tsx`、`packages/flow-approval-presenter/src/hooks/use-mock-context.tsx`

审批模块支持 Mock 模式：所有 `FlowApprovalApi` 调用都会附带 `mockKey` query 参数，后端据此分流到 Mock 仓储。`FlowMockContext` 由 PC 端 `FlowMock` 组件（`flow-pc-approval/src/components/flow-mock/index.tsx`）注入。

```tsx
import { FlowMockContext } from "@coding-flow/flow-approval-presenter";

// 在 App 顶层包裹 Mock 上下文
<FlowMockContext.Provider value={mockKey}>
    <ApprovalPanel ... />
</FlowMockContext.Provider>
```

集成方可直接使用框架导出的 `FlowMock` 组件（PC 端）快速搭建 mock 流程；mock 数据通过 `/api/cmd/workflow/mock` 创建、`/api/cmd/workflow/cleanMock` 清理。

### 3.8 DialogContentProvider — 审批弹框内容自定义

**源码**：`packages/flow-approval-presenter/src/interceptor/dialog-content.ts`、`packages/flow-approval-presenter/src/presenters/action.ts`

通过订阅「弹框内容提供器」，可自定义各审批动作弹框的**标题**与**中间内容**，用于隐藏审批意见框、定制确认文案等场景，无需替换整个动作按钮。

```typescript
export interface DialogContent {
    title?: React.ReactNode;       // 弹框标题（缺省用动作组件默认标题，如「审批通过」）
    content?: React.ReactNode;     // 弹框中间内容（提供后整块替换默认表单区域，确定按钮直接提交）
}
export interface DialogContentProviderContext {
    actionId: string;
    action: FlowAction | null;
}
export type DialogContentProvider = (
    context: DialogContentProviderContext
) => DialogContent | null | undefined | Promise<DialogContent | null | undefined>;
```

`DialogContentManager` 按订阅顺序依次执行提供器，**首个返回非 null（或 resolve 非 null）内容者命中并短路**；全部未命中返回 null（使用默认标题/表单）。支持基于 `actionId` 精确到单个按钮，或基于 `context.action?.type` 批量作用于某类按钮。

**注入入口** — `FlowActionPresenter`：

```typescript
public addDialogContentProvider(provider: DialogContentProvider): () => void;    // 订阅，返回取消订阅函数
public removeDialogContentProvider(provider: DialogContentProvider): void;       // 取消
public async resolveDialogContent(actionId: string): Promise<DialogContent | null>; // 动作弹框打开时调用
```

**使用方式**（`apps/app-mobile/src/components/flow-view/index.tsx` 真实示例，按 actionId 定制）：

```tsx
const MyFlowView = () => {
    const { context } = useApprovalContext();
    useEffect(() => {
        const unsubscribe = context.getPresenter()
            .getFlowActionPresenter()
            .addDialogContentProvider(({ actionId }) => {
                if (actionId === 'KYykw8pigO') {
                    return { title: '确认小额审批？', content: '提交后不可撤回' };
                }
                return null;
            });
        return unsubscribe;   // 卸载时务必取消订阅
    }, []);
    return null;
};
```

> **注意**：返回 `content` 后会整块替换弹框中间区域（含审批意见框/表单），此时确定按钮直接提交（无表单可校验）；组件卸载时务必调用订阅返回的取消函数，避免 StrictMode 或重复挂载导致提供器重复添加。

### 3.9 AdvicePolicyProvider — 审批意见策略

**源码**：`packages/flow-approval-presenter/src/interceptor/advice-policy.ts`、`packages/flow-approval-presenter/src/presenters/action.ts`

用于在不修改流程定义的前提下，由宿主按**动作类型**决定审批意见的行为：是否隐藏、是否必填、默认意见、快捷模板、最大长度。适用于「同意时不展示意见并默认填『同意』」「驳回时提供常用意见」等业务个性化场景。

```typescript
export interface AdvicePolicy {
    hidden?: boolean;          // 是否隐藏意见输入框
    required?: boolean;        // 意见是否必填（隐藏时不生效）
    defaultContent?: string;   // 默认意见（预填；隐藏时作为静默提交内容）
    templates?: string[];      // 快捷意见模板
    maxLength?: number;        // 意见最大长度，缺省 500
}
export interface AdvicePolicyContext {
    actionId: string;
    action: FlowAction | null;
    flow?: FlowContent | null;   // 当前流程内容（可读 nodeType 区分发起/审批节点）
}
export type AdvicePolicyProvider = (
    context: AdvicePolicyContext
) => AdvicePolicy | null | undefined | Promise<AdvicePolicy | null | undefined>;
```

**合并规则**（节点策略来自服务端下发的 `adviceRequired` / `adviceHidden`）：

1. `hidden` 宿主优先，未提供时沿用节点策略；
2. `required` 宿主优先，但**隐藏意见时恒为 false**，避免用户无输入入口却被拦截；
3. `defaultContent` / `templates` / `maxLength` 仅在宿主提供时生效，`templates` 自动去重。

**注入入口** — `FlowActionPresenter`：

```typescript
public addAdvicePolicyProvider(provider: AdvicePolicyProvider): () => void;              // 订阅，返回取消函数
public removeAdvicePolicyProvider(provider: AdvicePolicyProvider): void;                 // 取消
public async resolveAdvicePolicy(actionId: string): Promise<ResolvedAdvicePolicy>;       // 动作弹框打开前解析
```

**使用方式**（`useApprovalContext` 中订阅，按 `action.type` 配置；示例工程见 `apps/app-pc/src/components/flow-view/index.tsx`）：

```tsx
const MyFlowView = () => {
    const { context } = useApprovalContext();
    useEffect(() => {
        const unsubscribe = context.getPresenter()
            .getFlowActionPresenter()
            .addAdvicePolicyProvider(({ action, flow }) => {
                switch (action?.type) {
                    case 'PASS':
                        // 通过时隐藏意见框，静默提交「同意」
                        return { hidden: true, defaultContent: '同意' };
                    case 'REJECT':
                        return { required: true, templates: ['材料不全', '不符合规定'] };
                    case 'RETURN':
                        return { defaultContent: '请补充材料后重新提交' };
                    default:
                        return null;   // 不覆盖，沿用节点策略
                }
            });
        return unsubscribe;
    }, []);
    return null;
};
```

> **隐藏 ≠ 不提交**：服务端仅在节点级 `adviceHidden=true` 时放宽意见必填。若节点配置了意见必填而宿主隐藏了意见框，请同时提供 `defaultContent`，框架会以该内容静默提交，否则会命中服务端 `advice required` 校验。

**上下文能力**：`AdvicePolicyContext.flow` 即流程内容（`FlowContent`），包含 `workCode`（流程设计编码）、`workTitle`、`nodeType`、`nodeId` 等字段。同一套审批页面服务多个流程时，可据此为不同流程配置不同策略：

```tsx
addAdvicePolicyProvider(({ action, flow }) => {
    if (flow?.workCode === 'expense' && action?.type === 'REJECT') {
        return { required: true, templates: ['发票信息不完整，请补充'] };
    }
    return null;
});
```

**生效范围**：通过、拒绝始终按「未隐藏即展示」渲染意见框；退回、转办、委派在**节点要求必填**或**宿主提供策略**时展示意见框；发起节点在意见必填时会弹窗收集，避免服务端报 `advice required`。

> 加签（ADD_AUDIT）暂不提供默认意见框：该动作当前不持久化执行人意见，即使采集也会被丢弃，待后续版本评估再行支持（宿主可通过动作 key 自行覆盖视图）。

**长度上限**：默认 500 字符（`DEFAULT_ADVICE_MAX_LENGTH`），服务端在 `FlowAdviceBody#verify()` 同样以 500 字符校验，超长会返回校验错误。

### 3.10 `APPROVAL_ADVICE_VIEW_KEY` — 仅替换审批意见输入框

**源码**：`flow-pc-approval` / `flow-mobile-approval` 各自 `src/components/flow-approval/typings/plugin-type.ts`，消费点 `action/pass.tsx`、`action/reject.tsx`

与 §4.3 的动作按钮 key 不同，该 key **只替换意见输入框本身**，提交链路、必填校验、签名、选人、发起节点等逻辑全部保持默认实现。自定义组件由 `Form.Item` 注入 `value` / `onChange` 受控，并额外接收 `action` 与 `policy`：

```tsx
import { Tag, Input } from 'antd';
import { ViewBindPlugin } from '@coding-flow/flow-core';
import { APPROVAL_ADVICE_VIEW_KEY } from '@coding-flow/flow-pc-approval';

const { TextArea } = Input;

const AdviceInput: React.FC<{
    value?: string;
    onChange?: (value: string) => void;
    action?: FlowAction;
    policy?: ResolvedAdvicePolicy | null;
}> = ({ value, onChange, policy }) => (
    <>
        <TextArea
            rows={4}
            showCount
            maxLength={policy?.maxLength}
            value={value}
            onChange={(e) => onChange?.(e.target.value)}
            placeholder="请输入审批意见"
        />
        <div style={{ marginTop: 8 }}>
            {(policy?.templates ?? []).map((tpl) => (
                <Tag key={tpl} style={{ cursor: 'pointer', marginTop: 4 }} onClick={() => onChange?.(tpl)}>
                    {tpl}
                </Tag>
            ))}
        </div>
    </>
);

ViewBindPlugin.getInstance().register(APPROVAL_ADVICE_VIEW_KEY, AdviceInput);
```

> 完整示例见 `apps/app-pc/src/components/flow-view/advice-view.tsx`（含策略模板与宿主用户级常用意见的合并展示），注册位置 `apps/app-pc/src/hooks/register-plugin-view.tsx`。

> 模板数据来源由宿主决定（用户级常用意见接口、前端配置等均可）。框架只提供渲染插槽与 `policy.templates` 透传，不存储任何业务文案。
>
> 需要在组件内区分流程时，可直接使用上下文：`const { state } = useApprovalContext(); state.flow?.workCode / state.flow?.workTitle`，按流程编码加载不同模板集合（示例见 `apps/app-pc/src/components/flow-view/advice-view.tsx`）。

### 3.11 合并审批 — 多记录与单条流程

**源码**：`flow-approval-presenter/src/presenters/action.ts`、`flow-pc-approval/.../form-view-component.tsx`、`flow-mobile-approval/.../form-view-component.tsx`

`detail` 返回 `mergeable=true` 表示该待办属于记录合并组，`todos` 为组内流程记录；`todos.length > 1` 才是真正的批量场景。

| 场景 | 判定 | 按钮 | 提交目标 |
|---|---|---|---|
| 合并列表 | `mergeable && todos.length > 1` | 隐藏 `batchable=false` 的动作（减签） | 勾选的记录逐条提交 |
| 进入单条流程 | 已设置 `mergeSingleRecordId` | 按该记录的 `actions` 展示（含减签） | 固定为该记录 |
| 普通待办 | `todos.length <= 1` | 全量动作 | 当前记录 |

| 交互入口 | PC | 移动端 |
|---|---|---|
| 查看单条 | 合并表格「查看」 | 单条列表点击条目 |
| 返回合并 | 「返回」 | 「返回列表」/「批量审批」 |
| 回调 | `FormViewProps.onMergeRecordView(recordId?)` | 同左 |
| 勾选回调 | `FormViewProps.onMergeRecordIdsSelected(recordIds)` | 同左 |

| 关键状态/方法 | 说明 |
|---|---|
| `ApprovalState.mergeSingleRecordId` | 当前查看的单条流程记录 id |
| `ApprovalPresenter.getState()/updateState(partial)` | 读取/局部更新审批状态（进入/返回单条流程） |
| `FlowContent.currentNodeOperators` | 当前节点待审批人，减签候选人来源 |
| `FlowAction.batchable` | 动作是否支持合并批量提交 |

> 切换逐条/批量模式时会清空勾选，避免旧勾选被带到下一次提交。

### 3.11.1 通过动作合并确认弹框（issue #346）

通过动作（`PASS` 及 `triggerType=PASS` 的自定义动作）点击后：业务表单校验通过 → 调用只读预检（单条或只含勾选记录的合并批量）→ 在**同一个确认弹框**中渲染签名、审批意见、人工分支与选人字段 → 一次提交。预检计划与提交逻辑统一在 `@coding-flow/flow-approval-presenter`（`prepareApprovalPlan` / `prepareManualBranchPlan` / `submitApprovalPlan`），PC 与移动端组件仅负责渲染与交互。

| 能力 | 说明 |
|---|---|
| 分组选人 | 同签记录共享一组，异签记录在同一弹框内以分组展示（标题、适用记录、差异说明、各自选人字段）；空签记录直接提交 |
| 人工分支 | 未选分支时展示必填「下级节点」；选择变化后在同一个弹框内二次预检并展开/更新下游选人字段；提交携带 `manualNodeId` 与选人结果 |
| 合并阻塞标记 | 合并批量中需人工选择分支的记录不提交，在弹框中提前标记记录标题与原因，提交后仍列入失败明细并保持待办 |
| 提交与失败明细 | 单条一次提交；合并批量按分组选择逐条提交，仅全部成功才关闭；失败记录汇总展示 |
| 回退策略 | 旧后端无 `api.precheck`、预检失败、`confirmationUndetermined=true` 或提交阶段仍返回 `OPERATOR_SELECT` / `MANUAL_NODE_SELECT` 时，回退到原有确认弹框 + 独立 `OperatorSelectView` / `ManualView` 流程，绝不静默成功；错误文案统一经 `formatActionError` 格式化 |
| 发起节点 | 无 `recordId` 无法预检：默认不弹窗直接提交，意见必填才弹窗；`INITIATOR_SELECT` 与下游 `APPROVER_SELECT` 仍走独立弹框兜底 |
| 自定义弹框内容 | `DialogContentProvider` 返回 `content` 时仍为纯确认框，直接走原有提交路径，保持宿主覆盖行为 |

**组件拆分与宿主覆盖兼容**：

- `OperatorSelectViewPluginKey` 为内容级契约（§3.3.1）：独立 `OperatorSelectView`（含兜底、批量兜底）与合并确认弹框的操作人选择区共用同一注册点与 props，弹框壳、审批意见、签名、人工分支 `ManualSelectField`、阻塞提示、失败明细与提交按钮仍由框架控制。
- 默认内容视图 `OperatorSelectContentView` 与字段组件 `OperatorSelectField` 在 PC / 移动端各有一份并从审批包入口导出，默认与自定义视图遵循同一份 `OperatorSelectViewPlugin` 契约；合并确认弹框不再绕过该契约内联渲染字段。
- `ManualViewPluginKey` 仍为独立人工分支弹框的整体替换点，契约不变（取消返回 `''`）。若需整体定制合并弹框，覆盖 `APPROVAL_ACTION_PASS_KEY` 仍优先于操作人内容视图；`DialogContentProvider` 返回 `content` 时仍为纯确认框；`APPROVAL_ADVICE_VIEW_KEY` / `AdvicePolicyProvider` 行为不变。旧整弹框 `OperatorSelectViewPlugin` 契约升级与迁移见 §3.3.1。

---

## 4. PC / 移动端审批扩展点

### 4.1 入口组件

**源码**：`flow-pc-approval/src/components/flow-approval/view.tsx`、`flow-mobile-approval/src/components/flow-approval/view.tsx`、`flow-approval-presenter/src/typings/index.ts`

| 组件 | 包 | 说明 |
|------|-----|------|
| `ApprovalPanel` | 两包均有 | 内联审批面板 |
| `ApprovalPanelDrawer` | 仅 PC | Drawer 包裹的审批面板 |
| `FlowTitle` | 仅 PC | 流程标题 |
| `WorkflowSelectModal` | 仅 PC | 流程选择弹窗 |
| `FlowMock` | 仅 PC | Mock 流程创建/清理 |

```tsx
// 公共 Props（两包一致）
interface ApprovalPanelProps {
    initData?: any;          // 初始化表单数据
    workflowCode?: string;   // 流程设计编码
    recordId?: string;       // 流程记录 id（有值=审批，无值=发起）
    onClose?: () => void;
    review?: boolean;        // 查看详情（非审批）时为 true
    className?: string;
}

// 仅 PC 端
interface ApprovalPanelDrawerProps extends ApprovalPanelProps {
    open: boolean;
    onClose: () => void;
    drawerClassName?: string;
}
```

```tsx
// PC 端
import { ApprovalPanelDrawer } from "@coding-flow/flow-pc-approval";

<ApprovalPanelDrawer
    workflowCode={workflowCode}
    recordId={recordId}
    open={visible}
    review={isReview}
    onClose={() => setVisible(false)}
/>

// 移动端
import { ApprovalPanel } from "@coding-flow/flow-mobile-approval";

<ApprovalPanel
    workflowCode={workflowCode}
    recordId={recordId}
    review={isReview}
    onClose={() => navigate(-1)}
/>
```

### 4.2 审批布局 key

**源码**：两包各自 `src/components/flow-approval/typings/plugin-type.ts`；消费点 PC `layout/header.tsx`、`layout/body.tsx`、`layout/footer.tsx`、`components/flow-approval-sider.tsx`，移动端 `layout/header.tsx`、`layout/body.tsx`、`layout/footer.tsx`

| key 常量 | PC | 移动端 | 默认内容 |
|----------|----|--------|----------|
| `APPROVAL_HEADER_VIEW_KEY` | ✅ | ✅ | PC：标题 + 动作按钮条；移动：NavBar + 标题 |
| `APPROVAL_BODY_VIEW_KEY` | ✅ | ✅ | PC：表单 + 侧边栏；移动：表单内容 |
| `APPROVAL_FOOTER_VIEW_KEY` | ✅ | ✅ | PC：空；移动：动作底栏 |
| `APPROVAL_BODY_SIDER_VIEW_KEY` | ✅ | ❌ | 可折叠 Sider（流程记录 `FlowNodeHistory`） |

### 4.3 审批动作按钮 key

**源码**：同上 `plugin-type.ts`；各动作组件（`action/*.tsx`）内 `ViewBindPlugin.getInstance().get(KEY)`，命中即替换整个按钮。

| key 常量 | PC | 移动端 | 默认动作 |
|----------|----|--------|----------|
| `APPROVAL_ACTION_PASS_KEY` | ✅ | ✅ | 通过 |
| `APPROVAL_ACTION_REJECT_KEY` | ✅ | ✅ | 驳回 |
| `APPROVAL_ACTION_SAVE_KEY` | ✅ | ✅ | 保存 |
| `APPROVAL_ACTION_ADD_AUDIT_KEY` | ✅ | ✅ | 加签 |
| `APPROVAL_ACTION_REDUCE_AUDIT_KEY` | ✅ | ✅ | 减签 |
| `APPROVAL_ACTION_DELEGATE_KEY` | ✅ | ✅ | 委托 |
| `APPROVAL_ACTION_RETURN_KEY` | ✅ | ✅ | 退回 |
| `APPROVAL_ACTION_TRANSFER_KEY` | ✅ | ✅ | 转办 |
| `APPROVAL_ACTION_CUSTOM_KEY` | ✅ | ✅ | 自定义动作 |
| `APPROVAL_ACTION_REVOKE_KEY` | ✅ | ✅ | 撤回 |
| `APPROVAL_ACTION_URGE_KEY` | ✅ | ✅ | 催办 |
| `APPROVAL_ACTION_CLOSE_KEY` | ✅ | ❌ | 关闭（仅 PC） |

> 动作按钮的 key 值即常量名本身（如 `'APPROVAL_ACTION_PASS_KEY'`）。替换时自定义组件会**完全接管**该按钮的渲染与交互，建议参考默认实现中的 `actionPresenter.action()` 提交流程。
>
> 若只想替换**审批意见输入框**（保留按钮、签名、选人等默认逻辑），请使用 §3.10 的 `APPROVAL_ADVICE_VIEW_KEY`，配合 §3.9 的 `AdvicePolicyProvider` 实现按动作的默认意见与快捷模板。

### 4.4 ActionFactory — 动作组件工厂

**源码**：`flow-pc-approval/src/components/flow-approval/components/action/factory.tsx`、`flow-mobile-approval/.../action/factory.tsx`

`ActionFactory` 是单例，按 `ActionType` 注册 9 种动作组件。**注意：工厂没有公开的 register 方法**，动作替换一律通过 ViewBindPlugin 的 key 完成（见 §4.3）。

```typescript
// ActionType（flow-types/src/types/flow-design.ts）
type ActionType = 'SAVE' | 'PASS' | 'REJECT' | 'ADD_AUDIT' | 'REDUCE_AUDIT' | 'DELEGATE' | 'RETURN' | 'TRANSFER' | 'CUSTOM';

// 工厂内部注册表（两包一致）
// ADD_AUDIT → AddAuditAction、REDUCE_AUDIT → ReduceAuditAction、CUSTOM → CustomAction、DELEGATE → DelegateAction、
// PASS → PassAction、REJECT → RejectAction、RETURN → ReturnAction、
// SAVE → SaveAction、TRANSFER → TransferAction

// PC 端
export class ActionFactory {
    public static getInstance(): ActionFactory;
    public getFlowActionComponent(action: FlowAction): React.ComponentType<FlowActionProps> | undefined;
}

// 移动端
export class ActionFactory {
    public static getInstance(): ActionFactory;
    public render(action: FlowAction): React.FC<FlowActionProps> | undefined;  // 直接返回元素
}
```

> `REVOKE`/`URGE`/`CLOSE` 不在工厂内，由 `FlowApprovalActions` 直接渲染（PC：撤指+催办+关闭；移动：撤回+催办）。

**FlowActionProps**（工厂组件的统一 props，PC 与移动端不一致）：

```typescript
// PC 端（action/type.ts）
interface FlowActionProps {
    action: FlowAction;
    onClickCheck?: (actionId: string) => boolean;   // 合并审批校验
    hidden: boolean;                                // 是否隐藏（FlowActionPresenter.isActionHidden 计算）
}

// 移动端（action/type.tsx）
interface FlowActionProps {
    action: FlowAction;
}
```

**自定义动作（CUSTOM）的分发优先级**（`action/custom.tsx`）：

```text
ViewBindPlugin.get(APPROVAL_ACTION_CUSTOM_KEY) 命中 → 渲染自定义组件
  → 配置了 triggerFrontEvent → 先 interceptAction 放行后再 emit（PC custom.tsx 与移动端 dispatchApprovalFrontEvent 处理方式一致）
  → 配置了 triggerType → ActionFactory 复用对应类型组件（如 triggerType='PASS' 渲染通过组件）
  → 均未配置 → 无渲染
```

### 4.5 CustomStyleButton / FlowActionDisplay — 动作样式

**源码**：两包 `src/components/flow-approval/components/custom-style-button.tsx`；类型在 `flow-types/src/types/flow-approval.ts`

审批动作按钮外观由后端返回的 `FlowAction.display` 驱动，**通常无需前端代码修改**。

```typescript
export interface FlowActionDisplay {
    title: string;   // 标题
    style: string;   // 样式（JSON 字符串）
    icon: string;    // 图标名（@coding-flow/flow-icons 渲染）
}
export interface DisplayStyle {
    borderColor?: string;      // 边框色（不带 #，渲染时补 #）
    backgroundColor?: string;  // 背景色（同上）
    borderSize?: string;       // 边框宽度 px（映射 CSS borderWidth）
    borderRadius?: string;     // 圆角 px
    script?: string;           // 展示按钮控制脚本
}
```

`CustomStyleButton` 解析逻辑（两包一致）：

```typescript
const data = JSON.parse(display.style) as DisplayStyle | undefined;
if (data.backgroundColor) style = Object.assign(data, { backgroundColor: `#${data.backgroundColor}` });
if (data.borderColor)     style = Object.assign(data, { borderColor: `#${data.borderColor}` });
if (data.borderRadius)    style = Object.assign(data, { borderRadius: Number.parseInt(data.borderRadius) });
if (data.borderSize)      style = Object.assign(data, { borderWidth: Number.parseInt(data.borderSize) });
```

### 4.6 registerFormItems — 注册自定义表单字段类型

**来源**：`@coding-form/form-engine`（外部依赖）

表单引擎通过 `registerFormItems` 注册自定义字段渲染组件。字段类型由流程设计器创建字段时选择，定义在 `@coding-flow/flow-types` 的 `FormTypeContext` 中。

```typescript
import { registerFormItems } from "@coding-form/form-engine";
import { Form } from "antd";

registerFormItems(Form, [
    { type: 'string', componentType: MyStringInput },
    { type: 'integer', componentType: MyIntegerInput },
    { type: 'custom-selector', componentType: MyCustomSelector },
]);
```

> **注意**：`FormTypeContext.register` 是**整体替换**（替换该类型现有注册项），注册前请确认会覆盖框架默认字段组件。

### 4.7 审批动作按钮样式 & 动作数据模型

`FlowAction`（`flow-types/src/types/flow-approval.ts`）是审批动作的数据模型，后端在 `FlowContent.actions` 中返回：

```typescript
export interface FlowAction {
    id: string;
    title: string;
    type: ActionType;
    display: FlowActionDisplay;
    enable: boolean;
    script?: string;                 // 自定义脚本
    maxOperatorCount?: number;       // 最大可选人数，-1=不限制，正整数=上限（转办/委托/加签选人时使用）
    triggerType?: string;            // 触发类型，自定义脚本使用（转发为其他动作类型）
    triggerFrontEvent?: string;      // 前端触发事件（点击时 EventBus.emit）
    batchable?: boolean;             // 是否支持合并批量提交，缺省 true；减签为 false
}
```

---

## 5. 流程设计器扩展点（@coding-flow/flow-design）

### 5.1 包公开 API

**源码**：`flow-design/src/index.ts`

```typescript
export * from '@/components/design-panel';   // DesignPanel
export * from '@/components/design-import';  // DesignImport
export * from '@/plugins';                   // 11 个视图插件 key + 类型
```

| 导出 | 说明 |
|------|------|
| `DesignPanel` | 设计面板入口（Drawer 包裹），`props: { id?, open, onClose?, drawerClassName?, className? }` |
| `DesignImport` | 流程导入组件，`props: { open, onClose }` |
| 11 个插件 key + 类型 | 见 §5.3 |

> **注意**：`FlowEditor`、`FlowNodeRegistry`、`FlowNodeRegistries`、`FlowNodeRegistry` 类型**不是**包公开 API（`dist/index.d.ts` 与源码一致）。自定义节点类型需在框架源码内扩展（见 §5.2）。

### 5.2 FlowNodeRegistry — 节点类型注册

**源码**：`flow-design/src/components/design-editor/typings/node.tsx`（接口）、`flow-design/src/components/design-editor/nodes/index.ts`（19 种注册项）

设计器基于 `@flowgram.ai/fixed-layout-editor`，通过 `FlowNodeRegistry` 接口定义节点元数据并注册。内置 19 种节点类型与 `flow-types` 的 `NodeType` 联合类型一一对应。

```typescript
export interface FlowNodeRegistry extends FlowNodeRegistryDefault {
    meta?: FlowNodeMeta;                                    // 扩展：sidebarDisable / style / editTitleDisable
    info: { icon: string; description: string; };
    canAdd?: (ctx: FixedLayoutPluginContext, from: FlowNodeEntity) => boolean;
    canDelete?: (ctx: FixedLayoutPluginContext, from: FlowNodeEntity) => boolean;
    onAdd?: (ctx: FixedLayoutPluginContext, from: FlowNodeEntity) => FlowNodeJSON;
}
```

| 注册常量 | type | extend | 特性 |
|----------|------|--------|------|
| `StartNodeRegistry` | `'START'` | — | 开始节点，不可删除/复制/添加 |
| `EndNodeRegistry` | `'END'` | `'end'` | 结束节点，`sidebarDisable` |
| `ApprovalNodeRegistry` | `'APPROVAL'` | — | 审批节点 |
| `HandleNodeRegistry` / `DelayNodeRegistry` / `NotifyNodeRegistry` / `TriggerNodeRegistry` / `SubProcessNodeRegistry` | 对应类型 | — | 办理/延时/通知/触发/子流程 |
| `RouterNodeRegistry` | `'ROUTER'` | `'end'` | 路由，`canAdd` 仅条件分支内可添加 |
| `ConditionNodeRegistry` / `ParallelNodeRegistry` / `InclusiveNodeRegistry` / `ManualNodeRegistry` | 对应类型 | `DYNAMIC_SPLIT` | 分支容器 |
| `ConditionBranchNodeRegistry` 等 6 个分支节点 | 对应类型 | `'block'` | 分支块，`onAdd` 生成节点 |

**注册链路**：`FlowNodeRegistries` 数组 → `useEditorProps(initialData, FlowNodeRegistries)` → `<FixedLayoutEditorProvider>`。**当前没有运行时注册 API**，扩展自定义节点类型的方式是：

1. 在 `nodes/index.ts` 数组中追加一个 `FlowNodeRegistry` 对象（复刻现有条目结构）；
2. 确保后端 `api.createNode(type)` 支持该类型（节点初始数据由后端决定）。

**添加节点 UI**：`Adder`（`components/node-adder`）弹出 `NodeList`（`components/node-list`），逻辑为 `FlowNodeRegistries.filter(r => !r.meta?.addDisable)`，`canAdd` 返回 false 的节点禁用。

### 5.3 设计器视图插件（11 个 key）

**源码**：`flow-design/src/plugins/index.ts`（导出）、`flow-design/src/plugins/*-type.ts`（接口）、`flow-design/src/plugins/view/*.tsx`（默认实现）

所有插件接口共用动作控制字段 `action?: React.Ref<DesignViewPluginAction>`：

```typescript
export interface DesignViewPluginAction {
    onValidate: (script: string) => Promise<boolean>;
}
```

| key 常量 | key 值 | Props 接口 | 默认实现 |
|----------|--------|------------|----------|
| `OperatorLoadViewPluginKey` | `'OperatorLoadViewPlugin'` | `{ script, onChange, action? }` | `OperatorLoadPluginView` |
| `OperatorCreateViewPluginKey` | `'OperatorCreateViewPlugin'` | 同上 | `OperatorCreatePluginView` |
| `ConditionViewPluginKey` | `'ConditionViewPlugin'` | `{ type, script, variables, onChange, action? }` | `ConditionPluginView` |
| `RouterViewPluginKey` | `'RouterViewPlugin'` | 同上 | `RouterPluginView` |
| `SubProcessViewPluginKey` | `'SubProcessViewPlugin'` | 同上 | `SubProcessPluginView` |
| `TriggerViewPluginKey` | `'TriggerViewPlugin'` | `{ type, metaType, script, variables, onChange, action? }` | `TriggerPluginView` |
| `NodeTitleViewPluginKey` | `'NodeTitleViewPlugin'` | `{ type, script, variables, onChange, action? }` | `NodeTitlePluginView` |
| `ErrorTriggerViewPluginKey` | `'ErrorTriggerViewPlugin'` | 同上 + `nodeOnly?` | `ErrorTriggerPluginView` |
| `ActionCustomViewPluginKey` | `'ActionCustomViewPlugin'` | `{ metaType, value?, onChange?, action? }` | `ActionCustomView` |
| `ActionRejectViewPluginKey` | `'ActionRejectViewPlugin'` | `{ nodeId, value?, onChange?, action? }` | `ActionRejectView` |
| `IMPORT_FORM_VIEW_KEY` | `'ImportFormViewPlugin'` | `{ open, onSelect, onCancel }` | 无默认实现（未注册返回 null） |

其中：

- `GroovyVariableMapping`（`flow-design/src/script-components/typings/script.ts`）：`{ label, value, type, expression, tag, order }`，`tag` 取值 `VariableTag.OPERATOR/WORKFLOW/FORM_FIELD`。
- `ScriptType` 枚举：`TITLE / CONDITION / OPERATOR_LOAD / OPERATOR_CREATE / ERROR_TRIGGER / TRIGGER / ROUTER / SUB_PROCESS / SUB_PROCESS_RESULT / CUSTOM_ACTION / ACTION_DISPLAY`（注意：`OPERATOR_CREATE` 与 `OPERATOR_LOAD` 字面量同值 `'OPERATOR_LOAD'`，为源码现状）。
- `IMPORT_FORM_VIEW_KEY` 是官方注册示例（见 §2.1 的 `apps/app-pc` 案例），未注册时“导入表单”视图返回 null。

**默认脚本常量**（`flow-design/src/script-components/default-script.ts`）：

| 常量 | @SCRIPT_TITLE | 用途 |
|------|---------------|------|
| `SCRIPT_DEFAULT_OPERATOR_CREATE` | 任意用户 | 发起人范围 |
| `SCRIPT_DEFAULT_OPERATOR_LOAD` | 流程创建者 | 操作人配置 |
| `SCRIPT_INITIATOR_SELECT` | 发起人设定 | 操作人范围（预留，当前界面未开放） |
| `SCRIPT_APPROVER_SELECT` | 审批人设定 | 操作人范围（预留，当前界面未开放） |
| `SCRIPT_DEFAULT_NODE_TITLE` | 你有一条待办 | 节点标题 |
| `SCRIPT_DEFAULT_ERROR_TRIGGER` | 异常提示 | 异常触发（默认阻断并提示「流程未匹配到审批人」，meta 只含 `type`，文案在脚本正文） |
| `SCRIPT_DEFAULT_CONDITION` / `SCRIPT_DEFAULT_ROUTER` / `SCRIPT_DEFAULT_TRIGGER` / `SCRIPT_DEFAULT_CUSTOM` | 对应默认值 | 条件 / 路由 / 触发 / 自定义动作 |
| `SCRIPT_DEFAULT_SUB_PROCESS` / `SCRIPT_DEFAULT_SUB_PROCESS_RESULT` | 创建当前流程 / 全部子流程结束后继续 | 子流程 |

> 默认取人脚本返回 `[request.getCreatedOperatorKey()]`，创建者以发起时的身份参与；需要其他身份时返回 `OperatorKey` 或 `IFlowOperator`。
> 默认脚本文案与行尾空白必须与后端 `ScriptDefaultConstants` 逐字节一致；「重置脚本」按槽位使用各自的默认常量（发起人范围用 `SCRIPT_DEFAULT_OPERATOR_CREATE`，操作人配置用 `SCRIPT_DEFAULT_OPERATOR_LOAD`），不得串用。

### 5.4 设计器动作表单 ActionFactory

**源码**：`flow-design/src/script-components/components/action/components/factory.tsx`

设计器侧边栏「按钮配置」的动作表单也通过单例工厂分发。**同样没有公开 register 方法**，扩展需修改 `initialize()`。

```typescript
export class ActionFactory {
    public static getInstance(): ActionFactory;
    public getActionForm(type: ActionType): React.ComponentType<ActionFormProps> | undefined;
    // 内部注册：ADD_AUDIT / REDUCE_AUDIT / CUSTOM / DELEGATE / REJECT / TRANSFER（SAVE/PASS/RETURN 无专属表单）
}
```

`ActionFormProps`（`flow-design/src/script-components/typings/action.ts`）：

```typescript
export interface ActionFormProps {
    nodeId: string;
    manager: FlowActionManager;
    form: FormInstance<any>;
    onFinish: (values: any) => void;
}
```

**加签/委托/转办动作表单**（`components/add-audit.tsx`、`delegate.tsx`、`transfer.tsx`）包含两个表单项：

- `maxOperatorCount`（`MaxOperatorCountInput`，label「最大可选人数」，帮助文案说明 -1 不限制 / 1 即单选）—— 位于表单**顶部**；
- `script`（内嵌 `OperatorLoadPluginView` 作为人员范围选择，label「加签/委派/转办人员范围」）。

`MaxOperatorCountInput`（`components/max-operator-count.tsx`）：`min=-1`，空值按 `DEFAULT_MAX_OPERATOR_COUNT = -1` 处理，避免 null 落库。

### 5.5 脚本加载与编辑骨架

**源码**：`flow-design/src/script-components/components/groovy-script-modal.tsx`、`groovy-script-loader.tsx`、`flow-design/src/api/script.ts`

**GroovyScriptModal** — 脚本弹窗骨架：

```typescript
export interface GroovyScriptModalProps {
    open: boolean; type: ScriptType; script: string; metaType: string;
    resetScript?: () => string; variables: GroovyVariableMapping[];
    onConfirm: (script: string) => void; onCancel: () => void;
    width?: number | string; title?: string;
    content: React.ComponentType<GroovyScriptContent>;
}
export interface GroovyScriptContent {
    title?: string; type: ScriptType; script: string; metaType: string;
    variables: GroovyVariableMapping[]; onChange: (script: string) => void;
    action?: React.Ref<DesignViewPluginAction>; resetScript?: () => string; readonly?: boolean;
}
```

确认流程：`actionRef.current.onValidate(content).then(res => res && onConfirm(content))`——即 `DesignViewPluginAction.onValidate` 在此被消费。

**GroovyScriptLoader** — 脚本引用加载器：

```typescript
export interface ScriptRef { key?: string; content?: string; }

export interface GroovyScriptLoaderProps {
    metaType: string;                 // 脚本槽位，与后端 FlowScriptTypes 的 metaType 一致
    value?: string | ScriptRef;       // 设计器状态为 {key, content}
    onChange?: (value: ScriptRef) => void;  // 回传 {key, content}，随流程定义统一保存
    content: React.ComponentType<GroovyScriptLoaderContent>;
}

export interface GroovyScriptLoaderContent {
    metaType: string;
    value?: string;
    onChange?: (value: string) => void;
}
```

编辑器只更新前端状态并回传 `{key, content}`，**不按 key 即时保存、不回读正文**；多实例经 `EventBus` 广播 `groovy-script-updated` 同步。编译走 `POST /api/script/compile`，元数据走 `GET /api/script/metadata/{metaType}`。

**各场景 ConfigModal**（`script-components/modal/`）统一模式：`isCustomScript(script)` 为 true 时用 `AdvancedScriptEditor`，否则用对应 PluginView。已有：`operator-load-config-modal.tsx`、`operator-create-config-modal.tsx`、`condition-config-modal.tsx`、`router-config-modal.tsx`、`trigger-config-modal.tsx`、`node-title-config-modal.tsx`、`error-trigger-config-modal.tsx`、`sub-process-config-modal.tsx`、`sub_process_result_config_modal.tsx`、`action-config-modal.tsx`。

### 5.6 节点策略（Strategy）机制

**源码**：`flow-design/src/components/design-editor/node-components/strategy/`（策略组件）、`flow-design/src/components/design-panel/manager/node.ts`（转换）、`flow-design/src/components/design-editor/nodes/*/form-meta.tsx`（组合）

节点配置由 **Strategy 策略组件** 组合而成，字段名模式 `<策略名>.<字段>`。各节点通过 `formMeta.render` 组合策略：

| 节点 | 策略组合 |
|------|----------|
| `APPROVAL` | View + OperatorLoad + NodeTitle + MultiOperatorAudit + SameOperatorAudit + ErrorTrigger + Resubmit + Advice + Timeout + RecordMerge + Revoke |
| `HANDLE` | 同 APPROVAL，无 Revoke |
| `NOTIFY` | View + OperatorLoad + NodeTitle + ErrorTrigger（`hiddenAction`） |
| `START` | View + NodeTitle + Revoke |
| `DELAY` / `ROUTER` / `TRIGGER` / `SUB_PROCESS` | 各自策略（SubProcess 另含 ErrorTrigger `nodeOnly`） |
| 分支节点 | ManualTitle + NodeHint |

**策略持久化**：画布数据中策略是 `data.XxxStrategy.*` 平铺字段（`NodeConvertorManager.toRender/toItemRender`）；落库时收集所有以 `Strategy` 结尾的键为 `strategies` 数组（`toData/toDataItem`，`STRATEGY_SUFFIX = 'Strategy'`、`STRATEGY_KEY = 'strategyType'`）。

**OperatorLoadStrategy**（`strategy/operator-load.tsx`）字段：

- `OperatorLoadStrategy.selectType`：`SCRIPT`（指定脚本）/ `INITIATOR_SELECT`（发起人设定）/ `APPROVER_SELECT`（审批人设定）
- `OperatorLoadStrategy.script`：GroovyScriptLoader → `OperatorLoadConfigModal` → `OperatorLoadPluginView`
- `OperatorLoadStrategy.maxOperatorCount`：仅范围模式（`INITIATOR_SELECT`/`APPROVER_SELECT`）显示，`MaxOperatorCountInput`

---

## 6. 完整集成示例

以下是一个 App 初始化阶段的完整定制示例：

```typescript
// main.tsx — App 入口

import { ViewBindPlugin, EventBus, FlowMessageRegistry, FlowMessageKey } from "@coding-flow/flow-core";
import { registerFormItems } from "@coding-form/form-engine";
import {
    APPROVAL_HEADER_VIEW_KEY,
    APPROVAL_BODY_VIEW_KEY,
    APPROVAL_ACTION_PASS_KEY,
    APPROVAL_ACTION_REJECT_KEY,
    APPROVAL_ACTION_SAVE_KEY,
} from "@coding-flow/flow-pc-approval";
import { SignKeyViewPluginKey } from "@coding-flow/flow-approval-presenter";
import { IMPORT_FORM_VIEW_KEY } from "@coding-flow/flow-design";
import { Form } from "antd";

const plugin = ViewBindPlugin.getInstance();
const msgRegistry = FlowMessageRegistry.getInstance();

// ── 1. 替换审批布局组件 ──
plugin.register(APPROVAL_HEADER_VIEW_KEY, MyCustomHeader);
plugin.register(APPROVAL_BODY_VIEW_KEY, MyCustomBody);

// ── 2. 替换审批动作按钮 ──
plugin.register(APPROVAL_ACTION_PASS_KEY, MyPassButton);
plugin.register(APPROVAL_ACTION_REJECT_KEY, MyRejectButton);

// ── 3. 替换审批子视图（签名 / 选人）──
plugin.register(SignKeyViewPluginKey, MySignatureView);

// ── 4. 替换设计器视图（导入表单 / 操作人配置）──
plugin.register(IMPORT_FORM_VIEW_KEY, MyImportFormDialog);
plugin.register('OperatorLoadViewPlugin', MyOperatorLoadView);

// ── 5. 定制消息提示 ──
msgRegistry.registerAll({
    [FlowMessageKey.APPROVAL_PASS]: '审批通过',
    [FlowMessageKey.APPROVAL_SAVE]: (data) =>
        data.isStartNode ? '流程已发起' : '已保存',
});

// ── 6. 监听事件 ──
EventBus.getInstance().on('compile', () => { /* ... */ });

// ── 7. 注册表单字段 ──
registerFormItems(Form, [
    { type: 'string', componentType: MyStringInput },
    { type: 'custom-field', componentType: MyCustomField },
]);
```

**审批动作拦截示例**（自定义组件内）：

```tsx
const MyTodoList = () => {
    const { context } = useApprovalContext();
    useEffect(() => {
        const unsubscribe = context.getPresenter()
            .getFlowActionPresenter()
            .addActionInterceptor(async ({ actionId }) => {
                // 自定义校验：不满足条件则拦截
                return await myCheck(actionId);
            });
        return unsubscribe;
    }, []);
    return null;
};
```

---

## 7. 定制优先级总览

当同一能力存在多个定制机制时，优先级规则如下：

```text
审批动作按钮渲染优先级：
  ViewBindPlugin（完全替换）
    → 无注册 → ActionFactory 默认组件
    → 默认组件内部 → CustomStyleButton（根据 display.style 渲染样式）

自定义动作分发优先级（CustomAction 内部）：
  ViewBindPlugin（完全替换）
    → triggerFrontEvent（框架先 interceptAction 放行后再 emit）
    → triggerType（转发为其他动作类型）
    → 均未配置时无渲染

审批布局渲染优先级：
  ViewBindPlugin（完全替换）
    → 无注册 → 默认 Header/Body/Footer/Sider

审批子视图渲染优先级：
  ViewBindPlugin（完全替换）
    → 无注册 → 默认 Select / Selector / TextArea 等

审批表单视图优先级：
  ViewBindPlugin.get(state.flow?.view)（后端指定的 key）
    → 无注册 → FlowFormView（flow-pc-form / flow-mobile-form）

审批动作提交拦截：
  按 addActionInterceptor 订阅顺序依次执行，任一返回 false 短路
  （triggerFrontEvent 按钮同样先拦截再 emit）

审批弹框渲染优先级：
  DialogContentManager（首个返回非 null 者命中短路）
    → 未命中 → 动作组件默认标题 + 默认表单（审批意见框/签名等）

消息提示优先级：
  FlowMessageRegistry.register()（完全覆盖）
    → 未覆盖 → 内置默认值
```

---

## 8. 注意事项

1. **注册时机** — ViewBindPlugin 和 EventBus 的注册应在组件首次渲染前完成，建议在 `main.tsx` 或 App 组件顶层 `useEffect` 中执行，并用模块级标记保证只注册一次（参考 `apps/app-pc/src/hooks/register-plugin-view.tsx`）。
2. **组件卸载清理** — 通过 FormActionContext 注册的表单数据、ActionInterceptor 订阅、EventBus `on()` 监听，都必须在组件卸载时清理（`removeAction()` / 订阅返回的取消函数 / `off()`）。
3. **完全替换** — ViewBindPlugin 注册的组件会完全接管渲染，不会叠加默认组件内容。如需在默认内容基础上扩展，请自行引用默认实现。
4. **Props 兼容性** — 替换时确保自定义组件兼容对应接口（尤其是 `maxOperatorCount` 选人组件必须据此限制人数）。推荐引用框架导出的 TS 接口保证类型。
5. **ActionFactory 无公开注册 API** — PC/移动/设计器三份 ActionFactory 的注册表都是私有的。替换动作**一律通过 ViewBindPlugin 的 key** 完成；设计器动作表单如需新增类型，需修改框架源码 `initialize()`。
6. **不要循环依赖** — 自定义组件内部调用框架 API（如 `actionPresenter.action()`）是推荐做法；但如果在自定义组件内部引用框架组件并注册回同一个 key，会导致死循环。
7. **非公开 API 提醒** — flow-design 的 `FlowEditor`/`FlowNodeRegistry`/`FlowNodeRegistries` 不是包公开导出；自定义节点类型需在 `nodes/index.ts` 数组内扩展并配合后端 `createNode(type)`。`SubProcessOperatorViewPlugin` 类型存在但未从 `plugins/index.ts` 导出。
8. **mockKey 传递** — 所有 `FlowApprovalApi` 调用都携带 `mockKey`，集成方实现自定义 API 时需透传该参数；未使用 mock 模式时传入 `undefined` 即可。
