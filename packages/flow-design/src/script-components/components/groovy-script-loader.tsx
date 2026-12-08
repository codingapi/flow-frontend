import { getScript } from '@/api/script';
import React from 'react';
import {EventBus} from "@coding-flow/flow-core";

/**
 * 脚本引用：业务对象与前端设计器持有的形态。
 * key 只在流程定义持久化时单独出现；设计器状态始终保留 key + content（新脚本 key 可为空）。
 */
export interface ScriptRef {
    key?: string;
    content?: string;
}

/**
 * 脚本内容更新事件
 * 当某 scriptKey 对应的脚本内容被编辑后广播，通知所有订阅该 key 的实例（如画布与侧边栏）
 * 立即用最新内容刷新，避免因 key 不变而无法感知内容变化。
 * 回调签名：(key: string, content: string) => void
 */
const SCRIPT_UPDATED_EVENT = 'groovy-script-updated';

export interface GroovyScriptLoaderProps {
    // 脚本引用（{key, content}）或历史 key
    value?: string | ScriptRef;
    // 返回脚本引用，由流程定义统一保存；不再按 key 即时保存。
    // antd Form.Item 的 onChange 签名是 (string | ChangeEvent) => void，这里用 any 兼容表单注入。
    onChange?: (value: any) => void;
    content: React.ComponentType<GroovyScriptLoaderContent>;
}


export interface GroovyScriptLoaderContent {
    // script key（新脚本可能为空）
    scriptKey: string;
    // script content
    value?: string;
    // script content on change
    onChange?: (value: string) => void;
}


export const GroovyScriptLoader: React.FC<GroovyScriptLoaderProps> = (props) => {

    const value = props.value;
    const isRef = value !== null && typeof value === 'object';
    const scriptKey = isRef ? ((value as ScriptRef).key || '') : (value || '');
    const refContent = isRef ? (value as ScriptRef).content : undefined;

    const [script, setScript] = React.useState(refContent || '');

    const ScriptContent = props.content;

    const handleScriptChange = (currentScript: string) => {
        if (script === currentScript) {
            return;
        }
        // 只更新前端状态：脚本正文随流程定义一起保存，避免定义里的旧正文覆盖编辑器的新正文
        setScript(currentScript);
        if (scriptKey) {
            EventBus.getInstance().emit(SCRIPT_UPDATED_EVENT, scriptKey, currentScript);
        }
        props.onChange?.({
            key: scriptKey || undefined,
            content: currentScript,
        });
    }

    React.useEffect(() => {
        if (refContent !== undefined) {
            setScript(refContent);
            return;
        }
        if (scriptKey) {
            getScript(scriptKey).then((res: any) => {
                setScript(res.data);
            });
            return;
        }
        setScript('');
    }, [scriptKey, refContent]);

    // 订阅脚本内容更新：当同一 scriptKey 的内容在其他实例被编辑时，立即同步最新内容
    React.useEffect(() => {
        if (!scriptKey) {
            return;
        }
        const handler = (key: string, content: string) => {
            if (key === scriptKey) {
                setScript(content);
            }
        };
        EventBus.getInstance().on(SCRIPT_UPDATED_EVENT, handler);
        return () => {
            EventBus.getInstance().off(SCRIPT_UPDATED_EVENT, handler);
        };
    }, [scriptKey]);

    React.useEffect(() => {
        return () => {
            setScript('');
        };
    }, []);

    return (
        <ScriptContent
            scriptKey={scriptKey}
            value={script}
            onChange={handleScriptChange}
        />
    );
};
