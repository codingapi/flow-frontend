import { afterEach, describe, expect, it, rs } from '@rstest/core';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { Popconfirm } from '@/components/popconfirm';

describe('移动端操作确认', () => {
    afterEach(cleanup);

    it('取消不提交，重新打开后连续点击确认只回调一次并关闭弹层', async () => {
        const confirm = rs.fn();
        render(
            <Popconfirm title="确认发送提醒？" onConfirm={confirm}>
                <button>催办</button>
            </Popconfirm>
        );
        const open = async () => {
            fireEvent.click(screen.getByRole('button', {name: '催办'}));
            await waitFor(() => {
                expect(document.querySelector<HTMLElement>('.adm-popup-body')?.style.pointerEvents).toBe('unset');
            }, {timeout: 2000});
        };
        const closed = () => waitFor(() => {
            expect(screen.queryByRole('option', {name: '确认'})).toBeNull();
        });

        await open();
        fireEvent.click(await screen.findByText('取消'));
        await closed();
        expect(confirm).not.toHaveBeenCalled();

        await open();
        const choice = await screen.findByRole('option', {name: '确认'});
        fireEvent.click(choice);
        fireEvent.click(choice);
        expect(confirm).toHaveBeenCalledTimes(1);
        await closed();
    });
});
