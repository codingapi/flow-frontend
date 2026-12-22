import React from "react";
import {
    OperatorSelectViewPlugin,
    OperatorSelectViewPluginKey,
} from "@coding-flow/flow-approval-presenter";
import {ViewBindPlugin} from "@coding-flow/flow-core";
import {OperatorSelectContentView} from "./operator_select_content_view";

/**
 * 操作人选择内容区统一渲染入口：已注册自定义视图时渲染自定义视图，否则渲染默认视图。
 * 独立选人弹框与合并确认弹框共用，保证同一注册点同时作用于两处界面。
 */
export const OperatorSelectContentSlot: React.FC<OperatorSelectViewPlugin> = (props) => {
    const CustomView = ViewBindPlugin.getInstance().get(OperatorSelectViewPluginKey);
    const ContentView = CustomView ?? OperatorSelectContentView;
    return <ContentView {...props} />;
};
