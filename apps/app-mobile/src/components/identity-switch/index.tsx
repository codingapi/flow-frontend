import React from "react";
import { Button, Popup, Selector, Tag, Toast } from "antd-mobile";
import { IDENTITY_OPTIONS, getOperatorIdentity, setOperatorIdentity } from "@/config/identity";

/**
 * 移动端「操作身份」切换条（演示用）。
 *
 * <p>身份是「以什么身份办事」，不是「能看到什么数据」（issue #297）：切换后所有 {@code /api/} 请求
 * 都会带上 {@code operatorIdentity}，引擎据此决定取人脚本走哪条分支，并把本次操作身份写进记录留痕；
 * 但列表可见范围不随身份变化（默认按人员跨身份查询）。
 *
 * <p>移动端用**页内横条 + 底部弹层**，不用悬浮球：审批页底部是「同意 / 拒绝」操作区，
 * 悬浮球会盖住按钮，误触代价太大。
 *
 * <p>切换后整页刷新：身份同时影响审批面板的可用动作、取人脚本上下文与本次提交的留痕身份。
 */
const DEFAULT_OPTION_VALUE = '__default__';

const toOptionValue = (identity: string): string => identity || DEFAULT_OPTION_VALUE;

const fromOptionValue = (value: string): string => (
    value === DEFAULT_OPTION_VALUE ? '' : value
);

const IdentitySwitch: React.FC = () => {

    // 展示值必须随外部变化同步：登录态失效、其他标签页改动身份都要反映到界面上，
    // 否则会出现「横条显示 department1、请求其实按默认身份发出」的假象。
    const [applied, setApplied] = React.useState<string>(getOperatorIdentity() ?? '');
    const [open, setOpen] = React.useState(false);
    const [value, setValue] = React.useState<string>(applied);

    React.useEffect(() => {
        const sync = () => {
            const next = getOperatorIdentity() ?? '';
            setApplied(next);
        };
        sync();
        window.addEventListener('hashchange', sync);
        window.addEventListener('storage', sync);
        return () => {
            window.removeEventListener('hashchange', sync);
            window.removeEventListener('storage', sync);
        };
    }, []);

    const handleOpen = () => {
        // 每次打开都以「已生效身份」为初值，避免上次未确认的选择残留
        setValue(applied);
        setOpen(true);
    };

    const handleApply = () => {
        setOperatorIdentity(value);
        setOpen(false);
        Toast.show({content: `已切换为${value || '默认身份'}`, duration: 800});
        window.location.reload();
    };

    return (
        <>
            <div
                onClick={handleOpen}
                style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 8,
                    padding: '8px 12px',
                    background: '#fff',
                    borderRadius: 8,
                    margin: '8px 0',
                }}
            >
                <span style={{fontSize: 13, color: '#666'}}>操作身份</span>
                <Tag color={applied ? 'primary' : 'default'}>{applied || '默认身份'}</Tag>
                <span style={{marginLeft: 'auto', fontSize: 13, color: '#1677ff'}}>切换</span>
            </div>

            <Popup
                visible={open}
                onMaskClick={() => setOpen(false)}
                onClose={() => setOpen(false)}
                bodyStyle={{borderTopLeftRadius: 12, borderTopRightRadius: 12}}
            >
                <div style={{padding: 16}}>
                    <div style={{fontSize: 16, fontWeight: 600, marginBottom: 12}}>选择操作身份</div>
                    <Selector
                        columns={1}
                        value={[toOptionValue(value)]}
                        options={IDENTITY_OPTIONS.map(item => ({
                            label: item.label,
                            value: toOptionValue(item.value),
                        }))}
                        onChange={(selected) => {
                            if (selected.length === 0) {
                                // antd-mobile 允许点空已选项，这里不允许「无选择」
                                return;
                            }
                            setValue(fromOptionValue(selected[0]));
                        }}
                    />
                    <div style={{fontSize: 12, color: '#999', margin: '8px 0 16px'}}>
                        身份只影响流程操作与脚本匹配，不影响列表可见范围
                    </div>
                    <Button
                        block
                        color={"primary"}
                        disabled={value === applied}
                        onClick={handleApply}
                    >
                        确定
                    </Button>
                </div>
            </Popup>
        </>
    );
};

export default IdentitySwitch;
