import {
    ApprovalConfirmationPlan,
    ApprovalPlanGroup,
    ApprovalPlanPreparation,
    ApprovalPlanSubmitResult,
    ApprovalState,
    BatchActionCompletedResult,
    BatchActionFailure,
    BatchActionPendingResult,
    BatchActionPlan,
    BatchActionRecord,
    BatchActionSelectionGroup,
    FlowActionPrecheckResult,
    FlowApprovalApi,
} from "@/typings";
import {
    buildOperatorSelectSignature,
    buildOperatorSelectionParams,
    describeOperatorSelectGroupDifferences,
    describeOperatorSelectOptions,
    MANUAL_NODE_SELECT_BATCH_REASON,
} from "@/utils/batch_operator_select";
import {formatActionError} from "@/utils/action_error";
import {
    APPROVAL_PLAN_MANUAL_FIELD,
    CONFIRMATION_UNDETERMINED_REASON,
    extractGroupSelection,
    normalizeManualNodeId,
    stripPlanOperatorFields,
    validatePlanValues,
} from "@/utils/approval_plan";
import { FormActionContext, FlowAction, FlowReissueRequest, FlowSubProcessResetRequest, NodeOption } from "@coding-flow/flow-types";
import {
    ActionInterceptor,
    ActionInterceptorManager,
    AdvicePolicyManager,
    AdvicePolicyProvider,
    DialogContent,
    DialogContentManager,
    DialogContentProvider,
    mergeAdvicePolicy,
    ResolvedAdvicePolicy,
} from "@/interceptor";

export class FlowActionPresenter {

    private readonly api: FlowApprovalApi;
    private readonly formActionContext: FormActionContext;
    private state: ApprovalState;
    private readonly mockKey: string;
    private readonly setLoading: (loading: boolean) => void;
    private readonly interceptorManager: ActionInterceptorManager;
    private readonly dialogContentManager: DialogContentManager;
    private readonly advicePolicyManager: AdvicePolicyManager;

    private submitRecordIds: number[];

    /**
     * 发起流程（create）成功后创建的记录 ID。
     *
     * 背景：发起流程时前端先 create 再立即 action。若仅修改 presenter 内部快照
     * （this.state.flow.recordId），后续 Redux state 变化触发的 syncState 会用
     * 未含 recordId 的 Redux state 覆盖内部快照，导致选人后再次提交时重复走
     * create 分支，产生重复的流程记录（issue-195 双待办问题）。
     * 该字段为 presenter 实例级持久状态，不受 syncState 覆盖影响。
     */
    private createdRecordId: number | null = null;

    constructor(state: ApprovalState,
        api: FlowApprovalApi,
        formActionContext: FormActionContext,
        mockKey: string,
        setLoading: (loading: boolean) => void) {
        this.state = JSON.parse(JSON.stringify(state));
        this.api = api;
        this.formActionContext = formActionContext;
        this.submitRecordIds = [];
        this.mockKey = mockKey;
        this.setLoading = setLoading;
        this.interceptorManager = new ActionInterceptorManager();
        this.dialogContentManager = new DialogContentManager();
        this.advicePolicyManager = new AdvicePolicyManager();
    }


    /**
     * 订阅审批操作拦截器。
     *
     * 所有审批操作按钮（通过/驳回/暂存/加签/委托/退回/转办/自定义）点击后、
     * 真正提交前会依次执行已订阅的拦截器。拦截器支持异步，返回 true 放行、
     * 返回 false 拦截（终止本次操作）。
     *
     * 自定义视图可通过
     * `useApprovalContext().context.getPresenter().getFlowActionPresenter()`
     * 获取本对象后订阅，并在组件卸载时调用返回的函数取消订阅。
     *
     * @param interceptor 拦截器函数
     * @returns 取消订阅函数
     */
    public addActionInterceptor(interceptor: ActionInterceptor): () => void {
        return this.interceptorManager.add(interceptor);
    }

    /**
     * 移除指定审批操作拦截器
     * @param interceptor 待移除的拦截器函数
     */
    public removeActionInterceptor(interceptor: ActionInterceptor): void {
        this.interceptorManager.remove(interceptor);
    }

    /**
     * 订阅审批弹框内容提供器。
     *
     * 各审批操作按钮弹框渲染时，会通过 {@link resolveDialogContent} 触发已订阅的提供器，
     * 首个返回非 null 内容的提供器命中，用于覆盖弹框标题与中间内容
     * （典型场景：隐藏审批意见后弹框退化为确认框，定制确认文案）。
     *
     * 自定义视图可通过
     * `useApprovalContext().context.getPresenter().getFlowActionPresenter()`
     * 获取本对象后订阅，并在组件卸载时调用返回的函数取消订阅。
     *
     * @param provider 内容提供器函数
     * @returns 取消订阅函数
     */
    public addDialogContentProvider(provider: DialogContentProvider): () => void {
        return this.dialogContentManager.add(provider);
    }

    /**
     * 移除指定审批弹框内容提供器
     * @param provider 待移除的内容提供器函数
     */
    public removeDialogContentProvider(provider: DialogContentProvider): void {
        this.dialogContentManager.remove(provider);
    }

