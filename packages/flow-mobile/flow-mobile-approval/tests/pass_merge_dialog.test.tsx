import React from "react";
import { afterEach, describe, expect, test, rs } from "@rstest/core";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { Provider } from "react-redux";
import { EventBus } from "@coding-flow/flow-core";
import {
    ApprovalContext,
    ApprovalLayoutProps,
    FlowActionPrecheckResult,
    FlowApprovalApi,
    approvalStore,
    createApprovalContext,
    updateState,
} from "@coding-flow/flow-approval-presenter";
import { FlowAction, FlowContent, NodeOption } from "@coding-flow/flow-types";
import { PassAction } from "@/components/flow-approval/components/action/pass";

if (!window.matchMedia) {
    window.matchMedia = ((query: string) => ({
        matches: false,
        media: query,
        onchange: null,
        addListener: () => undefined,
        removeListener: () => undefined,
        addEventListener: () => undefined,
        removeEventListener: () => undefined,
        dispatchEvent: () => false,
    })) as unknown as typeof window.matchMedia;
}

const passAction: FlowAction = {
    id: 'pass-1',
    title: '通过',
    type: 'PASS',
    display: { title: '通过', style: '', icon: '' },
    enable: true,
    batchable: true,
} as FlowAction;

const buildOption = (overrides: Partial<NodeOption> = {}): NodeOption => ({
    id: 'node-c',
    name: 'C审批人设定',
    type: 'APPROVAL',
    display: true,
    operators: [],
    maxOperatorCount: 2,
    ...overrides,
} as NodeOption);

const buildContent = (overrides: Partial<FlowContent> = {}): FlowContent => ({
    recordId: 1,
    title: '请假流程',
    nodeType: 'APPROVAL',
    nodeName: '审批节点',
    workTitle: '请假流程',
    workCode: 'leave',
    adviceRequired: false,
    adviceHidden: false,
    signRequired: false,
    mergeable: false,
    actions: [passAction],
    actionList: [passAction],
    todos: [
        { recordId: 1, title: '流程一', data: { name: 'a' } },
        { recordId: 2, title: '流程二', data: { name: 'b' } },
    ],
    currentOperator: { id: 1, name: '审批人' },
    createOperator: { id: 2, name: '发起人' },
    ...overrides,
} as unknown as FlowContent);

const buildApi = (options: {
    precheckResults?: FlowActionPrecheckResult[] | ((body: any) => FlowActionPrecheckResult[]);
    action?: (request: any) => Promise<any>;
} = {}) => {
    const precheck = rs.fn(async (body: any) => {
        if (typeof options.precheckResults === 'function') {
            return options.precheckResults(body);
        }
        return options.precheckResults ?? [];
    });
    const action = rs.fn(options.action ?? (async () => ({ success: true, data: null })));
    const api: FlowApprovalApi = {
        create: rs.fn(async () => 1),
        processNodes: rs.fn(async () => []),
        precheck,
        action,
        revoke: rs.fn(async () => ({ success: true })),
        urge: rs.fn(async () => ({ success: true })),
        resetSubProcess: rs.fn(),
        reissue: rs.fn(),
    };
    return { api, action, precheck };
};

const Harness: React.FC<{
    api: FlowApprovalApi;
    content: FlowContent;
    recordIds?: number[];
    onClose: () => void;
}> = (props) => {
    const layoutProps: ApprovalLayoutProps = {
        content: props.content,
        onClose: props.onClose,
    };
    const { context } = createApprovalContext(layoutProps, props.api);
    React.useEffect(() => {
        if (props.recordIds) {
            context.getPresenter().getFlowActionPresenter().setSubmitRecordIds(props.recordIds);
        }
    }, []);
    return (
        <ApprovalContext.Provider value={context}>
            <PassAction action={passAction}/>
        </ApprovalContext.Provider>
    );
};

const resetApprovalState = () => {
    approvalStore.dispatch(updateState({
        flow: undefined,
        review: false,
        actionLoading: false,
        mergeSingleRecordId: undefined,
    }));
};

