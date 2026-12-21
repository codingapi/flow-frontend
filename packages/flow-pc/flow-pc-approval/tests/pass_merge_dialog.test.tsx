import React from "react";
import { afterEach, describe, expect, test, rs } from "@rstest/core";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { Provider } from "react-redux";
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

if (!window.ResizeObserver) {
    window.ResizeObserver = class {
        observe() {
            return undefined;
        }
        unobserve() {
            return undefined;
        }
        disconnect() {
            return undefined;
        }
    } as unknown as typeof ResizeObserver;
}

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
        { recordId: 3, title: '流程三', data: { name: 'c' } },
    ],
    currentOperator: { id: 1, name: '审批人' },
    createOperator: { id: 2, name: '发起人' },
    ...overrides,
} as unknown as FlowContent);

interface ApiOptions {
    precheckResults?: FlowActionPrecheckResult[] | ((body: any) => FlowActionPrecheckResult[]);
    precheck?: FlowApprovalApi['precheck'];
    action?: (request: any) => Promise<any>;
    onInit?: (presenter: any) => void;
}

const buildApi = (options: ApiOptions = {}) => {
    const precheck = options.precheck !== undefined
        ? options.precheck
        : rs.fn(async (body: any) => {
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
    };
    return { api, action, precheck };
};

const Harness: React.FC<{
    api: FlowApprovalApi;
    content: FlowContent;
    recordIds?: number[];
    onClose: () => void;
    onReady?: (presenter: any) => void;
}> = (props) => {
    const layoutProps: ApprovalLayoutProps = {
        content: props.content,
        onClose: props.onClose,
    };
    const { context } = createApprovalContext(layoutProps, props.api);
    React.useEffect(() => {
        const presenter = context.getPresenter().getFlowActionPresenter();
        if (props.recordIds) {
            presenter.setSubmitRecordIds(props.recordIds);
        }
        props.onReady?.(presenter);
    }, []);
    return (
        <ApprovalContext.Provider value={context}>
            <PassAction action={passAction} onClickCheck={() => true} hidden={false}/>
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

const clickModalOk = () => {
    const buttons = document.querySelectorAll('.ant-modal-footer .ant-btn-primary');
    const okButton = buttons[buttons.length - 1] as HTMLElement;
    expect(okButton).toBeTruthy();
    fireEvent.click(okButton);
};

describe.sequential('PC 通过合并确认弹框（issue #346）', () => {
    afterEach(() => {
        cleanup();
        resetApprovalState();
    });

    test('单条审批先预检再打开同一弹框，意见与操作人字段一并提交', async () => {
        const option = buildOption();
        const { api, action, precheck } = buildApi({
            precheckResults: [{ recordId: 1, options: [option] }],
        });
        const onClose = rs.fn();

        render(
            <Provider store={approvalStore}>
                <Harness api={api} content={buildContent()} onClose={onClose}/>
            </Provider>
        );

        fireEvent.click(await screen.findByRole('button', { name: /通\s*过/ }));
        await waitFor(() => expect(screen.getByText('审批通过')).toBeTruthy());
        await waitFor(() => expect(screen.getByText('C审批人设定 - 操作人')).toBeTruthy());
        expect(precheck).toHaveBeenCalledTimes(1);
        expect(precheck.mock.calls[0][0].records[0].recordId).toBe(1);
        expect(action).not.toHaveBeenCalled();

        const adviceInput = screen.getByPlaceholderText('请输入审批意见');
        const operatorInput = screen.getByPlaceholderText('请输入操作人ID，多个用逗号分隔');
        expect(adviceInput.compareDocumentPosition(operatorInput) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
        fireEvent.change(adviceInput, { target: { value: '同意' } });
        fireEvent.change(operatorInput, { target: { value: '3,4' } });
        clickModalOk();

        await waitFor(() => expect(action).toHaveBeenCalledTimes(1));
        expect(action.mock.calls[0][0].advice).toEqual({
            actionId: 'pass-1',
            advice: '同意',
            operatorSelectMap: { 'node-c': [3, 4] },
        });
        await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1));
    });

    test('合并批量异签分组与人工分支阻塞记录在同一个弹框中展示并一次提交', async () => {
        const optionA = buildOption({ id: 'node-a', name: 'A节点' });
        const optionB = buildOption({ id: 'node-b', name: 'B节点' });
        const { api, action, precheck } = buildApi({
            precheckResults: [
                { recordId: 1, options: [optionA] },
                { recordId: 2, options: [optionB] },
                { recordId: 3, manualNodeSelectRequired: true, manualNodeOptions: [], options: [] },
            ],
        });
        const onClose = rs.fn();

        render(
            <Provider store={approvalStore}>
                <Harness
                    api={api}
                    content={buildContent({ mergeable: true })}
                    recordIds={[1, 2, 3]}
                    onClose={onClose}
                />
            </Provider>
        );

        fireEvent.click(await screen.findByRole('button', { name: /通\s*过/ }));
        await waitFor(() => expect(screen.getByText('审批通过')).toBeTruthy());
        await waitFor(() => expect(screen.getByText('A节点 - 操作人')).toBeTruthy());
        expect(precheck).toHaveBeenCalledTimes(1);
        expect(precheck.mock.calls[0][0].records.map((item: any) => item.recordId)).toEqual([1, 2, 3]);

        // 两个分组共存于同一弹框，包含分组标题与差异说明
        expect(screen.getByText(/第 1\/2 组/)).toBeTruthy();
        expect(screen.getByText(/第 2\/2 组/)).toBeTruthy();
        expect(screen.getAllByText(/本组选人需求与其余 1 组不同/).length).toBe(2);
        // 需人工选择分支的记录在提交前即明确标记本次不提交
        expect(screen.getByText(/以下流程记录本次不提交/)).toBeTruthy();
        expect(screen.getByText(/流程三：需先人工选择下级分支/)).toBeTruthy();

        const inputs = screen.getAllByPlaceholderText('请输入操作人ID，多个用逗号分隔');
        expect(inputs).toHaveLength(2);
        fireEvent.change(inputs[0], { target: { value: '3' } });
        fireEvent.change(inputs[1], { target: { value: '4' } });
        fireEvent.change(screen.getByPlaceholderText('请输入审批意见'), { target: { value: '同意' } });
        clickModalOk();

        await waitFor(() => expect(action).toHaveBeenCalledTimes(2));
        expect(action.mock.calls[0][0].recordId).toBe(1);
        expect(action.mock.calls[0][0].advice.operatorSelectMap).toEqual({ 'node-a': [3] });
        expect(action.mock.calls[1][0].recordId).toBe(2);
        expect(action.mock.calls[1][0].advice.operatorSelectMap).toEqual({ 'node-b': [4] });

        // 阻塞记录不提交，提交后仍出现在失败明细中
        await waitFor(() => expect(screen.getByText('提交失败记录')).toBeTruthy());
        expect(screen.getAllByText(/流程三：需先人工选择下级分支/).length).toBeGreaterThan(0);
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

        fireEvent.click(await screen.findByRole('button', { name: /通\s*过/ }));
        await waitFor(() => expect(screen.getByText('审批通过')).toBeTruthy());
        await waitFor(() => expect(screen.getByText('下级节点')).toBeTruthy());
        expect(precheck).toHaveBeenCalledTimes(1);

        const selectInput = screen.getByRole('combobox');
        fireEvent.mouseDown(selectInput);
        const branchItem = await screen.findByText('分支A');
        fireEvent.click(branchItem);

        await waitFor(() => expect(precheck).toHaveBeenCalledTimes(2));
        expect(precheck.mock.calls[1][0].records[0].advice.manualNodeId).toBe('branch-a');
        await waitFor(() => expect(screen.getByText('下游审批人 - 操作人')).toBeTruthy());

        fireEvent.change(screen.getByPlaceholderText('请输入审批意见'), { target: { value: '同意' } });
        fireEvent.change(screen.getByPlaceholderText('请输入操作人ID，多个用逗号分隔'), { target: { value: '5' } });
        clickModalOk();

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
        const { api, action } = buildApi({ precheck: undefined });
        // 显式移除 precheck 模拟旧版后端
        delete (api as any).precheck;
        const onClose = rs.fn();

        render(
            <Provider store={approvalStore}>
                <Harness api={api} content={buildContent()} onClose={onClose}/>
            </Provider>
        );

        fireEvent.click(await screen.findByRole('button', { name: /通\s*过/ }));
        await waitFor(() => expect(screen.getByText('审批通过')).toBeTruthy());
        fireEvent.change(screen.getByPlaceholderText('请输入审批意见'), { target: { value: '同意' } });
        clickModalOk();

        await waitFor(() => expect(action).toHaveBeenCalledTimes(1));
        expect(action.mock.calls[0][0].advice).toEqual({
            actionId: 'pass-1',
            advice: '同意',
        });
        await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1));
    });

    test('确认计划提交阶段仍返回 OPERATOR_SELECT 时回退现有独立选人弹框，选择后再次提交成功', async () => {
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

        fireEvent.click(await screen.findByRole('button', { name: /通\s*过/ }));
        await waitFor(() => expect(screen.getByText('审批通过')).toBeTruthy());
        expect(precheck).toHaveBeenCalledTimes(1);
        fireEvent.change(screen.getByPlaceholderText('请输入审批意见'), { target: { value: '同意' } });
        clickModalOk();

        await waitFor(() => expect(screen.getByText('请选择操作人')).toBeTruthy());
        const operatorInput = screen.getByPlaceholderText('请输入操作人ID，多个用逗号分隔');
        fireEvent.change(operatorInput, { target: { value: '3' } });
        clickModalOk();

        await waitFor(() => expect(actionMock).toHaveBeenCalledTimes(2));
        expect(actionMock.mock.calls[1][0].advice).toEqual({
            actionId: 'pass-1',
            advice: '同意',
            operatorSelectMap: { 'node-c': [3] },
        });
        await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1));
    });

    test('发起节点通过默认不弹窗直接创建并提交，不调用预检', async () => {
        const { api, action, precheck } = buildApi();
        const onClose = rs.fn();

        render(
            <Provider store={approvalStore}>
                <Harness
                    api={api}
                    content={buildContent({ nodeType: 'START', recordId: undefined } as any)}
                    onClose={onClose}
                />
            </Provider>
        );

        fireEvent.click(await screen.findByRole('button', { name: /通\s*过/ }));
        await waitFor(() => expect(action).toHaveBeenCalledTimes(1));
        expect(api.create).toHaveBeenCalledTimes(1);
        expect(precheck).not.toHaveBeenCalled();
        expect(screen.queryByText('审批通过')).toBeNull();
        await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1));
    });

    test('发起节点意见必填时才打开弹框，仍不调用预检', async () => {
        const { api, action, precheck } = buildApi();
        const onClose = rs.fn();

        render(
            <Provider store={approvalStore}>
                <Harness
                    api={api}
                    content={buildContent({
                        nodeType: 'START',
                        recordId: undefined,
                        adviceRequired: true,
                    } as any)}
                    onClose={onClose}
                />
            </Provider>
        );

        fireEvent.click(await screen.findByRole('button', { name: /通\s*过/ }));
        await waitFor(() => expect(screen.getByText('审批通过')).toBeTruthy());
        expect(precheck).not.toHaveBeenCalled();
        expect(action).not.toHaveBeenCalled();
    });

    test('发起节点响应 INITIATOR_SELECT / 下游 APPROVER_SELECT 时仍回退独立选人弹框并只创建一次记录', async () => {
        const actionMock = rs.fn()
            .mockResolvedValueOnce({
                success: true,
                data: { responseType: 'OPERATOR_SELECT', options: [buildOption()] },
            })
            .mockResolvedValueOnce({ success: true, data: null });
        const { api, precheck } = buildApi({ action: actionMock });
        const onClose = rs.fn();

        render(
            <Provider store={approvalStore}>
                <Harness
                    api={api}
                    content={buildContent({ nodeType: 'START', recordId: undefined } as any)}
                    onClose={onClose}
                />
            </Provider>
        );

        fireEvent.click(await screen.findByRole('button', { name: /通\s*过/ }));
        await waitFor(() => expect(screen.getByText('请选择操作人')).toBeTruthy());
        expect(precheck).not.toHaveBeenCalled();
        fireEvent.change(screen.getByPlaceholderText('请输入操作人ID，多个用逗号分隔'), { target: { value: '3' } });
        clickModalOk();

        await waitFor(() => expect(actionMock).toHaveBeenCalledTimes(2));
        expect(api.create).toHaveBeenCalledTimes(1);
        expect(actionMock.mock.calls[1][0].advice.operatorSelectMap).toEqual({ 'node-c': [3] });
        await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1));
    });

    test('预检失败时回退原有确认弹框，服务端错误通过统一文案展示且不静默成功', async () => {
        const precheck = rs.fn(async () => {
            throw new Error('预检服务不可用');
        });
        const { api, action } = buildApi({
            precheck,
            action: async () => ({ success: false, errMessage: '无权限审批' }),
        });
        const onClose = rs.fn();

        render(
            <Provider store={approvalStore}>
                <Harness api={api} content={buildContent()} onClose={onClose}/>
            </Provider>
        );

        fireEvent.click(await screen.findByRole('button', { name: /通\s*过/ }));
        await waitFor(() => expect(screen.getByText('审批通过')).toBeTruthy());
        clickModalOk();

        await waitFor(() => expect(action).toHaveBeenCalledTimes(1));
        await waitFor(() => expect(screen.getByText('提交失败记录')).toBeTruthy());
        expect(screen.getAllByText(/无权限审批/).length).toBeGreaterThan(0);
        expect(onClose).not.toHaveBeenCalled();
    });

    test('自定义弹框内容提供器仍作为纯确认框覆盖标题与内容并直接提交', async () => {
        const { api, action } = buildApi({
            precheckResults: [{ recordId: 1, options: [] }],
        });
        const onClose = rs.fn();
        let presenterRef: any;
        const ready = (presenter: any) => {
            presenterRef = presenter;
            presenter.addDialogContentProvider(() => ({
                title: '确认通过？',
                content: <div>请确认是否通过</div>,
            }));
        };

        const { rerender } = render(
            <Provider store={approvalStore}>
                <Harness api={api} content={buildContent()} onClose={onClose} onReady={ready}/>
            </Provider>
        );

        fireEvent.click(await screen.findByRole('button', { name: /通\s*过/ }));
        await waitFor(() => expect(screen.getByText('确认通过？')).toBeTruthy());
        expect(screen.getByText('请确认是否通过')).toBeTruthy();
        expect(screen.queryByPlaceholderText('请输入审批意见')).toBeNull();
        clickModalOk();

        await waitFor(() => expect(action).toHaveBeenCalledTimes(1));
        await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1));
        expect(presenterRef).toBeTruthy();
    });
});
