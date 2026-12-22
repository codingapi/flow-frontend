import { NodeOption } from "@coding-flow/flow-types";
import { formatOperatorDisplayLabel } from "./operator_display";

/** 合并批量遇到需先人工选择下级分支时的明确提示 */
export const MANUAL_NODE_SELECT_BATCH_REASON = '需先人工选择下级分支，无法合并批量处理，请逐条处理';

/** 选定的参与人（人员 id + 身份） */
export interface SelectedOperatorKey {
    operatorId: number;
    identity: string;
}

/** 提交请求中的操作人选择字段（兼容默认身份与携带身份两种表达） */
export interface OperatorSelectionParams {
    operatorSelectMap?: Record<string, number[]>;
    operatorSelectOperators?: Record<string, SelectedOperatorKey[]>;
}

/**
 * 计算一条待办的「选人需求签名」。
 *
 * 签名包含命中节点 id / 名称 / 类型、候选范围（按参与人 id 集合顺序无关比较）、
 * 最大可选人数。空节点列表返回空串，表示本次提交不需要选人。
 */
export const buildOperatorSelectSignature = (options: NodeOption[] | undefined): string => {
    if (!options || options.length === 0) {
        return '';
    }
    const nodeSignatures = options.map((option) => {
        const range = (option.operators ?? [])
            .map((operator) => ({
                operatorId: operator.userId,
                identity: operator.identity ?? '',
            }))
            .sort((left, right) => {
                if (left.operatorId !== right.operatorId) {
                    return left.operatorId - right.operatorId;
                }
                return left.identity.localeCompare(right.identity);
            })
            .map((operator) => `${operator.operatorId}:${operator.identity}`)
            .join(',');
        return [
            option.id,
            option.name ?? '',
            option.type ?? '',
            option.maxOperatorCount ?? -1,
            range,
        ].join('|');
    }).sort();
    return nodeSignatures.join(';');
};

/**
 * 把选人结果转换为提交参数。
 *
 * 始终携带 operatorSelectMap（人员 id）；当候选范围内存在非默认身份时，
 * 同时生成携带身份的 operatorSelectOperators（后端优先采用）。
 */
export const buildOperatorSelectionParams = (
    options: NodeOption[],
    selectedMap: Record<string, number[]> | undefined,
): OperatorSelectionParams => {
    if (!selectedMap) {
        return {};
    }
    const operatorSelectMap: Record<string, number[]> = {};
    const operatorSelectOperators: Record<string, SelectedOperatorKey[]> = {};

    for (const option of options) {
        const selectedIds = selectedMap[option.id] ?? [];
        if (selectedIds.length === 0) {
            continue;
        }
        operatorSelectMap[option.id] = selectedIds;
        const selectedOperators = selectedIds.map((operatorId) => {
            const candidate = (option.operators ?? []).find((item) => item.userId === operatorId);
            return {
                operatorId,
                identity: candidate?.identity ?? '',
            };
        });
        if (selectedOperators.some((operator) => operator.identity !== '')) {
            operatorSelectOperators[option.id] = selectedOperators;
        }
    }

    const result: OperatorSelectionParams = {};
    if (Object.keys(operatorSelectMap).length > 0) {
        result.operatorSelectMap = operatorSelectMap;
    }
    if (Object.keys(operatorSelectOperators).length > 0) {
        result.operatorSelectOperators = operatorSelectOperators;
    }
    return result;
};

/**
 * 描述一组选人需求的具体内容，用于异签分组弹框注明差异。
 * 非默认身份以 `姓名(userId)[identity]` 展示，默认身份不追加后缀。
 */
export const describeOperatorSelectOptions = (options: NodeOption[]): string => {
    return options.map((option) => {
        const operators = option.operators ?? [];
        const range = operators.length > 0
            ? operators.map(formatOperatorDisplayLabel).join('、')
            : '不限范围';
        const maxCount = option.maxOperatorCount ?? -1;
        const count = maxCount >= 0 ? `最多可选 ${maxCount} 人` : '人数不限';
        return `${option.name}：候选范围 ${range}，${count}`;
    }).join('；');
};

const sortOptions = (options: NodeOption[]): NodeOption[] => {
    return [...options].sort((left, right) => left.id.localeCompare(right.id));
};

const buildNodeRequirementKey = (options: NodeOption[]): string => {
    return sortOptions(options)
        .map((option) => `${option.id}|${option.name ?? ''}|${option.type ?? ''}`)
        .join(';');
};

const buildCandidateRangeKey = (options: NodeOption[]): string => {
    return sortOptions(options).map((option) => {
        const ids = Array.from(new Set((option.operators ?? []).map((operator) => operator.userId)))
            .sort((left, right) => left - right)
            .join(',');
        return `${option.id}:${ids}`;
    }).join(';');
};

const buildCandidateIdentityKey = (options: NodeOption[]): string => {
    return sortOptions(options).map((option) => {
        const identities = Array.from(new Set(
            (option.operators ?? []).map((operator) => `${operator.userId}:${operator.identity ?? ''}`),
        ))
            .sort()
            .join(',');
        return `${option.id}:${identities}`;
    }).join(';');
};

const buildMaxCountKey = (options: NodeOption[]): string => {
    return sortOptions(options)
        .map((option) => `${option.id}:${option.maxOperatorCount ?? -1}`)
        .join(';');
};

/**
 * 计算当前分组与其余分组的选人需求差异项，用于异签分组说明明确指出不同点。
 */
export const describeOperatorSelectGroupDifferences = (
    currentOptions: NodeOption[],
    otherGroupOptions: NodeOption[][],
): string[] => {
    const differs = (buildKey: (options: NodeOption[]) => string): boolean => {
        const currentKey = buildKey(currentOptions);
        return otherGroupOptions.some((options) => buildKey(options) !== currentKey);
    };
    const reasons: string[] = [];
    if (differs(buildNodeRequirementKey)) {
        reasons.push('节点不同');
    }
    if (differs(buildCandidateRangeKey)) {
        reasons.push('候选范围不同');
    }
    if (differs(buildCandidateIdentityKey)) {
        reasons.push('候选人身份不同');
    }
    if (differs(buildMaxCountKey)) {
        reasons.push('人数上限不同');
    }
    return reasons;
};
