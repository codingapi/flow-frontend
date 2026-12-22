import { describe, expect, it, rs } from "@rstest/core";
import { FlowActionPresenter } from "@/presenters/action";
import {
    ApprovalState,
    BatchActionCompletedResult,
    BatchActionPendingResult,
    FlowActionPrecheckResult,
    FlowApprovalApi,
} from "@/typings";
import {
    buildOperatorSelectSignature,
    buildOperatorSelectionParams,
    describeOperatorSelectOptions,
} from "@/utils/batch_operator_select";
import { FlowAction, FlowTodo, FormActionContext, NodeOption } from "@coding-flow/flow-types";

const buildPassAction = (batchable?: boolean): FlowAction => ({
    id: 'pass-1',
    title: '通过',
    type: 'PASS',
    display: 'BUTTON',
    enable: true,
    batchable,
} as unknown as FlowAction);

const buildTodo = (recordId: number, name: string, title: string): FlowTodo => ({
    recordId,
    title,
    data: { name },
} as FlowTodo);

const buildMergeState = (todos: FlowTodo[], action = buildPassAction()): ApprovalState => ({
    flow: {
        recordId: todos[0]?.recordId ?? 1,
        mergeable: true,
        actions: [action],
        actionList: [action],
        todos,
    },
} as unknown as ApprovalState);

