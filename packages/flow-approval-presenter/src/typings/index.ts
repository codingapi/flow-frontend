import {FlowContent, NodeOption, ProcessNode} from "@coding-flow/flow-types";

/**
 * 流程审批布局组件属性
 */
export interface ApprovalLayoutProps {
    // 流程详情内容
    content: FlowContent;
    // 是否预览（当查看详情非审批时，设置为true）
    review?: boolean;
    // 关闭回掉
    onClose?: () => void;
    /** 初始化数据 **/
    initData?: any;
    // 样式定义
    className?: string;
}


/** 流程审批面板 */
export interface ApprovalPanelProps {
    /** 初始化数据 **/
    initData?: any;
    // 流程设计编码
    workflowCode?: string;
    // 流程记录Id
    recordId?: string;
    // 关闭回掉
    onClose?: () => void;
    // 是否预览（当查看详情非审批时，设置为true）
    review?: boolean;
    // 样式定义
    className?: string;
}

export type ApprovalState = {
    flow?: FlowContent;
    review?: boolean;
    /** 审批操作请求进行中（action/revoke/urge），用于驱动按钮 loading 与禁用 */
    actionLoading?: boolean;
    /**
     * 合并审批中当前正在查看的单条流程记录id。
     *
     * 设置后表示已从合并列表进入单条流程：动作、选人范围与提交目标都按该条记录计算，
     * 不支持批量的动作（如减签）只有在此状态下才允许操作。
     */
    mergeSingleRecordId?: number;
};


export const initStateData = {}

/** 动作只读预检的单条结果：本次提交需要设定的下游操作人节点，或需先人工选择分支 */
export interface FlowActionPrecheckResult {
    recordId: number;
    /** 本次提交第一步是否需要先人工选择下级分支（与 MANUAL_NODE_SELECT 响应一致） */
    manualNodeSelectRequired?: boolean;
    /** 人工分支选项（仅 manualNodeSelectRequired 为 true 时有值） */
    manualNodeOptions?: NodeOption[];
    options: NodeOption[];
    /**
     * 预检无法静态判定该动作的确认需求（例如自定义动作脚本动态决定目标动作）。
     * 为 true 时客户端不得当作「无需确认」直接提交，必须回退到正式提交 / 独立选择弹框流程。
     */
    confirmationUndetermined?: boolean;
}

/** 合并批量提交中单条记录失败明细 */
export interface BatchActionFailure {
    recordId: number;
    recordTitle?: string;
    reason: string;
}

/** 合并批量提交中共享同一选人需求签名的记录分组 */
export interface BatchActionSelectionGroup {
    /** 选人需求签名（空串表示无需选人，不会出现在分组列表中） */
    signature: string;
    /** 本组共享同一签名的勾选记录 id */
    recordIds: number[];
    /** 本组记录标题（与 recordIds 顺序一致） */
    recordTitles: string[];
    /** 本组需要设定的操作人节点 */
    options: NodeOption[];
    /** 分组选人弹框标题 */
    title: string;
    /** 分组选人弹框说明，异签时注明差异 */
    description: string;
}

/** 合并批量提交的单条记录输入 */
export interface BatchActionRecord {
    recordId: number;
    recordTitle?: string;
    formData: Record<string, any>;
}

/** 合并批量提交的选人计划（预检后返回给视图层逐组选人） */
export interface BatchActionPlan {
    actionId: string;
    /** 审批意见等动作参数（不含操作人选择字段） */
    params?: Record<string, any>;
    /** 可提交的记录（已剔除预检阻塞、需逐条处理的记录） */
    records: BatchActionRecord[];
    groups: BatchActionSelectionGroup[];
    /** 预检阶段即确定无法合并处理的记录与原因（如需先人工选择下级分支） */
    blockedFailures: BatchActionFailure[];
}

/** 合并批量动作仍需选人时返回的待选人结果 */
export interface BatchActionPendingResult {
    batchAction: true;
    success: false;
    pendingBatchSelection: true;
    plan: BatchActionPlan;
}

/** 合并批量动作提交完成结果（仅全部成功时 success 为 true） */
export interface BatchActionCompletedResult {
    batchAction: true;
    success: boolean;
    failures: BatchActionFailure[];
}

export type BatchActionOutcome = BatchActionPendingResult | BatchActionCompletedResult;

