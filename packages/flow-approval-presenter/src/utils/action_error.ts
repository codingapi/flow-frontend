/**
 * 审批动作失败文案的统一格式化出口。
 *
 * 兼容服务端响应（success=false + errMessage）、Error、字符串以及未知异常，
 * 保证预检、正式提交、兜底独立弹框与失败明细使用同一套错误文案，不会静默吞掉错误。
 */
export const formatActionError = (error: unknown): string => {
    if (error instanceof Error && error.message) {
        return error.message;
    }
    if (typeof error === 'string' && error.trim()) {
        return error;
    }
    if (error && typeof error === 'object') {
        const response = error as Record<string, any>;
        if (typeof response.errMessage === 'string' && response.errMessage.trim()) {
            return response.errMessage;
        }
        if (typeof response.message === 'string' && response.message.trim()) {
            return response.message;
        }
        if (response.data && typeof response.data === 'object') {
            const data = response.data as Record<string, any>;
            if (typeof data.errMessage === 'string' && data.errMessage.trim()) {
                return data.errMessage;
            }
            if (typeof data.message === 'string' && data.message.trim()) {
                return data.message;
            }
        }
    }
    return '提交失败';
};
