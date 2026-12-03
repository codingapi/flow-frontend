import React from "react";
import { Button, Popup, Selector, Toast } from "antd-mobile";
import { IDENTITY_OPTIONS, getOperatorIdentity, setOperatorIdentity } from "@/config/identity";
import styles from "./index.module.css";

/**
 * 移动端「操作身份」切换（演示用）。
 *
 * <p>身份是「以什么身份办事」，不是「能看到什么数据」（issue #297）：切换后所有 {@code /api/} 请求
 * 都会带上 {@code X-Operator-Identity}，引擎据此决定取人脚本走哪条分支，并把本次操作身份写进记录留痕；
 * 但列表可见范围不随身份变化（默认按人员跨身份查询）。
 *
 * <p>入口是**首页（{@code pages/home.tsx}）上的一张卡片**，点击后弹出底部选择层：
 * 待办列表不再为身份条预留顶部空间，审批页底部是「通过 / 拒绝」操作区也不会被遮挡。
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
            {/* 入口卡片：挂在首页（pages/home.tsx），不占待办列表的顶部空间 */}
            <div
                className={styles.card}
                role="button"
                aria-label={`操作身份：${applied || '默认身份'}，点击切换`}
                onClick={handleOpen}
            >
                <span className={`${styles.dot} ${applied ? styles.dotActive : ''}`}/>
                <span className={styles.label}>操作身份</span>
                <span className={`${styles.value} ${applied ? styles.valueActive : ''}`}>
                    {applied || '默认身份'}
                </span>
                <span className={styles.action}>切换</span>
            </div>

            <Popup
                visible={open}
                onMaskClick={() => setOpen(false)}
                onClose={() => setOpen(false)}
                bodyClassName={styles.popupBody}
            >
                <div className={styles.popupContent}>
                    <div className={styles.popupTitle}>选择操作身份</div>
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
                    <div className={styles.popupTip}>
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
