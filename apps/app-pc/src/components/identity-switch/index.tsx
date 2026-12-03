import React from "react";
import { AutoComplete, Button, Card, Space, Tag, Typography } from "antd";
import { IDENTITY_OPTIONS, getOperatorIdentity, setOperatorIdentity } from "@/config/identity";

/**
 * 当前操作身份切换器（演示用）。
 *
 * <p>身份是「以什么身份办事」，不是「能看到什么数据」（issue #297）：
 * 切换后后续请求仍带上请求头 {@code X-Operator-Identity}，引擎据此决定取人脚本走哪条路径
 * （例如 a 身份对应 L1 领导、b 身份对应 L2 领导），并把本次操作身份写进记录留痕
 * （{@code createOperatorIdentity} / {@code submitOperatorIdentity}）。
 *
 * <p>但列表可见范围不再随身份变化：待办 / 已办 / 抄送默认按人员跨身份查询，
 * 只有显式传 {@code identityScope=LOCKED} 才锁定身份。
 *
 * <p>切换后整页刷新：身份同时影响审批面板的可用动作、取人脚本上下文与本次提交的留痕身份，
 * 刷新是最简单可靠的重新拉取方式。
 */
const IdentitySwitch: React.FC = () => {

    // 展示值必须随外部变化同步：登录态失效会清 token，其他标签页 / 路由切换也可能改动身份。
    // 若只在首次挂载时读一次，就会出现「卡片显示 department1、请求其实按默认身份发出」的假象。
    const [applied, setApplied] = React.useState<string>(getOperatorIdentity() ?? '');
    const [value, setValue] = React.useState<string>(applied);

    React.useEffect(() => {
        const sync = () => {
            const next = getOperatorIdentity() ?? '';
            setApplied(next);
            setValue(next);
        };
        sync();
        window.addEventListener('hashchange', sync);
        window.addEventListener('storage', sync);
        return () => {
            window.removeEventListener('hashchange', sync);
            window.removeEventListener('storage', sync);
        };
    }, []);

    const dirty = applied !== value;

    const handleApply = () => {
        setOperatorIdentity(value);
        window.location.reload();
    };

    return (
        <div style={{position: 'fixed', right: 16, bottom: 16, zIndex: 1000}}>
            <Card size={"small"} title={"操作身份（演示）"}>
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
                        身份只影响流程操作与脚本匹配，不影响列表可见范围
                    </Typography.Text>
                </Space>
            </Card>
        </div>
    )
};

export default IdentitySwitch;
