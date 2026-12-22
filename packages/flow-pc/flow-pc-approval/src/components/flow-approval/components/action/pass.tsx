import React from "react";
import { FlowActionProps } from "./type";
import { Alert, Form, message, Space, Typography } from "antd";
import {
    ApprovalConfirmationPlan,
    ApprovalPlanSubmitResult,
    ApprovalViewPluginAction,
    BatchActionCompletedResult,
    BatchActionFailure,
    BatchActionPlan,
    DialogContent,
    APPROVAL_PLAN_MANUAL_FIELD,
    OperatorSelectViewErrors,
    OperatorSelectViewValue,
    buildOperatorSelectionFormValues,
    buildOperatorSelectionInitialValue,
    buildOperatorSelectRecords,
    buildPlanOperatorSelectionGroups,
    formatActionError,
    reconcileOperatorSelectionValue,
    resolveStandaloneOperatorSelectRecords,
    validateOperatorSelectionValue,
    useApprovalContext,
} from "@coding-flow/flow-approval-presenter";
import { SignKeyView } from "@/plugins/view/sign-key-view";
import { CustomStyleButton } from "@/components/flow-approval/components/custom-style-button";
import { OperatorSelectView } from "@/plugins/view/operator-select-view";
import { ManualView } from "@/plugins/view/manual-view";
import { APPROVAL_ACTION_PASS_KEY } from "@/components/flow-approval";
import { AdviceField, useAdvicePolicy } from "@/components/flow-approval/components/advice-field";
import { ViewBindPlugin, FlowMessageKey, FlowMessageRegistry, EventBus } from "@coding-flow/flow-core";
import { NodeOption } from "@coding-flow/flow-types";
import { ResizableModal } from "@/components/flow-approval/components/resizable-modal";
import { OperatorSelectContentSlot } from "@/components/flow-approval/components/operator_select_content_slot";
import { ManualSelectField } from "@/components/flow-approval/components/manual_select_field";

/**
 * 通过
 * @param props
 * @constructor
 */
