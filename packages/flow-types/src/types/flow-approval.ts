import { ActionType } from "@/types/flow-design";
import { DataType } from "@/types/form-type";

/**
 * 字段权限类型
 */
export type FieldPermissionType = 'READ' | 'WRITE' | 'HIDDEN';


/**
 * 字段权限
 */
export interface FieldPermission {
    formCode: string;
    fieldCode: string;
    type: FieldPermissionType;
}

/**
 *  附加属性
 */
export interface FieldAttribute {
    // 属性key
    key: string;
    // 属性名称
    label?: string;
    // 属性值
    value?: any;
}

/**
 *  流程表单字段元数据
 */
export interface FormField {
    // 字段id
    id: string;
    // 字段名称
    name: string;
    // 字段编码
    code: string;
    // 字段类型
    type: string;
    // 数据类型
    dataType: DataType;
    // 是否隐藏
    hidden: boolean;
    // 是否必填
    required: boolean;
    // 默认值
    defaultValue?: string;
    // 输入提示
    placeholder?: string;
    // 提醒提示
    tooltip?: string;
    // 帮助提示
    help?: string;
    // 附加属性
    attributes?: FieldAttribute[];
}

/**
 * 流程表单元数据
 */
export interface FlowForm {
    // 表单名称
    name: string;
    // 表单编码
    code: string;
    // 表单字段
    fields: FormField[];
    // 子表单
    subForms: FlowForm[];
}

/**
 *  展示样式
 */
export interface DisplayStyle {
    // 边框颜色
    borderColor?: string;
    // 背景颜色
    backgroundColor?: string;
    // 边框大小
    borderSize?: string;
    // 边框圆角
    borderRadius?: string;
    // 展示按钮控制脚本
    script?:string;    

}

/**
 * 流程操作显示对象
 */
export interface FlowActionDisplay {
    // 标题
    title: string;
    // 样式
    style: string;
    // 图标
    icon: string;
}

/**
 * 流程操作对象
 */
export interface FlowAction {
    // 操作id
    id: string;
    // 按钮名称
    title: string;
    // 动作类型
    type: ActionType;
    // 展示样式
    display: FlowActionDisplay;
    // 是否启用
    enable: boolean;
    // 自定义脚本key
    script?: string;
    // 最大可选人数，-1 表示不限制，正整数表示可选人员的最大数（转办/委托/加签选人时使用）
    maxOperatorCount?: number;
    // 是否支持合并批量提交，由服务端声明；缺省视为支持（减签等目标按流程实例隔离的动作为 false）
    batchable?: boolean;
    // 触发类型，自定义脚本使用
    triggerType?:string;
    // 前端触发事件，自定义脚本使用
    triggerFrontEvent?:string;
}

/**
 *  流程操作人对象
 */
export interface FlowOperator {
    // 人员id
    id: number;
    // 人员名称
    name: string;
    /**
     * 身份标识（issue #288）。
     *
     * 同一人员可能以不同身份参与流程（例如同时隶属两个部门），后端按 (id, identity) 区分参与人。
     * 该值由业务侧定义语义（部门id、岗位编码等），框架只透传、不解释；空串/缺省表示默认身份。
     * 是否为默认身份请联系后端版本判断：0.3.0 之前的响应不含此字段。
     */
    identity?: string;
}

/**
 *  流程记录操作人对象
 */
export interface ProcessNodeOperator {
    // 人员id
    userId: number;
    // 人员名称
    name: string;
    // 是否流程管理员
    flowManager: boolean;
    /**
     * 身份标识（issue #288）：同一人员的不同身份是不同的参与人。
     *
     * 取值由业务侧定义（部门id、岗位编码等），框架只透传不解释；空串/缺省表示默认身份。
     * 展示仍使用 `name`，需要区分身份时由宿主自行渲染（本包不冻结身份名称）。
     */
    identity?: string;
    // 其他属性
    [key: string]: any;
}

/**
 *  流程操作记录对象
 */
export interface History {
    // 记录id
    recordId: number;
    // 流程标题
    title: string;
    // 审批意见
    advice: string;
    // 审批签名key
    signKey: string;
    // 审批节点
    nodeName: string;
    // 审批节点id
    nodeId: string;
    // 节点类型
    nodeType: string
    // 审批时间
    updateTime: number;
    // 阅读时间
    readTime: number;
}

/**
 *  流程待办对象
 */
