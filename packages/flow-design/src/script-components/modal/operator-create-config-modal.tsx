import React from "react";
import { GroovyScriptContent, GroovyScriptModal } from "@/script-components/components/groovy-script-modal";
import { ScriptType } from "@/script-components/typings";
import { GroovyScriptConvertorUtil } from "@coding-flow/flow-core";
import { AdvancedScriptEditor } from "@/script-components/components/advanced-script-editor";
import { OperatorCreatePluginView } from "@/plugins/view/operator-create-view";
import { SCRIPT_DEFAULT_OPERATOR_CREATE } from "@/script-components/default-script";


interface OperatorCreateConfigModalProps {
    /** 是否展示 **/
    open: boolean;
    /** 脚本内容 */
    script: string;
    /** 脚本key */
    metaType: string;
    /** 取消回调 */
    onCancel: () => void;
    /** 确认回调 */
    onConfirm: (script: string) => void;
}


const OperatorCreateConfigContent: React.FC<GroovyScriptContent> = (props) => {

    const isAdvance = GroovyScriptConvertorUtil.isCustomScript(props.script);

    return (
        <>
            {isAdvance && (
                <AdvancedScriptEditor
                    {...props}
                    resetScript={() => {
                        return SCRIPT_DEFAULT_OPERATOR_CREATE;
                    }}
                />
            )}
            {!isAdvance && (
                <OperatorCreatePluginView
                    script={props.script}
                    onChange={props.onChange}
                    action={props.action}
                />
            )}
        </>
    );
}


export const OperatorCreateConfigModal: React.FC<OperatorCreateConfigModalProps> = (props) => {

    return (
        <GroovyScriptModal
            title={"发起人员配置"}
            width={"70%"}
            type={ScriptType.OPERATOR_CREATE}
            variables={[]}
            content={OperatorCreateConfigContent}
            open={props.open}
            onCancel={props.onCancel}
            onConfirm={props.onConfirm}
            metaType={props.metaType}
            script={props.script}
        />
    )
}