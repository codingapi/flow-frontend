import React from "react";
import { afterEach, describe, expect, test, rs } from "@rstest/core";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { Provider } from "react-redux";
import { ViewBindPlugin } from "@coding-flow/flow-core";
import {
    ApprovalContext,
    ApprovalLayoutProps,
    FlowActionPrecheckResult,
    FlowApprovalApi,
    OperatorSelectViewPlugin,
    OperatorSelectViewPluginKey,
    approvalStore,
    createApprovalContext,
    updateState,
} from "@coding-flow/flow-approval-presenter";
import { FlowAction, FlowContent, NodeOption } from "@coding-flow/flow-types";
import { PassAction } from "@/components/flow-approval/components/action/pass";
import { OperatorSelectView } from "@/plugins/view/operator-select-view";
import { APPROVAL_ACTION_PASS_KEY } from "@/components/flow-approval";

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

const parseIds = (raw: string): number[] => {
    return raw
        .split(',')
        .map((item) => item.trim())
        .filter((item) => item.length > 0)
        .map(Number)
        .filter((item) => !Number.isNaN(item));
};

/** 测试用自定义内容视图：只画输入框并回传完整新值，校验完全交给框架 */
const CustomOperatorSelectView: React.FC<OperatorSelectViewPlugin> = (props) => {
    return (
        <div
            data-testid="custom-operator-view"
            data-context={JSON.stringify(props.context)}
            data-groups={JSON.stringify(props.groups)}
            data-value={JSON.stringify(props.value)}
            data-initial={JSON.stringify(props.initialValue)}
            data-errors={JSON.stringify(props.errors)}
            data-disabled={String(props.disabled ?? false)}
        >
            <div data-testid="custom-error-message">{props.errorMessage ?? ''}</div>
            {props.groups.map((group) => group.options.map((option) => (
                <input
                    key={`${group.key}-${option.id}`}
                    aria-label={`custom-input-${group.key}-${option.id}`}
                    value={(props.value[group.key]?.[option.id] ?? []).join(',')}
                    disabled={props.disabled}
                    onChange={(event) => {
                        const nextIds = parseIds(event.target.value);
                        props.onChange({
                            ...props.value,
                            [group.key]: {
                                ...(props.value[group.key] ?? {}),
                                [option.id]: nextIds,
                            },
                        });
                    }}
                />
            )))}
        </div>
    );
};

const readCustomProps = () => {
    const element = screen.getByTestId('custom-operator-view');
    return {
        context: JSON.parse(element.getAttribute('data-context') ?? '{}'),
        groups: JSON.parse(element.getAttribute('data-groups') ?? '[]'),
        value: JSON.parse(element.getAttribute('data-value') ?? '{}'),
        initialValue: JSON.parse(element.getAttribute('data-initial') ?? '{}'),
        errors: JSON.parse(element.getAttribute('data-errors') ?? '{}'),
        disabled: element.getAttribute('data-disabled') === 'true',
        errorMessage: screen.getByTestId('custom-error-message').textContent ?? '',
    };
};

interface StrictRenderSnapshot {
    groups: Array<{ key: string; optionIds: string[] }>;
    value: Record<string, Record<string, number[]>>;
    errors: Record<string, Record<string, string>>;
    errorMessage?: string;
}

const strictRenderLog: StrictRenderSnapshot[] = [];

/** 严格访问 value[group.key][option.id] 的自定义视图：值/分组任一帧不一致即抛错 */
const StrictOperatorSelectView: React.FC<OperatorSelectViewPlugin> = (props) => {
    strictRenderLog.push({
        groups: props.groups.map((group) => ({
            key: group.key,
            optionIds: group.options.map((option) => option.id),
        })),
        value: props.value,
        errors: props.errors,
        errorMessage: props.errorMessage,
    });
    return (
        <div
            data-testid="strict-operator-view"
            data-groups={JSON.stringify(props.groups)}
            data-value={JSON.stringify(props.value)}
            data-errors={JSON.stringify(props.errors)}
        >
            <div data-testid="strict-error-message">{props.errorMessage ?? ''}</div>
            {props.groups.map((group) => group.options.map((option) => (
                <input
                    key={`${group.key}-${option.id}`}
                    aria-label={`strict-input-${group.key}-${option.id}`}
                    value={props.value[group.key][option.id].join(',')}
                    disabled={props.disabled}
                    onChange={(event) => {
                        props.onChange({
                            ...props.value,
                            [group.key]: {
                                ...props.value[group.key],
                                [option.id]: parseIds(event.target.value),
                            },
                        });
                    }}
                />
            )))}
        </div>
    );
};

