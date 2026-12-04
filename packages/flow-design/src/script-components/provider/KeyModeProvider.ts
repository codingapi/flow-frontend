import * as scriptApi from '@/api/script';
import type {ScriptApi, ScriptCompileResult, ScriptReferenceProvider} from './types';

const defaultApi: ScriptApi = {
    getScript: (key) => scriptApi.getScript(key),
    save: (body) => scriptApi.save(body),
    compile: (body) => scriptApi.compile(body),
    getMetadata: (key) => scriptApi.getMetadata(key),
};

/** 默认实现：流程定义保存脚本 key，行为与既有设计器一致。 */
export class KeyModeProvider implements ScriptReferenceProvider {
    readonly mode = 'key' as const;

    private readonly api: ScriptApi;

    constructor(api: ScriptApi = defaultApi) {
        this.api = api;
    }

    async resolve(ref: string): Promise<string> {
        if (!ref) return '';
        const response = await this.api.getScript(ref);
        return response?.data ?? '';
    }

    async persist(ref: string, content: string): Promise<string> {
        await this.api.save({key: ref, script: content});
        return ref;
    }

    async compile(content: string): Promise<ScriptCompileResult> {
        const response = await this.api.compile({script: content});
        return {success: !!response?.success, message: response?.message};
    }

    async metadata(ref: string): Promise<Record<string, unknown>> {
        if (!ref) return {};
        const response = await this.api.getMetadata(ref);
        return response?.data ?? {};
    }
}