    /**
     * 解析指定动作的弹框内容。
     *
     * 按订阅顺序执行内容提供器，首个命中者返回；未命中返回 null（使用默认渲染）。
     * 上下文携带 actionId 与 action 对象（含 type），由提供器内部选择过滤键。
     *
     * @param actionId 动作 ID
     * @returns 命中的弹框内容；未命中返回 null
     */
    public async resolveDialogContent(actionId: string): Promise<DialogContent | null> {
        const action = this.getAction(actionId);
        return await this.dialogContentManager.resolve({
            actionId,
            action,
        });
    }


    /**
     * 订阅审批意见策略提供器。
     *
     * 各审批动作弹框打开前会通过 {@link resolveAdvicePolicy} 触发已订阅的提供器，
     * 宿主可据此按动作类型决定：是否隐藏意见框、是否必填、默认意见与快捷模板。
     * 首个返回非 null 策略的提供器命中，未命中时沿用节点策略
     * （服务端下发的 adviceRequired / adviceHidden）。
     *
     * 自定义视图可通过
     * `useApprovalContext().context.getPresenter().getFlowActionPresenter()`
     * 获取本对象后订阅，并在组件卸载时调用返回的函数取消订阅。
     *
     * @param provider 策略提供器函数
     * @returns 取消订阅函数
     */
    public addAdvicePolicyProvider(provider: AdvicePolicyProvider): () => void {
        return this.advicePolicyManager.add(provider);
    }

    /**
     * 移除指定审批意见策略提供器
     * @param provider 待移除的策略提供器函数
     */
    public removeAdvicePolicyProvider(provider: AdvicePolicyProvider): void {
        this.advicePolicyManager.remove(provider);
    }

    /**
     * 解析指定动作的生效意见策略。
     *
     * 节点策略（adviceRequired / adviceHidden）与宿主策略合并：
     * 宿主策略优先，但隐藏意见时必填恒为 false，避免用户无输入入口却被服务端拦截。
     * 未订阅提供器时直接返回节点策略对应的结果。
     *
     * @param actionId 动作 ID
     * @returns 生效的意见策略
     */
    public async resolveAdvicePolicy(actionId: string): Promise<ResolvedAdvicePolicy> {
        const action = this.getAction(actionId);
        const flow = this.state.flow;
        const policy = await this.advicePolicyManager.resolve({
            actionId,
            action,
            flow,
        });
        return mergeAdvicePolicy({
            hidden: flow?.adviceHidden ?? false,
            required: flow?.adviceRequired ?? false,
        }, policy);
    }


    public setSubmitRecordIds(submitRecordIds: number[]) {
        this.submitRecordIds = [];
        this.submitRecordIds = submitRecordIds;
    }

    private clearSubmitRecordIds(): void {
        this.submitRecordIds = [];
    }

    public getSubmitRecordIds() {
        return this.submitRecordIds;
    }

    /**
     * 动作是否支持合并批量提交。
     *
     * 由服务端 detail 响应的 `action.batchable` 声明，缺省视为支持（兼容旧版本服务端）。
     * 减签等「目标按流程实例隔离」的动作声明为 false：合并审批时不循环提交多个勾选记录，
     * 只提交当前打开详情的那条流程记录，避免把 A 流程的候选人错配到 B 流程。
     *
     * @param actionId 动作 ID
     */
    public isBatchable(actionId: string): boolean {
        const action = this.getAction(actionId);
        return action?.batchable !== false;
    }

    public syncState(state: ApprovalState) {
        this.state = JSON.parse(JSON.stringify(state));
    }

    /**
     * 获取 presenter 内部的最新状态快照（用于异步回调中基于最新状态做更新）。
     */
    public getState(): ApprovalState {
        return this.state;
    }

    /**
     * 判断某个动作按钮是否应隐藏（纯函数，单一事实来源）。
     *
     * 规则：动作 id 命中「当前可见按钮集合 actions」则显示（返回 false），
     * 否则隐藏（返回 true）。
     *
     * 视图层应在 render 阶段传入来自响应式 Redux state 的最新 `actions`
     * （即 `state.flow?.actions`），而不是依赖 Presenter 内部快照，
     * 以避免 syncState（effect 中执行）滞后于 render 导致的按钮整体不渲染问题。
     *
     * @param actions 当前可见的动作按钮集合
     * @param actionId 待判断的动作 ID
     */
    public static isActionHidden(actions: FlowAction[], actionId: string): boolean {
        return !actions.some((action) => action.id === actionId);
    }

    public async processNodes() {
        const formData = this.formActionContext.save() as any;
        const recordId = formData.recordId || this.state.flow?.recordId;
        if (formData.recordId) {
            delete formData.recordId;
        }

        const id = recordId || this.state.flow?.workCode || '';
        return await this.api.processNodes({
            id,
            formData,
        }, this.mockKey);
    }


