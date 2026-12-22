import { describe, expect, it } from "@rstest/core";
import { FlowContent, NodeOption } from "@coding-flow/flow-types";
import {
    ApprovalConfirmationPlan,
    ApprovalPlanGroup,
    OPERATOR_SELECT_STANDALONE_GROUP_KEY,
    OperatorSelectViewGroup,
    buildPlanOperatorSelectionGroups,
    buildOperatorSelectionFormValues,
    buildOperatorSelectionInitialValue,
    buildOperatorSelectRecords,
    buildStandaloneOperatorSelectionGroups,
    reconcileOperatorSelectionValue,
    resolveStandaloneOperatorSelectRecords,
    toStandaloneOperatorSelectionMap,
    validateOperatorSelectionValue,
    extractOperatorSelectionValue,
} from "@/index";
import { validateGroupSelection } from "@/utils/approval_plan";
import { validateOperatorOptionSelection } from "@/utils/operator_option_validation";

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

const buildPlanGroup = (overrides: Partial<ApprovalPlanGroup> = {}): ApprovalPlanGroup => ({
    key: 'group-0',
    signature: 'sig-0',
    recordIds: [1],
    recordTitles: ['流程一'],
    options: [buildOption()],
    title: '请选择操作人',
    description: '适用于：流程一。',
    ...overrides,
});

const buildPlan = (overrides: Partial<ApprovalConfirmationPlan> = {}): ApprovalConfirmationPlan => ({
    actionId: 'pass-1',
    mode: 'single',
    records: [{
        recordId: 1,
        recordTitle: '流程一',
        formData: {},
    }],
    groups: [buildPlanGroup()],
    blockedFailures: [],
    manualNodeSelectRequired: false,
    manualNodeOptions: [],
    ...overrides,
});

