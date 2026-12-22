import React from "react";
import {
    OperatorSelectViewPlugin,
    OperatorSelectViewValue,
} from "@coding-flow/flow-approval-presenter";
import {Form} from "antd-mobile";
import {OperatorSelectField} from "./operator_select_field";

const hasFieldErrors = (errors: OperatorSelectViewPlugin['errors']): boolean => {
    return Object.values(errors ?? {}).some((groupErrors) => Object.keys(groupErrors).length > 0);
};

/**
 * 移动端默认「请选择操作人」内容视图。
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
                    <strong>{group.title}</strong>
                </div>
            )}
            {group.description && (
                <div className="flow-operator-select-group-description">
                    {group.description}
                </div>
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

    return (
        <div className="flow-operator-select-content">
            {props.description && (
                <div className="flow-operator-select-content-description">{props.description}</div>
            )}
            {errorMessage && !hasFieldErrors(errors) && (
                <div
                    role="alert"
                    className="flow-operator-select-content-error adm-form-item-feedback-error"
                >
                    {errorMessage}
                </div>
            )}
            {/* 独立弹框没有外层 Form，恢复 antd-mobile Form/List 容器与 CSS 变量；合并弹框已在外层 Form 内。 */}
            {props.context.mode === 'standalone' ? (
                <Form layout="vertical">
                    {groupNodes}
                </Form>
            ) : groupNodes}
        </div>
    );
};
