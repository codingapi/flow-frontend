import {describe, expect, it} from '@rstest/core';
import {GroovyScriptConvertorUtil} from '@coding-flow/flow-core';
import {ErrorTriggerScriptUtils} from '@/script-components/services/node-error-trigger';
import {
    DEFAULT_ERROR_TRIGGER_MESSAGE,
    SCRIPT_DEFAULT_ERROR_TRIGGER
} from '@/script-components/default-script';

/**
 * 异常触发脚本（issue #296）
 *
 * 默认行为从「回退至开始节点」改为「异常提示」：不推进流程，提交时由后端阻断并返回文案。
 */
describe('ErrorTriggerScriptUtils', () => {

    it('默认异常触发脚本应为异常提示，而不是回退开始节点', () => {
        const meta = JSON.parse(GroovyScriptConvertorUtil.getScriptMeta(SCRIPT_DEFAULT_ERROR_TRIGGER) as string);

        expect(meta.type).toBe('prompt');
        expect(SCRIPT_DEFAULT_ERROR_TRIGGER).toContain(DEFAULT_ERROR_TRIGGER_MESSAGE);
        expect(SCRIPT_DEFAULT_ERROR_TRIGGER).not.toContain('getStartNode');
    });

    it('setPrompt 应生成可被设计器回显的提示脚本', () => {
        const script = ErrorTriggerScriptUtils.setPrompt('当前节点没有可用审批人');
        const meta = JSON.parse(GroovyScriptConvertorUtil.getScriptMeta(script) as string);

        expect(meta.type).toBe('prompt');
        expect(script).toContain('def run');
        expect(script).toContain("type:'prompt'");
        expect(script).toContain('当前节点没有可用审批人');
    });

    it('setPrompt 应转义单引号与换行，避免生成的 Groovy 脚本语法错误', () => {
        const script = ErrorTriggerScriptUtils.setPrompt("流程'卡住'\n请检查");

        expect(script).toContain("\\'");
        expect(script).toContain('\\n');
        // 文案中的换行不能变成脚本换行
        expect(script.split('\n').length).toBeLessThan(10);
    });

    it('setPrompt 返回空文案时仍生成合法的提示脚本', () => {
        const script = ErrorTriggerScriptUtils.setPrompt('');

        expect(script).toContain("type:'prompt'");
        expect(script).toContain("message:''");
    });

    it('setPrompt 应把文案写入元数据，保证重新打开时能回显', () => {
        const script = ErrorTriggerScriptUtils.setPrompt("流程'卡住'，请联系管理员");
        const meta = JSON.parse(GroovyScriptConvertorUtil.getScriptMeta(script) as string);

        expect(meta.type).toBe('prompt');
        expect(meta.message).toBe("流程'卡住'，请联系管理员");
        expect(ErrorTriggerScriptUtils.getPromptMessage(script)).toBe("流程'卡住'，请联系管理员");
    });

    it('getPromptMessage 应兼容未写元数据的历史脚本与手写脚本', () => {
        const legacy = `// @SCRIPT_TITLE 异常提示
// @SCRIPT_META {"type":"prompt"}
def run(request){
    return [type:'prompt', message:'没有可用审批人']
}`;

        expect(ErrorTriggerScriptUtils.getPromptMessage(legacy)).toBe('没有可用审批人');
        expect(ErrorTriggerScriptUtils.getPromptMessage('')).toBe('');
    });

    it('默认异常触发脚本应能回显默认文案', () => {
        expect(ErrorTriggerScriptUtils.getPromptMessage(SCRIPT_DEFAULT_ERROR_TRIGGER))
            .toBe(DEFAULT_ERROR_TRIGGER_MESSAGE);
    });
});
