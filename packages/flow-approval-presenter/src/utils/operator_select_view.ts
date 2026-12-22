import {FlowContent, NodeOption} from "@coding-flow/flow-types";
import {ApprovalConfirmationPlan, ApprovalPlanGroup} from "@/typings";
import {buildOperatorInitialValues, normalizeOperatorIds} from "./operator-count";
import {buildOperatorFieldName} from "./approval_plan";
import {validateOperatorOptionSelection} from "./operator_option_validation";
import {
    OPERATOR_SELECT_STANDALONE_GROUP_KEY,
    OperatorSelectRecordInfo,
    OperatorSelectViewErrors,
    OperatorSelectViewGroup,
    OperatorSelectViewValue,
} from "@/plugins/operator-select-type";

export interface OperatorSelectValidationResult {
    valid: boolean;
    /** 首个错误文案，合法时为 undefined */
    message?: string;
    /** 字段级错误，合法时为 {} */
    errors: OperatorSelectViewErrors;
}

const DEFAULT_RECORD_TITLE_PREFIX = '流程记录 ';

const recordFallbackTitle = (recordId: number): string => `${DEFAULT_RECORD_TITLE_PREFIX}${recordId}`;

/**
 * 组装分组适用的记录信息：保留原始标题（可能为 HTML），缺失时回退「流程记录 {recordId}」。
 */
export const buildOperatorSelectRecords = (
    recordIds: number[] = [],
    recordTitles: string[] = [],
): OperatorSelectRecordInfo[] => {
    return recordIds.map((recordId, index) => ({
        recordId,
        title: recordTitles[index] || recordFallbackTitle(recordId),
    }));
};

/**
 * 独立弹框适用的当前记录信息；拿不到记录 id 时返回空数组。
 */
export const resolveStandaloneOperatorSelectRecords = (
    flow: FlowContent | undefined,
    mergeSingleRecordId?: number,
): OperatorSelectRecordInfo[] => {
    const recordId = mergeSingleRecordId ?? flow?.recordId;
    if (!recordId) {
        return [];
    }
    const todo = (flow?.todos ?? []).find((item) => item.recordId === recordId);
    const title = flow?.title
        || flow?.workTitle
        || todo?.title
        || todo?.workTitle
        || recordFallbackTitle(recordId);
    return [{recordId, title}];
};

/**
 * 独立「请选择操作人」弹框分组：固定单组。
 */
export const buildStandaloneOperatorSelectionGroups = (
    options: NodeOption[],
    records: OperatorSelectRecordInfo[] = [],
): OperatorSelectViewGroup[] => {
    return [{
        key: OPERATOR_SELECT_STANDALONE_GROUP_KEY,
        options: options ?? [],
        records,
    }];
};

const buildPlanGroupRecords = (
    group: ApprovalPlanGroup,
    recordById: Map<number, string>,
): OperatorSelectRecordInfo[] => {
    const recordIds = group.recordIds ?? [];
    const groupTitles = group.recordTitles ?? [];
    return recordIds.map((recordId, index) => ({
        recordId,
        title: recordById.get(recordId)
            || groupTitles[index]
            || recordFallbackTitle(recordId),
    }));
};

/**
 * 合并确认弹框分组：保留计划分组键、标题、说明与原始记录标题。
 */
export const buildPlanOperatorSelectionGroups = (
    plan: ApprovalConfirmationPlan,
): OperatorSelectViewGroup[] => {
    const recordById = new Map<number, string>();
    for (const record of plan.records ?? []) {
        if (record.recordTitle) {
            recordById.set(record.recordId, record.recordTitle);
        }
    }
    return (plan.groups ?? []).map((group) => ({
        key: group.key,
        options: group.options ?? [],
        records: buildPlanGroupRecords(group, recordById),
        title: group.title || undefined,
        description: group.description || undefined,
    }));
};

const emptyGroupValue = (group: OperatorSelectViewGroup): Record<string, number[]> => {
    const groupValue: Record<string, number[]> = {};
    for (const option of group.options) {
        groupValue[option.id] = [];
    }
    return groupValue;
};

const defaultOptionIds = (option: NodeOption): number[] => {
    const defaults = buildOperatorInitialValues([option]);
    return normalizeOperatorIds(defaults[option.id]);
};

/**
 * 初始/默认选中值：有候选范围时默认全选并截断到 maxOperatorCount；
 * 每个选项都保留显式键（空选择为 []），便于界面受控与刷新时区分新选项。
 */
