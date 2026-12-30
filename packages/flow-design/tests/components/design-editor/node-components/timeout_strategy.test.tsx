import React from 'react';
import {afterEach, describe, expect, it} from '@rstest/core';
import {cleanup, fireEvent, render} from '@testing-library/react';
import {Form, type IForm} from '@flowgram.ai/fixed-layout-editor';
import {TimeoutStrategy} from '@/components/design-editor/node-components/strategy/timeout';
import {NodeConvertorManager} from '@/components/design-panel/manager/node';

afterEach(cleanup);

// Ant Design 栅格在 jsdom 下没有浏览器的媒体查询接口。
window.matchMedia ??= query => ({
    matches: false, media: query, onchange: null,
    addListener() {}, removeListener() {}, addEventListener() {}, removeEventListener() {},
    dispatchEvent: () => false,
});

function openTimeout(timeoutTime: string | number | null | undefined, type: 'APPROVAL' | 'HANDLE' = 'APPROVAL') {
    const convertor = new NodeConvertorManager();
    const node = convertor.toItemRender({
        id: 'review', name: '复核', type, order: 1, actions: [],
        strategies: [{strategyType: 'TimeoutStrategy', type: 'REMIND', timeoutTime}],
    });
    let form: IForm;
    const {container, unmount} = render(
        <Form initialValues={node.data}>
            {props => {
                form = props.form;
                return <TimeoutStrategy/>;
            }}
        </Form>
    );
    const input = container.querySelector<HTMLInputElement>('input:not([role="combobox"])')!;
    const save = () => convertor.toDataItem({...node, data: form.values}).strategies[0].timeoutTime;
    return {input, save, unmount};
}

describe('审批和办理节点的超时时间', () => {
    it('将后端默认的毫秒字符串显示为分钟，修改后以毫秒字符串保存，重开不重复换算', () => {
        const editor = openTimeout('86400000');
        expect(editor.input.value).toBe('1440');
        fireEvent.change(editor.input, {target: {value: '1000'}});
        fireEvent.blur(editor.input);
        const saved = editor.save();
        expect(saved).toBe('60000000');
        editor.unmount();
        const reopened = openTimeout(saved);
        expect(reopened.input.value).toBe('1000');
        expect(reopened.save()).toBe(saved);
    });

    it('兼容数字毫秒和小数分钟，写回整数毫秒', () => {
        const {input, save} = openTimeout(90000, 'HANDLE');
        expect(input.value).toBe('1.5');
        fireEvent.change(input, {target: {value: '1.001'}});
        fireEvent.blur(input);
        expect(save()).toBe('60060');
    });

    it('历史值不足整分钟时仅查看和失焦均不改写原始毫秒值', () => {
        const {input, save} = openTimeout('12345');
        expect(Number(input.value)).toBeCloseTo(12345 / 60000, 8);
        fireEvent.focus(input);
        fireEvent.blur(input);
        expect(save()).toBe('12345');
    });

    it('空值不显示为零，也不写入 NaN', () => {
        for (const original of ['', null, undefined]) {
            const {input, save, unmount} = openTimeout(original);
            expect(input.value).toBe('');
            expect(save()).toBe(original);
            unmount();
        }
    });

    it('清空输入后失焦保留最近有效值，显式输入零才写零', () => {
        const {input, save} = openTimeout('120000');
        fireEvent.change(input, {target: {value: ''}});
        fireEvent.blur(input);
        expect(input.value).toBe('2');
        expect(save()).toBe('120000');
        fireEvent.change(input, {target: {value: '0'}});
        expect(save()).toBe('0');
    });
});