export interface FlowTodo {
    // 记录id
    recordId: number;
    // 流程发起人
    createdOperator: FlowOperator;
    // 流程提交人
    submitOperator?: FlowOperator;
    // 流程标题
    title: string;
    // 流程数据
    data: Record<string, any>;
    // 记录状态
    recordState: number;
    // 流程状态
    flowState: number;
    // 流程创建时间
    createTime: number;
    // 流程id
    processId: string;
    // 流程标题
    workTitle: string;
    // 节点id
    nodeId: string;
    // 节点名称
    nodeName: string;
    // 节点类型
    nodeType: string;
}


/**
 *  流程审批人对象
 */
export interface FlowApprovalOperator {
    // 意见信息
    advice: string;
    // 签名key
    signKey: string;
    // 审核时间
    approveTime: number;
    // 审批动作
    actionName: string;
    // 审批类型
    actionType: string;
    // 审批人
    flowOperator: ProcessNodeOperator;
    // 是否自动跳过（未实际审批）：多人审批（或签/并签）场景下，节点完成后
    // 其他候选人的待办被自动置为已办，由后端依据记录状态判定；旧数据缺省理解为 false
    autoSkip?: boolean;
}

export type SubProcessState = 'WAITING' | 'PASSED' | 'ERROR';

export type SubProcessInstanceState = 'RUNNING' | 'FINISHED' | 'TERMINATED';

/**
 * 子流程节点创建的单个流程实例。
 */
export interface ProcessNodeSubProcessInstance {
    startRecordId: number;
    processId: string;
    /** 子流程创建时的流程名称；历史数据可能缺省。 */
    workTitle?: string;
    finishRecordId: number;
    state: SubProcessInstanceState;
    finishTime: number;
    /** 是否为继承实例：重置时未被选中重置的实例沿用原结果，未重新执行。 */
    inherited?: boolean;
    /** 重建实例替换的旧实例流程id；继承实例与常规实例为 undefined。 */
    sourceProcessId?: string;
}

/**
 * 子流程节点的一次聚合执行信息。
 */
export interface ProcessNodeSubProcess {
    recordId: number;
    groupId: string;
    parentRecordId: number;
    totalCount: number;
    finishedCount: number;
    state: SubProcessState;
    createTime: number;
    finishTime: number;
    instances: ProcessNodeSubProcessInstance[];
    /** 是否已被重置取代（历史聚合组，仅保留审计用途）。 */
    superseded?: boolean;
}

/**
 * 流程节点对象
 */
export interface ProcessNode {
    // 记录id
    id: string;
    // 节点id
    nodeId: string;
    // 节点名称
    nodeName: string;
    // 节点类型
    nodeType: string;
    // 审批策略
    approveStrategy: 'SEQUENCE' | 'MERGE' | 'ANY' | 'RANDOM_ONE';
    // 审批状态
    approveState: 'PASS' | 'PROCESSING' | 'PENDING' | 'ERROR';
    // 人员模式
    operatorStrategy: 'OPERATOR_LIST' | 'INITIATOR_SELECT' | 'APPROVER_SELECT' | 'NO_OPERATOR';
    // 审批人员
    operators: FlowApprovalOperator[];
    // 是否为子流程详情中拼接的主流程历史记录
    parentProcessRecord?: boolean;
    // 是否为拒绝动作产生的记录（与通过同为已办，需单独标记）
    rejected?: boolean;
    // 流程是否非正常结束（拒绝终止等），仅结束节点返回
    terminated?: boolean;
    // 子流程执行信息，仅子流程节点实际执行后返回
    subProcess?: ProcessNodeSubProcess;
}

/**
 * 节点
 */
export interface NodeOption {
    // 节点id
    id: string;
    // 节点名称
    name: string;
    // 节点类型
    type: string;
    // 展示节点
    display: boolean;
    // 可选人员范围（发起人/审批人设定时返回）；为空或缺省表示不限范围，可选任意人
    operators?: ProcessNodeOperator[];
    // 最大可选人数，-1 或缺省表示不限制，正整数表示可选人员的最大数
    maxOperatorCount?: number;
}

/**
 * 流程审批内容对象
 */
