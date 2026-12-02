/**
 * 示例应用的身份（operatorIdentity）配置。
 *
 * <p>身份是**运行期选择**：同一用户（如 user1）可以在不同事项上以 department1 / department2 参与流程。
 * 示例把当前身份存在 localStorage 并通过所有请求的 query 参数 {@code operatorIdentity} 传给后端，
 * 后端据此加载「带身份的操作者副本」，记录与待办都落在该身份上。
 *
 * <p>真实项目应把身份选项替换为自己的组织模型（部门 / 岗位 / 任职关系），
 * 并用同样的方式随请求下发。
 */

/** localStorage 中保存当前身份标识的键 */
export const FLOW_OPERATOR_IDENTITY_KEY = 'flow_operator_identity';

/** 示例身份选项：与 issue #288 的演示场景对应 */
export const IDENTITY_OPTIONS = [
    { label: '默认身份', value: '' },
    { label: '部门1（department1）', value: 'department1' },
    { label: '部门2（department2）', value: 'department2' },
];

/**
 * 读取当前身份标识。
 *
 * @return 身份标识，空串表示默认身份；未设置时返回 null（由后端回退到登录用户自身身份）
 */
export const getOperatorIdentity = (): string | null => {
    return localStorage.getItem(FLOW_OPERATOR_IDENTITY_KEY);
};

/**
 * 保存当前身份标识
 *
 * @param identity 身份标识，空串表示默认身份
 */
export const setOperatorIdentity = (identity: string) => {
    localStorage.setItem(FLOW_OPERATOR_IDENTITY_KEY, identity);
};
