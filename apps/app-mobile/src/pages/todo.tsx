import {Empty, List, Tag, Tabs} from "antd-mobile";
import React from "react";
import {done, list, notify, todo} from "@/api/record.ts";
import dayjs from "dayjs";
import {TextIcon} from "@coding-flow/flow-mobile-ui";
import {useNavigate} from "react-router";

interface TodoListProps {
    type: 'todo' | 'done' | 'notify' | 'list';   // 固定类型，用于区分不同列表
}

const TodoList: React.FC<TodoListProps> = ({type}) => {
    const [records, setRecords] = React.useState<any[]>([]);

    const navigate = useNavigate();

    // 获取数据
    const fetchData = React.useCallback(() => {
        const request = {current: 1, pageSize: 100};
        const apiMap = {todo, done, notify, list};
        const api = apiMap[type];

        if (api) {
            api(request).then((res) => {
                if (res.success) {
                    setRecords(res.data);
                }
            });
        }
    }, [type]);

    React.useEffect(() => {
        fetchData();
    }, [fetchData]);

    if (records.length === 0) {
        return (
            <Empty description={"暂无数据"}/>
        )
    }

    const handleApproval = (recordId: string) => {
        navigate('/approval', {
            state: {
                recordId: recordId,
                review: type !== 'todo'
            }
        });
    }

    return (
        <List
            style={{'--border-top': 'none'}}
        >
            {records.map((record) => {
                // 「谁 + 以什么身份」合并展示，避免单独一列「身份」语义不清。
                // 待办/抄送/全部：展示待办归属人与归属身份（issue #288）；
                // 已办：优先展示实际办理人与办理身份（issue #306），历史数据回退到归属人。
                // 列表本身不按身份过滤（issue #297），身份为空表示默认身份。
                const isDone = type === 'done';
                const operatorName = isDone
                    ? (record.handleOperatorName || record.currentOperatorName)
                    : record.currentOperatorName;
                const operatorIdentity = isDone
                    ? (record.handleOperatorIdentity || record.currentOperatorIdentity)
                    : record.currentOperatorIdentity;
                return (
                    <List.Item
                        style={{
                            padding: 8,
                        }}
                        onClick={() => {
                            handleApproval(record.recordId);
                        }}
                        key={record.recordId}
                        prefix={(
                            <TextIcon text={record.workTitle}/>
                        )}
                        description={(
                            <>
                                <div>{record.nodeName} {record.workTitle}</div>
                                <div>实例编码：{record.processId}</div>
                            </>
                        )}
                        extra={
                            <div style={{display: "flex", flexDirection: "column", alignItems: "flex-end"}}>
                                <span>{dayjs(record.createTime).format("YYYY-MM-DD HH:mm:ss")}</span>
                                <span style={{marginTop: 4}}>{operatorName}</span>
                                <Tag
                                    style={{marginTop: 2}}
                                    color={operatorIdentity ? 'primary' : 'default'}
                                >
                                    {operatorIdentity || '默认身份'}
                                </Tag>
                            </div>
                        }
                    >
                        {record.title}
                    </List.Item>
                );
            })}
        </List>
    );
};

const TodoPage: React.FC = () => {
    const [currentKey, setCurrentKey] = React.useState('todo');

    return (
        <div>
            <Tabs activeKey={currentKey} onChange={setCurrentKey}>
                <Tabs.Tab title="待办" key="todo">
                    <TodoList type="todo"/>
                </Tabs.Tab>
                <Tabs.Tab title="已办" key="done">
                    <TodoList type="done"/>
                </Tabs.Tab>
                <Tabs.Tab title="抄送" key="notify">
                    <TodoList type="notify"/>
                </Tabs.Tab>
                <Tabs.Tab title="全部" key="list">
                    <TodoList type="list"/>
                </Tabs.Tab>
            </Tabs>
        </div>
    );
};

export default TodoPage;