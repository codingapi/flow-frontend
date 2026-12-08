import React from "react";
import {OperatorCreateViewPlugin, VIEW_KEY} from "@/plugins/operator-create-view-type";
import {Button, Form, Select, Space} from "antd";
import {ViewBindPlugin} from "@coding-flow/flow-core";
import {SCRIPT_DEFAULT_OPERATOR_CREATE} from "@/script-components/default-script";
import {GroovyScriptConvertorUtil} from "@coding-flow/flow-core";
import {CodeOutlined, ReloadOutlined} from "@ant-design/icons";
import {useScriptMetaData} from "@/script-components/hooks/use-script-meta-data";

export const OperatorCreatePluginView: React.FC<OperatorCreateViewPlugin> = (props) => {

    const OperatorCreatePluginViewComponent = ViewBindPlugin.getInstance().get(VIEW_KEY);
    const data = useScriptMetaData(props.script);

    if (OperatorCreatePluginViewComponent) {
        return (
            <OperatorCreatePluginViewComponent {...props} />
        );
    }

    return (
        <Form
            initialValues={{
                ...data
            }}
        >
            <Form.Item
                name={"type"}
                label={"类型"}
                tooltip={"选择人员类型"}
            >
                <Select
                    options={[
                        {
                            label: '任意用户',
                            value: 'any',
                        }
                    ]}
                    placeholder={"请选择人员类型"}
                    onChange={(value) => {
                        props.onChange(SCRIPT_DEFAULT_OPERATOR_CREATE);
                    }}
                />
            </Form.Item>
            <Space
                style={{
                    marginTop: 8
                }}
            >
                <Button
                    icon={<CodeOutlined/>}
                    onClick={() => {
                        props.onChange(GroovyScriptConvertorUtil.toCustomScript(props.script));
                    }}
                >
                    高级配置
                </Button>
                <Button
                    icon={<ReloadOutlined/>}
                    danger={true}
                    onClick={() => {
                        // 发起人范围槽位必须使用本槽位默认脚本，不能串用 operator-load（issue #333）
                        props.onChange(SCRIPT_DEFAULT_OPERATOR_CREATE);
                    }}
                >
                    重置脚本
                </Button>
            </Space>
        </Form>
    )
}