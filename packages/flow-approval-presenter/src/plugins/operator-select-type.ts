import {NodeOption} from "@coding-flow/flow-types";

export const VIEW_KEY = 'OperatorSelectViewPlugin';

export interface OperatorSelectViewPlugin {
    /** 操作人选择结果回调: {nodeId: userId[]} */
    onChange: (value: Record<string, number[]>) => void;
    /** 需要指定操作人的节点列表 */
    options: NodeOption[];
    /** 弹框标题，缺省为「请选择操作人」 */
    title?: string;
    /** 弹框说明，用于合并审批分组选人时注明分组范围与差异 */
    description?: string;
}