    /**
     * 是否通过操作
     * @param actionId
     * @private
     */
    private isPassAction(actionId: string) {
        const actions = this.state.flow?.actions || [];
        for (const action of actions) {
            if (action.id === actionId) {
                if (action.type === 'PASS') {
                    return true;
                }
                if (action.type === 'CUSTOM') {
                    const triggerType = action.triggerType;
                    if (triggerType === 'PASS') {
                        return true;
                    }
                }
            }
        }
        return false;
    }


    public getAction(actionId: string) {
        const actions = this.state.flow?.actions || [];
        for (const action of actions) {
            if (action.id === actionId) {
                return action;
            }
        }
        return null;
    }


    /**
     * 构建审批动作的上下文数据，供下游消息模板使用。
     * 将所有可访问的状态打包为纯数据对象，下游自行决定如何组织提示信息。
     */
    public buildActionContext(actionId?: string) {
        const flow = this.state.flow;
        const action = actionId ? this.getAction(actionId) : null;
        return {
            flowName: flow?.workTitle ?? '',
            workCode: flow?.workCode ?? '',
            recordId: flow?.recordId ?? null,
            isStartNode: !flow?.recordId,
            actionName: action?.title ?? '',
            nodeType: flow?.nodeType ?? '',
            nodeName: flow?.nodeName ?? '',
            currentOperator: flow?.currentOperator?.name ?? '',
            createOperator: flow?.createOperator?.name ?? '',
            flowState: flow?.flowState ?? 0,
            recordState: flow?.recordState ?? 0,
            title: flow?.title ?? '',
        };
    }


    private async submitAction(actionId: string, formData: any, params?: any, fixedRecordId?: number) {
        // 合并审批中已进入单条流程时，提交目标固定为该条记录
        const recordId = fixedRecordId || this.state.mergeSingleRecordId || formData.recordId || this.createdRecordId || this.state.flow?.recordId;
        const workCode = this.state.flow?.workCode || '';

        if (formData.recordId) {
            delete formData.recordId;
        }

        if (recordId) {
            const request = {
                formData,
                recordId,
                advice: {
                    actionId,
                    ...params
                }
            }
            return await this.api.action(request, this.mockKey);
        } else {
            const createRequest = {
                workCode,
                formData,
                actionId,
            }
            const recordId = await this.api.create(createRequest, this.mockKey);
            console.log('create recordId:', recordId);
            if (recordId) {
                // 记录到实例字段，避免 syncState 覆盖内部快照后重复 create（issue-195）
                this.createdRecordId = recordId;
                if (this.state.flow) {
                    this.state.flow.recordId = recordId;
                }
                const actionRequest = {
                    formData,
                    recordId,
                    advice: {
                        actionId,
                        ...params
                    }
                }
                return await this.api.action(actionRequest, this.mockKey);
            }
        }
    }

    public getCurrentFormData() {
        return this.formActionContext.save();
    }

    /**
     * 校验指定动作的业务表单。
     *
     * 通过动作（PASS 及其 triggerType = PASS 的自定义动作）提交前会校验表单必填项，
     * 与 {@link executeAction} 的提交校验保持一致；其他动作不校验表单字段
     * （服务端也仅对 PassAction 做表单校验），直接放行。
     *
     * 视图层应在打开审批意见框之前调用本方法做预校验，避免「先弹框、填完意见后
     * 才提示表单必填」的交互错位（issue-246）；自定义拦截器也可据此手动触发校验。
     *
     * @param actionId 动作 ID
     * @returns 校验通过（或该动作无需校验）返回 true；校验失败返回 false
     */
    public async validateActionForm(actionId: string): Promise<boolean> {
        const result = await this.validateActionFormData(actionId);
        return result.valid;
    }

    /**
     * 校验业务表单并返回校验通过后的表单数据。
     *
     * 通过动作在预检前调用一次，既完成业务表单校验，又把同一份表单数据交给预检，
     * 避免「校验一次、预检再校验一次」导致重复提示。非通过动作直接返回当前保存数据。
     */
    public async validateActionFormData(actionId: string): Promise<{
        valid: boolean;
        formData?: Record<string, any>;
    }> {
        if (!this.isPassAction(actionId)) {
            return {valid: true, formData: this.formActionContext.save() as Record<string, any>};
        }
        try {
            const formData = await this.formActionContext.validate();
            return {valid: true, formData: formData as Record<string, any>};
        } catch {
            return {valid: false};
        }
    }

    /**
     * 合并批量提交：整理每条勾选记录的表单与标题。
     */
    private buildBatchRecords(recordIds: number[]): BatchActionRecord[] {
        const todos = this.state.flow?.todos || [];
        return recordIds.map((recordId) => {
            const todo = todos.find((item) => item.recordId === recordId);
            const rawFormData = this.getFormDataByRecordId(recordId);
            let formData: Record<string, any> = {};
            if (rawFormData) {
                const { recordId: _ignored, ...rest } = rawFormData;
                formData = rest;
            }
            return {
                recordId,
                recordTitle: todo?.title || todo?.workTitle || `流程记录 ${recordId}`,
                formData,
            };
        });
    }

