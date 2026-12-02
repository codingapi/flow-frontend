import React from "react";
import { done, list, notify, todo } from "@/api/record.ts";
import { forceSync, forceSyncPermission, type ForceSyncResult } from "@/api/workflow.ts";
import { ApprovalPanelDrawer, FlowTitle, WorkflowSelectModal } from "@coding-flow/flow-pc-approval";
import { Table, type TableProps } from "@coding-flow/flow-pc-ui";
import { Alert, Button, message, Popconfirm, Space, Tabs, type TabsProps } from "antd";
import dayjs from "dayjs";
import { EventBus, type ActionType } from "@coding-flow/flow-core";
import { getOperatorIdentity } from "@/config/identity";

const TodoPage: React.FC = () => {

    const actionAll = React.useRef<ActionType>(null);
    const actionTodo = React.useRef<ActionType>(null);
    const actionDone = React.useRef<ActionType>(null);
    const actionNotify = React.useRef<ActionType>(null);

    const [selectVisible, setSelectVisible] = React.useState(false);
    const [approvalVisible, setApprovalVisible] = React.useState(false);
    const [reviewVisible, setReviewVisible] = React.useState(false);
    const [workflowCode, setWorkflowCode] = React.useState<string>('');
    const [currentRecordId, setCurrentRecordId] = React.useState<string>('');
    const [currentTab, setCurrentTab] = React.useState<string>('todo');
    // 同步流程属于流程管理员的干预操作，非管理员不展示该操作
    const [canForceSync, setCanForceSync] = React.useState<boolean>(false);

    React.useEffect(() => {
        forceSyncPermission().then(res => {
            setCanForceSync(!!res.data);
        })
    }, []);

    /**
     * 把该流程实例的配置同步为最新流程设计（仅未完成的流程允许操作）
     */
    const handleForceSync = (record: any) => {
        forceSync({
            workCode: record.workCode,
            processIds: [record.processId],
        }).then(res => {
            if (res.success) {
                const result = res.data as ForceSyncResult | undefined;
                if ((result?.syncedProcessIds?.length ?? 0) > 0) {
                    message.success('同步成功');
                } else {
                    message.info('该流程已是最新设计，无需同步');
                }
                actionAll.current?.reload();
            }
        })
    }

    const columns: TableProps<any>['columns'] = [
        {
            dataIndex: 'recordId',
            title: '编号',
        },
        {
            dataIndex: 'processId',
            title: '实例编码',
        },
        {
            dataIndex: 'title',
            title: '流程名称',
            render: (value) => {
                return <FlowTitle title={value} />
            }
        },
        {
            dataIndex: 'readTime',
            title: '读取状态',
            render: (value) => {
                return value ? '已读' : '未读';
            }
        },
        {
            dataIndex: 'nodeName',
            title: '节点名称',
        },
        {
            dataIndex: 'createTime',
            title: '创建时间',
            render: (text) => {
                return dayjs(text).format('YYYY-MM-DD HH:mm:ss');
            }
        },
        {
            dataIndex: 'currentOperatorId',
            title: '审批人',
            hidden: true,
        },
        {
            dataIndex: 'currentOperatorName',
            title: '审批人',
        },
        {
            dataIndex: 'currentOperatorIdentity',
            title: '身份',
            render: (value) => {
                // 身份为空表示默认身份（issue #288）；待办 / 已办 / 抄送均按身份隔离
                return value || '默认身份';
            }
        },
        {
            dataIndex: 'recordState',
            title: '状态',
            render: (text) => {
                return text ? '已办' : '待办';
            }
        },
        {
            dataIndex: 'option',
            title: '操作',
            render: (_, record) => {
                if (currentTab === 'todo') {
                    return (
                        <Space>
                            <a
                                onClick={() => {
                                    setCurrentRecordId(record.recordId);
                                    setReviewVisible(false);
                                    setApprovalVisible(true);
                                }}
                            >办理</a>
                        </Space>
                    )
                } else if (currentTab === 'all') {
                    return (
                        <Space>
                            <a
                                onClick={() => {
                                    setCurrentRecordId(record.recordId);
                                    setReviewVisible(true);
                                    setApprovalVisible(true);
                                }}
                            >详情</a>
                            {
                                // 仅未完成的流程（flowState=0 运行中）允许把配置同步为最新设计
                                canForceSync && record.flowState === 0 && (
                                    <Popconfirm
                                        title={"确认将该流程的配置同步为最新流程设计吗？"}
                                        onConfirm={() => {
                                            handleForceSync(record);
                                        }}
                                    >
                                        <a>同步流程</a>
                                    </Popconfirm>
                                )
                            }
                        </Space>
                    )
                } else {
                    return (
                        <Space>
                            <a
                                onClick={() => {
                                    setCurrentRecordId(record.recordId);
                                    setReviewVisible(true);
                                    setApprovalVisible(true);
                                }}
                            >详情</a>
                        </Space>
                    )
                }

            }
        }
    ];

    const items: TabsProps['items'] = [
        {
            key: 'todo',
            label: '我的待办',
            children: (
                <Table
                    rowKey={"recordId"}
                    actionType={actionTodo}
                    columns={columns}
                    request={(request) => {
                        return todo(request) as any;
                    }}
                />
            )
        },
        {
            key: 'done',
            label: '我的已办',
            children: (
                <Table
                    rowKey={"recordId"}
                    actionType={actionDone}
                    columns={columns}
                    request={(request) => {
                        return done(request) as any;
                    }}
                />
            )
        },
        {
            key: 'notify',
            label: '我的抄送',
            children: (
                <Table
                    rowKey={"recordId"}
                    actionType={actionNotify}
                    columns={columns}
                    request={(request) => {
                        return notify(request) as any;
                    }}
                />
            )
        },
        {
            key: 'all',
            label: '全部流程',
            children: (
                <Table
                    rowKey={"recordId"}
                    actionType={actionAll}
                    columns={columns}
                    request={(request) => {
                        return list(request) as any;
                    }}
                />
            )
        },
    ];

    const reloadCurrentTab = () => {
        if (currentTab === 'all') {
            actionAll.current?.reload();
        }
        if (currentTab === 'done') {
            actionDone.current?.reload();
        }
        if (currentTab === 'todo') {
            actionTodo.current?.reload();
        }
        if (currentTab === 'notify') {
            actionNotify.current?.reload();
        }
    }

    React.useEffect(() => {
        reloadCurrentTab();
    }, [currentTab]);


    React.useEffect(() => {
        EventBus.getInstance().on('compile', () => {
            alert('compile')
        });
        return () => {
            EventBus.getInstance().off('compile');
        }
    }, []);

    return (
        <div>
            {/*
              身份提示：待办/已办/抄送都按「人员 + 身份」隔离查询。
              用户以非默认身份发起流程、审批人却是默认身份的人员时，会在默认身份下才能看到该待办，
              这里把当前身份显式展示出来，避免误判成「待办丢了」。
            */}
            <Alert
                type={"info"}
                showIcon
                style={{marginBottom: 12}}
                message={`当前身份：${getOperatorIdentity() || '默认身份'}`}
                description={"待办 / 已办 / 抄送按身份隔离，只显示落在当前身份下的记录；切换身份后列表会变化。发起流程时审批人未指定身份，其待办落在「默认身份」下。"}
            />
            <Tabs
                items={items}
                centered={true}
                defaultActiveKey={currentTab}
                onChange={(currentKey) => {
                    setCurrentTab(currentKey);
                }}
                tabBarExtraContent={{
                    right: (
                        <Button
                            key={"create"}
                            type={'primary'}
                            onClick={() => {
                                setCurrentRecordId('');
                                setReviewVisible(false);
                                setSelectVisible(true);
                            }}>发起流程</Button>
                    )
                }}
            />

            <WorkflowSelectModal
                open={selectVisible}
                onSelect={(code) => {
                    setWorkflowCode(code);
                    setSelectVisible(false);
                    setApprovalVisible(true);
                }}
                onClose={() => {
                    setSelectVisible(false);
                }}
            />

            <ApprovalPanelDrawer
                workflowCode={workflowCode}
                open={approvalVisible}
                recordId={currentRecordId}
                review={reviewVisible}
                onClose={() => {
                    setApprovalVisible(false);
                    reloadCurrentTab();
                }}
            />


        </div>
    )
}

export default TodoPage;