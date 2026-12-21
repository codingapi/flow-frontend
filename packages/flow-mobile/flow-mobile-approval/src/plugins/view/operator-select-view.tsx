import React from "react";
import {normalizeOperatorIds, buildOperatorInitialValues} from "@coding-flow/flow-approval-presenter";
import {OperatorSelectViewPlugin, OperatorSelectViewPluginKey} from "@coding-flow/flow-approval-presenter";
import {ViewBindPlugin} from "@coding-flow/flow-core";
import {Form} from "antd-mobile";
import {PopupModal} from "@coding-flow/flow-mobile-ui";
import {NodeOption} from "@coding-flow/flow-types";
import {OperatorSelectField} from "@/components/flow-approval/components/operator_select_field";

/**
 * 有可选范围时默认全选；存在数量限制时截断到 maxOperatorCount。
 * Selector 的 value 为 string[]，故将共享函数返回的 userId 转为字符串
 */
const buildMobileInitialValues = (options: NodeOption[]): Record<string, string[]> => {
    const values = buildOperatorInitialValues(options);
    return Object.entries(values).reduce<Record<string, string[]>>((acc, [key, val]) => {
        acc[key] = Array.isArray(val) ? val.map(String) : [String(val)];
        return acc;
    }, {});
};

export const OperatorSelectView: React.FC<OperatorSelectViewPlugin> = (props) => {

    const CustomComponent = ViewBindPlugin.getInstance().get(OperatorSelectViewPluginKey);
    const [visible, setVisible] = React.useState(true);
    const [form] = Form.useForm();

    if (CustomComponent) {
        return (
            <CustomComponent
                {...props}
            />
        );
    }

    const handleFinish = (values: any) => {
        const result: Record<string, number[]> = {};
        for (const option of props.options) {
            const ids = normalizeOperatorIds(values[option.id]);
            if (ids.length > 0) {
                result[option.id] = ids;
            }
        }
        props.onChange(result);
        setVisible(false);
    }

    return (
        <PopupModal
            title={props.title ?? "请选择操作人"}
            open={visible}
            onClose={() => {
                setVisible(false);
                props.onChange({});
            }}
            onOk={() => {
                form.submit();
            }}
        >
            {props.description && (
                <div>{props.description}</div>
            )}
            <Form
                form={form}
                layout="vertical"
                onFinish={handleFinish}
                initialValues={buildMobileInitialValues(props.options)}
            >
                {props.options.map(option => (
                    <OperatorSelectField
                        key={option.id}
                        option={option}
                        name={option.id}
                    />
                ))}
            </Form>
        </PopupModal>
    )
}
