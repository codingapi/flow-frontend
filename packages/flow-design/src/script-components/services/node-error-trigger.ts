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
     * 文案需要转义反斜杠、单引号与换行，避免生成的 Groovy 脚本语法错误。
     */
    public static setPrompt(message: string) {
        const text = (message || '')
            .replace(/\\/g, '\\\\')
            .replace(/'/g, "\\'")
            .replace(/\r?\n/g, '\\n');
        return `// @SCRIPT_TITLE 异常提示
// @SCRIPT_META {"type":"prompt"} 
def run(request){ 
    return [type:'prompt', message:'${text}']
}`
    };

}
