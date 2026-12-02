import {Empty, List, Tabs} from "antd-mobile";
import React from "react";
import {done, list, notify, todo} from "@/api/record.ts";
import dayjs from "dayjs";
import {TextIcon} from "@coding-flow/flow-mobile-ui";
import {useNavigate} from "react-router";
import IdentitySwitch from "@/components/identity-switch";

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
            {records.map((record) => (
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
                            {/* 记录归属身份（留痕信息）：列表本身不按身份过滤（issue #297） */}
                            <div>身份：{record.currentOperatorIdentity || '默认身份'}</div>
                        </>
                    )}
                    extra={
                        <div style={{display: "flex", flexDirection: "column", alignItems: "flex-end"}}>
                            <span>{dayjs(record.createTime).format("YYYY-MM-DD HH:mm:ss")}</span>
                            <span style={{marginTop: 4}}>{record.currentOperatorName}</span>
                        </div>
                    }
                >
                    {record.title}
                </List.Item>
            ))}
        </List>
    );
};

const TodoPage: React.FC = () => {
    const [currentKey, setCurrentKey] = React.useState('todo');

    return (
        <div>
            {/*
              操作身份切换（issue #297）：身份决定取人脚本走哪条分支、本次操作写哪个身份留痕，
              但不影响列表可见范围——待办 / 已办 / 抄送默认按人员跨身份查询。
            */}
            <IdentitySwitch/>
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