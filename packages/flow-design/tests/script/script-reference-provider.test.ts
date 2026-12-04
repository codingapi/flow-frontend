import {describe, expect, it} from '@rstest/core';
import {
    configureScriptReference,
    getScriptReferenceProvider,
    resetScriptReference,
} from '@/script-components/provider';
import {KeyModeProvider} from '@/script-components/provider/KeyModeProvider';
import {InlineModeProvider} from '@/script-components/provider/InlineModeProvider';

const noopApi = {
    getScript: async () => ({data: ''}),
    save: async () => ({}),
    compile: async () => ({success: true}),
    getMetadata: async () => ({data: {}}),
};

describe('ScriptReferenceProvider', () => {
    it('key 模式：resolve 读取正文，persist 返回原引用', async () => {
        const calls: any[] = [];
        const provider = new KeyModeProvider({
            ...noopApi,
            getScript: async (key) => {
                calls.push(['get', key]);
                return {data: 'def run(x){ true }'};
            },
            save: async (body) => {
                calls.push(['save', body]);
                return {};
            },
        });

        expect(provider.mode).toBe('key');
        expect(await provider.resolve('KEY-1')).toBe('def run(x){ true }');
        expect(await provider.persist('KEY-1', 'NEW')).toBe('KEY-1');
        expect(calls).toEqual([
            ['get', 'KEY-1'],
            ['save', {key: 'KEY-1', script: 'NEW'}],
        ]);
    });

    it('inline 模式：persist 返回正文且不发存储请求', async () => {
        let saved = false;
        const provider = new InlineModeProvider({
            ...noopApi,
            save: async () => {
                saved = true;
                return {};
            },
        });
        const content = 'def run(x){ return true }';

        expect(provider.mode).toBe('inline');
        expect(await provider.resolve(content)).toBe(content);
        expect(await provider.persist('ignored', content)).toBe(content);
        expect(saved).toBe(false);
        expect(await provider.metadata(content)).toEqual({});
    });

    it('上下文配置：默认 key，可按应用配置切换 inline', () => {
        resetScriptReference();
        expect(getScriptReferenceProvider().mode).toBe('key');

        configureScriptReference({mode: 'inline'});
        expect(getScriptReferenceProvider().mode).toBe('inline');

        configureScriptReference({mode: 'key'});
        expect(getScriptReferenceProvider().mode).toBe('key');
        resetScriptReference();
    });
});
