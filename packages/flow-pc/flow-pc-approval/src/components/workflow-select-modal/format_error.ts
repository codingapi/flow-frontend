export const DEFAULT_ERROR_MESSAGE = '请求失败，请稍后重试';

/**
 * 统一格式化错误文案，保证界面拿到的一定是非空、可读的字符串。
 *
 * 覆盖 null / undefined / 空串 / 非 Error 值，无法提取可读信息时回退到兜底文案，
 * 避免界面出现空白或把原始对象直接渲染出来。
 */
export const formatErrorMessage = (
    error: unknown,
    fallback: string = DEFAULT_ERROR_MESSAGE
): string => {
    if (typeof error === 'string') {
        const message = error.trim();
        return message || fallback;
    }
    if (error instanceof Error) {
        const message = error.message.trim();
        return message || fallback;
    }
    if (error && typeof error === 'object') {
        const record = error as { errMessage?: unknown; message?: unknown };
        for (const value of [record.errMessage, record.message]) {
            if (typeof value === 'string' && value.trim()) {
                return value.trim();
            }
        }
    }
    return fallback;
};