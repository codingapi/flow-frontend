import {describe, expect, it} from '@rstest/core';
import {
    SCRIPT_DEFAULT_CUSTOM,
    SCRIPT_DEFAULT_ERROR_TRIGGER,
    SCRIPT_DEFAULT_NODE_TITLE,
    SCRIPT_DEFAULT_OPERATOR_CREATE,
    SCRIPT_DEFAULT_OPERATOR_LOAD,
    SCRIPT_DEFAULT_ROUTER,
    SCRIPT_DEFAULT_SUB_PROCESS,
    SCRIPT_DEFAULT_SUB_PROCESS_RESULT,
    SCRIPT_DEFAULT_TRIGGER,
} from '@/script-components/default-script';

/**
 * 前后端默认脚本一致性（issue #333 / #337）。
 * 这里的断言值与后端 ScriptDefaultConstants 逐字节一致；
 * 修改任一侧默认脚本时必须同步更新本测试。
 */
describe('default script alignment', () => {
    const allDefaults: Record<string, string> = {
        SCRIPT_DEFAULT_OPERATOR_CREATE,
        SCRIPT_DEFAULT_OPERATOR_LOAD,
        SCRIPT_DEFAULT_NODE_TITLE,
        SCRIPT_DEFAULT_ERROR_TRIGGER,
        SCRIPT_DEFAULT_CUSTOM,
        SCRIPT_DEFAULT_ROUTER,
        SCRIPT_DEFAULT_TRIGGER,
        SCRIPT_DEFAULT_SUB_PROCESS,
        SCRIPT_DEFAULT_SUB_PROCESS_RESULT,
    };

    it('should not contain trailing whitespace', () => {
        Object.values(allDefaults).forEach((content) => {
            content.split('\n').forEach((line) => {
                expect(line).toBe(line.replace(/\s+$/, ''));
            });
        });
    });

    it('should use any-user semantics for operator-create', () => {
        expect(SCRIPT_DEFAULT_OPERATOR_CREATE).toContain('// @SCRIPT_TITLE 任意用户');
        expect(SCRIPT_DEFAULT_OPERATOR_CREATE).toContain('// @SCRIPT_META {"type":"any"}');
        expect(SCRIPT_DEFAULT_OPERATOR_CREATE).not.toBe(SCRIPT_DEFAULT_OPERATOR_LOAD);
    });

    it('should keep operator-load as creator semantics', () => {
        expect(SCRIPT_DEFAULT_OPERATOR_LOAD).toContain('// @SCRIPT_TITLE 流程创建者');
        expect(SCRIPT_DEFAULT_OPERATOR_LOAD).toContain('getCreatedOperatorKey()');
    });

    it('should use backend node-title copy', () => {
        expect(SCRIPT_DEFAULT_NODE_TITLE).toContain('// @SCRIPT_TITLE 你有一条待办');
        expect(SCRIPT_DEFAULT_NODE_TITLE).toContain("return '你有一条待办'");
        expect(SCRIPT_DEFAULT_NODE_TITLE).not.toContain('您有一条待办消息');
    });

    it('should keep error-trigger meta without message', () => {
        expect(SCRIPT_DEFAULT_ERROR_TRIGGER).toContain('// @SCRIPT_META {"type":"prompt"}');
        expect(SCRIPT_DEFAULT_ERROR_TRIGGER).toContain("return [type:'prompt', message:");
    });
});