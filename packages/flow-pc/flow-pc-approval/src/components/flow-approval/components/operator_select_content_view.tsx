import React from "react";
import {Form, Space, Typography} from "antd";
import {
    OperatorSelectViewPlugin,
    OperatorSelectViewValue,
} from "@coding-flow/flow-approval-presenter";
import {OperatorSelectField} from "./operator_select_field";

const hasFieldErrors = (errors: OperatorSelectViewPlugin['errors']): boolean => {
    return Object.values(errors ?? {}).some((groupErrors) => Object.keys(groupErrors).length > 0);
};

/**
 * PC 默认「请选择操作人」内容视图。
 *
 * 与自定义视图使用同一份 OperatorSelectViewPlugin 契约，可被宿主直接复用；
 * 只负责默认文案、布局与受控字段渲染，校验/默认值/提交适配均由框架完成。
 */
export const OperatorSelectContentView: React.FC<OperatorSelectViewPlugin> = (props) => {
    const {groups, value, errors, errorMessage, disabled, onChange} = props;

    const updateOption = (
        groupKey: string,
        optionId: string,
        nextIds: number[],
    ) => {
        const nextValue: OperatorSelectViewValue = {
            ...value,
            [groupKey]: {
                ...(value[groupKey] ?? {}),
                [optionId]: nextIds,
            },
        };
        onChange(nextValue);
    };

    const groupNodes = groups.map((group) => (
        <div key={group.key} className="flow-operator-select-group">
            {group.title && (
                <div className="flow-operator-select-group-title">
                    <Typography.Text strong>{group.title}</Typography.Text>
                </div>
            )}
            {group.description && (
                <Typography.Paragraph className="flow-operator-select-group-description">
                    {group.description}
                </Typography.Paragraph>
            )}
            {group.options.map((option) => (
                <OperatorSelectField
                    key={option.id}
                    option={option}
                    value={value[group.key]?.[option.id] ?? []}
                    error={errors[group.key]?.[option.id]}
                    disabled={disabled}
                    onChange={(nextIds) => updateOption(group.key, option.id, nextIds)}
                />
            ))}
        </div>
    ));

    // 与改造前合并确认弹框一致：分组之间使用 Space 16px 间距；独立弹框仅一组无需额外间距。
    const spacedGroups = groups.length > 1
        ? <Space direction="vertical" size="middle">{groupNodes}</Space>
        : groupNodes;

    return (
        <div className="flow-operator-select-content">
            {props.description && (
                <Typography.Paragraph
                    type="secondary"
                    className="flow-operator-select-content-description"
                >
                    {props.description}
                </Typography.Paragraph>
            )}
            {errorMessage && !hasFieldErrors(errors) && (
                <div role="alert" className="flow-operator-select-content-error">
                    <Typography.Text type="danger">{errorMessage}</Typography.Text>
                </div>
            )}
            {props.context.mode === 'standalone' ? (
                <Form layout="vertical">
                    {spacedGroups}
                </Form>
            ) : spacedGroups}
        </div>
    );
};
