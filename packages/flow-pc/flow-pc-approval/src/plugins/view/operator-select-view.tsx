import React from "react";
import {
    OperatorSelectRecordInfo,
    OperatorSelectViewErrors,
    OperatorSelectViewValue,
    buildStandaloneOperatorSelectionGroups,
    buildOperatorSelectionInitialValue,
    reconcileOperatorSelectionValue,
    toStandaloneOperatorSelectionMap,
    validateOperatorSelectionValue,
} from "@coding-flow/flow-approval-presenter";
import {ViewBindPlugin} from "@coding-flow/flow-core";
import {ResizableModal} from "@/components/flow-approval/components/resizable-modal";
import {message} from "antd";
import {NodeOption} from "@coding-flow/flow-types";
import {OperatorSelectContentSlot} from "@/components/flow-approval/components/operator_select_content_slot";

export interface OperatorSelectViewProps {
    /** 需要指定操作人的节点列表 */
    options: NodeOption[];
    /** 操作人选择结果回调: {nodeId: userId[]}；取消返回 {} */
    onChange: (value: Record<string, number[]>) => void;
    /** 弹框标题，缺省为「请选择操作人」 */
    title?: string;
    /** 弹框说明，用于兜底/批量分组选人时注明分组范围与差异 */
    description?: string;
    /** 当前适用流程记录原始信息（拿不到可为空数组） */
    records?: OperatorSelectRecordInfo[];
}

/**
 * 独立「请选择操作人」弹框。
 * 弹框壳（标题、取消/确定按钮、校验触发）由框架控制，内容区统一走 OperatorSelectViewPluginKey 契约。
 * Issue #351 升级：OperatorSelectViewPluginKey 已改为内容级契约，不再替换整个弹框。
 */
export const OperatorSelectView: React.FC<OperatorSelectViewProps> = (props) => {

    const [visible, setVisible] = React.useState(true);
    const groups = React.useMemo(
        () => buildStandaloneOperatorSelectionGroups(props.options, props.records ?? []),
        [props.options, props.records],
    );
    const initialValue = React.useMemo(
        () => buildOperatorSelectionInitialValue(groups),
        [groups],
    );
    const [value, setValue] = React.useState<OperatorSelectViewValue>(() => initialValue);
    const [errors, setErrors] = React.useState<OperatorSelectViewErrors>({});
    const [errorMessage, setErrorMessage] = React.useState<string | undefined>(undefined);

    React.useEffect(() => {
        setValue((previous) => reconcileOperatorSelectionValue(previous, groups));
        setErrors({});
        setErrorMessage(undefined);
    }, [groups]);

    const handleChange = (nextValue: OperatorSelectViewValue) => {
        setValue(nextValue);
        setErrors({});
        setErrorMessage(undefined);
    };

    const handleOk = () => {
        const validation = validateOperatorSelectionValue(groups, value);
        if (!validation.valid) {
            setErrors(validation.errors);
            setErrorMessage(validation.message);
            if (validation.message) {
                message.error(validation.message);
            }
            return;
        }
        setErrors({});
        setErrorMessage(undefined);
        props.onChange(toStandaloneOperatorSelectionMap(value));
        setVisible(false);
    };

    return (
        <ResizableModal
            title={props.title ?? "请选择操作人"}
            open={visible}
            destroyOnHidden
            onCancel={() => {
                setVisible(false);
                props.onChange({});
            }}
            onOk={handleOk}
        >
            <OperatorSelectContentSlot
                context={{mode: 'standalone'}}
                title={props.title ?? "请选择操作人"}
                description={props.description}
                groups={groups}
                value={value}
                initialValue={initialValue}
                errors={errors}
                errorMessage={errorMessage}
                disabled={false}
                onChange={handleChange}
            />
        </ResizableModal>
    )
}
