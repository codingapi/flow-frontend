import {NodeOption} from "@coding-flow/flow-types";
import {normalizeOperatorIds} from "./operator-count";

/**
 * 校验单个节点的操作人选择：必填、人数上限、候选范围。
 * 返回首个错误文案，合法返回 undefined。选人规则与错误文案的唯一事实来源。
 */
export const validateOperatorOptionSelection = (
    option: NodeOption,
    ids: readonly number[],
): string | undefined => {
    const normalizedIds = normalizeOperatorIds(ids);
    const optionName = option.name ?? option.id;
    if (normalizedIds.length === 0) {
        return `请为 ${optionName} 指定操作人`;
    }
    const maxCount = option.maxOperatorCount ?? -1;
    if (maxCount >= 0 && normalizedIds.length > maxCount) {
        return `最多可选 ${maxCount} 人`;
    }
    const candidates = option.operators ?? [];
    if (candidates.length > 0) {
        const candidateIds = new Set(candidates.map((operator) => operator.userId));
        if (normalizedIds.some((id) => !candidateIds.has(id))) {
            return `请为 ${optionName} 指定有效的操作人`;
        }
    }
    return undefined;
};
