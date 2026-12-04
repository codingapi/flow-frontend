import React from 'react';
import {EventBus} from "@coding-flow/flow-core";
import {useScriptReference} from '@/script-components/provider';

/**
 * 脚本内容更新事件。
 * 某个脚本引用对应的内容被编辑保存后广播，通知所有订阅该引用的实例（如画布与侧边栏）
 * 立即用最新内容刷新。回调签名：(ref: string, content: string) => void
 */
const SCRIPT_UPDATED_EVENT = 'groovy-script-updated';

export interface GroovyScriptLoaderProps {
    /** 流程定义中的脚本引用（key 或正文，由 Provider 解释） */
    value?: string;
    onChange?: (value: string) => void;
    content: React.ComponentType<GroovyScriptLoaderContent>;
}

export interface GroovyScriptLoaderContent {
    /** 脚本引用（保留 scriptKey 名称以兼容既有视图组件） */
    scriptKey: string;
    /** 脚本正文 */
    value?: string;
    onChange?: (value: string) => void;
}

export const GroovyScriptLoader: React.FC<GroovyScriptLoaderProps> = (props) => {

    const provider = useScriptReference();
    const scriptRef = props.value || '';

    const [script, setScript] = React.useState('');

    const ScriptContent = props.content;

    const handleScriptChange = async (currentScript: string) => {
        if (script === currentScript) {
            return;
        }
        // 由 Provider 决定写回流程定义的是 key 还是正文
        const nextRef = await provider.persist(scriptRef, currentScript);
        EventBus.getInstance().emit(SCRIPT_UPDATED_EVENT, nextRef, currentScript);
        setScript(currentScript);
        props.onChange?.(nextRef);
    };

    React.useEffect(() => {
        if (!scriptRef) {
            setScript('');
            return;
        }
        let active = true;
        provider.resolve(scriptRef)
            .then((content) => {
                if (active) setScript(content ?? '');
            })
            .catch(() => {
                if (active) setScript('');
            });
        return () => {
            active = false;
        };
    }, [scriptRef, provider]);

    React.useEffect(() => {
        if (!scriptRef) {
            return;
        }
        const handler = (ref: string, content: string) => {
            if (ref === scriptRef) {
                setScript(content);
            }
        };
        EventBus.getInstance().on(SCRIPT_UPDATED_EVENT, handler);
        return () => {
            EventBus.getInstance().off(SCRIPT_UPDATED_EVENT, handler);
        };
    }, [scriptRef]);

    return (
        <ScriptContent
            scriptKey={scriptRef}
            value={script}
            onChange={handleScriptChange}
        />
    );
};
