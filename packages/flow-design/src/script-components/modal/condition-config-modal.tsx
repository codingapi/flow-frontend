import React from "react";
import { GroovyVariableMapping, ScriptType } from "@/script-components/typings";
import { GroovyScriptContent, GroovyScriptModal } from "@/script-components/components/groovy-script-modal";
import { GroovyScriptConvertorUtil } from "@coding-flow/flow-core";
import { AdvancedScriptEditor } from "@/script-components/components/advanced-script-editor";
import { SCRIPT_DEFAULT_CONDITION } from "@/script-components/default-script";
import { ConditionPluginView } from "@/plugins/view/condition-view";

export interface ConditionConfigModalProps {
    /** 是否展示 **/
    open: boolean;
     /** 脚本内容 */
    script: string;
    /** 脚本key */
    metaType: string;
    /** 表单字段（用于动态生成变量） */
    variables?: GroovyVariableMapping[];
    /** 取消回调 */
    onCancel: () => void;
    /** 确认回调 */
    onConfirm: (script: string) => void;
}



const ConditionConfigContent: React.FC<GroovyScriptContent> = (props) => {
    const isAdvance = GroovyScriptConvertorUtil.isCustomScript(props.script);

    return (
        <>
            {isAdvance && (
                <AdvancedScriptEditor
                    {...props}
                    resetScript={() => {
                        return SCRIPT_DEFAULT_CONDITION;
                    }}
                />
            )}
            {!isAdvance && (
                <ConditionPluginView {...props} />
            )}
        </>
    );
}

export const ConditionConfigModal: React.FC<ConditionConfigModalProps> = (props) => {
    return (
        <GroovyScriptModal
            type={ScriptType.CONDITION}
            open={props.open}
            script={props.script}
            variables={props.variables || []}
            onConfirm={props.onConfirm}
            onCancel={props.onCancel}
            title="条件配置"
            width={"70%"}
            content={ConditionConfigContent}
            metaType={props.metaType}
        />
    );
}