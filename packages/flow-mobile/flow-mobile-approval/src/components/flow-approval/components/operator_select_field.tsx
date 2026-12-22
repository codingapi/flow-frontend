import React from "react";
import {
    formatOperatorDisplayLabel,
    isSingleOperatorMode,
    normalizeOperatorIds,
} from "@coding-flow/flow-approval-presenter";
import {Form, Input, Selector} from "antd-mobile";
import {NodeOption} from "@coding-flow/flow-types";

export interface OperatorSelectFieldProps {
    option: NodeOption;
    /** 当前选中值（单选用长度 0/1 的数组表达） */
    value?: number[];
    /** 值变化回调：返回规范化后的 userId 数组 */
    onChange?: (value: number[]) => void;
    /** 字段级校验错误文案（由框架统一校验产出） */
    error?: string;
    disabled?: boolean;
}

const emptyIds: number[] = [];

const toInputText = (ids: number[]): string => (ids.length > 0 ? ids.join(',') : '');

/**
 * 根据可选范围与 maxOperatorCount 适配选人控件：
 * - 无可选范围：文本输入
 * - 最大可选人数为 1：单选（Selector multiple=false）
 * - 其他：多选（Selector），maxOperatorCount 限制最大数量
 */
const OperatorSelector: React.FC<OperatorSelectFieldProps> = (props) => {
    const {option, value = emptyIds, onChange, disabled} = props;
    const operators = option.operators ?? [];
    const maxCount = option.maxOperatorCount ?? -1;
    const isSingle = isSingleOperatorMode(option.maxOperatorCount);

    // 文本输入保留原始输入串，避免输入逗号时被 number[] 规范化立即吞掉
    const [inputText, setInputText] = React.useState(() => toInputText(value));
    React.useEffect(() => {
        const normalizedText = normalizeOperatorIds(inputText).join(',');
        const normalizedValue = value.join(',');
        if (normalizedText !== normalizedValue) {
            setInputText(toInputText(value));
        }
    }, [value]);

    if (operators.length === 0) {
        return (
            <Input
                placeholder={"请输入操作人ID，多个用逗号分隔"}
                value={inputText}
                disabled={disabled}
                onChange={(nextText) => {
                    setInputText(nextText);
                    onChange?.(normalizeOperatorIds(nextText));
                }}
            />
        );
    }

    const options = operators.map(o => ({label: formatOperatorDisplayLabel(o), value: String(o.userId)}));

    return (
        <Selector
            multiple={!isSingle}
            options={options}
            value={value.map(String)}
            disabled={disabled}
            onChange={(selected) => {
                const ids = normalizeOperatorIds(Array.isArray(selected) ? selected : []);
                onChange?.(maxCount >= 0 ? ids.slice(0, maxCount) : ids);
            }}
        />
    );
};

/**
 * 可嵌入的单个操作人字段（受控组件）。
 * 默认内容视图、独立弹框与合并确认弹框共用，控件形态与规则提示只有一个事实来源。
 */
export const OperatorSelectField: React.FC<OperatorSelectFieldProps> = (props) => {
    const {option, error} = props;
    const operators = option.operators ?? [];
    const maxCount = option.maxOperatorCount ?? -1;
    const rangeHint = operators.length > 0
        ? `可选：${operators.map(formatOperatorDisplayLabel).join('、')}`
        : undefined;
    const countHint = maxCount >= 0
        ? (maxCount === 1 ? '（单选）' : `（最多可选 ${maxCount} 人）`)
        : undefined;
    const extra = [rangeHint, countHint].filter(Boolean).join('，');
    return (
        <Form.Item
            label={(
                <>
                    {`${option.name} - 操作人`}
                    <span className="adm-form-item-required-asterisk">*</span>
                </>
            )}
            extra={extra || undefined}
            description={error ? (
                <div role="alert" className="adm-form-item-feedback-error">{error}</div>
            ) : undefined}
        >
            <OperatorSelector {...props}/>
        </Form.Item>
    );
};
