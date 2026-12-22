import {ProcessNodeOperator} from "@coding-flow/flow-types";

/** 用于展示的操作人信息，兼容后端返回 null/缺省身份 */
export type OperatorDisplayInfo = Pick<ProcessNodeOperator, 'userId' | 'name'> & {
    identity?: string | null;
};

/**
 * 是否为默认身份：null / 空串 / 缺省均视为默认身份，不额外展示。
 */
export const isDefaultOperatorIdentity = (identity?: string | null): boolean => {
    return identity == null || identity === '';
};

/**
 * 操作人展示文案：`姓名(userId)`；非默认身份追加 `[identity]`，便于区分同一用户的不同参与身份。
 */
export const formatOperatorDisplayLabel = (operator: OperatorDisplayInfo): string => {
    const suffix = isDefaultOperatorIdentity(operator.identity) ? '' : `[${operator.identity}]`;
    return `${operator.name}(${operator.userId})${suffix}`;
};
