/**
 * 移动端示例应用的「操作身份」（operatorIdentity）配置。
 *
 * <p>与 {@code app-pc} 保持同一口径（issue #288 / #297）：身份是**运行期选择的操作视角**，
 * 同一用户（如 user1）可以在不同事项上以 department1 / department2 参与流程。
 * 示例把当前身份存在 localStorage，并由 {@code HttpClient.defaultHeaders} 以请求头
 * {@code X-Operator-Identity} 随所有请求下发给后端（不要用 query 参数：引擎的列表接口会把
 * query 参数当实体字段解析而 500）：取人脚本按该身份走对应分支，本次操作身份写入记录留痕
 * （{@code createOperatorIdentity} / {@code submitOperatorIdentity}）。
 *
 * <p>身份**不决定数据可见范围**（issue #297）：待办 / 已办 / 抄送默认按人员跨身份查询，
 * 只有显式传 {@code identityScope=LOCKED} 才按身份锁定。
 *
 * <p>两个示例应用各自维护一份，是为了让示例保持「可整块删除」的独立性；
 * 真实项目应把身份选项替换为自己的组织模型（部门 / 岗位 / 任职关系），并用同样的方式随请求下发。
 */

/** localStorage 中保存当前身份标识的键（与 app-pc 共用同一个键，便于两端联调同一身份） */
export const FLOW_OPERATOR_IDENTITY_KEY = 'flow_operator_identity';

/** 示例身份选项：与多身份演示场景对应（issue #288 / #297） */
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
