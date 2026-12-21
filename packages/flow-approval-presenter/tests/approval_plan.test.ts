import { describe, expect, it, rs } from "@rstest/core";
import { FlowActionPresenter } from "@/presenters/action";
import {
    ApprovalConfirmationPlan,
    ApprovalPlanPendingSelectionResult,
    ApprovalState,
    FlowActionPrecheckResult,
    FlowApprovalApi,
} from "@/typings";
import { buildOperatorFieldName, buildPlanInitialValues } from "@/utils/approval_plan";
import { formatActionError } from "@/utils/action_error";
import { FlowAction, FlowTodo, FormActionContext, NodeOption } from "@coding-flow/flow-types";

const buildPassAction = (batchable = true): FlowAction => ({
    id: 'pass-1',
    title: '通过',
    type: 'PASS',
    display: 'BUTTON',
    enable: true,
    batchable,
} as unknown as FlowAction);

const buildOption = (overrides: Partial<NodeOption> = {}): NodeOption => ({
    id: 'node-c',
    name: 'C审批人设定',
    type: 'APPROVAL',
    display: true,
    operators: [
        { userId: 3, name: '张三', flowManager: false },
        { userId: 4, name: '李四', flowManager: false },
    ],
    maxOperatorCount: 2,
    ...overrides,
} as NodeOption);

const buildTodo = (recordId: number, title: string): FlowTodo => ({
    recordId,
    title,
    data: { name: `name-${recordId}` },
} as FlowTodo);

const buildState = (options: {
    recordId?: number;
    mergeable?: boolean;
    mergeSingleRecordId?: number;
    todos?: FlowTodo[];
    action?: FlowAction;
    nodeType?: string;
    title?: string;
} = {}): ApprovalState => {
    const action = options.action ?? buildPassAction();
    return {
        flow: {
            recordId: options.recordId,
            title: options.title ?? '请假流程',
            workTitle: '请假流程',
            nodeType: options.nodeType ?? 'APPROVAL',
            mergeable: options.mergeable ?? false,
            actions: [action],
            actionList: [action],
            todos: options.todos ?? [buildTodo(1, '流程一'), buildTodo(2, '流程二')],
        },
        mergeSingleRecordId: options.mergeSingleRecordId,
    } as unknown as ApprovalState;
};

const buildApi = (options: {
    precheckResults?: FlowActionPrecheckResult[] | ((body: any) => FlowActionPrecheckResult[]);
    action?: (request: any) => Promise<any>;
    precheckError?: unknown;
    withoutPrecheck?: boolean;
} = {}) => {
    const precheck = options.withoutPrecheck
        ? undefined
        : rs.fn(async (body: any) => {
            if (options.precheckError) {
                throw options.precheckError;
            }
            if (typeof options.precheckResults === 'function') {
                return options.precheckResults(body);
            }
            return options.precheckResults ?? [];
        });
    const action = rs.fn(options.action ?? (async () => ({ success: true, data: null })));
    const api: FlowApprovalApi = {
        create: rs.fn(async () => 100),
        processNodes: rs.fn(async () => []),
        precheck,
        action,
        revoke: rs.fn(async () => ({ success: true })),
        urge: rs.fn(async () => ({ success: true })),
    };
    return { api, action, precheck };
};

const buildPresenter = (state: ApprovalState, api: FlowApprovalApi) => new FlowActionPresenter(
    state,
    api,
    new FormActionContext(),
    'mockKey',
    () => {},
);

