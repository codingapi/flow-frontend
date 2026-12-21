import React from "react";
import {Form, Selector} from "antd-mobile";
import {NodeOption} from "@coding-flow/flow-types";
import {normalizeManualNodeId} from "@coding-flow/flow-approval-presenter";

interface ManualNodeSelectInputProps {
    options: NodeOption[];
    value?: unknown;
    onChange?: (value: string[]) => void;
    onValueChange?: (value: string) => void;
}

/**
 * Form.Item 直接子组件：Selector 单选仍以数组作为表单值，
 * 回调给合并弹框时统一归一化为分支 id 字符串，避免过期数组值泄漏。
 */
const ManualNodeSelectInput: React.FC<ManualNodeSelectInputProps> = (props) => {
    const selected = normalizeManualNodeId(props.value);
    return (
        <Selector
            multiple={false}
            options={props.options.map((option) => ({
                label: option.name,
                value: option.id,
            }))}
            value={selected ? [selected] : []}
            onChange={(value) => {
                const next = Array.isArray(value) ? value.map(String) : [];
                props.onChange?.(next);
                props.onValueChange?.(normalizeManualNodeId(next));
            }}
        />
    );
};

export interface ManualSelectFieldProps {
    options: NodeOption[];
    /** 表单字段名，缺省 manualNodeId */
    name?: string;
    /** 人工分支选择变化回调（合并弹框用于同弹框内刷新下游选人字段） */
    onValueChange?: (value: string) => void;
}

/**
 * 可嵌入的「下级节点」必填字段。
 * 独立 ManualView 与合并确认弹框共用，保证必填校验与选项展示一致。
 */
export const ManualSelectField: React.FC<ManualSelectFieldProps> = (props) => {
    const {options, name = 'manualNodeId', onValueChange} = props;
    return (
        <Form.Item
            name={name}
            label={"下级节点"}
            required
            rules={[
                {required: true, message: '请选择下级节点'},
                {
                    validator: (_: any, value: any) => {
                        return normalizeManualNodeId(value)
                            ? Promise.resolve()
                            : Promise.reject(new Error('请选择下级节点'));
                    }
                }
            ]}
        >
            <ManualNodeSelectInput options={options} onValueChange={onValueChange}/>
        </Form.Item>
    );
};
