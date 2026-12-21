import React from "react";
import {normalizeOperatorIds, isSingleOperatorMode} from "@coding-flow/flow-approval-presenter";
import {Form, Input, Selector} from "antd-mobile";
import {NodeOption} from "@coding-flow/flow-types";

/**
 * 根据可选范围与 maxOperatorCount 适配选人组件：
 * - 无可选范围：文本输入，配合数量校验规则
 * - 最大可选人数为 1：单选（Selector multiple=false）
 * - 其他：多选（Selector），maxOperatorCount 限制最大数量
 */
const renderOperatorSelector = (option: NodeOption) => {
    const operators = option.operators ?? [];
    const maxCount = option.maxOperatorCount ?? -1;
    const isSingle = isSingleOperatorMode(option.maxOperatorCount);

    if (operators.length === 0) {
        return <Input placeholder={"请输入操作人ID，多个用逗号分隔"}/>;
    }

    const options = operators.map(o => ({label: `${o.name}(${o.userId})`, value: String(o.userId)}));

    return (
        <Selector
            multiple={!isSingle}
            options={options}
        />
    );
};

/**
 * 数量校验：仅对无可选范围（文本输入）的场景生效，
 * 有可选范围时通过 getValueFromEvent 截断到 maxOperatorCount
 */
const buildCountRule = (option: NodeOption) => {
    const maxCount = option.maxOperatorCount ?? -1;
    if (maxCount < 0 || (option.operators && option.operators.length > 0)) {
        return undefined;
    }
    return {
        validator: (_: any, value: any) => {
            const ids = normalizeOperatorIds(value);
            if (ids.length > maxCount) {
                return Promise.reject(new Error(`最多可选 ${maxCount} 人`));
            }
            return Promise.resolve();
        }
    };
};

export interface OperatorSelectFieldProps {
    option: NodeOption;
    /** 表单字段名（独立弹框使用节点 id；合并弹框使用带分组前缀的唯一字段名） */
    name: string;
}

/**
 * 可嵌入的单个操作人字段。
 * 独立 OperatorSelectView 与合并确认弹框共用，避免两处规则漂移。
 */
export const OperatorSelectField: React.FC<OperatorSelectFieldProps> = ({option, name}) => {
    const operators = option.operators ?? [];
    const maxCount = option.maxOperatorCount ?? -1;
    const rangeHint = operators.length > 0
        ? `可选：${operators.map(o => `${o.name}(${o.userId})`).join('、')}`
        : undefined;
    const countHint = maxCount >= 0
        ? (maxCount === 1 ? '（单选）' : `（最多可选 ${maxCount} 人）`)
        : undefined;
    const extra = [rangeHint, countHint].filter(Boolean).join('，');
    const countRule = buildCountRule(option);
    const isRangeMode = operators.length > 0;
    return (
        <Form.Item
            name={name}
            label={`${option.name} - 操作人`}
            extra={extra || undefined}
            rules={[
                {
                    required: true,
                    message: `请为 ${option.name} 指定操作人`
                },
                ...(countRule ? [countRule] : [])
            ]}
            getValueFromEvent={isRangeMode && maxCount > 1
                ? (value: string[]) => value.slice(0, maxCount)
                : undefined}
        >
            {renderOperatorSelector(option)}
        </Form.Item>
    );
};