describe.sequential('操作人选择内容视图适配与校验工具（issue #351）', () => {

    it('独立弹框分组固定为 standalone，有候选范围时默认全选并截断到人数上限', () => {
        const groups = buildStandaloneOperatorSelectionGroups([
            buildOption({ id: 'node-limit', maxOperatorCount: 1 }),
            buildOption({ id: 'node-free', name: '自由选人', operators: [], maxOperatorCount: 2 }),
        ]);
        expect(groups).toHaveLength(1);
        expect(groups[0].key).toBe(OPERATOR_SELECT_STANDALONE_GROUP_KEY);
        expect(groups[0].records).toEqual([]);

        const initial = buildOperatorSelectionInitialValue(groups);
        expect(initial).toEqual({
            standalone: {
                'node-limit': [3],
                'node-free': [],
            },
        });
    });

    it('计划分组保留分组键、标题、说明与原始记录标题（HTML 不转义）', () => {
        const plan = buildPlan({
            mode: 'batch',
            records: [
                { recordId: 1, recordTitle: '<b>流程一</b>', formData: {} },
                { recordId: 2, formData: {} },
            ],
            groups: [
                buildPlanGroup({
                    key: 'group-0',
                    title: '第 1/2 组',
                    description: '本组选人需求与其余 1 组不同',
                    recordIds: [1, 2],
                    recordTitles: ['<b>流程一</b>', ''],
                }),
            ],
        });
        const groups = buildPlanOperatorSelectionGroups(plan);
        expect(groups).toHaveLength(1);
        expect(groups[0].key).toBe('group-0');
        expect(groups[0].title).toBe('第 1/2 组');
        expect(groups[0].description).toBe('本组选人需求与其余 1 组不同');
        expect(groups[0].records).toEqual([
            { recordId: 1, title: '<b>流程一</b>' },
            { recordId: 2, title: '流程记录 2' },
        ]);
    });

    it('原始记录标题缺失时回退「流程记录 {recordId}」', () => {
        expect(buildOperatorSelectRecords([5, 6], [''])).toEqual([
            { recordId: 5, title: '流程记录 5' },
            { recordId: 6, title: '流程记录 6' },
        ]);
    });

    it('独立弹框当前记录标题取流程原始标题，无记录 id 时返回空数组', () => {
        const flow = {
            recordId: 9,
            title: '<span>请假流程</span>',
            workTitle: '请假流程',
            todos: [],
        } as unknown as FlowContent;
        expect(resolveStandaloneOperatorSelectRecords(flow)).toEqual([
            { recordId: 9, title: '<span>请假流程</span>' },
        ]);
        expect(resolveStandaloneOperatorSelectRecords(flow, 10)).toEqual([
            { recordId: 10, title: '<span>请假流程</span>' },
        ]);
        expect(resolveStandaloneOperatorSelectRecords(undefined)).toEqual([]);
    });

    it('单字段校验覆盖必填、人数上限、候选范围并沿用统一文案', () => {
        const option = buildOption({ maxOperatorCount: 1 });
        expect(validateOperatorOptionSelection(option, [])).toBe('请为 C审批人设定 指定操作人');
        expect(validateOperatorOptionSelection(option, [3, 4])).toBe('最多可选 1 人');
        expect(validateOperatorOptionSelection(
            buildOption({ maxOperatorCount: 5 }),
            [3, 999],
        )).toBe('请为 C审批人设定 指定有效的操作人');
        expect(validateOperatorOptionSelection(option, [3])).toBeUndefined();
    });

    it('validateGroupSelection 复用单字段规则，分组校验文案不变', () => {
        const group = buildPlanGroup({ options: [buildOption({ maxOperatorCount: 1 })] });
        expect(validateGroupSelection(group, {})).toBe('请为 C审批人设定 指定操作人');
        expect(validateGroupSelection(group, { 'node-c': [3, 4] })).toBe('最多可选 1 人');
        expect(validateGroupSelection(group, { 'node-c': [3] })).toBeUndefined();
    });

    it('统一校验按分组与节点返回字段级错误与首个整体错误文案', () => {
        const groups = buildStandaloneOperatorSelectionGroups([
            buildOption({ id: 'node-a', name: 'A节点', maxOperatorCount: 1 }),
            buildOption({ id: 'node-b', name: 'B节点', operators: [] }),
        ]);
        const result = validateOperatorSelectionValue(groups, {
            standalone: {
                'node-a': [3, 4],
                'node-b': [5],
            },
        });
        expect(result.valid).toBe(false);
        expect(result.message).toBe('最多可选 1 人');
        expect(result.errors).toEqual({
            standalone: {
                'node-a': '最多可选 1 人',
            },
        });

        const valid = validateOperatorSelectionValue(groups, {
            standalone: {
                'node-a': [3],
                'node-b': [5],
            },
        });
        expect(valid.valid).toBe(true);
        expect(valid.message).toBeUndefined();
        expect(valid.errors).toEqual({});
    });

    it('计划分组选中值可适配为现有 buildOperatorFieldName 字段并反向提取', () => {
        const plan = buildPlan();
        const groups = buildPlanOperatorSelectionGroups(plan);
        const value = { [groups[0].key]: { 'node-c': [3, 4] } };
        const formValues = buildOperatorSelectionFormValues(groups, value);
        expect(formValues).toEqual({ 'group-0__node-c': [3, 4] });
        expect(extractOperatorSelectionValue(groups, formValues)).toEqual(value);
    });

    it('人工分支/分组变化时保留合法选择、清理过期选择并为新选项补默认值', () => {
        const previousGroups: OperatorSelectViewGroup[] = [
            {
                key: 'group-0',
                options: [
                    buildOption({ id: 'node-keep', name: '保留节点', maxOperatorCount: 2 }),
                    buildOption({ id: 'node-removed', name: '移除节点' }),
                ],
                records: [],
            },
            {
                key: 'group-old',
                options: [buildOption({ id: 'node-old' })],
                records: [],
            },
        ];
        const nextGroups: OperatorSelectViewGroup[] = [
            {
                key: 'group-0',
                options: [
                    buildOption({ id: 'node-keep', name: '保留节点', maxOperatorCount: 1 }),
                    buildOption({ id: 'node-new', name: '新节点', operators: [
                        { userId: 5, name: '王五', flowManager: false },
                        { userId: 6, name: '赵六', flowManager: false },
                    ], maxOperatorCount: 2 }),
                ],
                records: [],
            },
        ];
        const previousValue = {
            'group-0': {
                'node-keep': [3, 4],
                'node-removed': [3],
            },
            'group-old': {
                'node-old': [4],
            },
        };
        const nextValue = reconcileOperatorSelectionValue(previousValue, nextGroups);
        expect(nextValue).toEqual({
            'group-0': {
                'node-keep': [3],
                'node-new': [5, 6],
            },
        });
    });

    it('人工分支变化后候选范围变化时清理不在候选内的选择', () => {
        const groups: OperatorSelectViewGroup[] = [{
            key: 'group-0',
            options: [
                buildOption({ id: 'node-c', operators: [
                    { userId: 4, name: '李四', flowManager: false },
                ] }),
            ],
            records: [],
        }];
        const nextValue = reconcileOperatorSelectionValue({
            'group-0': { 'node-c': [3] },
        }, groups);
        expect(nextValue).toEqual({ 'group-0': { 'node-c': [] } });
    });

    it('独立弹框结果转换为 {nodeId: userId[]} 且仅保留非空选择', () => {
        expect(toStandaloneOperatorSelectionMap({
            standalone: {
                'node-a': [3],
                'node-b': [],
            },
        })).toEqual({ 'node-a': [3] });
        expect(toStandaloneOperatorSelectionMap({})).toEqual({});
    });
});