describe.sequential('FlowActionPresenter 统一确认计划（issue #346）', () => {
    it('单条预检使用当前表单数据，返回选人分组并在一次提交中携带意见与选人结果', async () => {
        const { api, precheck, action } = buildApi({
            precheckResults: [{ recordId: 1, options: [buildOption()] }],
        });
        const presenter = buildPresenter(buildState({ recordId: 1 }), api);

        const prepared = await presenter.prepareApprovalPlan('pass-1', undefined, {
            name: '张三',
            recordId: 1,
        });
        expect(prepared.status).toBe('ready');
        expect(precheck).toHaveBeenCalledTimes(1);
        expect(precheck.mock.calls[0][0].records).toEqual([{
            recordId: 1,
            formData: { name: '张三' },
            advice: { actionId: 'pass-1' },
        }]);
        const plan = (prepared as any).plan as ApprovalConfirmationPlan;
        expect(plan.mode).toBe('single');
        expect(plan.groups).toHaveLength(1);
        expect(plan.groups[0].options[0].id).toBe('node-c');

        const initialValues = buildPlanInitialValues(plan);
        expect(initialValues[buildOperatorFieldName(plan.groups[0].key, 'node-c')]).toEqual([3, 4]);

        const result = await presenter.submitApprovalPlan(plan, {
            advice: '同意',
            signKey: '签名',
            [buildOperatorFieldName(plan.groups[0].key, 'node-c')]: [3],
        });
        expect(result).toEqual({
            status: 'completed',
            success: true,
            batchAction: false,
            failures: [],
        });
        expect(action).toHaveBeenCalledTimes(1);
        expect(action.mock.calls[0][0]).toEqual({
            formData: { name: '张三' },
            recordId: 1,
            advice: {
                actionId: 'pass-1',
                advice: '同意',
                signKey: '签名',
                operatorSelectMap: { 'node-c': [3] },
            },
        });
    });

    it('单条空签名预检表示无需选人，可直接提交', async () => {
        const { api, action } = buildApi({
            precheckResults: [{ recordId: 1, options: [] }],
        });
        const presenter = buildPresenter(buildState({ recordId: 1 }), api);

        const prepared = await presenter.prepareApprovalPlan('pass-1', undefined, { name: '张三' });
        const plan = (prepared as any).plan as ApprovalConfirmationPlan;
        expect(plan.groups).toEqual([]);

        const result = await presenter.submitApprovalPlan(plan, { advice: '同意' });
        expect(result.status).toBe('completed');
        if (result.status === 'completed') {
            expect(result.success).toBe(true);
        }
        expect(action).toHaveBeenCalledTimes(1);
        expect(action.mock.calls[0][0].advice).toEqual({
            actionId: 'pass-1',
            advice: '同意',
        });
    });

    it('单条人工分支：未选分支返回 manualNodeSelectRequired，选择后同一次预检返回下游选人需求并支持单次提交', async () => {
        const manualOptions = [{ id: 'branch-a', name: '分支A', type: 'BRANCH' }] as NodeOption[];
        const { api, precheck, action } = buildApi({
            precheckResults: (body) => {
                const advice = body.records[0].advice;
                if (advice.manualNodeId === 'branch-a') {
                    return [{ recordId: 1, options: [buildOption()] }];
                }
                return [{
                    recordId: 1,
                    manualNodeSelectRequired: true,
                    manualNodeOptions: manualOptions,
                    options: [],
                }];
            },
        });
        const presenter = buildPresenter(buildState({ recordId: 1 }), api);

        const prepared = await presenter.prepareApprovalPlan('pass-1', undefined, { name: 'a' });
        const plan = (prepared as any).plan as ApprovalConfirmationPlan;
        expect(plan.manualNodeSelectRequired).toBe(true);
        expect(plan.manualNodeOptions).toEqual(manualOptions);
        expect(plan.groups).toEqual([]);
        expect(plan.manualNodeId).toBeUndefined();

        const refreshed = await presenter.prepareManualBranchPlan(plan, 'branch-a');
        expect(refreshed.status).toBe('ready');
        const nextPlan = (refreshed as any).plan as ApprovalConfirmationPlan;
        expect(precheck).toHaveBeenCalledTimes(2);
        expect(nextPlan.manualNodeSelectRequired).toBe(false);
        expect(nextPlan.manualNodeId).toBe('branch-a');
        expect(nextPlan.manualNodeOptions).toEqual(manualOptions);
        expect(nextPlan.groups).toHaveLength(1);

        const result = await presenter.submitApprovalPlan(nextPlan, {
            advice: '同意',
            manualNodeId: 'branch-a',
            [buildOperatorFieldName(nextPlan.groups[0].key, 'node-c')]: [4],
        });
        expect(result.status).toBe('completed');
        expect(action).toHaveBeenCalledTimes(1);
        expect(action.mock.calls[0][0].advice).toEqual({
            actionId: 'pass-1',
            advice: '同意',
            manualNodeId: 'branch-a',
            operatorSelectMap: { 'node-c': [4] },
        });
    });

    it('提交前校验失败（未选人、超过人数上限）返回 invalid 且不调用提交接口', async () => {
        const { api, action } = buildApi({
            precheckResults: [{ recordId: 1, options: [buildOption({ maxOperatorCount: 1 })] }],
        });
        const presenter = buildPresenter(buildState({ recordId: 1 }), api);
        const prepared = await presenter.prepareApprovalPlan('pass-1', undefined, { name: 'a' });
        const plan = (prepared as any).plan as ApprovalConfirmationPlan;
        const field = buildOperatorFieldName(plan.groups[0].key, 'node-c');

        const missing = await presenter.submitApprovalPlan(plan, { advice: '同意', [field]: [] });
        expect(missing.status).toBe('invalid');
        const overflow = await presenter.submitApprovalPlan(plan, { advice: '同意', [field]: [3, 4] });
        expect(overflow.status).toBe('invalid');
        expect(action).not.toHaveBeenCalled();
    });

    it('提交阶段仍返回 OPERATOR_SELECT 时返回 pending-selection，不当作成功', async () => {
        const { api } = buildApi({
            precheckResults: [{ recordId: 1, options: [] }],
            action: async () => ({
                success: true,
                data: { responseType: 'OPERATOR_SELECT', options: [buildOption()] },
            }),
        });
        const presenter = buildPresenter(buildState({ recordId: 1 }), api);
        const prepared = await presenter.prepareApprovalPlan('pass-1', undefined, { name: 'a' });
        const plan = (prepared as any).plan as ApprovalConfirmationPlan;

        const result = await presenter.submitApprovalPlan(plan, { advice: '同意' });
        expect(result.status).toBe('pending-selection');
        if (result.status === 'pending-selection') {
            expect(result.responseType).toBe('OPERATOR_SELECT');
            expect(result.options).toHaveLength(1);
            expect(result.params.advice).toBe('同意');
        }
    });

    it('预检不可用、预检失败或无法静态判定时明确回退，不直接提交', async () => {
        const withoutPrecheck = buildApi({ withoutPrecheck: true });
        const presenter1 = buildPresenter(buildState({ recordId: 1 }), withoutPrecheck.api);
        const r1 = await presenter1.prepareApprovalPlan('pass-1', undefined, { name: 'a' });
        expect(r1.status).toBe('fallback');
        expect(withoutPrecheck.action).not.toHaveBeenCalled();

        const failing = buildApi({ precheckError: new Error('预检服务不可用') });
        const presenter2 = buildPresenter(buildState({ recordId: 1 }), failing.api);
        const r2 = await presenter2.prepareApprovalPlan('pass-1', undefined, { name: 'a' });
        expect(r2).toEqual({ status: 'fallback', mode: 'single', reason: '预检服务不可用' });

        const undeterminedApi = buildApi({
            precheckResults: [{ recordId: 1, options: [], confirmationUndetermined: true }],
        });
        const presenter3 = buildPresenter(buildState({ recordId: 1 }), undeterminedApi.api);
        const r3 = await presenter3.prepareApprovalPlan('pass-1', undefined, { name: 'a' });
        expect(r3.status).toBe('fallback');
        expect((r3 as any).reason).toContain('预检无法判定确认需求');
    });

    it('合并批量只使用勾选记录与各自表单数据，异签分组共存于同一计划', async () => {
        const { api, precheck } = buildApi({
            precheckResults: [
                { recordId: 1, options: [buildOption()] },
                { recordId: 2, options: [buildOption({ maxOperatorCount: 1 })] },
            ],
        });
        const presenter = buildPresenter(buildState({
            recordId: 1,
            mergeable: true,
            todos: [buildTodo(1, '流程一'), buildTodo(2, '流程二'), buildTodo(3, '流程三')],
        }), api);
        presenter.setSubmitRecordIds([1, 2]);

        const prepared = await presenter.prepareApprovalPlan('pass-1');
        expect(prepared.status).toBe('ready');
        expect(precheck.mock.calls[0][0].records.map((item: any) => item.recordId)).toEqual([1, 2]);
        expect(precheck.mock.calls[0][0].records[1].formData).toEqual({ name: 'name-2' });
        const plan = (prepared as any).plan as ApprovalConfirmationPlan;
        expect(plan.mode).toBe('batch');
        expect(plan.groups).toHaveLength(2);
        expect(plan.groups[0].title).toContain('1/2');
        expect(plan.groups[1].description).toContain('不同');
    });

    it('合并批量人工分支阻塞记录在计划中提前标记，其余记录正常提交且失败明细包含阻塞记录', async () => {
        const { api, action } = buildApi({
            precheckResults: [
                { recordId: 1, manualNodeSelectRequired: true, manualNodeOptions: [], options: [] },
                { recordId: 2, options: [buildOption()] },
            ],
        });
        const presenter = buildPresenter(buildState({
            recordId: 1,
            mergeable: true,
        }), api);
        presenter.setSubmitRecordIds([1, 2]);

        const prepared = await presenter.prepareApprovalPlan('pass-1');
        const plan = (prepared as any).plan as ApprovalConfirmationPlan;
        expect(plan.records.map((record) => record.recordId)).toEqual([2]);
        expect(plan.blockedFailures).toEqual([{
            recordId: 1,
            recordTitle: '流程一',
            reason: '需先人工选择下级分支，无法合并批量处理，请逐条处理',
        }]);

        const result = await presenter.submitApprovalPlan(plan, {
            advice: '同意',
            [buildOperatorFieldName(plan.groups[0].key, 'node-c')]: [3],
        });
        expect(result.status).toBe('completed');
        if (result.status === 'completed') {
            expect(result.success).toBe(false);
            expect(result.batchAction).toBe(true);
            expect(result.failures).toHaveLength(1);
            expect(result.failures[0].recordId).toBe(1);
        }
        expect(action).toHaveBeenCalledTimes(1);
        expect(action.mock.calls[0][0].recordId).toBe(2);
        expect(action.mock.calls[0][0].advice.operatorSelectMap).toEqual({ 'node-c': [3] });
    });

    it('合并批量全部空签名可直接提交勾选记录；不可批量动作只做当前记录单条计划', async () => {
        const { api, action, precheck } = buildApi({
            precheckResults: [
                { recordId: 1, options: [] },
                { recordId: 2, options: [] },
            ],
        });
        const presenter = buildPresenter(buildState({
            recordId: 1,
            mergeable: true,
        }), api);
        presenter.setSubmitRecordIds([1, 2]);

        const prepared = await presenter.prepareApprovalPlan('pass-1');
        const plan = (prepared as any).plan as ApprovalConfirmationPlan;
        expect(plan.groups).toEqual([]);
        const result = await presenter.submitApprovalPlan(plan, { advice: '同意' });
        expect(result.status).toBe('completed');
        if (result.status === 'completed') {
            expect(result.success).toBe(true);
        }
        expect(action).toHaveBeenCalledTimes(2);

        const reduceAction = {
            ...buildPassAction(false),
            id: 'reduce-1',
            type: 'REDUCE_AUDIT',
        } as FlowAction;
        const reduceApi = buildApi({
            precheckResults: [{ recordId: 1, options: [] }],
        });
        const reducePresenter = buildPresenter(buildState({
            recordId: 1,
            mergeable: true,
            action: reduceAction,
        }), reduceApi.api);
        reducePresenter.setSubmitRecordIds([1, 2]);
        const preparedSingle = await reducePresenter.prepareApprovalPlan('reduce-1', undefined, { name: 'a' });
        expect(preparedSingle.status).toBe('ready');
        const singlePlan = (preparedSingle as any).plan as ApprovalConfirmationPlan;
        expect(singlePlan.mode).toBe('single');
        expect(singlePlan.records.map((record) => record.recordId)).toEqual([1]);
        expect(reduceApi.precheck.mock.calls[0][0].records).toHaveLength(1);
    });

    it('发起节点（无 recordId）不预检并回退到原有发起流程', async () => {
        const { api, precheck } = buildApi();
        const presenter = buildPresenter(buildState({ recordId: undefined, nodeType: 'START' }), api);
        const result = await presenter.prepareApprovalPlan('pass-1');
        expect(result.status).toBe('fallback');
        expect(precheck).not.toHaveBeenCalled();
    });

    it('自定义 triggerType=PASS 动作复用同一预检与提交链路，携带自定义动作 id', async () => {
        const customPass = {
            id: 'custom-pass-1',
            title: '自定义通过',
            type: 'CUSTOM',
            triggerType: 'PASS',
            display: 'BUTTON',
            enable: true,
            batchable: true,
        } as unknown as FlowAction;
        const { api, precheck, action } = buildApi({
            precheckResults: [{ recordId: 1, options: [buildOption()] }],
        });
        const presenter = buildPresenter(buildState({ recordId: 1, action: customPass }), api);

        const prepared = await presenter.prepareApprovalPlan('custom-pass-1', undefined, { name: 'a' });
        expect(prepared.status).toBe('ready');
        expect(precheck.mock.calls[0][0].records[0].advice.actionId).toBe('custom-pass-1');
        const plan = (prepared as any).plan as ApprovalConfirmationPlan;
        expect(plan.actionId).toBe('custom-pass-1');
        expect(plan.groups).toHaveLength(1);

        const result = await presenter.submitApprovalPlan(plan, {
            advice: '同意',
            [buildOperatorFieldName(plan.groups[0].key, 'node-c')]: [3],
        });
        expect(result.status).toBe('completed');
        expect(action.mock.calls[0][0].advice).toEqual({
            actionId: 'custom-pass-1',
            advice: '同意',
            operatorSelectMap: { 'node-c': [3] },
        });
    });

    it('统一错误格式化出口兼容响应、异常、字符串与未知值', () => {
        expect(formatActionError({ success: false, errMessage: '无权限' })).toBe('无权限');
        expect(formatActionError(new Error('网络异常'))).toBe('网络异常');
        expect(formatActionError('失败')).toBe('失败');
        expect(formatActionError(null)).toBe('提交失败');
    });
});
