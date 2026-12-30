import { afterEach, beforeEach, describe, expect, it, rs } from '@rstest/core';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { Toast } from 'antd-mobile';
import { ViewBindPlugin } from '@coding-flow/flow-core';
import { approvalStore, updateState } from '@coding-flow/flow-approval-presenter';
import { approvalFixture } from './approval_fixture';
import { httpClient } from '@/api';
import { ApprovalLayout } from '@/components/flow-approval/layout';
import { APPROVAL_BODY_VIEW_KEY } from '@/components/flow-approval/typings/plugin-type';

const actions = [
    { flag: 'urge', title: '催办', closes: false, body: {id: 36} },
    { flag: 'revoke', title: '撤回', closes: true, body: {id: 36} },
    { flag: 'reissue', title: '重新发起', closes: true, body: {sourceRecordId: 36} },
] as const;

describe.sequential('移动端只读详情管理操作', () => {
    beforeEach(() => {
        // 表单由宿主提供，保留真实布局、操作栏、确认弹层、Presenter 和请求组装。
        ViewBindPlugin.getInstance().register(APPROVAL_BODY_VIEW_KEY, () => null);
    });

    afterEach(() => {
        cleanup();
        ViewBindPlugin.getInstance().unregister(APPROVAL_BODY_VIEW_KEY);
        approvalStore.dispatch(updateState({flow: undefined, review: false, actionLoading: false}));
        rs.restoreAllMocks();
    });

    for (const {flag, title, closes, body} of actions) {
        it(`仅有${title}权限时，确认一次向对应接口提交当前记录`, async () => {
            const post = rs.spyOn(httpClient, 'post').mockResolvedValue({success: true});
            const message = rs.spyOn(Toast, 'show');
            const close = rs.fn();
            const content = approvalFixture({recordState: 1, flowState: flag === 'reissue' ? 2 : 0, [flag]: true});
            render(<ApprovalLayout review content={content} onClose={close}/>);

            fireEvent.click(await screen.findByRole('button', {name: title}));
            const confirm = await screen.findByRole('option', {name: '确认'});
            expect(post).not.toHaveBeenCalled();
            fireEvent.click(confirm);

            await waitFor(() => expect(post).toHaveBeenCalledTimes(1));
            expect(message).toHaveBeenCalledTimes(1);
            expect(post).toHaveBeenCalledWith('/api/cmd/record/' + flag + '?mockKey=', body);
            expect(close).toHaveBeenCalledTimes(closes ? 1 : 0);
        });
    }

    it('未授权时不因查看已完成记录而显示管理动作', () => {
        const content = approvalFixture({recordState: 1, flowState: 2});
        render(<ApprovalLayout review content={content}/>);
        for (const {title} of actions) {
            expect(screen.queryByRole('button', {name: title})).toBeNull();
        }
    });
});