export const buildOperatorSelectionInitialValue = (
    groups: OperatorSelectViewGroup[],
): OperatorSelectViewValue => {
    const value: OperatorSelectViewValue = {};
    for (const group of groups) {
        const groupValue = emptyGroupValue(group);
        for (const option of group.options) {
            const ids = defaultOptionIds(option);
            if (ids.length > 0) {
                groupValue[option.id] = ids;
            }
        }
        value[group.key] = groupValue;
    }
    return value;
};

/**
 * 计划/分组变化后的值对账：保留仍合法（存在、在候选范围、不超上限）的选择，
 * 删除已消失分组/选项的过期选择，为新出现选项补默认值。
 */
export const reconcileOperatorSelectionValue = (
    previous: OperatorSelectViewValue,
    groups: OperatorSelectViewGroup[],
): OperatorSelectViewValue => {
    const value: OperatorSelectViewValue = {};
    for (const group of groups) {
        const previousGroup = previous?.[group.key] ?? {};
        const groupValue: Record<string, number[]> = {};
        for (const option of group.options) {
            const existed = Object.prototype.hasOwnProperty.call(previousGroup, option.id);
            if (!existed) {
                groupValue[option.id] = defaultOptionIds(option);
                continue;
            }
            let ids = normalizeOperatorIds(previousGroup[option.id]);
            const candidates = option.operators ?? [];
            if (candidates.length > 0) {
                const candidateIds = new Set(candidates.map((operator) => operator.userId));
                ids = ids.filter((id) => candidateIds.has(id));
            }
            const maxCount = option.maxOperatorCount ?? -1;
            if (maxCount >= 0) {
                ids = ids.slice(0, maxCount);
            }
            groupValue[option.id] = ids;
        }
        value[group.key] = groupValue;
    }
    return value;
};

/**
 * 统一校验所有分组的选人结果：必填、人数上限、候选范围。
 */
export const validateOperatorSelectionValue = (
    groups: OperatorSelectViewGroup[],
    value: OperatorSelectViewValue,
): OperatorSelectValidationResult => {
    const errors: OperatorSelectViewErrors = {};
    let message: string | undefined;
    for (const group of groups) {
        const groupValue = value?.[group.key] ?? {};
        for (const option of group.options) {
            const ids = normalizeOperatorIds(groupValue[option.id]);
            const error = validateOperatorOptionSelection(option, ids);
            if (!error) {
                continue;
            }
            errors[group.key] = {
                ...(errors[group.key] ?? {}),
                [option.id]: error,
            };
            if (!message) {
                message = error;
            }
        }
    }
    return {
        valid: Object.keys(errors).length === 0,
        message,
        errors,
    };
};

/**
 * 把内容视图选中值适配为现有确认计划表单字段：使用 buildOperatorFieldName 生成唯一字段名，
 * 提交时与意见/签名/人工分支合并后仍走 submitApprovalPlan 的现有契约。
 */
export const buildOperatorSelectionFormValues = (
    groups: OperatorSelectViewGroup[],
    value: OperatorSelectViewValue,
): Record<string, number[]> => {
    const result: Record<string, number[]> = {};
    for (const group of groups) {
        const groupValue = value?.[group.key] ?? {};
        for (const option of group.options) {
            result[buildOperatorFieldName(group.key, option.id)] = normalizeOperatorIds(groupValue[option.id]);
        }
    }
    return result;
};

/**
 * 从确认计划表单字段反向提取内容视图选中值。
 */
export const extractOperatorSelectionValue = (
    groups: OperatorSelectViewGroup[],
    formValues: Record<string, any>,
): OperatorSelectViewValue => {
    const value: OperatorSelectViewValue = {};
    for (const group of groups) {
        const groupValue = emptyGroupValue(group);
        for (const option of group.options) {
            const fieldName = buildOperatorFieldName(group.key, option.id);
            groupValue[option.id] = normalizeOperatorIds(formValues?.[fieldName]);
        }
        value[group.key] = groupValue;
    }
    return value;
};

/**
 * 独立弹框确认结果：standalone 分组转为 {nodeId: userId[]}（仅保留非空选择）。
 */
export const toStandaloneOperatorSelectionMap = (
    value: OperatorSelectViewValue,
): Record<string, number[]> => {
    const standaloneGroup = value?.[OPERATOR_SELECT_STANDALONE_GROUP_KEY] ?? {};
    const result: Record<string, number[]> = {};
    for (const [nodeId, rawIds] of Object.entries(standaloneGroup)) {
        const ids = normalizeOperatorIds(rawIds);
        if (ids.length > 0) {
            result[nodeId] = ids;
        }
    }
    return result;
};
