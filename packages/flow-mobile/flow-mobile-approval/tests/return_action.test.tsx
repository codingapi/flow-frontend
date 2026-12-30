import {afterEach, describe, expect, rs, test} from "@rstest/core";
import {cleanup, fireEvent, render, screen, waitFor} from "@testing-library/react";
import {configureStore} from "@reduxjs/toolkit";
import {Provider} from "react-redux";
import {EventBus} from "@coding-flow/flow-core";
import {approvalFixture} from "./approval_fixture";
import {FlowAction} from "@coding-flow/flow-types";
import {
    ApprovalContext, approvalSlice, createApprovalContext, FlowApprovalApi,
} from "@coding-flow/flow-approval-presenter";
import {ReturnAction} from "@/components/flow-approval/components/action/return";

const action: FlowAction = {
    id: "return-1", type: "RETURN", title: "退回", enable: true,
    display: {title: "退回", style: "", icon: ""},
};
const content = approvalFixture({
    recordId: 18,
    nodeType: "APPROVAL",
    actions: [action],
    backNodes: [{id: "audit", name: "初审", type: "APPROVAL", display: true}, {id: "start", name: "发起节点", type: "START", display: true}],
});

const openReturn = async () => {
    const store = configureStore({reducer: {approval: approvalSlice.reducer}});
    const api: FlowApprovalApi = {
        action: rs.fn(async () => ({success: true})),
        create: rs.fn(), processNodes: rs.fn(), revoke: rs.fn(), urge: rs.fn(),
        resetSubProcess: rs.fn(), reissue: rs.fn(),
    };
    const Harness = () => {
        const {context} = createApprovalContext({content}, api);
        return (
            <ApprovalContext.Provider value={context}>
                <ReturnAction action={action}/>
            </ApprovalContext.Provider>
        );
    };
    render(<Provider store={store}><Harness/></Provider>);
    EventBus.getInstance().emit(action.id);
    await screen.findByText("发起节点");
    return api;
};

describe("移动端退回", () => {
    afterEach(cleanup);

    test("改选历史节点后，审批请求只提交最后选中的节点编号字符串", async () => {
        const api = await openReturn();
        fireEvent.click(screen.getByText("初审"));
        fireEvent.click(screen.getByText("发起节点"));
        fireEvent.click(screen.getByText("确定"));
        await waitFor(() => expect(api.action).toHaveBeenCalledTimes(1));
        expect(rs.mocked(api.action).mock.calls[0][0]).toMatchObject({
            recordId: 18,
            advice: {actionId: action.id, backNodeId: "start"},
        });
    });

    test("取消已选节点后，必填校验阻止提交", async () => {
        const api = await openReturn();
        fireEvent.click(screen.getByText("初审"));
        fireEvent.click(screen.getByText("初审"));
        fireEvent.click(screen.getByText("确定"));
        expect(await screen.findByText("退回节点不能为空")).toBeTruthy();
        expect(api.action).not.toHaveBeenCalled();
    });
});