    /**
     * 预检请求与批量提交共用：去除操作人选择字段，避免把上一次选择带入预检或污染其他分组。
     */
    private stripOperatorSelectionParams(params?: Record<string, any>): Record<string, any> | undefined {
        if (!params) {
            return undefined;
        }
        const { operatorSelectMap: _map, operatorSelectOperators: _operators, ...rest } = params;
        return rest;
    }

    private async precheckBatchRecords(
        actionId: string,
        params: Record<string, any> | undefined,
        records: BatchActionRecord[],
    ): Promise<FlowActionPrecheckResult[]> {
        if (!this.api.precheck) {
            return [];
        }
        const baseParams = this.stripOperatorSelectionParams(params);
        const body = {
            records: records.map((record) => ({
                recordId: record.recordId,
                formData: record.formData,
                advice: {
                    actionId,
                    ...(baseParams ?? {}),
                },
            })),
        };
        return await this.api.precheck(body, this.mockKey);
    }

    /**
     * 按选人需求签名分组：空签名记录不进入分组（直接提交），同签共享一个分组。
     */
    private buildBatchPlan(
        actionId: string,
        params: Record<string, any> | undefined,
        records: BatchActionRecord[],
        precheckResults: FlowActionPrecheckResult[],
    ): BatchActionPlan {
        const resultByRecordId = new Map<number, FlowActionPrecheckResult>();
        for (const result of precheckResults || []) {
            if (result) {
                resultByRecordId.set(result.recordId, result);
            }
        }

        const groupsBySignature = new Map<string, BatchActionSelectionGroup>();
        const blockedFailures: BatchActionFailure[] = [];
        const submittableRecords: BatchActionRecord[] = [];
        for (const record of records) {
            const result = resultByRecordId.get(record.recordId);
            if (result?.confirmationUndetermined) {
                // 预检无法静态判定确认需求时不得当作无需确认直接提交，明确列入失败明细
                blockedFailures.push({
                    recordId: record.recordId,
                    recordTitle: record.recordTitle,
                    reason: CONFIRMATION_UNDETERMINED_REASON,
                });
                continue;
            }
            if (result?.manualNodeSelectRequired) {
                // 需先人工选择下级分支的记录无法批量统一处理：不弹选人框、不提交，列入失败明细
                blockedFailures.push({
                    recordId: record.recordId,
                    recordTitle: record.recordTitle,
                    reason: MANUAL_NODE_SELECT_BATCH_REASON,
                });
                continue;
            }
            submittableRecords.push(record);
            const options = result?.options ?? [];
            const signature = buildOperatorSelectSignature(options);
            if (!signature) {
                continue;
            }
            let group = groupsBySignature.get(signature);
            if (!group) {
                group = {
                    signature,
                    recordIds: [],
                    recordTitles: [],
                    options,
                    title: '',
                    description: '',
                };
                groupsBySignature.set(signature, group);
            }
            group.recordIds.push(record.recordId);
            group.recordTitles.push(record.recordTitle ?? `流程记录 ${record.recordId}`);
        }

        const groups = Array.from(groupsBySignature.values());
        groups.forEach((group, index) => {
            const appliedRecords = group.recordTitles.join('、');
            const detail = describeOperatorSelectOptions(group.options);
            const otherGroupOptions = groups
                .filter((item) => item !== group)
                .map((item) => item.options);
            const differenceReasons = describeOperatorSelectGroupDifferences(group.options, otherGroupOptions);
            const differenceText = differenceReasons.length > 0
                ? differenceReasons.join('、')
                : '节点、候选范围、候选人身份或人数上限不同';
            group.title = groups.length > 1
                ? `请选择操作人（第 ${index + 1}/${groups.length} 组，共 ${group.recordIds.length} 条流程记录）`
                : `请选择操作人（共 ${group.recordIds.length} 条流程记录）`;
            group.description = groups.length > 1
                ? `本组选人需求与其余 ${groups.length - 1} 组不同（${differenceText}），仅作用于：${appliedRecords}。${detail}`
                : `适用于：${appliedRecords}。${detail}`;
        });

        return {
            actionId,
            params: this.stripOperatorSelectionParams(params),
            records: submittableRecords,
            groups,
            blockedFailures,
        };
    }

    private resolveErrorMessage(error: unknown): string {
        return formatActionError(error);
    }

    /**
     * 判断单条提交响应是否失败；提交阶段仍返回 OPERATOR_SELECT 等待选人响应时不得视为成功。
     */
    private resolveActionFailureReason(response: any): string | undefined {
        if (!response) {
            return '提交失败';
        }
        if (response.success === false) {
            return response.errMessage || '提交失败';
        }
        const data = response.data;
        if (data) {
            if (data.responseType === 'OPERATOR_SELECT') {
                return '仍需选择审批人，请重新提交并选择';
            }
            if (data.responseType === 'MANUAL_NODE_SELECT') {
                return MANUAL_NODE_SELECT_BATCH_REASON;
            }
            if (Array.isArray(data.options) && data.options.length > 0) {
                return '提交后仍返回待选择项，请重新提交';
            }
        }
        return undefined;
    }

