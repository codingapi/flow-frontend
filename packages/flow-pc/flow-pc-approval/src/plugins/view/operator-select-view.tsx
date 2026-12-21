import React from "react";
import {normalizeOperatorIds, buildOperatorInitialValues} from "@coding-flow/flow-approval-presenter";
import {OperatorSelectViewPlugin, OperatorSelectViewPluginKey} from "@coding-flow/flow-approval-presenter";
import {ViewBindPlugin} from "@coding-flow/flow-core";
import {ResizableModal} from "@/components/flow-approval/components/resizable-modal";
import {Form, Typography} from "antd";
import {OperatorSelectField} from "@/components/flow-approval/components/operator_select_field";

export const OperatorSelectView: React.FC<OperatorSelectViewPlugin> = (props) => {

    const [visible, setVisible] = React.useState(true);
    const CustomComponent = ViewBindPlugin.getInstance().get(OperatorSelectViewPluginKey);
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
        <ResizableModal
            title={props.title ?? "请选择操作人"}
            open={visible}
            destroyOnHidden
            onCancel={() => {
                setVisible(false);
                props.onChange({});
            }}
            onOk={() => {
                form.submit();
            }}
        >
            {props.description && (
                <Typography.Paragraph type="secondary">
                    {props.description}
                </Typography.Paragraph>
            )}
            <Form
                form={form}
                onFinish={handleFinish}
                layout="vertical"
                initialValues={buildOperatorInitialValues(props.options)}
            >
                {props.options.map(option => (
                    <OperatorSelectField
                        key={option.id}
                        option={option}
                        name={option.id}
                    />
                ))}
            </Form>
        </ResizableModal>
    )
}
