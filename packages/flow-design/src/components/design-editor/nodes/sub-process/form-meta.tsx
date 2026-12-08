import {provideJsonSchemaOutputs, syncVariableTitle,} from '@flowgram.ai/form-materials';
import { FlowScriptMetaType } from "@coding-flow/flow-types";
import {FormMeta, FormRenderProps, ValidateTrigger,} from '@flowgram.ai/fixed-layout-editor';

import {FlowNodeJSON} from '../../typings';
import {useIsSidebar} from '../../hooks';
import {NodeHeader} from "@/components/design-editor/node-components/header";
import {NodePanel} from "@/components/design-editor/node-components/panel";
import {PanelLayout} from "@/components/design-editor/node-components/layout";
import {SubProcessStrategy} from "@/components/design-editor/node-components/strategy/sub-process";
import React from "react";
import {NodeHint} from "@/components/design-editor/node-components/node-hint";
import {ErrorTriggerStrategy} from "@/components/design-editor/node-components/strategy/error-trigger";

export const renderForm = (data: FormRenderProps<FlowNodeJSON['data']>) => {
    const isSidebar = useIsSidebar();
    if (isSidebar) {
        return (
            <NodePanel data={data}>
                <NodeHeader/>
                <PanelLayout>
                    <SubProcessStrategy/>
                    <ErrorTriggerStrategy nodeOnly/>
                </PanelLayout>
            </NodePanel>
        );
    }
    return (
        <NodePanel data={data}>
            <NodeHeader/>
            <NodeHint metaType={FlowScriptMetaType.SUB_PROCESS} fieldName={"SubProcessStrategy.script"}/>
        </NodePanel>
    );
};

export const formMeta: FormMeta<FlowNodeJSON['data']> = {
    render: renderForm,
    validateTrigger: ValidateTrigger.onChange,
    validate: {
        title: ({value}: { value: string }) => (value ? undefined : 'Title is required'),
    },
    effect: {
        title: syncVariableTitle,
        outputs: provideJsonSchemaOutputs,
    },
};