const readStrictProps = () => {
    const element = screen.getByTestId('strict-operator-view');
    return {
        groups: JSON.parse(element.getAttribute('data-groups') ?? '[]'),
        value: JSON.parse(element.getAttribute('data-value') ?? '{}'),
        errors: JSON.parse(element.getAttribute('data-errors') ?? '{}'),
        errorMessage: screen.getByTestId('strict-error-message').textContent ?? '',
    };
};

const expectStrictSnapshotsConsistent = () => {
    expect(strictRenderLog.length).toBeGreaterThan(0);
    for (const snapshot of strictRenderLog) {
        expect(Object.keys(snapshot.value).sort()).toEqual(snapshot.groups.map((group) => group.key).sort());
        for (const group of snapshot.groups) {
            for (const optionId of group.optionIds) {
                expect(Array.isArray(snapshot.value[group.key][optionId])).toBe(true);
            }
        }
    }
};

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
    operators: [
        { userId: 3, name: '张三', flowManager: false },
        { userId: 4, name: '李四', flowManager: false },
    ],
    maxOperatorCount: 2,
    ...overrides,
} as NodeOption);

const buildContent = (overrides: Partial<FlowContent> = {}): FlowContent => ({
    recordId: 1,
    title: '<b>请假流程</b>',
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

interface ApiOptions {
    precheckResults?: FlowActionPrecheckResult[] | ((body: any) => FlowActionPrecheckResult[]);
    action?: (request: any) => Promise<any>;
}

const buildApi = (options: ApiOptions = {}) => {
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

const clickModalCancel = () => {
    const buttons = document.querySelectorAll('.ant-modal-footer .ant-btn-default');
    const cancelButton = buttons[buttons.length - 1] as HTMLElement;
    expect(cancelButton).toBeTruthy();
    fireEvent.click(cancelButton);
};

const registerCustomView = () => {
    ViewBindPlugin.getInstance().register(OperatorSelectViewPluginKey, CustomOperatorSelectView);
};

const unregisterCustomView = () => {
    ViewBindPlugin.getInstance().unregister(OperatorSelectViewPluginKey);
    ViewBindPlugin.getInstance().unregister(APPROVAL_ACTION_PASS_KEY);
};

describe.sequential('PC 操作人选择内容级自定义视图（issue #351）', () => {
    afterEach(() => {
        cleanup();
        unregisterCustomView();
        resetApprovalState();
        strictRenderLog.length = 0;
    });

    test('未注册时独立弹框使用默认界面，未选人点确定被框架拦截并展示统一文案', async () => {
        const onChange = rs.fn();
        render(
            <OperatorSelectView
                options={[buildOption({ operators: [] })]}
                onChange={onChange}
            />
        );

        expect(screen.getByText('C审批人设定 - 操作人')).toBeTruthy();
        expect(document.querySelector('.ant-form-item-required')).toBeTruthy();
        const fieldItem = document.querySelector('.ant-form-item');
        expect(fieldItem?.closest('.ant-form.ant-form-vertical')).toBeTruthy();
        expect(screen.getByText('（最多可选 2 人）')).toBeTruthy();
        expect(screen.getByPlaceholderText('请输入操作人ID，多个用逗号分隔')).toBeTruthy();
        clickModalOk();

        await waitFor(() => expect(screen.getAllByText('请为 C审批人设定 指定操作人').length).toBeGreaterThan(0));
        const fieldError = document.querySelector('.ant-form-item-explain-error');
        expect(fieldError?.textContent).toContain('请为 C审批人设定 指定操作人');
        expect(document.querySelector('.flow-operator-select-content-error')).toBeNull();
        expect(onChange).not.toHaveBeenCalled();

        fireEvent.change(screen.getByPlaceholderText('请输入操作人ID，多个用逗号分隔'), { target: { value: '3,4' } });
        clickModalOk();
        await waitFor(() => expect(onChange).toHaveBeenCalledWith({ 'node-c': [3, 4] }));
    });

    test('注册自定义视图后独立弹框渲染其内容并回传选择，注销后恢复默认界面', async () => {
        const onChange = rs.fn();
        const options = [buildOption()];
        const records = [{ recordId: 1, title: '<b>流程一</b>' }];
        registerCustomView();

        const { unmount } = render(
            <OperatorSelectView
                options={options}
                records={records}
                title="请选择操作人"
                description="本组选人需求与其余 1 组不同"
                onChange={onChange}
            />
        );

        await waitFor(() => expect(screen.getByTestId('custom-operator-view')).toBeTruthy());
        let customProps = readCustomProps();
        expect(customProps.context).toEqual({ mode: 'standalone' });
        expect(customProps.groups).toEqual([{
            key: 'standalone',
            options,
            records,
        }]);
        expect(customProps.initialValue).toEqual({ standalone: { 'node-c': [3, 4] } });
        expect(customProps.value).toEqual({ standalone: { 'node-c': [3, 4] } });
        expect(screen.queryByPlaceholderText('请输入操作人ID，多个用逗号分隔')).toBeNull();
        expect(document.querySelector('.ant-form')).toBeNull();

        fireEvent.change(screen.getByLabelText('custom-input-standalone-node-c'), { target: { value: '3' } });
        await waitFor(() => expect(readCustomProps().value).toEqual({ standalone: { 'node-c': [3] } }));
        clickModalOk();
        await waitFor(() => expect(onChange).toHaveBeenCalledWith({ 'node-c': [3] }));

        // 注销后恢复默认界面
        unmount();
        unregisterCustomView();
        render(<OperatorSelectView options={options} onChange={rs.fn()}/>);
        expect(screen.queryByTestId('custom-operator-view')).toBeNull();
        expect(screen.getByText('C审批人设定 - 操作人')).toBeTruthy();
    });

    test('自定义视图提交非法选择时框架拦截并向视图回传字段级错误与整体文案', async () => {
        const onChange = rs.fn();
        registerCustomView();
        render(
            <OperatorSelectView
                options={[buildOption({ maxOperatorCount: 1 })]}
                onChange={onChange}
            />
        );
        await waitFor(() => expect(screen.getByTestId('custom-operator-view')).toBeTruthy());

        // 候选范围外
        fireEvent.change(screen.getByLabelText('custom-input-standalone-node-c'), { target: { value: '999' } });
        clickModalOk();
        await waitFor(() => expect(readCustomProps().errorMessage).toBe('请为 C审批人设定 指定有效的操作人'));
        expect(readCustomProps().errors).toEqual({
            standalone: { 'node-c': '请为 C审批人设定 指定有效的操作人' },
        });
        expect(onChange).not.toHaveBeenCalled();

        // 超出人数上限
        fireEvent.change(screen.getByLabelText('custom-input-standalone-node-c'), { target: { value: '3,4' } });
        await waitFor(() => expect(readCustomProps().errors).toEqual({}));
        clickModalOk();
        await waitFor(() => expect(readCustomProps().errorMessage).toBe('最多可选 1 人'));
        expect(onChange).not.toHaveBeenCalled();

        // 修正后允许提交
        fireEvent.change(screen.getByLabelText('custom-input-standalone-node-c'), { target: { value: '3' } });
        clickModalOk();
        await waitFor(() => expect(onChange).toHaveBeenCalledWith({ 'node-c': [3] }));
    });

    test('合并确认弹框单条审批渲染自定义视图，默认选中值生效且选择进入计划提交', async () => {
        registerCustomView();
        const option = buildOption();
        const { api, action } = buildApi({
            precheckResults: [{ recordId: 1, options: [option] }],
        });
        const onClose = rs.fn();

        render(
            <Provider store={approvalStore}>
                <Harness api={api} content={buildContent()} onClose={onClose}/>
            </Provider>
        );

        fireEvent.click(await screen.findByRole('button', { name: /通\s*过/ }));
        await waitFor(() => expect(screen.getByTestId('custom-operator-view')).toBeTruthy());

        let customProps = readCustomProps();
        expect(customProps.context).toEqual({
            mode: 'plan',
            planMode: 'single',
            actionId: 'pass-1',
        });
        expect(customProps.groups).toHaveLength(1);
        expect(customProps.groups[0].key).toBe('group-0');
        expect(customProps.groups[0].records).toEqual([{ recordId: 1, title: '<b>请假流程</b>' }]);
        expect(customProps.initialValue).toEqual({ 'group-0': { 'node-c': [3, 4] } });
        expect(customProps.value).toEqual({ 'group-0': { 'node-c': [3, 4] } });
        // 默认字段组件不再并行渲染
        expect(screen.queryByText('C审批人设定 - 操作人')).toBeNull();

        fireEvent.change(screen.getByLabelText('custom-input-group-0-node-c'), { target: { value: '4' } });
        fireEvent.change(screen.getByPlaceholderText('请输入审批意见'), { target: { value: '同意' } });
        clickModalOk();

        await waitFor(() => expect(action).toHaveBeenCalledTimes(1));
        expect(action.mock.calls[0][0].advice).toEqual({
            actionId: 'pass-1',
            advice: '同意',
            operatorSelectMap: { 'node-c': [4] },
        });
        await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1));
    });

    test('合并确认弹框自定义视图非法值被拦截并回传错误，修正后可提交', async () => {
        registerCustomView();
        const option = buildOption({ maxOperatorCount: 1 });
        const { api, action } = buildApi({
            precheckResults: [{ recordId: 1, options: [option] }],
        });
        render(
            <Provider store={approvalStore}>
                <Harness api={api} content={buildContent()} onClose={rs.fn()}/>
            </Provider>
        );
        fireEvent.click(await screen.findByRole('button', { name: /通\s*过/ }));
        await waitFor(() => expect(screen.getByTestId('custom-operator-view')).toBeTruthy());

        fireEvent.change(screen.getByLabelText('custom-input-group-0-node-c'), { target: { value: '3,4' } });
        clickModalOk();
        await waitFor(() => expect(readCustomProps().errorMessage).toBe('最多可选 1 人'));
        expect(readCustomProps().errors).toEqual({
            'group-0': { 'node-c': '最多可选 1 人' },
        });
        expect(action).not.toHaveBeenCalled();

        fireEvent.change(screen.getByLabelText('custom-input-group-0-node-c'), { target: { value: '3' } });
        clickModalOk();
        await waitFor(() => expect(action).toHaveBeenCalledTimes(1));
        expect(action.mock.calls[0][0].advice.operatorSelectMap).toEqual({ 'node-c': [3] });
    });

    test('合并批量多分组渲染自定义视图，各分组选择分别进入对应记录提交', async () => {
        registerCustomView();
        const optionA = buildOption({ id: 'node-a', name: 'A节点' });
        const optionB = buildOption({ id: 'node-b', name: 'B节点' });
        const { api, action } = buildApi({
            precheckResults: [
                { recordId: 1, options: [optionA] },
                { recordId: 2, options: [optionB] },
            ],
        });

        render(
            <Provider store={approvalStore}>
                <Harness
                    api={api}
                    content={buildContent({ mergeable: true })}
                    recordIds={[1, 2]}
                    onClose={rs.fn()}
                />
            </Provider>
        );

        fireEvent.click(await screen.findByRole('button', { name: /通\s*过/ }));
        await waitFor(() => expect(screen.getByTestId('custom-operator-view')).toBeTruthy());
        const customProps = readCustomProps();
        expect(customProps.context).toEqual({ mode: 'plan', planMode: 'batch', actionId: 'pass-1' });
        expect(customProps.groups.map((group: any) => group.key)).toEqual(['group-0', 'group-1']);
        expect(customProps.groups[0].records).toEqual([{ recordId: 1, title: '流程一' }]);
        expect(customProps.groups[1].records).toEqual([{ recordId: 2, title: '流程二' }]);
        expect(customProps.groups[0].title).toContain('第 1/2 组');
        expect(customProps.groups[1].title).toContain('第 2/2 组');

        fireEvent.change(screen.getByLabelText('custom-input-group-0-node-a'), { target: { value: '3' } });
        fireEvent.change(screen.getByLabelText('custom-input-group-1-node-b'), { target: { value: '4' } });
        fireEvent.change(screen.getByPlaceholderText('请输入审批意见'), { target: { value: '同意' } });
        clickModalOk();

        await waitFor(() => expect(action).toHaveBeenCalledTimes(2));
        expect(action.mock.calls[0][0].recordId).toBe(1);
        expect(action.mock.calls[0][0].advice.operatorSelectMap).toEqual({ 'node-a': [3] });
        expect(action.mock.calls[1][0].recordId).toBe(2);
        expect(action.mock.calls[1][0].advice.operatorSelectMap).toEqual({ 'node-b': [4] });
    });

    test('人工分支切换二次预检后自定义视图收到新分组与清理后的选择', async () => {
        registerCustomView();
        const branchA = { id: 'branch-a', name: '分支A', type: 'BRANCH' } as NodeOption;
        const branchB = { id: 'branch-b', name: '分支B', type: 'BRANCH' } as NodeOption;
        const downA = buildOption({ id: 'node-down-a', name: '下游A', operators: [
            { userId: 3, name: '张三', flowManager: false },
            { userId: 4, name: '李四', flowManager: false },
        ] });
        const downB = buildOption({ id: 'node-down-b', name: '下游B', operators: [
            { userId: 5, name: '王五', flowManager: false },
            { userId: 6, name: '赵六', flowManager: false },
        ] });
        const { api } = buildApi({
            precheckResults: (body: any) => {
                const manualNodeId = body.records[0].advice.manualNodeId;
                if (manualNodeId === 'branch-a') {
                    return [{ recordId: 1, options: [downA] }];
                }
                if (manualNodeId === 'branch-b') {
                    return [{ recordId: 1, options: [downB] }];
                }
                return [{
                    recordId: 1,
                    manualNodeSelectRequired: true,
                    manualNodeOptions: [branchA, branchB],
                    options: [],
                }];
            },
        });

        render(
            <Provider store={approvalStore}>
                <Harness api={api} content={buildContent()} onClose={rs.fn()}/>
            </Provider>
        );

        fireEvent.click(await screen.findByRole('button', { name: /通\s*过/ }));
        await waitFor(() => expect(screen.getByText('下级节点')).toBeTruthy());
        expect(screen.queryByTestId('custom-operator-view')).toBeNull();

        // 选择分支 A：二次预检后自定义视图收到下游 A 的默认选择
        const selectInput = screen.getByRole('combobox');
        fireEvent.mouseDown(selectInput);
        fireEvent.click(await screen.findByText('分支A'));
        await waitFor(() => expect(screen.getByTestId('custom-operator-view')).toBeTruthy());
        await waitFor(() => expect(readCustomProps().groups[0].options[0].id).toBe('node-down-a'));
        expect(readCustomProps().context.manualNodeId).toBe('branch-a');
        expect(readCustomProps().value).toEqual({ 'group-0': { 'node-down-a': [3, 4] } });

        // 用户把下游 A 的选择改为 [3]
        fireEvent.change(screen.getByLabelText('custom-input-group-0-node-down-a'), { target: { value: '3' } });
        await waitFor(() => expect(readCustomProps().value).toEqual({ 'group-0': { 'node-down-a': [3] } }));

        // 切换分支 B：自定义视图收到更新后的下游 B 选项与默认值，过期选择 node-down-a 被清理
        fireEvent.mouseDown(screen.getByRole('combobox'));
        fireEvent.click(await screen.findByText('分支B'));
        await waitFor(() => expect(readCustomProps().groups[0].options[0].id).toBe('node-down-b'));
        const updated = readCustomProps();
        expect(updated.context.manualNodeId).toBe('branch-b');
        expect(updated.value).toEqual({ 'group-0': { 'node-down-b': [5, 6] } });
        expect(updated.value['group-0']).not.toHaveProperty('node-down-a');
    });

    test('默认内容视图按候选范围与人数上限渲染单选/多选并截断默认值', async () => {
        const onChange = rs.fn();
        const singleOption = buildOption({
            id: 'node-radio',
            name: '单选节点',
            operators: [
                { userId: 3, name: '张三', flowManager: false },
                { userId: 4, name: '李四', flowManager: false },
            ],
            maxOperatorCount: 1,
        });
        const multiOption = buildOption({
            id: 'node-select',
            name: '多选节点',
            operators: [
                { userId: 3, name: '张三', flowManager: false },
                { userId: 4, name: '李四', flowManager: false },
                { userId: 5, name: '王五', flowManager: false },
            ],
            maxOperatorCount: 2,
        });

        render(
            <OperatorSelectView
                options={[singleOption, multiOption]}
                description="选人说明"
                onChange={onChange}
            />
        );

        expect(screen.getByText('单选节点 - 操作人')).toBeTruthy();
        expect(screen.getByText('多选节点 - 操作人')).toBeTruthy();
        expect(screen.getByText('选人说明').className).toContain('ant-typography-secondary');
        expect(document.querySelectorAll('.ant-form-item-required')).toHaveLength(2);
        expect(document.querySelector('.ant-radio-group')).toBeTruthy();
        expect(document.querySelector('.ant-select')).toBeTruthy();

        const radios = screen.getAllByRole('radio');
        expect(radios).toHaveLength(2);
        expect(radios[0]).toBeChecked();
        expect(radios[1]).not.toBeChecked();

        fireEvent.click(radios[1]);
        await waitFor(() => expect(radios[1]).toBeChecked());
        clickModalOk();

        // 单选回传数值 userId；多选默认全选被截断到 maxOperatorCount=2
        await waitFor(() => expect(onChange).toHaveBeenCalledWith({
            'node-radio': [4],
            'node-select': [3, 4],
        }));
    });

    test('默认内容视图 Select 交互：清空校验报错、重新选择清错并提交字段', async () => {
        const option = buildOption({
            id: 'node-select',
            name: '多选节点',
            operators: [
                { userId: 3, name: '张三', flowManager: false },
                { userId: 4, name: '李四', flowManager: false },
                { userId: 5, name: '王五', flowManager: false },
            ],
            maxOperatorCount: 2,
        });
        const { api, action } = buildApi({
            precheckResults: [{ recordId: 1, options: [option] }],
        });
        render(
            <Provider store={approvalStore}>
                <Harness api={api} content={buildContent()} onClose={rs.fn()}/>
            </Provider>
        );

        fireEvent.click(await screen.findByRole('button', { name: /通\s*过/ }));
        await waitFor(() => expect(screen.getByText('多选节点 - 操作人')).toBeTruthy());
        expect(document.querySelector('.ant-select')).toBeTruthy();
        expect(document.querySelectorAll('.ant-select-selection-item')).toHaveLength(2);

        // 清空默认选择后提交，框架校验拦截并展示字段下错误
        const removeButtons = document.querySelectorAll('.ant-select-selection-item-remove');
        expect(removeButtons.length).toBe(2);
        removeButtons.forEach((button) => fireEvent.click(button));
        await waitFor(() => expect(document.querySelectorAll('.ant-select-selection-item')).toHaveLength(0));
        clickModalOk();
        await waitFor(() => expect(document.querySelector('.ant-form-item-explain-error')?.textContent)
            .toContain('请为 多选节点 指定操作人'));
        expect(action).not.toHaveBeenCalled();

        // 重新选择后错误清除，提交进入 operatorSelectMap 字段
        fireEvent.mouseDown(screen.getByRole('combobox'));
        fireEvent.click(await screen.findByText('王五(5)'));
        await waitFor(() => expect(document.querySelectorAll('.ant-select-selection-item')).toHaveLength(1));
        await waitFor(() => expect(document.querySelector('.ant-form-item-explain-error')).toBeNull());
        clickModalOk();

        await waitFor(() => expect(action).toHaveBeenCalledTimes(1));
        expect(action.mock.calls[0][0].advice.operatorSelectMap).toEqual({ 'node-select': [5] });
    });

    test('独立选人弹框取消时回调空值且不触发确认', async () => {
        const onChange = rs.fn();
        render(<OperatorSelectView options={[buildOption()]} onChange={onChange}/>);

        expect(screen.getByText('C审批人设定 - 操作人')).toBeTruthy();
        clickModalCancel();

        await waitFor(() => expect(onChange).toHaveBeenCalledWith({}));
        expect(onChange).toHaveBeenCalledTimes(1);
    });

    test('批量兜底选人弹框取消时终止批量提交且不调用提交接口', async () => {
        const option = buildOption({ operators: [] });
        const { api, action, precheck } = buildApi({
            precheckResults: [
                { recordId: 1, options: [option] },
                { recordId: 2, options: [option] },
            ],
        });
        const onClose = rs.fn();
        const onReady = (presenter: any) => {
            presenter.addDialogContentProvider(() => ({
                title: '确认通过？',
                content: <div>批量确认内容</div>,
            }));
        };

        render(
            <Provider store={approvalStore}>
                <Harness
                    api={api}
                    content={buildContent({ mergeable: true })}
                    recordIds={[1, 2]}
                    onClose={onClose}
                    onReady={onReady}
                />
            </Provider>
        );

        fireEvent.click(await screen.findByRole('button', { name: /通\s*过/ }));
        await waitFor(() => expect(screen.getByText('批量确认内容')).toBeTruthy());
        clickModalOk();

        await waitFor(() => expect(screen.getByText('C审批人设定 - 操作人')).toBeTruthy());
        expect(screen.getByText(/请选择操作人/)).toBeTruthy();
        expect(precheck).toHaveBeenCalled();
        clickModalCancel();

        await waitFor(() => expect(screen.queryByText('C审批人设定 - 操作人')).toBeNull());
        expect(action).not.toHaveBeenCalled();
        expect(onClose).not.toHaveBeenCalled();
    });

    test('提交返回 status invalid 时映射 errorMessage 并在默认视图展示整体错误', async () => {
        const option = buildOption();
        const { api } = buildApi({
            precheckResults: [{ recordId: 1, options: [option] }],
        });
        const onReady = (presenter: any) => {
            presenter.submitApprovalPlan = rs.fn(async () => ({
                status: 'invalid',
                message: '服务端校验未通过',
            }));
        };

        render(
            <Provider store={approvalStore}>
                <Harness api={api} content={buildContent()} onClose={rs.fn()} onReady={onReady}/>
            </Provider>
        );

        fireEvent.click(await screen.findByRole('button', { name: /通\s*过/ }));
        await waitFor(() => expect(screen.getByText('C审批人设定 - 操作人')).toBeTruthy());
        clickModalOk();

        await waitFor(() => expect(screen.getByRole('alert').textContent).toContain('服务端校验未通过'));
        const alert = screen.getByRole('alert');
        expect(alert.className).toContain('flow-operator-select-content-error');
        expect(alert.querySelector('.ant-typography-danger')).toBeTruthy();
    });

    test('合并弹框与人工分支切换首帧 value 与 groups 同步，严格访问不抛错且清理旧组与旧错误', async () => {
        ViewBindPlugin.getInstance().register(OperatorSelectViewPluginKey, StrictOperatorSelectView);
        const branchA = { id: 'branch-a', name: '分支A', type: 'BRANCH' } as NodeOption;
        const branchB = { id: 'branch-b', name: '分支B', type: 'BRANCH' } as NodeOption;
        const downA = buildOption({
            id: 'node-down-a',
            name: '下游A',
            operators: [
                { userId: 3, name: '张三', flowManager: false },
                { userId: 4, name: '李四', flowManager: false },
            ],
        });
        const downB = buildOption({
            id: 'node-down-b',
            name: '下游B',
            operators: [
                { userId: 5, name: '王五', flowManager: false },
                { userId: 6, name: '赵六', flowManager: false },
            ],
        });
        const { api } = buildApi({
            precheckResults: (body: any) => {
                const manualNodeId = body.records[0].advice.manualNodeId;
                if (manualNodeId === 'branch-a') {
                    return [{ recordId: 1, options: [downA] }];
                }
                if (manualNodeId === 'branch-b') {
                    return [{ recordId: 1, options: [downB] }];
                }
                return [{
                    recordId: 1,
                    manualNodeSelectRequired: true,
                    manualNodeOptions: [branchA, branchB],
                    options: [],
                }];
            },
        });

        render(
            <Provider store={approvalStore}>
                <Harness api={api} content={buildContent()} onClose={rs.fn()}/>
            </Provider>
        );

        fireEvent.click(await screen.findByRole('button', { name: /通\s*过/ }));
        await waitFor(() => expect(screen.getByText('下级节点')).toBeTruthy());

        const selectInput = screen.getByRole('combobox');
        fireEvent.mouseDown(selectInput);
        fireEvent.click(await screen.findByText('分支A'));
        await waitFor(() => expect(screen.getByTestId('strict-operator-view')).toBeTruthy());
        await waitFor(() => expect(readStrictProps().groups[0].options[0].id).toBe('node-down-a'));
        expectStrictSnapshotsConsistent();
        expect(readStrictProps().value).toEqual({ 'group-0': { 'node-down-a': [3, 4] } });

        // 先制造字段级错误，再切换分支，验证首帧旧错误已清空
        fireEvent.change(screen.getByLabelText('strict-input-group-0-node-down-a'), { target: { value: '999' } });
        clickModalOk();
        await waitFor(() => expect(readStrictProps().errorMessage).toBe('请为 下游A 指定有效的操作人'));
        expect(readStrictProps().errors).toEqual({
            'group-0': { 'node-down-a': '请为 下游A 指定有效的操作人' },
        });

        strictRenderLog.length = 0;
        fireEvent.mouseDown(screen.getByRole('combobox'));
        fireEvent.click(await screen.findByText('分支B'));
        await waitFor(() => expect(readStrictProps().groups[0].options[0].id).toBe('node-down-b'));
        await waitFor(() => expect(readStrictProps().value).toEqual({
            'group-0': { 'node-down-b': [5, 6] },
        }));
        expectStrictSnapshotsConsistent();

        const firstBranchBSnapshot = strictRenderLog.find((snapshot) => (
            snapshot.groups.some((group) => group.optionIds.includes('node-down-b'))
        ));
        expect(firstBranchBSnapshot).toBeTruthy();
        expect(firstBranchBSnapshot!.value).toEqual({ 'group-0': { 'node-down-b': [5, 6] } });
        expect(firstBranchBSnapshot!.value['group-0']).not.toHaveProperty('node-down-a');
        expect(firstBranchBSnapshot!.errors).toEqual({});
        expect(firstBranchBSnapshot!.errorMessage).toBeUndefined();
    });

    test('合并确认弹框同 userId 不同身份拆组展示身份标识并按组提交 operatorSelectOperators', async () => {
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
        const { api, action } = buildApi({
            precheckResults: [
                { recordId: 1, options: [deptOption] },
                { recordId: 2, options: [deptOption] },
                { recordId: 3, options: [defaultOption] },
                { recordId: 4, options: [defaultOption] },
            ],
        });
        const content = buildContent({
            mergeable: true,
            todos: [
                { recordId: 1, title: '流程一', data: {} },
                { recordId: 2, title: '流程二', data: {} },
                { recordId: 3, title: '流程三', data: {} },
                { recordId: 4, title: '流程四', data: {} },
            ],
        } as any);

        render(
            <Provider store={approvalStore}>
                <Harness
                    api={api}
                    content={content}
                    recordIds={[1, 2, 3, 4]}
                    onClose={rs.fn()}
                />
            </Provider>
        );

        fireEvent.click(await screen.findByRole('button', { name: /通\s*过/ }));
        await waitFor(() => expect(screen.getByText(/第 1\/2 组，共 2 条流程记录/)).toBeTruthy());
        expect(screen.getByText(/第 2\/2 组，共 2 条流程记录/)).toBeTruthy();

        const groupElements = Array.from(document.querySelectorAll('.flow-operator-select-group'));
        expect(groupElements).toHaveLength(2);
        const groupSpace = groupElements[0].closest('.ant-space');
        expect(groupSpace).toBeTruthy();
        expect(groupSpace?.classList.contains('ant-space-vertical')).toBe(true);
        expect(groupSpace?.classList.contains('ant-space-gap-row-middle')).toBe(true);
        expect(groupSpace?.contains(groupElements[1])).toBe(true);

        const descriptions = Array.from(document.querySelectorAll('.flow-operator-select-group-description'))
            .map((element) => element.textContent ?? '');
        expect(descriptions).toHaveLength(2);
        const deptDescription = descriptions.find((text) => text.includes('department2'));
        const defaultDescription = descriptions.find((text) => !text.includes('department2'));
        expect(deptDescription).toBeTruthy();
        expect(deptDescription).toContain('候选人身份不同');
        expect(deptDescription).toContain('admin(1)[department2]');
        expect(defaultDescription).toBeTruthy();
        expect(defaultDescription).toContain('候选人身份不同');
        expect(defaultDescription).toContain('admin(1)');

        const rangeHints = screen.getAllByText(/可选：/).map((element) => element.textContent ?? '');
        expect(rangeHints.some((text) => text.includes('admin(1)[department2]'))).toBe(true);
        expect(rangeHints.some((text) => text === '可选：admin(1)')).toBe(true);
        expect(screen.getAllByText('admin(1)[department2]').length).toBeGreaterThan(0);
        expect(screen.getAllByText('admin(1)').length).toBeGreaterThan(0);

        clickModalOk();
        await waitFor(() => expect(action).toHaveBeenCalledTimes(4));
        const callsByRecord = new Map(
            action.mock.calls.map((call: any[]) => [call[0].recordId, call[0]]),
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

    test('APPROVAL_ACTION_PASS_KEY 整体接管优先于操作人内容视图 key', () => {
        registerCustomView();
        const PassOverride: React.FC = () => <div data-testid="pass-action-override">接管通过动作</div>;
        ViewBindPlugin.getInstance().register(APPROVAL_ACTION_PASS_KEY, PassOverride);
        const { api } = buildApi({ precheckResults: [{ recordId: 1, options: [buildOption()] }] });

        render(
            <Provider store={approvalStore}>
                <Harness api={api} content={buildContent()} onClose={rs.fn()}/>
            </Provider>
        );

        expect(screen.getByTestId('pass-action-override')).toBeTruthy();
        expect(screen.queryByTestId('custom-operator-view')).toBeNull();
    });
});
