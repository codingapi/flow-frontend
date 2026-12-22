import {NodeOption} from "@coding-flow/flow-types";

export const VIEW_KEY = 'OperatorSelectViewPlugin';

/** 独立选人弹框使用的固定分组键 */
export const OPERATOR_SELECT_STANDALONE_GROUP_KEY = 'standalone';

/** 选中值：分组键 -> 节点 id -> 操作人 userId 数组（单选也用数组表达） */
export type OperatorSelectViewValue = Record<string, Record<string, number[]>>;

/** 字段级错误：分组键 -> 节点 id -> 统一错误文案，无错误为 {} */
export type OperatorSelectViewErrors = Record<string, Record<string, string>>;

/** 选人分组适用的流程记录信息（title 保留原始标题字符串，可能含 HTML） */
export interface OperatorSelectRecordInfo {
    recordId: number;
    /** 原始待办标题（可能为 HTML）；缺失时为「流程记录 {recordId}」 */
    title: string;
}

/** 选人分组：独立弹框固定一组，合并确认弹框对应确认计划分组 */
export interface OperatorSelectViewGroup {
    /** 独立弹框固定为 'standalone'；合并确认弹框为计划分组键（group-0…） */
    key: string;
    /** 本组需要指定操作人的节点选项，顺序即展示顺序 */
    options: NodeOption[];
    /** 适用流程记录原始信息：独立弹框为当前记录（拿不到可为空数组）；合并弹框为本组记录 */
    records: OperatorSelectRecordInfo[];
    /** 默认视图使用的分组标题 */
    title?: string;
    /** 默认视图使用的分组说明 */
    description?: string;
}

/** 视图上下文标识 */
export interface OperatorSelectViewContext {
    /** standalone=独立弹框（含兜底）；plan=通过动作确认弹框内嵌选人区 */
    mode: 'standalone' | 'plan';
    /** 确认计划模式，仅 mode='plan' 有值 */
    planMode?: 'single' | 'batch';
    /** 动作 id，仅 mode='plan' 有值 */
    actionId?: string;
    /** 当前已选人工分支 id，仅 mode='plan' 且已选人工分支时有值 */
    manualNodeId?: string;
}

/**
 * 「请选择操作人」内容级自定义视图契约（PC / 移动端共用同一个 key 与 props）。
 *
 * 注册后替换独立选人弹框（含兜底、批量兜底）与通过动作合并确认弹框的操作人选择内容区；
 * 外围弹框壳、审批意见、签名、人工分支、阻塞提示、失败明细与提交按钮仍由框架控制。
 * 校验（必填/人数上限/候选范围）与提交适配由框架统一执行，自定义视图只需按 props 渲染界面
 * 并通过 onChange 回传完整新值。
 */
export interface OperatorSelectViewPlugin {
    /** 视图上下文标识 */
    context: OperatorSelectViewContext;
    /** 顶层标题（独立弹框为弹框标题；合并弹框缺省，分组标题在 groups[].title） */
    title?: string;
    /** 顶层说明（独立弹框为兜底说明；合并弹框缺省，分组说明在 groups[].description） */
    description?: string;
    /** 分组列表（独立弹框为 1 组；合并弹框 0..N 组） */
    groups: OperatorSelectViewGroup[];
    /** 当前选中值：分组键 -> 节点 id -> 操作人 userId 数组（单选也用数组） */
    value: OperatorSelectViewValue;
    /** 初始/默认选中值：有候选范围时默认全选并截断到 maxOperatorCount */
    initialValue: OperatorSelectViewValue;
    /** 字段级错误：分组键 -> 节点 id -> 统一错误文案，无错误为 {} */
    errors: OperatorSelectViewErrors;
    /** 最近一次确认/提交被拦截时的整体错误文案 */
    errorMessage?: string;
    /** 提交中或人工分支二次预检刷新中 */
    disabled?: boolean;
    /** 每次传完整新值，框架整体替换、不做增量合并 */
    onChange: (value: OperatorSelectViewValue) => void;
}
