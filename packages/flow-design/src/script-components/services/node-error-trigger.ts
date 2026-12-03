import {GroovyScriptConvertorUtil} from "@coding-flow/flow-core";

/**
 *  错误异常处理脚本
 */
export class ErrorTriggerScriptUtils {

    public static setNode(node:{label:string,value:string}){
        return `// @SCRIPT_TITLE 回退至${node.label}
// @SCRIPT_META {"type":"node","node":"${node.value}"} 
def run(request){ 
    return '${node.value}';
}`
    };

    /**
     * 异常提示（issue #296）
     *
     * 不跳转、不兜底，提交时阻断并把文案交给业务层展示。
     * 文案需要转义反斜杠、单引号与换行，避免生成的 Groovy 脚本语法错误；
     * 同时写入 SCRIPT_META，保证再次打开配置时输入框能回显原文案。
     */
    public static setPrompt(message: string) {
        const raw = message || '';
        const text = raw
            .replace(/\\/g, '\\\\')
            .replace(/'/g, "\\'")
            .replace(/\r?\n/g, '\\n');
        const meta = JSON.stringify({type: 'prompt', message: raw});
        return `// @SCRIPT_TITLE 异常提示
// @SCRIPT_META ${meta} 
def run(request){ 
    return [type:'prompt', message:'${text}']
}`
    };

    /**
     * 判断脚本是否为异常提示（issue #296）
     *
     * 兼容「高级配置」手写脚本：这类脚本可能没有 SCRIPT_META.type，
     * 只能从返回值 `[type:'prompt', message:'...']` 识别。
     */
    public static isPromptScript(script: string): boolean {
        return /type\s*:\s*['"]prompt['"]/.test(script || '');
    }

    /**
     * 解析异常提示文案（issue #296）
     *
     * 优先读 SCRIPT_META.message（设计器生成的新脚本），
     * 其次从脚本正文提取，兼容历史脚本与「高级配置」手写的脚本。
     */
    public static getPromptMessage(script: string): string {
        const meta = GroovyScriptConvertorUtil.getScriptMeta(script);
        if (meta) {
            try {
                const data = JSON.parse(meta);
                if (data && typeof data.message === 'string') {
                    return data.message;
                }
            } catch (e) {
                // 元数据非法时退化为正文解析
            }
        }
        const match = (script || '').match(/message\s*:\s*(['"])((?:\\[\s\S]|(?!\1)[^\\])*)\1/);
        if (match) {
            return match[2]
                .replace(/\\n/g, '\n')
                .replace(/\\'/g, "'")
                .replace(/\\\\/g, '\\');
        }
        return '';
    }

}