const clickLastOk = () => {
    const buttons = screen.getAllByText('确定');
    fireEvent.click(buttons[buttons.length - 1]);
};

describe.sequential('移动端通过合并确认弹框（issue #346）', () => {
    afterEach(() => {
        cleanup();
        resetApprovalState();
    });

    test('单条审批先预检再打开同一弹框，意见与操作人字段一并提交', async () => {
        const { api, action, precheck } = buildApi({
            precheckResults: [{ recordId: 1, options: [buildOption()] }],
        });
        const onClose = rs.fn();

        render(
            <Provider store={approvalStore}>
                <Harness api={api} content={buildContent()} onClose={onClose}/>
            </Provider>
        );

        EventBus.getInstance().emit(passAction.id);
        await waitFor(() => expect(screen.getByText('C审批人设定 - 操作人')).toBeTruthy());
        expect(precheck).toHaveBeenCalledTimes(1);
        expect(action).not.toHaveBeenCalled();

        fireEvent.change(screen.getByPlaceholderText('请输入审批意见'), { target: { value: '同意' } });
        fireEvent.change(screen.getByPlaceholderText('请输入操作人ID，多个用逗号分隔'), { target: { value: '3,4' } });
        await waitFor(() => expect(screen.getAllByText('确定').length).toBeGreaterThan(0));
        clickLastOk();

        await waitFor(() => expect(action).toHaveBeenCalledTimes(1));
        expect(action.mock.calls[0][0].advice).toEqual({
            actionId: 'pass-1',
            advice: '同意',
            operatorSelectMap: { 'node-c': [3, 4] },
        });
        await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1));
    });

    test('合并批量人工分支阻塞在弹框内提前标记，其余记录正常提交并展示失败明细', async () => {
        const { api, action, precheck } = buildApi({
            precheckResults: [
                { recordId: 1, options: [buildOption({ id: 'node-a', name: 'A节点' })] },
                { recordId: 2, manualNodeSelectRequired: true, manualNodeOptions: [], options: [] },
            ],
        });
        const onClose = rs.fn();

        render(
            <Provider store={approvalStore}>
                <Harness
                    api={api}
                    content={buildContent({ mergeable: true })}
                    recordIds={[1, 2]}
                    onClose={onClose}
                />
            </Provider>
        );

        EventBus.getInstance().emit(passAction.id);
        await waitFor(() => expect(screen.getByText('A节点 - 操作人')).toBeTruthy());
        expect(precheck).toHaveBeenCalledTimes(1);
        expect(precheck.mock.calls[0][0].records.map((item: any) => item.recordId)).toEqual([1, 2]);
        expect(screen.getByText(/以下流程记录本次不提交/)).toBeTruthy();
        expect(screen.getByText(/流程二：需先人工选择下级分支/)).toBeTruthy();

        fireEvent.change(screen.getByPlaceholderText('请输入审批意见'), { target: { value: '同意' } });
        fireEvent.change(screen.getByPlaceholderText('请输入操作人ID，多个用逗号分隔'), { target: { value: '3' } });
        clickLastOk();

        await waitFor(() => expect(action).toHaveBeenCalledTimes(1));
        expect(action.mock.calls[0][0].recordId).toBe(1);
        expect(action.mock.calls[0][0].advice.operatorSelectMap).toEqual({ 'node-a': [3] });
        await waitFor(() => expect(screen.getByText('提交失败记录')).toBeTruthy());
        expect(screen.getAllByText(/流程二：需先人工选择下级分支/).length).toBeGreaterThan(0);
        expect(onClose).not.toHaveBeenCalled();
    });

    test('人工分支选择后在同一弹框内二次预检并展开下游操作人字段，一次提交携带分支与选人结果', async () => {
        const branchOption = { id: 'branch-a', name: '分支A', type: 'BRANCH' } as NodeOption;
        const downstreamOption = buildOption({ id: 'node-down', name: '下游审批人' });
        const { api, action, precheck } = buildApi({
            precheckResults: (body: any) => {
                if (body.records[0].advice.manualNodeId === 'branch-a') {
                    return [{ recordId: 1, options: [downstreamOption] }];
                }
                return [{
                    recordId: 1,
                    manualNodeSelectRequired: true,
                    manualNodeOptions: [branchOption],
                    options: [],
                }];
            },
        });
        const onClose = rs.fn();

        render(
            <Provider store={approvalStore}>
                <Harness api={api} content={buildContent()} onClose={onClose}/>
            </Provider>
        );

        EventBus.getInstance().emit(passAction.id);
        await waitFor(() => expect(screen.getByText('下级节点')).toBeTruthy());
        expect(precheck).toHaveBeenCalledTimes(1);

        fireEvent.click(await screen.findByText('分支A'));

        await waitFor(() => expect(precheck).toHaveBeenCalledTimes(2));
        expect(precheck.mock.calls[1][0].records[0].advice.manualNodeId).toBe('branch-a');
        await waitFor(() => expect(screen.getByText('下游审批人 - 操作人')).toBeTruthy());

        fireEvent.change(screen.getByPlaceholderText('请输入审批意见'), { target: { value: '同意' } });
        fireEvent.change(screen.getByPlaceholderText('请输入操作人ID，多个用逗号分隔'), { target: { value: '5' } });
        clickLastOk();

        await waitFor(() => expect(action).toHaveBeenCalledTimes(1));
        expect(action.mock.calls[0][0].advice).toEqual({
            actionId: 'pass-1',
            advice: '同意',
            manualNodeId: 'branch-a',
            operatorSelectMap: { 'node-down': [5] },
        });
        await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1));
    });

    test('预检不可用时回退原有确认弹框提交流程', async () => {
        const { api, action } = buildApi();
        delete (api as any).precheck;
        const onClose = rs.fn();

        render(
            <Provider store={approvalStore}>
                <Harness api={api} content={buildContent()} onClose={onClose}/>
            </Provider>
        );

        EventBus.getInstance().emit(passAction.id);
        await waitFor(() => expect(screen.getByPlaceholderText('请输入审批意见')).toBeTruthy());
        fireEvent.change(screen.getByPlaceholderText('请输入审批意见'), { target: { value: '同意' } });
        clickLastOk();

        await waitFor(() => expect(action).toHaveBeenCalledTimes(1));
        expect(action.mock.calls[0][0].advice).toEqual({
            actionId: 'pass-1',
            advice: '同意',
        });
        await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1));
    });

    test('确认计划提交阶段仍返回 OPERATOR_SELECT 时回退独立选人弹框，选择后再次提交成功', async () => {
        const option = buildOption();
        const actionMock = rs.fn()
            .mockResolvedValueOnce({
                success: true,
                data: { responseType: 'OPERATOR_SELECT', options: [option] },
            })
            .mockResolvedValueOnce({ success: true, data: null });
        const { api, precheck } = buildApi({
            precheckResults: [{ recordId: 1, options: [] }],
            action: actionMock,
        });
        const onClose = rs.fn();

        render(
            <Provider store={approvalStore}>
                <Harness api={api} content={buildContent()} onClose={onClose}/>
            </Provider>
        );

        EventBus.getInstance().emit(passAction.id);
        await waitFor(() => expect(screen.getByPlaceholderText('请输入审批意见')).toBeTruthy());
        expect(precheck).toHaveBeenCalledTimes(1);
        fireEvent.change(screen.getByPlaceholderText('请输入审批意见'), { target: { value: '同意' } });
        clickLastOk();

        await waitFor(() => expect(screen.getByText('请选择操作人')).toBeTruthy());
        fireEvent.change(screen.getByPlaceholderText('请输入操作人ID，多个用逗号分隔'), { target: { value: '3' } });
        clickLastOk();

        await waitFor(() => expect(actionMock).toHaveBeenCalledTimes(2));
        expect(actionMock.mock.calls[1][0].advice).toEqual({
            actionId: 'pass-1',
            advice: '同意',
            operatorSelectMap: { 'node-c': [3] },
        });
        await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1));
    });
});
