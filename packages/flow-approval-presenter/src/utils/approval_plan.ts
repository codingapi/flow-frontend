import {NodeOption} from "@coding-flow/flow-types";
import {
    ApprovalConfirmationPlan,
    ApprovalPlanGroup,
} from "@/typings";
import {buildOperatorInitialValues, normalizeOperatorIds} from "./operator-count";

/** 确认弹框中人工分支字段名 */
export const APPROVAL_PLAN_MANUAL_FIELD = 'manualNodeId';

/** 合并批量中预检无法静态判定确认需求的明确原因 */
export const CONFIRMATION_UNDETERMINED_REASON = '预检无法判定确认需求，请逐条处理';

/**
 * 生成同一次确认弹框内选人字段的唯一名称。
 * 不同分组下可能存在相同节点 id，必须带分组键前缀避免表单字段串值。
 */
export const buildOperatorFieldName = (groupKey: string, nodeId: string): string => {
    return `${groupKey}__${nodeId}`;
};

/** 归一化人工节点选择值：兼容字符串与移动端 Selector 数组值 */
export const normalizeManualNodeId = (value: unknown): string => {
    if (Array.isArray(value)) {
        const first = value.find((item) => item != null && String(item) !== '');
        return first == null ? '' : String(first);
    }
    if (value == null) {
        return '';
    }
    return String(value);
};

/** 构建合并弹框的表单默认值：选人字段沿用「有候选范围时默认全选并截断」规则 */
export const buildPlanInitialValues = (plan: ApprovalConfirmationPlan): Record<string, any> => {
    const values: Record<string, any> = {};
    for (const group of plan.groups) {
        for (const option of group.options) {
            const optionDefaults = buildOperatorInitialValues([option]);
            if (optionDefaults[option.id] !== undefined) {
                values[buildOperatorFieldName(group.key, option.id)] = optionDefaults[option.id];
            }
        }
    }
    if (plan.manualNodeId) {
        values[APPROVAL_PLAN_MANUAL_FIELD] = plan.manualNodeId;
    }
    return values;
};

/** 从表单值中读取一个分组的选人结果（仅保留非空选择） */
export const extractGroupSelection = (
    group: ApprovalPlanGroup,
    values: Record<string, any>,
): Record<string, number[]> => {
    const selection: Record<string, number[]> = {};
    for (const option of group.options) {
        const fieldName = buildOperatorFieldName(group.key, option.id);
        const ids = normalizeOperatorIds(values?.[fieldName]);
        if (ids.length > 0) {
            selection[option.id] = ids;
        }
    }
    return selection;
};

/** 校验一个分组的选人结果：必填、人数上限、候选范围；返回首个错误文案，合法返回 undefined */
export const validateGroupSelection = (
    group: ApprovalPlanGroup,
    selection: Record<string, number[]>,
): string | undefined => {
    for (const option of group.options) {
        const ids = selection[option.id] ?? [];
        if (ids.length === 0) {
            return `请为 ${option.name ?? option.id} 指定操作人`;
        }
        const maxCount = option.maxOperatorCount ?? -1;
        if (maxCount >= 0 && ids.length > maxCount) {
            return `最多可选 ${maxCount} 人`;
        }
        const candidates = option.operators ?? [];
        if (candidates.length > 0) {
            const candidateIds = new Set(candidates.map((operator) => operator.userId));
            if (ids.some((id) => !candidateIds.has(id))) {
                return `请为 ${option.name ?? option.id} 指定有效的操作人`;
            }
        }
    }
    return undefined;
};

/** 确认弹框提交前的统一校验：人工分支必填 + 所有分组选人必填/上限/范围 */
export const validatePlanValues = (
    plan: ApprovalConfirmationPlan,
    values: Record<string, any>,
): string | undefined => {
    if (plan.mode === 'single' && plan.manualNodeOptions.length > 0) {
        const manualNodeId = normalizeManualNodeId(values?.[APPROVAL_PLAN_MANUAL_FIELD])
            || normalizeManualNodeId(plan.manualNodeId);
        if (!manualNodeId) {
            return '请选择下级节点';
        }
    }
    for (const group of plan.groups) {
        const selection = extractGroupSelection(group, values);
        const error = validateGroupSelection(group, selection);
        if (error) {
            return error;
        }
    }
    return undefined;
};

/** 从表单值中删除计划内所有选人字段，避免把表单字段泄漏到 advice 参数 */
export const stripPlanOperatorFields = (
    plan: ApprovalConfirmationPlan,
    values: Record<string, any>,
): Record<string, any> => {
    const result: Record<string, any> = {...(values ?? {})};
    for (const group of plan.groups) {
        for (const option of group.options) {
            delete result[buildOperatorFieldName(group.key, option.id)];
        }
    }
    // 人工分支切换后旧分组字段可能残留在表单 store 中，一并清理，避免过期选择泄漏到 advice
    for (const key of Object.keys(result)) {
        if (/^group-\d+__/.test(key)) {
            delete result[key];
        }
    }
    return result;
};

/** 从计划中找出所有节点候选，便于组件/测试复用 */
export const collectPlanOptions = (plan: ApprovalConfirmationPlan): NodeOption[] => {
    return plan.groups.flatMap((group) => group.options);
};
