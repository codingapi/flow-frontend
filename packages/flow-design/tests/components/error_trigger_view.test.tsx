import {describe, expect, it, rs} from '@rstest/core';
import {render, screen} from '@testing-library/react';
import React from 'react';

// antd 的响应式栅格 / 虚拟滚动在 jsdom 下依赖浏览器 API
if (!window.matchMedia) {
    window.matchMedia = ((query: string) => ({
        matches: false,
        media: query,
        onchange: null,
        addListener: () => undefined,
        removeListener: () => undefined,
        addEventListener: () => undefined,
        removeEventListener: () => undefined,
        dispatchEvent: () => false,
    })) as any;
}

if (!(globalThis as any).ResizeObserver) {
    (globalThis as any).ResizeObserver = class {
        observe() {
        }

        unobserve() {
        }

        disconnect() {
        }
    };
}

/**
 * 设计器「异常配置」视图（issue #296）
 *
 * 异常处理方式必须是三种：跳转节点 / 跳转用户（未开放）/ 异常提示。
 * 仅支持前两种时，业务无法在流程设计阶段配置「取不到审批人时阻断并提示」。
 */
rs.mock('@/components/design-panel/hooks/use-node-router-manager', () => ({
    useNodeRouterManager: () => ({
        mapping: (data: any) => data,
        getBackNodes: () => [{label: '开始节点', value: 'start'}],
    }),
}));

rs.mock('@/components/design-editor/hooks/use-node-render-context', () => ({
    useNodeRenderContext: () => ({node: {id: 'node-1'}}),
}));

import {
    ERROR_TRIGGER_TYPE_OPTIONS,
    ErrorTriggerPluginView
} from '@/plugins/view/error-trigger-view';

const renderView = (script: string) => {
    const onChange = rs.fn();
    const result = render(
        <ErrorTriggerPluginView
            type={'ERROR_TRIGGER' as any}
            script={script}
            variables={[]}
            onChange={onChange}
        />
    );
    return {onChange, ...result};
};

describe('异常配置视图', () => {

    it('异常处理方式应包含「异常提示」', () => {
        const values = ERROR_TRIGGER_TYPE_OPTIONS.map(item => item.value);

        expect(values).toEqual(['node', 'user', 'prompt']);
        expect(ERROR_TRIGGER_TYPE_OPTIONS.map(item => item.label)).toContain('异常提示');
    });

    it('打开异常提示脚本时应回显提示文案', () => {
        const script = `// @SCRIPT_TITLE 异常提示
// @SCRIPT_META {"type":"prompt","message":"没有可用审批人"}
def run(request){
    return [type:'prompt', message:'没有可用审批人']
}`;

        renderView(script);

        expect(screen.getByText('异常处理')).toBeTruthy();
        expect(screen.getByDisplayValue('没有可用审批人')).toBeTruthy();
    });

    it('兼容无元数据的历史脚本回显', () => {
        const script = `// @SCRIPT_TITLE 异常提示
def run(request){
    return [type:'prompt', message:'请检查审批人配置']
}`;

        renderView(script);

        expect(screen.getByDisplayValue('请检查审批人配置')).toBeTruthy();
    });
});