export const PassAction: React.FC<FlowActionProps> = (props) => {

    const action = props.action;
    const { state, context } = useApprovalContext()
    const actionPresenter = context.getPresenter().getFlowActionPresenter();

    const [modalVisible, setModalVisible] = React.useState(false);

    const [dialogContent, setDialogContent] = React.useState<DialogContent | null>(null);

    /** 审批意见策略（节点策略 + 宿主策略合并结果），通过动作保持「未隐藏即展示」 */
    const advice = useAdvicePolicy(action.id, true);

    /** 预检驱动的统一确认计划（单条 / 合并批量共用同一个弹框） */
    const [confirmationPlan, setConfirmationPlan] = React.useState<ApprovalConfirmationPlan | null>(null);
    /** 操作人选择内容值：分组键 -> 节点 id -> userId[]（默认与自定义内容视图共用） */
    const [operatorSelectionValue, setOperatorSelectionValue] = React.useState<OperatorSelectViewValue>({});
    const [operatorSelectionErrors, setOperatorSelectionErrors] = React.useState<OperatorSelectViewErrors>({});
    const [operatorSelectionErrorMessage, setOperatorSelectionErrorMessage] = React.useState<string | undefined>(undefined);
    const [manualRefreshing, setManualRefreshing] = React.useState(false);
    const [manualRefreshError, setManualRefreshError] = React.useState<string | null>(null);
    const manualRequestIdRef = React.useRef(0);

    const [options, setOptions] = React.useState<NodeOption[]>([]);

    const [request, setRequest] = React.useState<any>({});

    const [responseType, setResponseType] = React.useState<string | null>(null);

    /** 兜底路径（旧后端/自定义纯确认框）合并批量待选人计划 */
    const [batchPlan, setBatchPlan] = React.useState<BatchActionPlan | undefined>(undefined);
    const [batchGroupIndex, setBatchGroupIndex] = React.useState(0);
    const [batchSelections, setBatchSelections] = React.useState<Record<string, Record<string, number[]>>>({});
    /** 提交失败记录与原因（空数组表示无失败） */
    const [batchFailures, setBatchFailures] = React.useState<BatchActionFailure[]>([]);

    const isStartNode = state.flow?.nodeType === 'START';

    const actionLoading = state.actionLoading ?? false;

    const currentOperator = state.flow?.currentOperator;

    const operatorGroups = React.useMemo(
        () => (confirmationPlan ? buildPlanOperatorSelectionGroups(confirmationPlan) : []),
        [confirmationPlan],
    );
    const operatorInitialValue = React.useMemo(
        () => buildOperatorSelectionInitialValue(operatorGroups),
        [operatorGroups],
    );
    const standaloneOperatorRecords = React.useMemo(
        () => resolveStandaloneOperatorSelectRecords(state.flow, state.mergeSingleRecordId),
        [state.flow, state.mergeSingleRecordId],
    );
    const batchGroupOperatorRecords = React.useMemo(() => {
        const group = batchPlan?.groups[batchGroupIndex];
        return group ? buildOperatorSelectRecords(group.recordIds, group.recordTitles) : [];
    }, [batchPlan, batchGroupIndex]);

    const [form] = Form.useForm();

    /** 打开弹框：先解析自定义弹框内容（标题/中间内容）与意见策略，再渲染，避免意见框闪烁 */
    const openModal = (plan: ApprovalConfirmationPlan | null) => {
        form.resetFields();
        setDialogContent(null);
        advice.resetPolicy();
        setConfirmationPlan(plan);
        setOperatorSelectionValue(buildOperatorSelectionInitialValue(
            plan ? buildPlanOperatorSelectionGroups(plan) : [],
        ));
        setOperatorSelectionErrors({});
        setOperatorSelectionErrorMessage(undefined);
        setManualRefreshing(false);
        setManualRefreshError(null);
        manualRequestIdRef.current += 1;
        setOptions([]);
        setResponseType(null);
        setRequest({});
        setBatchPlan(undefined);
        setBatchGroupIndex(0);
        setBatchSelections({});
        setBatchFailures([]);
        Promise.all([
            actionPresenter.resolveDialogContent(action.id),
            advice.resolvePolicy(),
        ]).then(([content]) => {
            setDialogContent(content);
            setModalVisible(true);
        }).catch(() => {
            setModalVisible(true);
        });
    }

    /** 预填策略默认意见 + 确认计划字段默认值（选人默认全选、人工分支默认值） */
    React.useEffect(() => {
        if (!modalVisible) {
            return;
        }
        advice.applyDefaultAdvice(form);
        if (confirmationPlan) {
            const manualValues: Record<string, any> = {};
            if (confirmationPlan.manualNodeId) {
                manualValues[APPROVAL_PLAN_MANUAL_FIELD] = confirmationPlan.manualNodeId;
            }
            if (confirmationPlan.manualNodeSelectRequired && !confirmationPlan.manualNodeId) {
                manualValues[APPROVAL_PLAN_MANUAL_FIELD] = undefined;
            }
            form.setFieldsValue(manualValues);
        }
    }, [modalVisible, confirmationPlan, advice.policy]);

    /** 打开弹框或人工分支二次预检更新计划后：对账选中值，清理过期选择并补新默认值 */
    React.useEffect(() => {
        if (!modalVisible) {
            return;
        }
        setOperatorSelectionValue((previous) => reconcileOperatorSelectionValue(previous, operatorGroups));
        setOperatorSelectionErrors({});
        setOperatorSelectionErrorMessage(undefined);
    }, [modalVisible, operatorGroups]);

    const finishSuccess = () => {
        setBatchFailures([]);
        message.success(
            FlowMessageRegistry.getInstance().get(
                FlowMessageKey.APPROVAL_PASS,
                actionPresenter.buildActionContext(action.id)
            )
        );
        setModalVisible(false);
        context.close();
    }

    const handleBatchCompleted = (res: BatchActionCompletedResult) => {
        const failures = res.failures ?? [];
        if (res.success && failures.length === 0) {
            finishSuccess();
            return;
        }
        setBatchFailures(failures);
        if (failures.length === 0) {
            message.error('提交失败');
        } else if (failures.length === 1) {
            const failure = failures[0];
            message.error(`${failure.recordTitle || `流程记录 ${failure.recordId}`}：${failure.reason}`);
        } else {
            message.error(`共 ${failures.length} 条流程提交失败，请查看失败记录与原因`);
        }
    }

    const handlePlanCompleted = (res: ApprovalPlanSubmitResult & { status: 'completed' }) => {
        const failures = res.failures ?? [];
        if (res.success && failures.length === 0) {
            finishSuccess();
            return;
        }
        setBatchFailures(failures);
        message.error(res.error || '提交失败');
    }

    /** 人工分支选择变化：同一个弹框内二次预检，动态展开/更新下游操作人字段 */
    const handleManualNodeChange = async (value: string) => {
        if (!confirmationPlan || confirmationPlan.mode !== 'single') {
            return;
        }
        const requestId = ++manualRequestIdRef.current;
        setManualRefreshing(true);
        setManualRefreshError(null);
        try {
            const prepared = await actionPresenter.prepareManualBranchPlan(confirmationPlan, value);
            if (requestId !== manualRequestIdRef.current) {
                return;
            }
            if (prepared.status === 'ready') {
                setConfirmationPlan(prepared.plan);
                setOperatorSelectionValue((previous) => reconcileOperatorSelectionValue(
                    previous,
                    buildPlanOperatorSelectionGroups(prepared.plan),
                ));
                setOperatorSelectionErrors({});
                setOperatorSelectionErrorMessage(undefined);
                if (prepared.plan.manualNodeSelectRequired && !prepared.plan.manualNodeId) {
                    form.setFieldsValue({[APPROVAL_PLAN_MANUAL_FIELD]: undefined});
                }
            } else {
                setManualRefreshError(prepared.reason);
                message.error(prepared.reason);
            }
        } catch (error) {
            if (requestId !== manualRequestIdRef.current) {
                return;
            }
            const reason = formatActionError(error);
            setManualRefreshError(reason);
            message.error(reason);
        } finally {
            if (requestId === manualRequestIdRef.current) {
                setManualRefreshing(false);
            }
        }
    }

    const handleOperatorSelectionChange = (nextValue: OperatorSelectViewValue) => {
        setOperatorSelectionValue(nextValue);
        setOperatorSelectionErrors({});
        setOperatorSelectionErrorMessage(undefined);
    };

    /** 确认/提交时统一校验操作人选择，不合法则拦截并回传统一文案与字段错误 */
    const validateOperatorSelection = (): boolean => {
        const result = validateOperatorSelectionValue(operatorGroups, operatorSelectionValue);
        if (!result.valid) {
            setOperatorSelectionErrors(result.errors);
            setOperatorSelectionErrorMessage(result.message);
            if (result.message) {
                message.error(result.message);
            }
            return false;
        }
        setOperatorSelectionErrors({});
        setOperatorSelectionErrorMessage(undefined);
        return true;
    };

    const handlePlanSubmit = (values: Record<string, any>) => {
        if (!confirmationPlan || manualRefreshing) {
            return;
        }
        if (manualRefreshError) {
            message.error(manualRefreshError);
            return;
        }
        const validation = validateOperatorSelectionValue(operatorGroups, operatorSelectionValue);
        if (!validation.valid) {
            setOperatorSelectionErrors(validation.errors);
            setOperatorSelectionErrorMessage(validation.message);
            if (validation.message) {
                message.error(validation.message);
            }
            return;
        }
        setOperatorSelectionErrors({});
        setOperatorSelectionErrorMessage(undefined);
        const operatorFields = buildOperatorSelectionFormValues(operatorGroups, operatorSelectionValue);
        const params = advice.withDefaultAdvice({...values, ...operatorFields});
        actionPresenter.submitApprovalPlan(confirmationPlan, params).then((res) => {
            if (res.status === 'invalid') {
                setOperatorSelectionErrorMessage(res.message);
                const invalidResult = validateOperatorSelectionValue(operatorGroups, operatorSelectionValue);
                if (!invalidResult.valid) {
                    setOperatorSelectionErrors(invalidResult.errors);
                }
                message.error(res.message);
                return;
            }
            if (res.status === 'pending-selection') {
                // 提交阶段仍要求选择操作人/人工分支：回退到现有独立弹框，保留本次已填参数
                setRequest(res.params);
                setOptions(res.options);
                setResponseType(res.responseType);
                return;
            }
            handlePlanCompleted(res);
        });
    }

    /** 旧流程 / 兜底流程提交（独立弹框回选后也走这里） */
    const handleLegacySubmit = (params?: any) => {
        actionPresenter.action(action.id, advice.withDefaultAdvice(params)).then((res) => {
            if (!res) {
                message.error('提交失败');
                return;
            }
            if (res.intercepted) {
                return;
            }
            if (res.batchAction) {
                if (res.pendingBatchSelection && res.plan) {
                    setBatchPlan(res.plan);
                    setBatchGroupIndex(0);
                    setBatchSelections({});
                    setBatchFailures([]);
                    return;
                }
                handleBatchCompleted(res as BatchActionCompletedResult);
                return;
            }
            if (res.success) {
                const data = res.data;
                const resOptions = data?.options || [];
                const resType = data?.responseType;
                if (resType === 'OPERATOR_SELECT' || resType === 'MANUAL_NODE_SELECT' || resOptions.length > 0) {
                    setRequest(params);
                    setOptions(resOptions);
                    setResponseType(resType || 'OPERATOR_SELECT');
                } else {
                    finishSuccess();
                }
                return;
            }
            const reason = formatActionError(res);
            message.error(reason);
            const recordId = state.mergeSingleRecordId ?? state.flow?.recordId ?? 0;
            setBatchFailures([{
                recordId,
                recordTitle: state.flow?.title || state.flow?.workTitle || '当前流程',
                reason,
            }]);
        });
    }

    const handleBatchGroupChange = (value: Record<string, number[]>) => {
        if (!batchPlan) {
            return;
        }
        const group = batchPlan.groups[batchGroupIndex];
        if (!group) {
            return;
        }
        // 取消选人：终止本次批量提交，不提交任何记录
        if (!value || Object.keys(value).length === 0) {
            setBatchPlan(undefined);
            setBatchGroupIndex(0);
            setBatchSelections({});
            return;
        }
        const nextSelections = {
            ...batchSelections,
            [group.signature]: value,
        };
        setBatchSelections(nextSelections);
        const nextIndex = batchGroupIndex + 1;
        if (nextIndex < batchPlan.groups.length) {
            setBatchGroupIndex(nextIndex);
            return;
        }
        const plan = batchPlan;
        setBatchPlan(undefined);
        setBatchGroupIndex(0);
        setBatchSelections({});
        actionPresenter.submitBatchSelections(plan, nextSelections).then((res) => {
            handleBatchCompleted(res);
        });
    }

    /**
     * 点击动作按钮。
     *
     * 发起节点默认不弹窗直接提交；但节点策略或宿主策略要求意见必填时必须弹窗，
     * 否则用户没有输入入口，服务端会抛 advice required。
     *
     * 非发起节点在业务表单校验通过后先做只读预检，再打开同一个确认弹框：
     * 意见、人工分支与选人需求统一在该弹框内完成，提交阶段若仍返回待选择项则回退独立弹框。
     */
    const handleActionClick = async () => {
        if (!props.onClickCheck?.(action.id)) {
            return;
        }
        const validation = await actionPresenter.validateActionFormData(action.id);
        if (!validation.valid) {
            return;
        }
        if (!isStartNode) {
            const prepared = await actionPresenter.prepareApprovalPlan(
                action.id,
                undefined,
                validation.formData,
            );
            if (prepared.status === 'ready') {
                openModal(prepared.plan);
            } else {
                openModal(null);
            }
            return;
        }
        const policy = await advice.resolvePolicy();
        if (policy.required) {
            openModal(null);
        } else {
            handleLegacySubmit();
        }
    }

    React.useEffect(() => {
        EventBus.getInstance().on(action.id, () => {
            handleActionClick();
        });

        return () => {
            EventBus.getInstance().off(action.id);
        }
    }, []);

    const actionRef = React.useRef<ApprovalViewPluginAction>(null);

    const handlerOK = () => {
        if (manualRefreshing) {
            return;
        }
        // 自定义弹框内容时退化为纯确认框，沿用原有直接提交路径（无表单可校验）
        if (dialogContent?.content) {
            handleLegacySubmit();
            return;
        }
        if (confirmationPlan && !validateOperatorSelection()) {
            return;
        }
        if (actionRef.current) {
            actionRef.current.onValidate().then(res => {
                if (res) {
                    form.submit();
                }
            })
            return;
        }
        form.submit();
    }

    const ActionView = ViewBindPlugin.getInstance().get(APPROVAL_ACTION_PASS_KEY);

    if (ActionView) {
        return (
            <ActionView
                {...props}
            />
        )
    }

    return (
        <>
            {!props.hidden && (
                <CustomStyleButton
                    display={props.action.display}
                    loading={actionLoading}
                    disabled={actionLoading}
                    onClick={handleActionClick}
                    title={action.title}
                />
            )}

            <ResizableModal
                title={dialogContent?.title ?? "审批通过"}
                open={modalVisible}
                destroyOnHidden
                maskClosable={false}
                confirmLoading={actionLoading}
                mask={{
                    closable: false,
                }}
                onCancel={() => setModalVisible(false)}
                onOk={() => {
                    handlerOK();
                }}
            >
                {/* 审批意见框通过内容 padding 撑高，与后续弹出的节点选择框形成层级区分，
                    避免被完全遮挡。padding 只增加少量高度，内容依旧紧凑，不会像
                    minHeight 固定高度那样在内容不满时产生大片空白。 */}
                <div
                    style={{
                        padding: 16,
                    }}
                >
                    {dialogContent?.content ? (
                        dialogContent.content
                    ) : (
                    <Form
                        form={form}
                        layout="vertical"
                        onFinish={(values) => {
                            if (confirmationPlan) {
                                handlePlanSubmit(values);
                            } else {
                                handleLegacySubmit(values);
                            }
                        }}
                >
                    {state.flow?.signRequired && currentOperator && (
                        <Form.Item
                            name={"signKey"}
                            label={"审批签名"}
                            required={state.flow?.signRequired}
                            rules={[
                                {
                                    required: true,
                                    message: '请设置审批签名'
                                }
                            ]}
                        >
                            <SignKeyView
                                current={currentOperator}
                                action={actionRef}
                            />
                        </Form.Item>
                    )}
                    <AdviceField
                        action={action}
                        policy={advice.policy}
                        visible={advice.visible}
                        required={advice.required}
                        label={"审批意见"}
                        placeholder={"请输入审批意见"}
                    />
                    {confirmationPlan && (
                        <Space direction="vertical" size="middle">
                            {confirmationPlan.manualNodeOptions.length > 0 && (
                                <ManualSelectField
                                    key={`manual-${confirmationPlan.manualNodeId ?? 'none'}`}
                                    options={confirmationPlan.manualNodeOptions}
                                    onValueChange={handleManualNodeChange}
                                />
                            )}
                            {manualRefreshing && (
                                <Typography.Text type="secondary">
                                    正在加载下级节点选人需求...
                                </Typography.Text>
                            )}
                            {confirmationPlan.blockedFailures.length > 0 && (
                                <Alert
                                    type="warning"
                                    showIcon
                                    message="以下流程记录本次不提交"
                                    description={(
                                        <ul>
                                            {confirmationPlan.blockedFailures.map((failure) => (
                                                <li key={failure.recordId}>
                                                    {failure.recordTitle || `流程记录 ${failure.recordId}`}：{failure.reason}
                                                </li>
                                            ))}
                                        </ul>
                                    )}
                                />
                            )}
                            {operatorGroups.length > 0 && (
                                <OperatorSelectContentSlot
                                    context={{
                                        mode: 'plan',
                                        planMode: confirmationPlan.mode,
                                        actionId: confirmationPlan.actionId,
                                        manualNodeId: confirmationPlan.manualNodeId,
                                    }}
                                    groups={operatorGroups}
                                    value={operatorSelectionValue}
                                    initialValue={operatorInitialValue}
                                    errors={operatorSelectionErrors}
                                    errorMessage={operatorSelectionErrorMessage}
                                    disabled={manualRefreshing || actionLoading}
                                    onChange={handleOperatorSelectionChange}
                                />
                            )}
                        </Space>
                    )}
                </Form>
                    )}
                </div>

            </ResizableModal>

            {responseType === 'OPERATOR_SELECT' && (
                <OperatorSelectView
                    options={options}
                    records={standaloneOperatorRecords}
                    onChange={(operatorSelectMap) => {
                        const currentRequest = request;
                        setOptions([]);
                        setResponseType(null);
                        if (Object.keys(operatorSelectMap).length > 0) {
                            handleLegacySubmit({
                                ...currentRequest,
                                operatorSelectMap,
                            });
                        }
                    }}
                />
            )}

            {responseType && responseType !== 'OPERATOR_SELECT' && (
                <ManualView
                    options={options}
                    onChange={(value) => {
                        const currentRequest = request;
                        setOptions([]);
                        setResponseType(null);
                        if (value) {
                            handleLegacySubmit({
                                ...currentRequest,
                                manualNodeId: value,
                            });
                        }
                    }}
                />
            )}

            {batchPlan && batchPlan.groups[batchGroupIndex] && (
                <OperatorSelectView
                    key={`${batchPlan.groups[batchGroupIndex].signature}-${batchGroupIndex}`}
                    options={batchPlan.groups[batchGroupIndex].options}
                    title={batchPlan.groups[batchGroupIndex].title}
                    description={batchPlan.groups[batchGroupIndex].description}
                    records={batchGroupOperatorRecords}
                    onChange={handleBatchGroupChange}
                />
            )}

            <ResizableModal
                title="提交失败记录"
                open={batchFailures.length > 0}
                footer={null}
                onCancel={() => setBatchFailures([])}
            >
                <div>
                    <p>以下流程记录未提交成功，已保持待办：</p>
                    <ul>
                        {batchFailures.map((failure) => (
                            <li key={failure.recordId}>
                                {failure.recordTitle || `流程记录 ${failure.recordId}`}：{failure.reason}
                            </li>
                        ))}
                    </ul>
                </div>
            </ResizableModal>
        </>
    )
}