/** 合并后确认弹框的选人分组：在批量分组结构上增加同一次弹框内唯一的字段分组键 */
export interface ApprovalPlanGroup extends BatchActionSelectionGroup {
    /** 分组字段前缀键，用于避免不同分组下相同节点 id 的表单字段冲突 */
    key: string;
}

/** 单条 / 合并批量统一的确认计划（预检结果驱动同一次弹框内的意见、分支与选人字段） */
export interface ApprovalConfirmationPlan {
    actionId: string;
    /** single：单条审批（含合并列表进入单条、不可批量动作）；batch：合并批量勾选记录 */
    mode: 'single' | 'batch';
    /** 审批意见 / 签名等基础参数（不含操作人选择字段） */
    params?: Record<string, any>;
    /** 本次可提交记录（合并批量已剔除预检阻塞记录） */
    records: BatchActionRecord[];
    /** 需要选人的分组；同签合并为一组，异签拆分为多组，空签名不进入分组 */
    groups: ApprovalPlanGroup[];
    /** 预检阶段确定本次不提交的记录与原因 */
    blockedFailures: BatchActionFailure[];
    /** 单条场景：尚未确定有效人工分支 */
    manualNodeSelectRequired: boolean;
    /** 单条场景：人工分支选项（选择后刷新计划时保留，用于继续展示下级节点选择） */
    manualNodeOptions: NodeOption[];
    /** 单条场景：当前选中的人工分支 */
    manualNodeId?: string;
}

/** 预检构建确认计划的结果：命中预检返回计划，否则明确回退到旧的独立弹框流程 */
export type ApprovalPlanPreparation =
    | { status: 'ready'; plan: ApprovalConfirmationPlan }
    | { status: 'fallback'; mode: 'single' | 'batch'; reason: string };

/** 统一提交结果：单条与合并批量共用的结果模型 */
export interface ApprovalPlanCompletedResult {
    status: 'completed';
    success: boolean;
    batchAction: boolean;
    failures: BatchActionFailure[];
    /** 统一格式化后的错误文案（失败时存在） */
    error?: string;
}

/**
 * 提交阶段仍返回 OPERATOR_SELECT / MANUAL_NODE_SELECT 时回退到现有独立弹框。
 * params 为已包含意见/签名/已选操作人/人工分支的完整动作参数，供选择后再次提交。
 */
export interface ApprovalPlanPendingSelectionResult {
    status: 'pending-selection';
    responseType: 'OPERATOR_SELECT' | 'MANUAL_NODE_SELECT' | string;
    options: NodeOption[];
    params: Record<string, any>;
}

export interface ApprovalPlanInvalidResult {
    status: 'invalid';
    message: string;
}

export type ApprovalPlanSubmitResult =
    | ApprovalPlanCompletedResult
    | ApprovalPlanPendingSelectionResult
    | ApprovalPlanInvalidResult;

export interface FlowApprovalApi {

    create(body: Record<string, any>, mockKey: string): Promise<number>;

    processNodes(body: Record<string, any>, mockKey: string): Promise<ProcessNode[]>;

    action(body: Record<string, any>, mockKey: string): Promise<any>;

    /**
     * 动作只读预检：返回每条记录本次提交需要设定的下游操作人节点。
     * 可选实现用于兼容旧宿主；未实现时合并批量提交按原逻辑逐条提交。
     */
    precheck?(body: Record<string, any>, mockKey: string): Promise<FlowActionPrecheckResult[]>;

    revoke(id: any, mockKey: string): Promise<any>;

    urge(id: any, mockKey: string): Promise<any>;

    /**
     * 子流程数据重置（独立接口，不属于常规审批动作）。
     * 仅当详情数据 resetSubProcess 标识为 true 时可调用，
     * 请求体为 FlowSubProcessResetRequest（recordId + resetInstanceProcessIds + advice）。
     */
    resetSubProcess(body: Record<string, any>, mockKey: string): Promise<any>;

    /**
     * 已完成流程二次发起（独立接口，不属于常规审批动作）。
     * 仅当详情数据 reissue 标识为 true 时可调用，
     * 请求体为 FlowReissueRequest（sourceRecordId + 可选的 formData / advice）。
     */
    reissue(body: Record<string, any>, mockKey: string): Promise<any>;
}
