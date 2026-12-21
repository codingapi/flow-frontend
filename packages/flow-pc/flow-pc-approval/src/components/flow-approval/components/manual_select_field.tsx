import React from "react";
import {Form, Select} from "antd";
import {NodeOption} from "@coding-flow/flow-types";

interface ManualNodeSelectInputProps {
    options: NodeOption[];
    value?: string;
    onChange?: (value?: string) => void;
    onValueChange?: (value: string) => void;
}

/**
 * Form.Item 直接子组件：接收表单注入的 value / onChange，
 * 同时在用户选择变化时向合并弹框回调，用于二次预检刷新下游选人字段。
 */
const ManualNodeSelectInput: React.FC<ManualNodeSelectInputProps> = (props) => {
    return (
        <Select
            value={props.value}
            placeholder={"请选择下级节点走向"}
            options={props.options.map(item => ({
                value: item.id,
                label: item.name
            }))}
            onChange={(value) => {
                props.onChange?.(value);
                props.onValueChange?.(value ?? '');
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
            rules={[{required: true, message: '请选择下级节点'}]}
        >
            <ManualNodeSelectInput options={options} onValueChange={onValueChange}/>
        </Form.Item>
    );
};
