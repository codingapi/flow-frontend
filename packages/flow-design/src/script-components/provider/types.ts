/**
 * 脚本引用形态。
 * key    —— 流程定义保存脚本 key，正文由后端脚本仓储提供（默认，兼容既有数据）。
 * inline —— 流程定义直接保存脚本正文，不落脚本库。
 */
export type ScriptReferenceMode = 'key' | 'inline';

export interface ScriptCompileResult {
    success: boolean;
    message?: string;
}

/**
 * 设计器与脚本存储之间的端口。组件只通过它读写「脚本引用」，
 * 不知道引用是 key 还是正文；后端由业务实现方决定存储形态，前端由应用侧注入配置。
 */
export interface ScriptReferenceProvider {
    readonly mode: ScriptReferenceMode;

    /** 引用 -> 可编辑的脚本正文 */
    resolve(ref: string): Promise<string>;

    /** 保存正文，返回写回流程定义的引用 */
    persist(ref: string, content: string): Promise<string>;

    compile(content: string): Promise<ScriptCompileResult>;

    metadata(ref: string): Promise<Record<string, unknown>>;
}

/** 后端脚本 API 适配层，构造注入以便离线与单元测试替换。 */
export interface ScriptApi {
    getScript(key: string): Promise<any>;
    save(body: any): Promise<any>;
    compile(body: any): Promise<any>;
    getMetadata(key: string): Promise<any>;
}
