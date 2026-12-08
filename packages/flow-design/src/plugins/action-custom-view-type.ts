import React from "react";
import { DesignViewPluginAction } from "@/plugins/design-view-plugin-action";

export const VIEW_KEY = 'ActionCustomViewPlugin';

export interface ActionCustomViewPlugin {
    // 脚本key 
    metaType: string;
    // 当前的脚本
    value?: string;
    // 脚本更改回掉
    onChange?: (value: string) => void;
    /** 动作控制 **/
    action?: React.Ref<DesignViewPluginAction>;
}