    /**
     * 尽力逐条提交全部勾选记录，返回失败明细；仅全部成功时 success 为 true。
     */
    private async submitBatchRecords(
        actionId: string,
        params: Record<string, any> | undefined,
        records: BatchActionRecord[],
        groupSelections: Record<string, Record<string, number[]>>,
        groups: BatchActionSelectionGroup[],
        initialFailures: BatchActionFailure[] = [],
    ): Promise<BatchActionCompletedResult> {
        const baseParams = this.stripOperatorSelectionParams(params) ?? {};
        const groupByRecordId = new Map<number, BatchActionSelectionGroup>();
        for (const group of groups) {
            for (const recordId of group.recordIds) {
                groupByRecordId.set(recordId, group);
            }
        }

        const failures: BatchActionFailure[] = [...initialFailures];
        for (const record of records) {
            const group = groupByRecordId.get(record.recordId);
            const selectionParams = group
                ? buildOperatorSelectionParams(group.options, groupSelections[group.signature])
                : {};
            const request = {
                formData: record.formData,
                recordId: record.recordId,
                advice: {
                    actionId,
                    ...baseParams,
                    ...selectionParams,
                },
            };
            try {
                const response = await this.api.action(request, this.mockKey);
                const reason = this.resolveActionFailureReason(response);
                if (reason) {
                    failures.push({
                        recordId: record.recordId,
                        recordTitle: record.recordTitle,
                        reason,
                    });
                }
            } catch (error) {
                failures.push({
                    recordId: record.recordId,
                    recordTitle: record.recordTitle,
                    reason: this.resolveErrorMessage(error),
                });
            }
        }
        this.clearSubmitRecordIds();
        return {
            batchAction: true,
            success: failures.length === 0,
            failures,
        };
    }

    /**
     * 合并批量选人完成后一次提交全部勾选记录。
     *
     * @param plan 预检返回的选人计划
     * @param groupSelections 以选人需求签名为 key 的分组选人结果
     */
    public async submitBatchSelections(
        plan: BatchActionPlan,
        groupSelections: Record<string, Record<string, number[]>>,
    ): Promise<BatchActionCompletedResult> {
        this.setLoading(true);
        try {
            return await this.submitBatchRecords(
                plan.actionId,
                plan.params,
                plan.records,
                groupSelections,
                plan.groups,
                plan.blockedFailures ?? [],
            );
        } finally {
            this.setLoading(false);
        }
    }

    private normalizeInputFormData(formData?: Record<string, any>): Record<string, any> {
        const result = {...(formData ?? {})};
        delete result.recordId;
        return result;
    }

    private findTodo(recordId: number) {
        return (this.state.flow?.todos || []).find((item) => item.recordId === recordId);
    }

    private resolveSingleRecordId(): number | undefined {
        return this.state.mergeSingleRecordId ?? this.state.flow?.recordId;
    }

    /** 当前动作按合并批量处理：合并列表（非单条视图）+ 支持批量 + 有勾选记录 */
    private isBatchPlanning(actionId: string): boolean {
        const mergeable = this.state.flow?.mergeable || false;
        return mergeable
            && this.state.mergeSingleRecordId == null
            && this.isBatchable(actionId)
            && this.submitRecordIds.length > 0;
    }

    private fallbackPreparation(mode: 'single' | 'batch', reason: string): ApprovalPlanPreparation {
        return {status: 'fallback', mode, reason};
    }

    /**
     * 单条确认计划构建：与批量共用预检请求、选人签名与提示口径。
     * manualNodeId 有值时用于二次预检（人工分支已选），previousManualOptions 用于保留分支选项展示。
     */
    private async requestSinglePlan(
        actionId: string,
        baseParams: Record<string, any> | undefined,
        record: BatchActionRecord,
        manualNodeId: string,
        previousManualOptions: NodeOption[],
    ): Promise<ApprovalPlanPreparation> {
        if (!this.api.precheck) {
            return this.fallbackPreparation('single', '预检接口不可用，已回退到原有提交方式');
        }
        const normalizedParams = {...(this.stripOperatorSelectionParams(baseParams) ?? {})};
        delete normalizedParams.manualNodeId;
        const normalizedManualNodeId = normalizeManualNodeId(manualNodeId);
        const precheckParams: Record<string, any> = {...normalizedParams};
        if (normalizedManualNodeId) {
            precheckParams.manualNodeId = normalizedManualNodeId;
        }

        let precheckResults: FlowActionPrecheckResult[];
        try {
            precheckResults = await this.precheckBatchRecords(actionId, precheckParams, [record]);
        } catch (error) {
            return this.fallbackPreparation('single', formatActionError(error));
        }

        const result = (precheckResults || []).find((item) => item?.recordId === record.recordId)
            ?? (precheckResults || [])[0];
        if (result?.confirmationUndetermined) {
            return this.fallbackPreparation('single', CONFIRMATION_UNDETERMINED_REASON);
        }

        const manualRequired = !!result?.manualNodeSelectRequired;
        const resultManualOptions = result?.manualNodeOptions ?? [];
        const manualNodeOptions = resultManualOptions.length > 0
            ? resultManualOptions
            : (previousManualOptions ?? []);

        const recordTitle = record.recordTitle ?? `流程记录 ${record.recordId}`;
        let groups: ApprovalPlanGroup[] = [];
        if (!manualRequired) {
            const options = result?.options ?? [];
            const signature = buildOperatorSelectSignature(options);
            if (signature) {
                const detail = describeOperatorSelectOptions(options);
                groups = [{
                    key: 'group-0',
                    signature,
                    recordIds: [record.recordId],
                    recordTitles: [recordTitle],
                    options,
                    title: '请选择操作人',
                    description: `适用于：${recordTitle}。${detail}`,
                }];
            }
        }

        const plan: ApprovalConfirmationPlan = {
            actionId,
            mode: 'single',
            params: normalizedParams,
            records: [record],
            groups,
            blockedFailures: [],
            manualNodeSelectRequired: manualRequired,
            manualNodeOptions,
            manualNodeId: manualRequired ? undefined : (normalizedManualNodeId || undefined),
        };
        return {status: 'ready', plan};
    }

