import React from "react";
import { done, list, notify, todo } from "@/api/record.ts";
import { forceSync, forceSyncPermission, type ForceSyncResult } from "@/api/workflow.ts";
import { ApprovalPanelDrawer, FlowTitle, WorkflowSelectModal } from "@coding-flow/flow-pc-approval";
import { Table, type TableProps } from "@coding-flow/flow-pc-ui";
import { Button, message, Popconfirm, Space, Tabs, Tag, type TabsProps } from "antd";
import dayjs from "dayjs";
import { EventBus, type ActionType } from "@coding-flow/flow-core";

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
            width: 80,
        },
        {
            dataIndex: 'processId',
            title: '实例编码',
            width: 210,
            ellipsis: true,
        },
        {
            dataIndex: 'title',
            title: '流程名称',
            width: 180,
            ellipsis: true,
            render: (value) => {
                return <FlowTitle title={value} />
            }
        },
        {
            dataIndex: 'readTime',
            title: '读取状态',
            width: 90,
            render: (value) => {
                return value ? '已读' : '未读';
            }
        },
        {
            dataIndex: 'nodeName',
            title: '节点名称',
            width: 120,
            ellipsis: true,
        },
        {
            dataIndex: 'createTime',
            title: '创建时间',
            width: 170,
            render: (text) => {
                return dayjs(text).format('YYYY-MM-DD HH:mm:ss');
            }
        },
        {
            dataIndex: 'currentOperatorId',
            title: '办理人',
            hidden: true,
        },
        {
            title: '办理人',
            width: 180,
            render: (_, record) => {
                // 「谁 + 以什么身份」合并展示，避免「审批人」「身份」两列各自取值的语义歧义。
                // 待办/抄送/全部流程：展示待办归属人与归属身份（issue #288）；
                // 已办：优先展示实际办理人与办理身份（issue #306），历史数据没有办理人时回退到归属人。
                // 列表本身不按身份过滤（issue #297），身份为空表示该人员未启用多身份，即默认身份。
                const isDone = !!record.recordState;
                const operatorName = isDone
                    ? (record.handleOperatorName || record.currentOperatorName)
                    : record.currentOperatorName;
                const operatorIdentity = isDone
                    ? (record.handleOperatorIdentity || record.currentOperatorIdentity)
                    : record.currentOperatorIdentity;
                return (
                    <Space size={4}>
                        <span>{operatorName}</span>
                        <Tag color={operatorIdentity ? 'blue' : undefined}>
                            {operatorIdentity || '默认身份'}
                        </Tag>
                    </Space>
                );
            }
        },
        {
            dataIndex: 'recordState',
            title: '状态',
            width: 80,
            render: (text) => {
                return text ? '已办' : '待办';
            }
        },
        {
            dataIndex: 'option',
            title: '操作',
            width: 90,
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
                    scroll={{x: 1200}}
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
                    scroll={{x: 1200}}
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
                    scroll={{x: 1200}}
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
                    scroll={{x: 1200}}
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
              列表查询默认不按身份过滤（issue #297）：同一人员的所有身份记录都在列表里，
              身份只作为记录留痕在下方的「身份」列展示。当前操作身份由右下角切换器统一控制，
              这里不再重复提示，避免误导成「换个身份就看不到待办了」。
            */}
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