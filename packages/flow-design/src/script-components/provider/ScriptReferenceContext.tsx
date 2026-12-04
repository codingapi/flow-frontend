import React, {createContext, useContext, useMemo} from 'react';
import {KeyModeProvider} from './KeyModeProvider';
import {InlineModeProvider} from './InlineModeProvider';
import type {ScriptReferenceMode, ScriptReferenceProvider} from './types';

export interface ScriptReferenceConfig {
    /** key（默认）或 inline */
    mode?: ScriptReferenceMode;
    /** 接入方自定义实现，优先于 mode */
    provider?: ScriptReferenceProvider;
}

const ScriptReferenceScopeContext = createContext<ScriptReferenceProvider | null>(null);
const defaultKeyProvider = new KeyModeProvider();
let configuredProvider: ScriptReferenceProvider | null = null;

/**
 * 应用构建/初始化时注入脚本引用配置（全局默认）。
 * 后端通过 flow.script.ref-mode 选择对应实现，前后端由接入方保持一致。
 */
export function configureScriptReference(config: ScriptReferenceConfig = {}): ScriptReferenceProvider {
    configuredProvider = createProvider(config);
    return configuredProvider;
}

/** 重置为默认 key 模式，主要供测试使用。 */
export function resetScriptReference(): void {
    configuredProvider = null;
}

export function getScriptReferenceProvider(): ScriptReferenceProvider {
    return configuredProvider ?? defaultKeyProvider;
}

export function useScriptReference(): ScriptReferenceProvider {
    return useContext(ScriptReferenceScopeContext) ?? getScriptReferenceProvider();
}

/** 局部作用域配置，允许同一应用内不同设计器实例使用不同形态。 */
export const ScriptReferenceScope: React.FC<React.PropsWithChildren<{
    config?: ScriptReferenceConfig;
}>> = ({config, children}) => {
    const provider = useMemo(
        () => config ? createProvider(config) : getScriptReferenceProvider(),
        [config?.mode, config?.provider],
    );
    return <ScriptReferenceScopeContext.Provider value={provider}>{children}</ScriptReferenceScopeContext.Provider>;
};

function createProvider(config: ScriptReferenceConfig): ScriptReferenceProvider {
    if (config.provider) return config.provider;
    return config.mode === 'inline' ? new InlineModeProvider() : new KeyModeProvider();
}