    /**
     * 进入确认弹框前的统一预检：单条与合并批量都返回同一套确认计划。
     *
     * 预检不可用（旧后端）、预检失败或无法静态判定时返回 fallback，视图层回退到
     * 原有独立弹框/正式提交流程，绝不把未知需求当作「无需确认」直接提交。
     *
     * @param actionId 动作 ID
     * @param params 动作基础参数（意见/签名等，不含操作人选择）
     * @param formData 单条场景已校验的业务表单数据；缺省时由 presenter 校验/读取
     */
    public async prepareApprovalPlan(
        actionId: string,
        params?: Record<string, any>,
        formData?: Record<string, any>,
    ): Promise<ApprovalPlanPreparation> {
        const baseParams = this.stripOperatorSelectionParams(params);
        if (this.isBatchPlanning(actionId)) {
            const records = this.buildBatchRecords([...this.submitRecordIds]);
            if (!this.api.precheck) {
                return this.fallbackPreparation('batch', '预检接口不可用，已回退到原有提交方式');
            }
            let precheckResults: FlowActionPrecheckResult[];
            try {
                precheckResults = await this.precheckBatchRecords(actionId, baseParams, records);
            } catch (error) {
                return this.fallbackPreparation('batch', formatActionError(error));
            }
            if ((precheckResults || []).some((item) => item?.confirmationUndetermined)) {
                return this.fallbackPreparation('batch', CONFIRMATION_UNDETERMINED_REASON);
            }
            const batchPlan = this.buildBatchPlan(actionId, baseParams, records, precheckResults);
            const plan: ApprovalConfirmationPlan = {
                actionId,
                mode: 'batch',
                params: batchPlan.params,
                records: batchPlan.records,
                groups: batchPlan.groups.map((group, index) => ({
                    ...group,
                    key: `group-${index}`,
                })),
                blockedFailures: batchPlan.blockedFailures,
                manualNodeSelectRequired: false,
                manualNodeOptions: [],
            };
            return {status: 'ready', plan};
        }

        const recordId = this.resolveSingleRecordId();
        if (!recordId) {
            return this.fallbackPreparation('single', '当前记录尚未创建，回退到发起提交流程');
        }
        let singleFormData: Record<string, any>;
        if (formData != null) {
            singleFormData = this.normalizeInputFormData(formData);
        } else {
            const validation = await this.validateActionFormData(actionId);
            if (!validation.valid) {
                return this.fallbackPreparation('single', '业务表单校验未通过');
            }
            singleFormData = this.normalizeInputFormData(validation.formData);
        }
        const todo = this.findTodo(recordId);
        const recordTitle = this.state.flow?.title
            || this.state.flow?.workTitle
            || todo?.title
            || todo?.workTitle
            || `流程记录 ${recordId}`;
        const record: BatchActionRecord = {
            recordId,
            recordTitle,
            formData: singleFormData,
        };
        return await this.requestSinglePlan(actionId, baseParams, record, '', []);
    }

    /**
     * 人工分支选择变化后在同一个确认弹框内二次预检：返回该分支下游的操作人需求。
     *
     * @param plan 当前单条计划
     * @param manualNodeId 选中的人工分支 id；空串表示清空分支重新计算
     * @param params 额外基础参数（可选）
     */
    public async prepareManualBranchPlan(
        plan: ApprovalConfirmationPlan,
        manualNodeId: unknown,
        params?: Record<string, any>,
    ): Promise<ApprovalPlanPreparation> {
        if (plan.mode !== 'single') {
            return this.fallbackPreparation(plan.mode, '仅单条审批支持人工分支选择');
        }
        const record = plan.records[0];
        if (!record) {
            return this.fallbackPreparation('single', '当前记录不存在');
        }
        const mergedParams = {
            ...(plan.params ?? {}),
            ...(this.stripOperatorSelectionParams(params) ?? {}),
        };
        delete mergedParams.manualNodeId;
        return await this.requestSinglePlan(
            plan.actionId,
            mergedParams,
            record,
            normalizeManualNodeId(manualNodeId),
            plan.manualNodeOptions ?? [],
        );
    }

