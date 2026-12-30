import {afterEach, describe, expect, rs, test} from "@rstest/core";
import {cleanup, render, screen} from "@testing-library/react";
import {FlowSingleList} from "@/components/list/components/single-list";
import {FlowMultipleList} from "@/components/list/components/multiple-list";
import {FlowListProps} from "@/components/list/types";

const props: FlowListProps = {
    meta: {name: "请假", code: "leave", fields: [], subForms: []},
    fieldPermissions: [],
    review: false,
    formList: [{
        form: {
            getFieldValue: rs.fn(), getFieldsValue: rs.fn(), resetFields: rs.fn(),
            setFieldValue: rs.fn(), setFieldsValue: rs.fn(), submit: rs.fn(),
        },
        data: {
            recordId: 12, processId: "process-1", workTitle: "请假", title: "事假", data: {},
            createdOperator: {id: 1, name: "张三"}, recordState: 0, flowState: 1,
            nodeId: "audit", nodeName: "初审", nodeType: "APPROVAL",
            createTime: new Date(2026, 2, 27, 9, 5, 6).getTime(),
        },
    }],
};

describe("移动端合并待办的创建时间", () => {
    afterEach(cleanup);

    test("逐条审批列表按年月日显示", () => {
        render(<FlowSingleList {...props}/>);
        expect(screen.getByText(/^时间:/).textContent).toBe("时间: 2026-03-27 09:05:06");
    });

    test("批量审批列表按年月日显示", () => {
        render(<FlowMultipleList {...props}/>);
        expect(screen.getByText(/^时间:/).textContent).toBe("时间: 2026-03-27 09:05:06");
    });
});
