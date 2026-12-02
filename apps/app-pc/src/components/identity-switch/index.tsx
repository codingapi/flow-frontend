import React from "react";
import { AutoComplete, Button, Card, Space, Tag, Typography } from "antd";
import { IDENTITY_OPTIONS, getOperatorIdentity, setOperatorIdentity } from "@/config/identity";

/**
 * 当前身份切换器（issue #288 演示用）。
 *
 * <p>身份是运行期选择的：同一用户切到 department1 / department2 后，后续所有请求都会带上
 * {@code operatorIdentity}，引擎据此把记录、待办都落在该身份上，从而验证「同一人、多身份、
 * 待办互相隔离」的能力。
 *
 * <p>切换后整页刷新：身份同时影响列表查询、详情与审批面板，刷新是最简单可靠的重新拉取方式。
 */
const IdentitySwitch: React.FC = () => {

    const current = getOperatorIdentity();
    const [value, setValue] = React.useState<string>(current ?? '');

    const applied = current ?? '';
    const dirty = applied !== value;

    const handleApply = () => {
        setOperatorIdentity(value);
        window.location.reload();
    };

    return (
        <div style={{position: 'fixed', right: 16, bottom: 16, zIndex: 1000}}>
            <Card size={"small"} title={"身份切换（演示）"}>
                <Space direction={"vertical"} size={4}>
                    <Space size={4}>
                        <span>当前身份</span>
                        <Tag color={applied ? 'blue' : 'default'}>{applied || '默认身份'}</Tag>
                    </Space>
                    <Space.Compact>
                        <AutoComplete
                            value={value}
                            options={IDENTITY_OPTIONS}
                            onChange={(next) => setValue(next)}
                            placeholder={"如 department1"}
                            style={{width: 180}}
                        />
                        <Button type={"primary"} disabled={!dirty} onClick={handleApply}>
                            切换
                        </Button>
                    </Space.Compact>
                    <Typography.Text type={"secondary"} style={{fontSize: 12}}>
                        切换后页面自动刷新，待办 / 已办 / 抄送会按身份隔离
                    </Typography.Text>
                </Space>
            </Card>
        </div>
    )
};

export default IdentitySwitch;