    private buildBatchError(failures: BatchActionFailure[]): string {
        if (failures.length === 0) {
            return '提交失败';
        }
        if (failures.length === 1) {
            const failure = failures[0];
            return `${failure.recordTitle || `流程记录 ${failure.recordId}`}：${failure.reason}`;
        }
        return `共 ${failures.length} 条流程提交失败，请查看失败记录与原因`;
    }

    /**
     * 确认弹框的唯一提交出口：一次收集意见/签名/人工分支/各分组选人并提交。
     *
     * - 单条：一次提交携带所有选择与人工分支；
     * - 合并批量：按所属分组携带各自选择逐条提交，汇总失败明细，仅全部成功时 success=true；
     * - 提交阶段仍返回 OPERATOR_SELECT / MANUAL_NODE_SELECT 时返回 pending-selection，
     *   由视图层回退到独立弹框继续选择，绝不静默成功。
     */
    public async submitApprovalPlan(
        plan: ApprovalConfirmationPlan,
        values: Record<string, any>,
    ): Promise<ApprovalPlanSubmitResult> {
        const invalidMessage = validatePlanValues(plan, values);
        if (invalidMessage) {
            return {status: 'invalid', message: invalidMessage};
        }
        const cleanedValues = stripPlanOperatorFields(plan, values ?? {});
        const baseParams: Record<string, any> = {
            ...(plan.params ?? {}),
            ...cleanedValues,
        };
        delete baseParams[APPROVAL_PLAN_MANUAL_FIELD];
        delete baseParams.manualNodeId;

        const groupSelections: Record<string, Record<string, number[]>> = {};
        for (const group of plan.groups) {
            groupSelections[group.signature] = extractGroupSelection(group, values ?? {});
        }

        this.setLoading(true);
        try {
            if (plan.mode === 'batch') {
                const completed = await this.submitBatchRecords(
                    plan.actionId,
                    baseParams,
                    plan.records,
                    groupSelections,
                    plan.groups,
                    plan.blockedFailures ?? [],
                );
                return {
                    status: 'completed',
                    success: completed.success,
                    batchAction: true,
                    failures: completed.failures,
                    error: completed.success ? undefined : this.buildBatchError(completed.failures),
                };
            }

            const record = plan.records[0];
            if (!record) {
                return {
                    status: 'completed',
                    success: false,
                    batchAction: false,
                    failures: [],
                    error: '提交失败',
                };
            }
            const manualNodeId = normalizeManualNodeId(values?.[APPROVAL_PLAN_MANUAL_FIELD])
                || normalizeManualNodeId(plan.manualNodeId);
            const actionParams: Record<string, any> = {...baseParams};
            if (manualNodeId) {
                actionParams.manualNodeId = manualNodeId;
            }
            for (const group of plan.groups) {
                Object.assign(
                    actionParams,
                    buildOperatorSelectionParams(group.options, groupSelections[group.signature]),
                );
            }

            let response: any;
            try {
                response = await this.submitAction(
                    plan.actionId,
                    {...record.formData},
                    actionParams,
                    record.recordId,
                );
            } catch (error) {
                const reason = formatActionError(error);
                return {
                    status: 'completed',
                    success: false,
                    batchAction: false,
                    failures: [{
                        recordId: record.recordId,
                        recordTitle: record.recordTitle,
                        reason,
                    }],
                    error: reason,
                };
            }

            if (!response) {
                return {
                    status: 'completed',
                    success: false,
                    batchAction: false,
                    failures: [{
                        recordId: record.recordId,
                        recordTitle: record.recordTitle,
                        reason: '提交失败',
                    }],
                    error: '提交失败',
                };
            }
            if (response.success === false) {
                const reason = formatActionError(response);
                return {
                    status: 'completed',
                    success: false,
                    batchAction: false,
                    failures: [{
                        recordId: record.recordId,
                        recordTitle: record.recordTitle,
                        reason,
                    }],
                    error: reason,
                };
            }

            const data = response.data;
            const responseType = data?.responseType;
            const options = Array.isArray(data?.options) ? data.options : [];
            if (responseType === 'OPERATOR_SELECT' || responseType === 'MANUAL_NODE_SELECT') {
                return {
                    status: 'pending-selection',
                    responseType,
                    options,
                    params: actionParams,
                };
            }
            if (options.length > 0) {
                return {
                    status: 'pending-selection',
                    responseType: responseType || 'OPERATOR_SELECT',
                    options,
                    params: actionParams,
                };
            }
            return {
                status: 'completed',
                success: true,
                batchAction: false,
                failures: [],
            };
        } finally {
            this.setLoading(false);
        }
    }

    private async executeAction(actionId: string, params?: any, fixedRecordId?: number) {
        let formData;
        if (this.isPassAction(actionId)) {
            formData = await this.formActionContext.validate();
        } else {
            formData = this.formActionContext.save();
        }
        return await this.submitAction(actionId, formData, params, fixedRecordId);
    }


    private getFormDataByRecordId(recordId: number) {
        const todoList = this.state.flow?.todos || [];
        for (const item of todoList) {
            if (item.recordId === recordId) {
                return {
                    ...item.data,
                    recordId
                };
            }
        }
        return null;
    }

