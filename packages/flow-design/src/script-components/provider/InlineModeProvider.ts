import * as scriptApi from '@/api/script';
import type {ScriptApi, ScriptCompileResult, ScriptReferenceProvider} from './types';

const compileOnlyApi: ScriptApi = {
    getScript: async () => ({data: ''}),
    save: async () => ({}),
    compile: (body) => scriptApi.compile(body),
    getMetadata: async () => ({data: {}}),
};

/**
 * 正文模式：流程定义直接保存脚本正文。
 * 不发起任何脚本存储请求；编译接口与存储无关，仍走后端编译能力。
 */
export class InlineModeProvider implements ScriptReferenceProvider {
    readonly mode = 'inline' as const;

    private readonly api: ScriptApi;

    constructor(api: ScriptApi = compileOnlyApi) {
        this.api = api;
    }

    async resolve(ref: string): Promise<string> {
        return ref ?? '';
    }

    async persist(ref: string, content: string): Promise<string> {
        return content;
    }

    async compile(content: string): Promise<ScriptCompileResult> {
        const response = await this.api.compile({script: content});
        return {success: !!response?.success, message: response?.message};
    }

    async metadata(ref: string): Promise<Record<string, unknown>> {
        return {};
    }
}
