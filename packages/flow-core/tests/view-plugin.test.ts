import {afterEach, describe, expect, test} from "@rstest/core";
import React from "react";
import {ViewBindPlugin} from "@/view-plugin";

const DemoView: React.FC = () => null;
const SecondView: React.FC = () => null;

describe.sequential('ViewBindPlugin 视图注册与注销', () => {

    afterEach(() => {
        ViewBindPlugin.getInstance().unregister('demo-view-key');
    });

    test('注册后可获取视图组件，注销后恢复为未注册（回退默认实现）', () => {
        const plugin = ViewBindPlugin.getInstance();
        plugin.register('demo-view-key', DemoView);
        expect(plugin.get('demo-view-key')).toBe(DemoView);

        plugin.unregister('demo-view-key');
        expect(plugin.get('demo-view-key')).toBeUndefined();
    });

    test('同一 key 再次注册会覆盖先前视图，注销后不残留', () => {
        const plugin = ViewBindPlugin.getInstance();
        plugin.register('demo-view-key', DemoView);
        plugin.register('demo-view-key', SecondView);
        expect(plugin.get('demo-view-key')).toBe(SecondView);

        plugin.unregister('demo-view-key');
        expect(plugin.get('demo-view-key')).toBeUndefined();
    });

    test('注销未注册的 key 不抛异常', () => {
        expect(() => ViewBindPlugin.getInstance().unregister('not-registered-key')).not.toThrow();
    });
});
