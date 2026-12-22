import React from "react";
import {normalizeOperatorIds, isSingleOperatorMode} from "@coding-flow/flow-approval-presenter";
import {Input, Radio, Select} from "antd";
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
 * - 最大可选人数为 1：单选（Radio.Group）
 * - 其他：多选（Select multiple），maxOperatorCount 限制最大数量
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
                onChange={(event) => {
                    const nextText = event.target.value;
                    setInputText(nextText);
                    onChange?.(normalizeOperatorIds(nextText));
                }}
            />
        );
    }

    const options = operators.map(o => ({label: `${o.name}(${o.userId})`, value: o.userId}));

    if (isSingle) {
        return (
            <Radio.Group
                options={options}
                value={value[0]}
                disabled={disabled}
                onChange={(event) => {
                    const raw = event.target.value;
                    if (raw == null || raw === '') {
                        onChange?.([]);
                        return;
                    }
                    onChange?.([Number(raw)]);
                }}
            />
        );
    }

    return (
        <Select
            mode="multiple"
            maxCount={maxCount > 1 ? maxCount : undefined}
            value={value}
            disabled={disabled}
            placeholder="请选择操作人"
            optionFilterProp="label"
            options={options}
            onChange={(values) => {
                const ids = normalizeOperatorIds(values);
                onChange?.(maxCount > 1 ? ids.slice(0, maxCount) : ids);
            }}
        />
    );
};

/**
 * 可嵌入的单个操作人字段（受控组件）。
 *
 * 默认内容视图、独立弹框与合并确认弹框共用本组件，控件形态、范围提示与数量提示
 * 只有一个事实来源；必填/上限/候选范围校验由框架统一执行并通过 error 回传。
 */
export const OperatorSelectField: React.FC<OperatorSelectFieldProps> = (props) => {
    const {option, error} = props;
    const operators = option.operators ?? [];
    const maxCount = option.maxOperatorCount ?? -1;
    const rangeHint = operators.length > 0
        ? `可选：${operators.map(o => `${o.name}(${o.userId})`).join('、')}`
        : undefined;
    const countHint = maxCount >= 0
        ? (maxCount === 1 ? '（单选）' : `（最多可选 ${maxCount} 人）`)
        : undefined;
    const extra = [rangeHint, countHint].filter(Boolean).join('，');
    return (
        <div className="flow-operator-select-field">
            <div className="flow-operator-select-field-label">{`${option.name} - 操作人`}</div>
            <OperatorSelector {...props}/>
            {extra && (
                <div className="flow-operator-select-field-extra">{extra}</div>
            )}
            {error && (
                <div role="alert" className="flow-operator-select-field-error">{error}</div>
            )}
        </div>
    );
};
