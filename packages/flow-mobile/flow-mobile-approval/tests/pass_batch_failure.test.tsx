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
import { FlowAction, FlowContent } from "@coding-flow/flow-types";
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

const buildContent = (): FlowContent => ({
    recordId: 1,
    nodeType: 'APPROVAL',
    nodeName: '审批节点',
    workTitle: '请假流程',
    workCode: 'leave',
    adviceRequired: false,
    adviceHidden: false,
    signRequired: false,
    mergeable: true,
    actions: [passAction],
    actionList: [passAction],
    todos: [
        { recordId: 1, title: '流程一', data: { name: 'a' } },
        { recordId: 2, title: '流程二', data: { name: 'b' } },
    ],
    currentOperator: { id: 1, name: '审批人' },
    createOperator: { id: 2, name: '发起人' },
} as unknown as FlowContent);

const buildApi = (precheckResults: FlowActionPrecheckResult[]): FlowApprovalApi => ({
    create: rs.fn(async () => 1),
    processNodes: rs.fn(async () => []),
    precheck: rs.fn(async () => precheckResults),
    action: rs.fn(async (request: any) => {
        if (request.recordId === 2) {
            return { success: false, errMessage: '记录已办结' };
        }
        return { success: true, data: null };
    }),
    revoke: rs.fn(async () => ({ success: true })),
    urge: rs.fn(async () => ({ success: true })),
    resetSubProcess: rs.fn(),
    reissue: rs.fn(),
});

const Harness: React.FC<{
    api: FlowApprovalApi;
    content: FlowContent;
    recordIds: number[];
    onClose: () => void;
}> = (props) => {
    const layoutProps: ApprovalLayoutProps = {
        content: props.content,
        onClose: props.onClose,
    };
    const { context } = createApprovalContext(layoutProps, props.api);
    React.useEffect(() => {
        context.getPresenter().getFlowActionPresenter().setSubmitRecordIds(props.recordIds);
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

describe.sequential('移动端合并审批批量提交失败展示（issue #343）', () => {
    afterEach(() => {
        cleanup();
        resetApprovalState();
    });

    test('部分记录提交失败时列出失败记录与原因，不关闭流程详情', async () => {
        const content = buildContent();
        const api = buildApi([
            { recordId: 1, options: [] },
            { recordId: 2, options: [] },
        ]);
        const onClose = rs.fn();

        render(
            <Provider store={approvalStore}>
                <Harness api={api} content={content} recordIds={[1, 2]} onClose={onClose}/>
            </Provider>
        );

        EventBus.getInstance().emit(passAction.id);
        await waitFor(() => expect(screen.getByText('确定')).toBeTruthy());
        fireEvent.click(screen.getByText('确定'));

        await waitFor(() => expect(screen.getByText('提交失败记录')).toBeTruthy());
        const failureItems = Array.from(document.querySelectorAll('li'));
        expect(failureItems.some((item) => item.textContent?.includes('流程二：记录已办结'))).toBe(true);
        expect(api.action).toHaveBeenCalledTimes(2);
        expect(onClose).not.toHaveBeenCalled();
    });

    test('预检标记需先人工选择分支的记录不弹选人框，列入失败明细且其余记录正常提交', async () => {
        const content = buildContent();
        const actionMock = rs.fn(async (request: any) => {
            if (request.recordId === 1) {
                return { success: true, data: { responseType: 'MANUAL_NODE_SELECT', options: [] } };
            }
            return { success: true, data: null };
        });
        const api: FlowApprovalApi = {
            create: rs.fn(async () => 1),
            processNodes: rs.fn(async () => []),
            precheck: rs.fn(async () => [
                { recordId: 1, manualNodeSelectRequired: true, manualNodeOptions: [], options: [] },
                { recordId: 2, options: [] },
            ]),
            action: actionMock,
            revoke: rs.fn(async () => ({ success: true })),
            urge: rs.fn(async () => ({ success: true })),
            resetSubProcess: rs.fn(),
            reissue: rs.fn(),
        };
        const onClose = rs.fn();

        render(
            <Provider store={approvalStore}>
                <Harness api={api} content={content} recordIds={[1, 2]} onClose={onClose}/>
            </Provider>
        );

        EventBus.getInstance().emit(passAction.id);
        await waitFor(() => expect(screen.getByText('确定')).toBeTruthy());
        fireEvent.click(screen.getByText('确定'));

        await waitFor(() => expect(screen.getByText('提交失败记录')).toBeTruthy());
        const failureItems = Array.from(document.querySelectorAll('li'));
        expect(failureItems.some((item) => item.textContent?.includes(
            '流程一：需先人工选择下级分支，无法合并批量处理，请逐条处理'
        ))).toBe(true);
        expect(screen.queryByText('请选择操作人')).toBeNull();
        expect(actionMock).toHaveBeenCalledTimes(1);
        expect(actionMock.mock.calls[0][0].recordId).toBe(2);
        expect(onClose).not.toHaveBeenCalled();
    });
});