    public async revoke() {
        this.setLoading(true);
        try {
            const recordId = this.state.flow?.recordId;
            if (recordId) {
                return await this.api.revoke(recordId, this.mockKey);
            }
        } finally {
            this.setLoading(false);
        }
    }

    public async urge() {
        this.setLoading(true);
        try {
            const recordId = this.state.flow?.recordId;
            if (recordId) {
                return await this.api.urge(recordId, this.mockKey);
            }
        } finally {
            this.setLoading(false);
        }
    }

    /**
     * 子流程数据重置（独立能力，非审批动作）。
     *
     * 仅当详情数据 `resetSubProcess` 标识为 true 时可调用：将选中实例流程id对应的
     * 已完成子流程聚合组重置，主流程退回子流程节点重新等待。
     *
     * @param resetInstanceProcessIds 选中重建的子流程实例流程id列表
     * @param advice 重置说明（可选）
     */
    public async resetSubProcess(resetInstanceProcessIds: string[], advice?: string) {
        this.setLoading(true);
        try {
            const recordId = this.state.flow?.recordId;
            if (recordId) {
                const body: FlowSubProcessResetRequest = { recordId, resetInstanceProcessIds, advice };
                return await this.api.resetSubProcess(body, this.mockKey);
            }
        } finally {
            this.setLoading(false);
        }
    }

    /**
     * 已完成流程二次发起（独立能力，非审批动作）。
     *
     * 仅当详情数据 `reissue` 标识为 true 时可调用：复制当前已完成流程的表单数据
     * 创建一条新流程，新流程停在开始节点成为发起人的待办，源流程记录不做改写。
     *
     * @param advice 二次发起说明（可选）
     * @param formData 覆盖复制的表单数据（可选，缺省时复制源流程数据）
     */
    public async reissue(advice?: string, formData?: Record<string, any>) {
        this.setLoading(true);
        try {
            const recordId = this.state.flow?.recordId;
            if (recordId) {
                const body: FlowReissueRequest = { sourceRecordId: recordId, advice, formData };
                return await this.api.reissue(body, this.mockKey);
            }
        } finally {
            this.setLoading(false);
        }
    }

    /**
     * 执行已订阅的审批操作拦截器。
     *
     * 按订阅顺序依次执行（支持异步），任一拦截器返回 false 即短路并返回 false。
     * 除由 action() 在提交前自动调用外，不涉及服务端提交的操作入口
     * （如配置了 triggerFrontEvent 的自定义按钮）也应手动调用本方法，
     * 以保证「点击即拦截」的一致语义。
     *
     * @param actionId 动作 ID
     * @param params 动作附加参数
     * @returns 全部放行返回 true；任一拦截返回 false
     */
    public async interceptAction(actionId: string, params?: any): Promise<boolean> {
        return await this.interceptorManager.intercept({
            actionId,
            action: this.getAction(actionId),
            params,
        });
    }

    public async action(actionId: string, params?: any) {
        // 提交前执行已订阅的拦截器，任一拦截器返回 false 则终止本次操作
        const passed = await this.interceptAction(actionId, params);
        if (!passed) {
            return {
                success: false,
                intercepted: true,
            };
        }

        this.setLoading(true);
        try {
            // 流程合并审批
            const mergeable = this.state.flow?.mergeable || false;
            const batchable = this.isBatchable(actionId);
            const submitRecordIds = this.submitRecordIds;
            if (mergeable && this.state.mergeSingleRecordId != null) {
                // 已从合并列表进入单条流程：所有动作都只提交这条记录（submitAction 内部取 mergeSingleRecordId）
                return await this.executeAction(actionId, params);
            }
            if (mergeable && !batchable) {
                // 不支持批量的动作（如减签）只提交当前详情的记录，忽略合并勾选
                return await this.executeAction(actionId, params, this.state.flow?.recordId);
            }
            if (mergeable && submitRecordIds.length > 0) {
                const recordIds = [...submitRecordIds];
                const records = this.buildBatchRecords(recordIds);
                if (this.api.precheck) {
                    let precheckResults: FlowActionPrecheckResult[];
                    try {
                        precheckResults = await this.precheckBatchRecords(actionId, params, records);
                    } catch (error) {
                        const reason = this.resolveErrorMessage(error);
                        return {
                            batchAction: true,
                            success: false,
                            failures: records.map((record) => ({
                                recordId: record.recordId,
                                recordTitle: record.recordTitle,
                                reason,
                            })),
                        } as BatchActionCompletedResult;
                    }
                    const plan = this.buildBatchPlan(actionId, params, records, precheckResults);
                    if (plan.groups.length > 0) {
                        return {
                            batchAction: true,
                            success: false,
                            pendingBatchSelection: true,
                            plan,
                        } as BatchActionPendingResult;
                    }
                    return await this.submitBatchRecords(
                        actionId, params, plan.records, {}, plan.groups, plan.blockedFailures);
                }
                return await this.submitBatchRecords(actionId, params, records, {}, []);
            } else {
                return await this.executeAction(actionId, params);
            }
        } finally {
            this.setLoading(false);
        }
    }

}
