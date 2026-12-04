# 脚本引用模式（flow-design）

流程定义的 `script` 字段是一个**不透明的脚本引用**：可以是后端脚本 key，也可以直接是脚本正文。设计器组件不解释它，全部通过 `ScriptReferenceProvider` 读写。

## 两种模式

| 模式 | 引用形态 | 设计器行为 | 后端配置 |
|---|---|---|---|
| `key`（默认） | 后端脚本 key | 加载时 `GET /api/groovy-script/getScript` 取正文；保存时 `POST /api/groovy-script/save`，引用不变 | `flow.script.ref-mode=key` 或留空 |
| `inline` | 脚本正文 | 加载时直接把引用作为正文；保存时把正文写回流程定义，不发起任何脚本存储请求 | `flow.script.ref-mode=inline` |

前后端模式需由接入方保持一致：后端通过 `flow.script.ref-mode` 选择 Gateway 实现，前端通过上下文注入配置，**引擎不做自动探测**。

## 注入方式

```tsx
import {
  configureScriptReference,
  ScriptReferenceScope,
  ScriptReferenceProvider,
} from '@coding-flow/flow-design';

// 1. 应用初始化时全局配置
configureScriptReference({ mode: 'inline' });

// 2. 局部作用域（同一应用内不同设计器实例可用不同模式）
<ScriptReferenceScope config={{ mode: 'key' }}>
  <DesignPanel />
</ScriptReferenceScope>

// 3. 完全自定义实现
const custom: ScriptReferenceProvider = { /* resolve / persist / compile / metadata */ };
configureScriptReference({ provider: custom });
```

`useScriptReference()` 返回当前 Provider，组件优先读 React Context，其次读全局配置，默认 `KeyModeProvider`。测试可用 `resetScriptReference()` 复位。

## 端口方法

| 方法 | 语义 |
|---|---|
| `resolve(ref)` | 引用 -> 可编辑的脚本正文 |
| `persist(ref, content)` | 保存正文，返回写回流程定义的引用（key 模式返回原 key，inline 模式返回正文） |
| `compile(content)` | 语法编译校验（与存储无关，两种模式都可用） |
| `metadata(ref)` | 脚本元数据（key 模式读 `/getMetadata`，inline 模式返回空对象） |

## 组件改造

`GroovyScriptLoader` 不再直接引用 `@/api/script`，改由 Provider 完成加载与保存；`GroovyCodeEditor` 的编译按钮走 `provider.compile`。其余视图组件沿用 `scriptKey` prop 名，值已是不透明引用。节点视图 JS（`/api/cmd/node-view/*`）仍保持 key 模式。

## 兼容性

默认 `key` 模式行为与既有设计器完全一致，无需修改任何接入代码、流程定义或数据。inline 模式是新能力，切换时需要重新保存流程定义以写入正文引用；两种模式不得混用于同一流程定义。
