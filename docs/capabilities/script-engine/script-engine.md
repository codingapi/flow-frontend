---
name: script-engine/script-engine
module: script-engine
description: 外部脚本引擎，提供 Groovy 脚本编辑、编译与转换处理能力
status: 已实现
scope: 前端
source: 框架:Script Engine
import: "@coding-script/script-engine"
framework_version: "^0.0.9"
---

## 解决什么问题

流程引擎中大量使用 Groovy 脚本定义节点策略、条件判断和操作人逻辑。`@coding-script/script-engine` 提供 Groovy 脚本的转换和处理能力：

- `ScriptCodeEditor`：脚本编辑器组件，支持语法高亮、格式化、编译、全屏与主题切换
- `GroovyScriptConvertorUtil`：脚本转换工具（标记管理、元数据提取、return 表达式解析等）

注：flow-core 中也内置了 `GroovyFormatter` 和 `GroovyScriptConvertorUtil`，两者功能互补。

## 设计器脚本契约

流程定义中的脚本字段是 `{ key, content }`（`FlowScriptRef`），正文随流程定义一起提交：

| 能力 | 调用 |
|---|---|
| 元数据 | `GET /api/script/metadata/{metaType}`（返回方法名、返回类型、请求对象、绑定） |
| 参数 Schema | `GET /api/script/metadata/{metaType}/schema`（编辑器变量提示） |
| 编译 | `POST /api/script/compile`（`{ content, cache }`，不落库） |
| 保存流程 | 脚本正文随流程定义提交；保存后使用返回的 `{ key, content }` 更新前端状态 |

- 编辑器只更新前端状态，不按 key 即时保存，也不回读正文；
- 新建节点/默认脚本在保存前 key 为空；
- 同一 `key` 的多个编辑实例通过 `EventBus` 的 `groovy-script-updated` 事件同步正文。

## 如何使用

```typescript
import { ScriptCodeEditor } from "@coding-script/script-engine";
import { GroovyScriptConvertorUtil } from "@coding-script/script-engine";

<ScriptCodeEditor
    language="groovy"
    value={script}
    metadata={metadata}
    onChange={setScript}
    onCompile={handleCompile}
/>

// 判断是否为自定义脚本
const isCustom = GroovyScriptConvertorUtil.isCustomScript(script);

// 格式化脚本
const formatted = GroovyScriptConvertorUtil.formatScript(script);

// 提取 return 表达式
const expr = GroovyScriptConvertorUtil.getReturnScript(script);
```

## 使用实例

- `@coding-flow/flow-design`：脚本编辑器组件和动作自定义视图中使用脚本引擎处理 Groovy 脚本
- 设计面板的条件配置、节点策略脚本编辑均依赖此能力
