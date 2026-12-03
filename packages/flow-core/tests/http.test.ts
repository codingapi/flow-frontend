import {describe, expect, it, beforeEach, afterEach} from '@rstest/core';
import {FLOW_HTTP_TIMEOUT_KEY, mergeDefaultHeaders, resolveHttpTimeout} from "@/http";

describe('resolveHttpTimeout', () => {

    beforeEach(() => {
        localStorage.removeItem(FLOW_HTTP_TIMEOUT_KEY);
    });

    afterEach(() => {
        localStorage.removeItem(FLOW_HTTP_TIMEOUT_KEY);
    });

    it('未配置 localStorage 时返回默认值 10000', () => {
        const timeout = resolveHttpTimeout();
        expect(timeout).toEqual(10000);
    });

    it('已配置合法正整数时返回对应超时时间', () => {
        localStorage.setItem(FLOW_HTTP_TIMEOUT_KEY, '30000');
        const timeout = resolveHttpTimeout();
        expect(timeout).toEqual(30000);
    });

    it('已配置 "0" 时视为非法，回退默认值', () => {
        localStorage.setItem(FLOW_HTTP_TIMEOUT_KEY, '0');
        const timeout = resolveHttpTimeout();
        expect(timeout).toEqual(10000);
    });

    it('已配置负整数时视为非法，回退默认值', () => {
        localStorage.setItem(FLOW_HTTP_TIMEOUT_KEY, '-5000');
        const timeout = resolveHttpTimeout();
        expect(timeout).toEqual(10000);
    });

    it('已配置非数字时视为非法，回退默认值', () => {
        localStorage.setItem(FLOW_HTTP_TIMEOUT_KEY, 'abc');
        const timeout = resolveHttpTimeout();
        expect(timeout).toEqual(10000);
    });

    it('已配置小数时按原值返回', () => {
        localStorage.setItem(FLOW_HTTP_TIMEOUT_KEY, '2500.5');
        const timeout = resolveHttpTimeout();
        expect(timeout).toEqual(2500.5);
    });
});

describe('mergeDefaultHeaders（issue #301）', () => {

    it('未注入默认请求头时保持原样', () => {
        const headers = {Authorization: 'token'};
        expect(mergeDefaultHeaders(headers, () => ({}))).toEqual(headers);
    });

    it('注入身份请求头且不覆盖 Authorization', () => {
        const merged = mergeDefaultHeaders(
            {Authorization: 'token'},
            () => ({'X-Operator-Identity': 'department1'})
        );
        expect(merged.Authorization).toEqual('token');
        expect(merged['X-Operator-Identity']).toEqual('department1');
    });

    it('身份为空串时保留该请求头，表达「显式默认身份」', () => {
        const merged = mergeDefaultHeaders({}, () => ({'X-Operator-Identity': ''}));
        expect(Object.keys(merged)).toContain('X-Operator-Identity');
        expect(merged['X-Operator-Identity']).toEqual('');
    });

    it('值为 undefined 时跳过该请求头，表达「未设置身份」', () => {
        const merged = mergeDefaultHeaders({}, () => ({'X-Operator-Identity': undefined}));
        expect(Object.keys(merged)).not.toContain('X-Operator-Identity');
    });

    it('同名请求头由默认值覆盖', () => {
        const merged = mergeDefaultHeaders(
            {'X-Operator-Identity': 'old'},
            () => ({'X-Operator-Identity': 'department2'})
        );
        expect(merged['X-Operator-Identity']).toEqual('department2');
    });

    it('不修改传入的请求头对象', () => {
        const headers = {Authorization: 'token'};
        mergeDefaultHeaders(headers, () => ({'X-Operator-Identity': 'department1'}));
        expect(headers).toEqual({Authorization: 'token'});
    });
});