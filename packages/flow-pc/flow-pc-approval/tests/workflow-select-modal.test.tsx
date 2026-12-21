import {afterEach, describe, expect, test, rs} from "@rstest/core";
import {cleanup, render, screen, waitFor} from "@testing-library/react";
import {WorkflowSelectModal} from "@/components/workflow-select-modal";
import {formatErrorMessage} from "@/components/workflow-select-modal/format_error";
import styles from "@/components/workflow-select-modal/workflow_select_modal.module.scss";

rs.mock("@/api/workflow", () => ({
    options: rs.fn(),
}));

import {options} from "@/api/workflow";

const optionsMock = options as unknown as ReturnType<typeof rs.fn>;

const FALLBACK_MESSAGE = '加载流程列表失败，请稍后重试';

const WORKFLOW_OPTIONS = [
    {label: '身份标识验证流程', value: 'wf-1'},
    {label: 'T7-5 路由与条件测试', value: 'wf-2'},
    {label: 'T7-6 条件分支测试', value: 'wf-3'},
    {label: 'T7-11 子流程（被调用）', value: 'wf-4'},
    {label: '一个名称特别特别长用于验证按钮文本折行且不会溢出弹窗边界的流程名称', value: 'wf-5'},
];

const renderModal = (onSelect?: (code: string) => void) => {
    return render(
        <WorkflowSelectModal
            open
            onClose={() => undefined}
            onSelect={onSelect}
        />
    );
};

describe.sequential('WorkflowSelectModal 发起流程弹窗', () => {

    afterEach(() => {
        cleanup();
        optionsMock.mockReset();
    });

    test('多个流程选项应全部渲染，弹窗宽度适配且按钮区支持换行', async () => {
        optionsMock.mockResolvedValue({
            success: true,
            data: {list: WORKFLOW_OPTIONS},
        });

        renderModal();

        await waitFor(() => {
            expect(screen.getByText(WORKFLOW_OPTIONS[0].label)).toBeTruthy();
        });

        WORKFLOW_OPTIONS.forEach((item) => {
            const button = screen.getByText(item.label).closest('button') as HTMLButtonElement;
            expect(button).toBeTruthy();
            expect(button.title).toEqual(item.label);
        });

        const list = document.querySelector('[data-testid="workflow-option-list"]') as HTMLElement;
        expect(list).toBeTruthy();
        // antd Space 开启 wrap 时会设置 flex-wrap: wrap，选项多时自动流式换行
        expect(list.style.flexWrap).toEqual('wrap');

        const modal = document.querySelector('.ant-modal') as HTMLElement;
        expect(modal).toBeTruthy();
        expect(modal.style.width).toEqual('min(720px, 90vw)');
    });

    test('内容区应限制高度并允许纵向滚动', async () => {
        optionsMock.mockResolvedValue({
            success: true,
            data: {list: WORKFLOW_OPTIONS},
        });

        renderModal();

        await waitFor(() => {
            expect(screen.getByText(WORKFLOW_OPTIONS[0].label)).toBeTruthy();
        });

        const content = document.querySelector('[data-testid="workflow-select-content"]') as HTMLElement;
        expect(content).toBeTruthy();
        // 内容区挂载滚动容器样式（max-height + overflow-y: auto 定义在模块样式中）
        expect(content.classList.contains(styles.content)).toBe(true);
    });

    test('点击流程按钮应回传对应的流程编码', async () => {
        const onSelect = rs.fn();
        optionsMock.mockResolvedValue({
            success: true,
            data: {list: WORKFLOW_OPTIONS},
        });

        renderModal(onSelect);

        await waitFor(() => {
            expect(screen.getByText(WORKFLOW_OPTIONS[1].label)).toBeTruthy();
        });

        screen.getByText(WORKFLOW_OPTIONS[1].label).closest('button')?.click();
        expect(onSelect).toHaveBeenCalledWith('wf-2');
    });

    test('请求进行中应展示加载中状态', () => {
        let resolveOptions: (value: unknown) => void = () => undefined;
        optionsMock.mockImplementation(() => new Promise((resolve) => {
            resolveOptions = resolve;
        }));

        renderModal();

        expect(screen.getByText('加载中...')).toBeTruthy();

        resolveOptions({
            success: true,
            data: {list: []},
        });
    });

    test('空列表应展示可读的中文空状态提示', async () => {
        optionsMock.mockResolvedValue({
            success: true,
            data: {list: []},
        });

        renderModal();

        await waitFor(() => {
            expect(screen.getByText('暂无可发起的流程')).toBeTruthy();
        });
        expect(document.querySelector('[data-testid="workflow-option-list"]')).toBeNull();
    });

    test('接口返回失败时应展示错误信息，且不渲染流程按钮', async () => {
        optionsMock.mockResolvedValue({
            success: false,
            errMessage: '当前身份无权发起流程',
        });

        renderModal();

        await waitFor(() => {
            expect(screen.getByText('当前身份无权发起流程')).toBeTruthy();
        });
        expect(document.querySelector('[data-testid="workflow-option-list"]')).toBeNull();
    });

    test('接口失败且错误信息为 null 或空串时应展示兜底文案', async () => {
        optionsMock.mockResolvedValue({
            success: false,
            errMessage: '   ',
        });

        renderModal();

        await waitFor(() => {
            expect(screen.getByText(FALLBACK_MESSAGE)).toBeTruthy();
        });
    });

    test('接口异常为非 Error 对象时应展示兜底文案，不渲染原始对象', async () => {
        optionsMock.mockRejectedValue({code: 500, detail: 'boom'});

        renderModal();

        await waitFor(() => {
            expect(screen.getByText(FALLBACK_MESSAGE)).toBeTruthy();
        });
        expect(document.body.textContent).not.toContain('[object Object]');
    });

    test('接口异常为 Error 时应展示其可读消息', async () => {
        optionsMock.mockRejectedValue(new Error('网络连接失败'));

        renderModal();

        await waitFor(() => {
            expect(screen.getByText('网络连接失败')).toBeTruthy();
        });
    });
});

describe('formatErrorMessage 错误文案格式化', () => {

    test.each([
        ['null', null],
        ['undefined', undefined],
        ['空串', ''],
        ['空白字符串', '   '],
        ['数字', 500],
        ['布尔值', true],
        ['普通对象', {code: 500}],
        ['空 Error', new Error('')],
    ])('%s 应回退到兜底文案', (_name, value) => {
        expect(formatErrorMessage(value, FALLBACK_MESSAGE)).toEqual(FALLBACK_MESSAGE);
    });

    test('字符串错误应保留去除首尾空白后的内容', () => {
        expect(formatErrorMessage('  请求超时  ', FALLBACK_MESSAGE)).toEqual('请求超时');
    });

    test('Error 应返回其 message', () => {
        expect(formatErrorMessage(new Error('网络连接失败'), FALLBACK_MESSAGE)).toEqual('网络连接失败');
    });
});