export interface FlowContent {
    // 记录id
    recordId: number;
    // 流程id
    processId: string;
    // 流程设计id
    workId: string;
    // 流程设计编码
    workCode: string;
    // 流程设计标题
    workTitle: string;
    // 流程设计备注
    workDescription: string;
    // 流程创建时间，发起时为0
    createTime: number;
    // 节点id
    nodeId: string;
    // 节点名称
    nodeName: string;
    // 节点类型
    nodeType: string;
    // 流程标题
    title: string;
    // 视图名称
    view: string;
    // 视图代码
    code: string;
    // 视图标题
    viewTitle?: string;
    // 是否必填意见
    adviceRequired: boolean;
    // 是否必填签名
    signRequired: boolean;
    // 是否隐藏审批意见（开启后审批时不展示审批意见输入框）
    adviceHidden?: boolean;
    // 表单元数据
    form: FlowForm;
    /** 表单字段权限*/
    fieldPermissions: FieldPermission[];
    // 待办记录
    todos: FlowTodo[];
    // 操作展示按钮
    actions: FlowAction[];
    // 操作全部按钮
    actionList:FlowAction[];
    // 是否合并
    mergeable: boolean;
    // 流程创建人
    createOperator: FlowOperator;
    // 当前流程
    currentOperator: FlowOperator;
    // 当前节点待审批人员（不含当前操作人），减签等动作的候选人来源；按单条流程记录计算
    currentNodeOperators?: FlowOperator[];
    // 流程状态
    flowState: number;
    // 记录状态
    recordState: number;
    // 审批记录
    histories: History[];
    // 所有节点
    nodes: NodeOption[];
    // 可退回节点：仅包含当前记录真实执行过的历史节点，按最近优先排序；
    // 为空或缺失表示没有可退回节点（如开始节点），缺省时前端可回退到自行计算
    backNodes?: NodeOption[];
    // 支持撤销
    revoke: boolean;
    // 支持催办
    urge: boolean;
    // 支持子流程数据重置（独立能力，非审批动作）：
    // 当前待办位于开启重置能力、且已汇聚完成的子流程的锁定合并节点上时为 true，
    // 可据此调用 /api/cmd/record/subProcess/reset 接口，呈现方式由使用方自行决定
    resetSubProcess: boolean;
    // 支持二次发起（独立能力，非审批动作）：
    // 当前记录已正常完成、且当前操作人为流程管理员时为 true，
    // 可据此调用 /api/cmd/record/reissue 接口复制该流程重新发起
    reissue: boolean;
}

/**
 * 子流程数据重置请求（独立接口，不属于常规审批动作）
 */
export interface FlowSubProcessResetRequest {
    // 当前操作的主流程记录id（执行重置的待办记录）
    recordId: number;
    // 选中重建的子流程实例流程id列表（须同属一个已放行且未取代的聚合组）
    resetInstanceProcessIds: string[];
    // 重置说明（可选，记录在被作废的当前记录上供审计追溯）
    advice?: string;
}

/**
 * 已完成流程二次发起请求（独立接口，不属于常规审批动作）
 *
 * 复制源流程的表单数据创建一条新流程，新流程停在开始节点成为发起人的待办，
 * 源流程记录不做任何改写。
 */
export interface FlowReissueRequest {
    // 被二次发起的源流程记录id（必须是已正常完成的流程记录）
    sourceRecordId: number;
    // 二次发起时使用的表单数据（可选，缺省时复制源流程记录的表单数据）
    formData?: Record<string, any>;
    // 二次发起说明（可选）
    advice?: string;
}

/**
 * 预检返回的审批人（issue #296）
 *
 * 后端 IFlowOperator 的序列化字段为 userId，与前端的 FlowOperator（id）不同，
 * 预检单独声明类型，避免字段错位。
 */
export interface PrecheckOperator {
    // 人员id
    userId: number;
    // 人员名称
    name: string;
    // 身份标识（空串/缺省表示默认身份）
    identity?: string;
}

/**
 * 下一节点预检结果（issue #296）
 *
 * 用于在提交前告知「下一节点的人从哪来、是否已确定、还需要谁选」：
 * - SCRIPT：脚本解析，resolved=true 时 operators 有值；
 * - INITIATOR_SELECT / APPROVER_SELECT：未指定时 resolved=false、selectable=true，
 *   candidates 为可选范围（为空表示不限范围）。
 */
export interface PrecheckNode {
    nodeId: string;
    nodeName: string;
    nodeType: string;
    // SCRIPT / INITIATOR_SELECT / APPROVER_SELECT
    selectType: string;
    // 审批人是否已确定
    resolved: boolean;
    // 已解析出的审批人
    operators: PrecheckOperator[];
    // 可选人员范围（需要用户选择时有意义）
    candidates: PrecheckOperator[];
    // 最大可选人数，-1 表示不限制
    maxOperatorCount: number;
    // 是否需要用户为该节点选择审批人
    selectable: boolean;
    // 预检过程是否出现异常
    error: boolean;
    // 提示文案或失败原因
    message?: string;
}
