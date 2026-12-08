// Tab布局类型
import { FlowForm, NodeType, FlowAction, FlowScriptRef } from "@coding-flow/flow-types";

export type TabPanelType = 'base' | 'form' | 'flow' | 'setting';

// 布局顶部高度
export const LayoutHeaderHeight = 50;


export interface DesignPanelProps {
    // 流程编码
    id?: string
    // 是否开启
    open: boolean;
    // 关闭
    onClose?: () => void;
    // drawer样式类
    drawerClassName?: string;
    // 样式类
    className?: string;
}


// 流程配置
export interface Workflow {
    // 设计id
    id: string;
    // 流程名称
    title: string;
    // 流程编码
    code: string;
    // 流程表单
    form: FlowForm;
    // 流程创建人脚本（设计器状态为 {key, content}；兼容历史 key 字符串）
    operatorCreateScript: string | FlowScriptRef;
    // 流程策略
    strategies?: any[];
    // 流程节点
    nodes?: FlowNode[];
    // 最大嵌套深度（子流程嵌套层数上限，运行期循环防护）
    maxNestDepth?: number;
}


// 流程节点
export interface FlowNode {
    // 节点id
    id: string;
    // 节点名称
    name: string;
    // 节点类型
    type: NodeType;
    // 节点优先级
    order: number;
    // 节点动作
    actions: FlowAction[];
    // 节点策略
    strategies: any[];
    // 节点条件块
    blocks?: FlowNode[];
    // 节点表达式（设计器状态为 {key, content}；兼容历史 key 字符串）
    script?: string | FlowScriptRef;
    // 视图代码
    code?: string;
    // 节点视图
    view?: string;
    // 视图标题
    viewTitle?: string;
    // 流程展示节点
    display?: boolean;
}

// 全局状态
export interface State {
    view: {
        tabPanel: TabPanelType;
        loading: boolean;
        loadingText?: string;
    },
    workflow: Workflow
}

// 初始化数据
export const initStateData: State = {
    view: {
        tabPanel: 'base',
        loading: false,
    },
    workflow: {
        id: '',
        title: '',
        code: '',
        operatorCreateScript: '',
        form: {
            code: '',
            name: '',
            fields: [],
            subForms: []
        }
    }
}


export interface DesignPanelApi {

    create(): Promise<Workflow>;

    load(id: string): Promise<Workflow>;

    save(body: any): Promise<Workflow>;

    createNode(type: string): Promise<FlowNode>;
}
