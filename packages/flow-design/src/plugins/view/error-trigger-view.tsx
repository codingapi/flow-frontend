import React from "react";
import {GroovyScriptConvertorUtil} from "@coding-flow/flow-core";
import {Button, Form, Input, Select, Space} from "antd";
import {CodeOutlined, ReloadOutlined} from "@ant-design/icons";
import {ErrorTriggerViewPlugin, VIEW_KEY} from "@/plugins/error-trigger-view-type";
import {ViewBindPlugin} from "@coding-flow/flow-core";
import {
    DEFAULT_ERROR_TRIGGER_MESSAGE,
    SCRIPT_DEFAULT_ERROR_TRIGGER
} from "@/script-components/default-script";
import {useNodeRouterManager} from "@/components/design-panel/hooks/use-node-router-manager";
import {useNodeRenderContext} from "@/components/design-editor/hooks/use-node-render-context";
import {ErrorTriggerScriptUtils} from "@/script-components/services/node-error-trigger";
import {useScriptMetaData} from "@/script-components/hooks/use-script-meta-data";
import styles from "./error_trigger_view.module.scss";

/**
 * 异常配置视图
 * <p>
 * 支持三种处理方式（issue #296）：跳转节点、跳转用户（暂未开放）、异常提示。
 * 异常提示不会推进流程，提交时由后端阻断并把文案返回给用户。
 *
 * @param props
 * @constructor
 */
export const ErrorTriggerPluginView: React.FC<ErrorTriggerViewPlugin> = (props) => {
    const ErrorTriggerPluginViewComponent = ViewBindPlugin.getInstance().get(VIEW_KEY);

    const nodeRouterManager = useNodeRouterManager();
    const {node} = useNodeRenderContext();
    const data = useScriptMetaData(props.script);

    const mappingData = nodeRouterManager.mapping(data);

    const [type, setType] = React.useState<string>(mappingData.type || 'node');
    const [message, setMessage] = React.useState<string>(mappingData.message || '');

    // 脚本被外部替换（高级配置 / 重置）时同步表单展示，避免视图状态与脚本不一致
    React.useEffect(() => {
        setType(mappingData.type || 'node');
        setMessage(mappingData.message || '');
    }, [props.script]);

    if (ErrorTriggerPluginViewComponent) {
        return (
            <ErrorTriggerPluginViewComponent {...props} />
        );
    }

    return (
        <div>
            <Form
                initialValues={{
                    ...mappingData
                }}
            >
                {!props.nodeOnly && (
                    <Form.Item name={"type"} label={"异常处理"}>
                        <Select
                            options={[
                                {label: '跳转节点', value: 'node'},
                                {label: '跳转用户', value: 'user'},
                                {label: '异常提示', value: 'prompt'},
                            ]}
                            onChange={(value) => {
                                setType(value);
                                if (value === 'prompt') {
                                    props.onChange(ErrorTriggerScriptUtils.setPrompt(
                                        message || DEFAULT_ERROR_TRIGGER_MESSAGE));
                                }
                            }}
                        />
                    </Form.Item>
                )}

                {(props.nodeOnly || type === "node") && (
                    <Form.Item
                        name={"node"}
                        label={"指定节点"}
                    >
                        <Select
                            options={nodeRouterManager.getBackNodes(node.id)}
                            onChange={(value, option) => {
                                const script = ErrorTriggerScriptUtils.setNode(option as any);
                                props.onChange(script);
                            }}
                        />
                    </Form.Item>
                )}

                {!props.nodeOnly && type === "prompt" && (
                    <Form.Item label={"提示信息"}>
                        <Input.TextArea
                            value={message}
                            rows={3}
                            placeholder={DEFAULT_ERROR_TRIGGER_MESSAGE}
                            onChange={(event) => {
                                const value = event.target.value;
                                setMessage(value);
                                props.onChange(ErrorTriggerScriptUtils.setPrompt(value));
                            }}
                        />
                    </Form.Item>
                )}

                {!props.nodeOnly && type === "user" && (
                    <div>选择人员:暂不支持</div>
                )}
            </Form>

            <Space className={styles.actions}>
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
                        props.onChange(SCRIPT_DEFAULT_ERROR_TRIGGER);
                    }}
                >
                    重置脚本
                </Button>
            </Space>
        </div>
    );
}