const buildOption = (
    overrides: Partial<NodeOption> = {},
): NodeOption => ({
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

const defaultTodos = [
    buildTodo(1, 'a', '流程一'),
    buildTodo(2, 'b', '流程二'),
    buildTodo(3, 'c', '流程三'),
];

interface ApiMockOptions {
    precheckResults?: FlowActionPrecheckResult[] | ((body: any) => FlowActionPrecheckResult[]);
    action?: (request: any) => Promise<any>;
    precheckError?: Error;
    withoutPrecheck?: boolean;
}

const buildApi = (options: ApiMockOptions = {}) => {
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
    const action = rs.fn(options.action ?? (async () => ({ success: true })));
    const api: FlowApprovalApi = {
        create: rs.fn(async () => 100),
        processNodes: rs.fn(async () => []),
        action,
        precheck,
        revoke: rs.fn(async () => ({ success: true })),
        urge: rs.fn(async () => ({ success: true })),
        resetSubProcess: rs.fn(async () => ({ success: true })),
        reissue: rs.fn(async () => ({ success: true })),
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

describe.sequential('选人需求签名与提交参数工具', () => {
    it('候选范围顺序无关，节点/人数上限/范围不同则签名不同', () => {
        const first = buildOption();
        const reversed = buildOption({
            operators: [
                { userId: 4, name: '李四', flowManager: false },
                { userId: 3, name: '张三', flowManager: false },
            ],
        });
        expect(buildOperatorSelectSignature([first]))
            .toEqual(buildOperatorSelectSignature([reversed]));

        // 有限范围与空范围不同
        const emptyRange = buildOption({ operators: [] });
        expect(buildOperatorSelectSignature([emptyRange]))
            .not.toEqual(buildOperatorSelectSignature([first]));
        expect(buildOperatorSelectSignature([emptyRange]))
            .not.toEqual(buildOperatorSelectSignature([reversed]));

        // 最大可选人数不同
        const maxCountDiff = buildOption({ maxOperatorCount: 1 });
        expect(buildOperatorSelectSignature([maxCountDiff]))
            .not.toEqual(buildOperatorSelectSignature([first]));

        // 节点 id / 名称 / 类型不同
        expect(buildOperatorSelectSignature([buildOption({ id: 'other' })]))
            .not.toEqual(buildOperatorSelectSignature([first]));
        expect(buildOperatorSelectSignature([buildOption({ name: '其他节点' })]))
            .not.toEqual(buildOperatorSelectSignature([first]));
        expect(buildOperatorSelectSignature([buildOption({ type: 'HANDLE' })]))
            .not.toEqual(buildOperatorSelectSignature([first]));
        expect(buildOperatorSelectSignature([])).toEqual('');
    });

    it('同 userId 不同身份视为不同参与人：签名不同且 describe 展示非默认身份', () => {
        const deptOption = buildOption({
            maxOperatorCount: -1,
            operators: [{ userId: 1, name: 'admin', flowManager: false, identity: 'department2' }],
        });
        const defaultOption = buildOption({
            maxOperatorCount: -1,
            operators: [{
                userId: 1,
                name: 'admin',
                flowManager: false,
                identity: null as unknown as string,
            }],
        });
        const emptyIdentityOption = buildOption({
            maxOperatorCount: -1,
            operators: [{ userId: 1, name: 'admin', flowManager: false, identity: '' }],
        });

        expect(buildOperatorSelectSignature([deptOption]))
            .not.toEqual(buildOperatorSelectSignature([defaultOption]));
        expect(buildOperatorSelectSignature([defaultOption]))
            .toEqual(buildOperatorSelectSignature([emptyIdentityOption]));

        const deptDetail = describeOperatorSelectOptions([deptOption]);
        expect(deptDetail).toContain('admin(1)[department2]');
        const defaultDetail = describeOperatorSelectOptions([defaultOption]);
        expect(defaultDetail).toContain('admin(1)');
        expect(defaultDetail).not.toContain('admin(1)[');
        expect(describeOperatorSelectOptions([emptyIdentityOption])).not.toContain('[');
    });

    it('同一 NodeOption 内同 userId 多身份受 userId 选择契约限制，按候选顺序取首个身份', () => {
        const option = buildOption({
            operators: [
                { userId: 1, name: 'admin', flowManager: false, identity: 'department2' },
                { userId: 1, name: 'admin', flowManager: false, identity: 'department3' },
            ],
        });
        const params = buildOperatorSelectionParams([option], { [option.id]: [1] });
        expect(params.operatorSelectMap).toEqual({ [option.id]: [1] });
        expect(params.operatorSelectOperators).toEqual({
            [option.id]: [{ operatorId: 1, identity: 'department2' }],
        });
    });

    it('带身份候选范围生成 operatorSelectMap 与 operatorSelectOperators', () => {
        const option = buildOption({
            operators: [
                { userId: 3, name: '张三', flowManager: false, identity: 'dept3' },
                { userId: 4, name: '李四', flowManager: false, identity: 'dept4' },
            ],
        });
        const params = buildOperatorSelectionParams([option], { 'node-c': [3] });
        expect(params.operatorSelectMap).toEqual({ 'node-c': [3] });
        expect(params.operatorSelectOperators).toEqual({
            'node-c': [{ operatorId: 3, identity: 'dept3' }],
        });
    });
});

describe.sequential('FlowActionPresenter 合并批量预检与一次提交（issue #343）', () => {
    it('同签记录共享一个选人框，并按各自分组选择一次提交全部勾选记录', async () => {
        const action = buildPassAction();
        const { api, action: actionMock, precheck } = buildApi({
            precheckResults: () => [
                { recordId: 1, options: [buildOption()] },
                {
                    recordId: 2,
                    options: [buildOption({
                        operators: [
                            { userId: 4, name: '李四', flowManager: false },
                            { userId: 3, name: '张三', flowManager: false },
                        ],
                    })],
                },
                { recordId: 3, options: [buildOption()] },
            ],
            action: async () => ({ success: true, data: null }),
        });
        const presenter = buildPresenter(buildMergeState(defaultTodos, action), api);
        presenter.setSubmitRecordIds([1, 2, 3]);

        const result = await presenter.action('pass-1', { advice: '同意' }) as BatchActionPendingResult;

        // 预检请求：每条记录独立携带自己的 formData 与 advice，不携带操作人选择字段
        expect(precheck).toHaveBeenCalledTimes(1);
        const precheckBody = precheck.mock.calls[0][0];
        expect(precheckBody.records.map((item: any) => item.recordId)).toEqual([1, 2, 3]);
        expect(precheckBody.records[0]).toEqual({
            recordId: 1,
            formData: { name: 'a' },
            advice: { actionId: 'pass-1', advice: '同意' },
        });
        expect(actionMock).not.toHaveBeenCalled();

        // 同签共享一个选人框
        expect(result.batchAction).toBe(true);
        expect(result.pendingBatchSelection).toBe(true);
        expect(result.plan.groups).toHaveLength(1);
        const group = result.plan.groups[0];
        expect(group.recordIds).toEqual([1, 2, 3]);
        expect(group.recordTitles).toEqual(['流程一', '流程二', '流程三']);
        expect(group.options[0].id).toBe('node-c');

        // 一次提交全部勾选记录，每条带自己所属组的选人结果
        const completed = await presenter.submitBatchSelections(result.plan, {
            [group.signature]: { 'node-c': [3] },
        });
        expect(completed.success).toBe(true);
        expect(completed.failures).toEqual([]);
        expect(actionMock).toHaveBeenCalledTimes(3);
        expect(actionMock.mock.calls.map((call: any[]) => call[0].recordId)).toEqual([1, 2, 3]);
        for (const call of actionMock.mock.calls as any[]) {
            expect(call[0].advice).toEqual({
                actionId: 'pass-1',
                advice: '同意',
                operatorSelectMap: { 'node-c': [3] },
            });
        }
        expect(presenter.getSubmitRecordIds()).toEqual([]);
    });

    it('异签记录按组拆分弹框并注明差异，每组记录携带各自组的选择', async () => {
        const action = buildPassAction();
        const { api, action: actionMock } = buildApi({
            precheckResults: [
                { recordId: 1, options: [buildOption()] },
                { recordId: 2, options: [buildOption({ operators: [{ userId: 3, name: '张三', flowManager: false }], maxOperatorCount: 1 })] },
                { recordId: 3, options: [buildOption()] },
            ],
            action: async () => ({ success: true, data: null }),
        });
        const presenter = buildPresenter(buildMergeState(defaultTodos, action), api);
        presenter.setSubmitRecordIds([1, 2, 3]);

        const result = await presenter.action('pass-1', { advice: '同意' }) as BatchActionPendingResult;

        expect(result.plan.groups).toHaveLength(2);
        const [sharedGroup, singleGroup] = result.plan.groups;
        expect(sharedGroup.recordIds).toEqual([1, 3]);
        expect(singleGroup.recordIds).toEqual([2]);
        expect(singleGroup.description).toContain('不同');
        expect(singleGroup.description).toContain('流程二');
        expect(singleGroup.title).toContain('2/2');
        expect(sharedGroup.description).toContain('流程一、流程三');

        const completed = await presenter.submitBatchSelections(result.plan, {
            [sharedGroup.signature]: { 'node-c': [4] },
            [singleGroup.signature]: { 'node-c': [3] },
        });
        expect(completed.success).toBe(true);
        const requests = actionMock.mock.calls.map((call: any[]) => call[0]);
        expect(requests[0].advice.operatorSelectMap).toEqual({ 'node-c': [4] });
        expect(requests[1].advice.operatorSelectMap).toEqual({ 'node-c': [3] });
        expect(requests[2].advice.operatorSelectMap).toEqual({ 'node-c': [4] });
    });

    it('同 userId 不同身份拆分为不同分组，分组说明注明身份差异且提交携带各自身份', async () => {
        const action = buildPassAction();
        const deptOption = buildOption({
            id: 'node-identity',
            name: '审批节点',
            maxOperatorCount: -1,
            operators: [{
                userId: 1,
                name: 'admin',
                flowManager: false,
                identity: 'department2',
            }],
        });
        const defaultOption = buildOption({
            id: 'node-identity',
            name: '审批节点',
            maxOperatorCount: -1,
            operators: [{
                userId: 1,
                name: 'admin',
                flowManager: false,
                identity: null as unknown as string,
            }],
        });
        const { api, action: actionMock } = buildApi({
            precheckResults: [
                { recordId: 1, options: [deptOption] },
                { recordId: 2, options: [deptOption] },
                { recordId: 3, options: [defaultOption] },
                { recordId: 4, options: [defaultOption] },
            ],
            action: async () => ({ success: true, data: null }),
        });
        const fourTodos = [
            ...defaultTodos,
            buildTodo(4, 'd', '流程四'),
        ];
        const presenter = buildPresenter(buildMergeState(fourTodos, action), api);
        presenter.setSubmitRecordIds([1, 2, 3, 4]);

        const result = await presenter.action('pass-1', { advice: '同意' }) as BatchActionPendingResult;

        expect(result.plan.groups).toHaveLength(2);
        const deptGroup = result.plan.groups.find((group) => group.recordIds.includes(1));
        const defaultGroup = result.plan.groups.find((group) => group.recordIds.includes(3));
        expect(deptGroup).toBeTruthy();
        expect(defaultGroup).toBeTruthy();
        expect(deptGroup!.recordIds).toEqual([1, 2]);
        expect(defaultGroup!.recordIds).toEqual([3, 4]);
        expect(deptGroup!.description).toContain('候选人身份不同');
        expect(deptGroup!.description).toContain('admin(1)[department2]');
        expect(defaultGroup!.description).toContain('候选人身份不同');
        expect(defaultGroup!.description).toContain('admin(1)');
        expect(defaultGroup!.description).not.toContain('[department2]');

        const completed = await presenter.submitBatchSelections(result.plan, {
            [deptGroup!.signature]: { 'node-identity': [1] },
            [defaultGroup!.signature]: { 'node-identity': [1] },
        });
        expect(completed.success).toBe(true);
        expect(actionMock).toHaveBeenCalledTimes(4);
        const callsByRecord = new Map(
            actionMock.mock.calls.map((call: any[]) => [call[0].recordId, call[0]]),
        );
        for (const recordId of [1, 2]) {
            expect(callsByRecord.get(recordId)?.advice.operatorSelectMap).toEqual({ 'node-identity': [1] });
            expect(callsByRecord.get(recordId)?.advice.operatorSelectOperators).toEqual({
                'node-identity': [{ operatorId: 1, identity: 'department2' }],
            });
        }
        for (const recordId of [3, 4]) {
            expect(callsByRecord.get(recordId)?.advice.operatorSelectMap).toEqual({ 'node-identity': [1] });
            expect(callsByRecord.get(recordId)?.advice.operatorSelectOperators).toBeUndefined();
        }
    });

    it('混合批次只对需要选人的记录弹框，空签名记录直接提交', async () => {
        const action = buildPassAction();
        const { api, action: actionMock } = buildApi({
            precheckResults: [
                { recordId: 1, options: [] },
                { recordId: 2, options: [buildOption()] },
                { recordId: 3, options: [] },
            ],
            action: async () => ({ success: true, data: null }),
        });
        const presenter = buildPresenter(buildMergeState(defaultTodos, action), api);
        presenter.setSubmitRecordIds([1, 2, 3]);

        const result = await presenter.action('pass-1', { advice: '同意' }) as BatchActionPendingResult;
        expect(result.plan.groups).toHaveLength(1);
        expect(result.plan.groups[0].recordIds).toEqual([2]);

        const completed = await presenter.submitBatchSelections(result.plan, {
            [result.plan.groups[0].signature]: { 'node-c': [4] },
        });
        expect(completed.success).toBe(true);
        const requests = actionMock.mock.calls.map((call: any[]) => call[0]);
        expect(requests[0].advice.operatorSelectMap).toBeUndefined();
        expect(requests[1].advice.operatorSelectMap).toEqual({ 'node-c': [4] });
        expect(requests[2].advice.operatorSelectMap).toBeUndefined();
    });

    it('全部记录空签名时不弹框直接提交全部勾选记录', async () => {
        const action = buildPassAction();
        const { api, action: actionMock } = buildApi({
            precheckResults: [
                { recordId: 1, options: [] },
                { recordId: 2, options: [] },
                { recordId: 3, options: [] },
            ],
            action: async () => ({ success: true, data: null }),
        });
        const presenter = buildPresenter(buildMergeState(defaultTodos, action), api);
        presenter.setSubmitRecordIds([1, 2, 3]);

        const result = await presenter.action('pass-1', { advice: '同意' }) as BatchActionCompletedResult;

        expect(result.batchAction).toBe(true);
        expect(result.success).toBe(true);
        expect(result.failures).toEqual([]);
        expect(actionMock).toHaveBeenCalledTimes(3);
    });

    it('空候选范围与有限候选范围视为不同选人签名', async () => {
        const action = buildPassAction();
        const { api } = buildApi({
            precheckResults: [
                { recordId: 1, options: [buildOption({ operators: [], maxOperatorCount: 1 })] },
                { recordId: 2, options: [buildOption({ operators: [{ userId: 3, name: '张三', flowManager: false }], maxOperatorCount: 1 })] },
            ],
        });
        const presenter = buildPresenter(buildMergeState([defaultTodos[0], defaultTodos[1]], action), api);
        presenter.setSubmitRecordIds([1, 2]);

        const result = await presenter.action('pass-1', { advice: '同意' }) as BatchActionPendingResult;
        expect(result.plan.groups).toHaveLength(2);
        expect(result.plan.groups.map((group) => group.recordIds)).toEqual([[1], [2]]);
    });

    it('带身份选择时每条记录携带自己的 operatorSelectOperators', async () => {
        const action = buildPassAction();
        const { api, action: actionMock } = buildApi({
            precheckResults: [
                { recordId: 1, options: [buildOption({
                    operators: [{ userId: 3, name: '张三', flowManager: false, identity: 'dept3' }],
                    maxOperatorCount: 1,
                })] },
            ],
            action: async () => ({ success: true, data: null }),
        });
        const presenter = buildPresenter(buildMergeState([defaultTodos[0]], action), api);
        presenter.setSubmitRecordIds([1]);

        const result = await presenter.action('pass-1', { advice: '同意' }) as BatchActionPendingResult;
        const group = result.plan.groups[0];
        await presenter.submitBatchSelections(result.plan, {
            [group.signature]: { 'node-c': [3] },
        });

        const request = actionMock.mock.calls[0][0];
        expect(request.advice.operatorSelectMap).toEqual({ 'node-c': [3] });
        expect(request.advice.operatorSelectOperators).toEqual({
            'node-c': [{ operatorId: 3, identity: 'dept3' }],
        });
    });

    it('提交阶段仍返回 OPERATOR_SELECT 时不静默成功，返回失败明细', async () => {
        const action = buildPassAction();
        const { api } = buildApi({
            precheckResults: [
                { recordId: 1, options: [buildOption()] },
                { recordId: 2, options: [buildOption()] },
            ],
            action: async (request: any) => {
                if (request.recordId === 1) {
                    return {
                        success: true,
                        data: { responseType: 'OPERATOR_SELECT', options: [buildOption()] },
                    };
                }
                return { success: true, data: null };
            },
        });
        const presenter = buildPresenter(buildMergeState([defaultTodos[0], defaultTodos[1]], action), api);
        presenter.setSubmitRecordIds([1, 2]);

        const result = await presenter.action('pass-1', { advice: '同意' }) as BatchActionPendingResult;
        const completed = await presenter.submitBatchSelections(result.plan, {
            [result.plan.groups[0].signature]: { 'node-c': [3] },
        });

        expect(completed.success).toBe(false);
        expect(completed.failures).toHaveLength(1);
        expect(completed.failures[0].recordId).toBe(1);
        expect(completed.failures[0].recordTitle).toBe('流程一');
        expect(completed.failures[0].reason).toContain('仍需选择审批人');
        expect(presenter.getSubmitRecordIds()).toEqual([]);
    });

    it('部分记录失败时返回失败记录与原因，其余记录仍尽力提交', async () => {
        const action = buildPassAction();
        const { api, action: actionMock } = buildApi({
            precheckResults: [
                { recordId: 1, options: [] },
                { recordId: 2, options: [] },
                { recordId: 3, options: [] },
            ],
            action: async (request: any) => {
                if (request.recordId === 2) {
                    return { success: false, errMessage: '记录已办结' };
                }
                if (request.recordId === 3) {
                    throw new Error('网络异常');
                }
                return { success: true, data: null };
            },
        });
        const presenter = buildPresenter(buildMergeState(defaultTodos, action), api);
        presenter.setSubmitRecordIds([1, 2, 3]);

        const result = await presenter.action('pass-1', { advice: '同意' }) as BatchActionCompletedResult;

        expect(actionMock).toHaveBeenCalledTimes(3);
        expect(result.batchAction).toBe(true);
        expect(result.success).toBe(false);
        expect(result.failures).toEqual([
            { recordId: 2, recordTitle: '流程二', reason: '记录已办结' },
            { recordId: 3, recordTitle: '流程三', reason: '网络异常' },
        ]);
    });

    it('预检标记需先人工选择分支的记录不参与选人分组与提交，其余记录正常处理并列入失败明细', async () => {
        const action = buildPassAction();
        const manualNodeOption = {
            id: 'manual-1',
            name: '人工节点',
            type: 'MANUAL',
            display: true,
            operators: [],
            maxOperatorCount: -1,
        } as NodeOption;
        const { api, action: actionMock } = buildApi({
            precheckResults: [
                { recordId: 1, options: [buildOption()] },
                {
                    recordId: 2,
                    manualNodeSelectRequired: true,
                    manualNodeOptions: [manualNodeOption],
                    options: [],
                },
                { recordId: 3, options: [] },
            ],
            action: async () => ({ success: true, data: null }),
        });
        const presenter = buildPresenter(buildMergeState(defaultTodos, action), api);
        presenter.setSubmitRecordIds([1, 2, 3]);

        const result = await presenter.action('pass-1', { advice: '同意' }) as BatchActionPendingResult;

        // 需人工选分支的记录不进入分组，也不进入可提交记录
        expect(result.plan.groups).toHaveLength(1);
        expect(result.plan.groups[0].recordIds).toEqual([1]);
        expect(result.plan.records.map((record) => record.recordId)).toEqual([1, 3]);
        expect(result.plan.blockedFailures).toEqual([{
            recordId: 2,
            recordTitle: '流程二',
            reason: '需先人工选择下级分支，无法合并批量处理，请逐条处理',
        }]);

        const completed = await presenter.submitBatchSelections(result.plan, {
            [result.plan.groups[0].signature]: { 'node-c': [3] },
        });

        // 仅提交其余记录，需人工选分支的记录保持待办并列入失败明细
        expect(actionMock).toHaveBeenCalledTimes(2);
        expect(actionMock.mock.calls.map((call: any[]) => call[0].recordId)).toEqual([1, 3]);
        expect(completed.success).toBe(false);
        expect(completed.failures).toEqual([{
            recordId: 2,
            recordTitle: '流程二',
            reason: '需先人工选择下级分支，无法合并批量处理，请逐条处理',
        }]);
    });

    it('全部记录都需先人工选择分支时不弹选人框、不提交任何记录，全部列入失败明细', async () => {
        const action = buildPassAction();
        const { api, action: actionMock } = buildApi({
            precheckResults: [
                { recordId: 1, manualNodeSelectRequired: true, options: [] },
                { recordId: 2, manualNodeSelectRequired: true, options: [] },
            ],
        });
        const presenter = buildPresenter(buildMergeState([defaultTodos[0], defaultTodos[1]], action), api);
        presenter.setSubmitRecordIds([1, 2]);

        const result = await presenter.action('pass-1', { advice: '同意' }) as BatchActionCompletedResult;

        expect(actionMock).not.toHaveBeenCalled();
        expect(result.batchAction).toBe(true);
        expect(result.success).toBe(false);
        expect(result.failures).toHaveLength(2);
        expect(result.failures.map((failure) => failure.recordId)).toEqual([1, 2]);
        expect(result.failures.every((failure) => failure.reason === '需先人工选择下级分支，无法合并批量处理，请逐条处理')).toBe(true);
    });

    it('预检失败时不提交任何记录，按勾选记录返回失败明细', async () => {
        const action = buildPassAction();
        const { api, action: actionMock } = buildApi({
            precheckError: new Error('预检服务不可用'),
        });
        const presenter = buildPresenter(buildMergeState(defaultTodos, action), api);
        presenter.setSubmitRecordIds([1, 2, 3]);

        const result = await presenter.action('pass-1', { advice: '同意' }) as BatchActionCompletedResult;

        expect(actionMock).not.toHaveBeenCalled();
        expect(result.success).toBe(false);
        expect(result.failures).toHaveLength(3);
        expect(result.failures.every((failure) => failure.reason === '预检服务不可用')).toBe(true);
    });

    it('预检请求与批量提交均剔除参数中残留的操作人选择字段', async () => {
        const action = buildPassAction();
        const { api, action: actionMock, precheck } = buildApi({
            precheckResults: [
                { recordId: 1, options: [] },
            ],
            action: async () => ({ success: true, data: null }),
        });
        const presenter = buildPresenter(buildMergeState([defaultTodos[0]], action), api);
        presenter.setSubmitRecordIds([1]);

        await presenter.action('pass-1', {
            advice: '同意',
            operatorSelectMap: { stale: [9] },
            operatorSelectOperators: { stale: [{ operatorId: 9, identity: 'x' }] },
        });

        const precheckAdvice = precheck.mock.calls[0][0].records[0].advice;
        expect(precheckAdvice).toEqual({ actionId: 'pass-1', advice: '同意' });
        const request = actionMock.mock.calls[0][0];
        expect(request.advice).toEqual({ actionId: 'pass-1', advice: '同意' });
    });

    it('不支持批量的动作用户忽略勾选，不调用预检且只提交当前详情记录', async () => {
        const reduceAction = {
            id: 'reduce-1',
            title: '减签',
            type: 'REDUCE_AUDIT',
            display: 'BUTTON',
            enable: true,
            batchable: false,
        } as unknown as FlowAction;
        const actionMock = rs.fn(async () => ({ success: true, data: null }));
        const precheck = rs.fn(async () => []);
        const api: FlowApprovalApi = {
            create: rs.fn(async () => 100),
            processNodes: rs.fn(async () => []),
            action: actionMock,
            precheck,
            revoke: rs.fn(async () => ({ success: true })),
            urge: rs.fn(async () => ({ success: true })),
        };
        const presenter = buildPresenter(buildMergeState(defaultTodos, reduceAction), api);
        presenter.setSubmitRecordIds([1, 2]);

        const result = await presenter.action('reduce-1', { forwardOperatorIds: [3] });

        expect(precheck).not.toHaveBeenCalled();
        expect(actionMock).toHaveBeenCalledTimes(1);
        expect(actionMock.mock.calls[0][0].recordId).toBe(1);
        expect(result).toEqual({ success: true, data: null });
        expect(presenter.getSubmitRecordIds()).toEqual([1, 2]);
    });

    it('单条审批（非合并）不调用预检且保持原响应路径', async () => {
        const action = buildPassAction();
        const singleState = {
            flow: {
                recordId: 1,
                mergeable: false,
                actions: [action],
                actionList: [action],
                todos: [defaultTodos[0]],
            },
        } as unknown as ApprovalState;
        const response = { success: true, data: { responseType: 'OPERATOR_SELECT', options: [buildOption()] } };
        const actionMock = rs.fn(async () => response);
        const precheck = rs.fn(async () => []);
        const api: FlowApprovalApi = {
            create: rs.fn(async () => 100),
            processNodes: rs.fn(async () => []),
            action: actionMock,
            precheck,
            revoke: rs.fn(async () => ({ success: true })),
            urge: rs.fn(async () => ({ success: true })),
        };
        const presenter = buildPresenter(singleState, api);

        const result = await presenter.action('pass-1', { advice: '同意' });

        expect(precheck).not.toHaveBeenCalled();
        expect(actionMock).toHaveBeenCalledTimes(1);
        expect(result).toEqual(response);
    });

    it('旧版 API 未实现预检时仍逐条提交，且不把 OPERATOR_SELECT 响应误判为成功', async () => {
        const action = buildPassAction();
        const { api, action: actionMock } = buildApi({
            withoutPrecheck: true,
            action: async (request: any) => {
                if (request.recordId === 1) {
                    return { success: true, data: { responseType: 'OPERATOR_SELECT', options: [buildOption()] } };
                }
                return { success: true, data: null };
            },
        });
        const presenter = buildPresenter(buildMergeState([defaultTodos[0], defaultTodos[1]], action), api);
        presenter.setSubmitRecordIds([1, 2]);

        const result = await presenter.action('pass-1', { advice: '同意' }) as BatchActionCompletedResult;

        expect(actionMock).toHaveBeenCalledTimes(2);
        expect(result.success).toBe(false);
        expect(result.failures).toHaveLength(1);
        expect(result.failures[0].recordId).toBe(1);
    });
});
