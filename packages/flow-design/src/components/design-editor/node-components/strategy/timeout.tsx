import React from "react";
import {Form, InputNumber, Select} from "antd";
import {Field} from "@flowgram.ai/fixed-layout-editor";
import {FieldTip} from "@/components/field-tip";
import styles from "./timeout.module.scss";

const MILLISECONDS_PER_MINUTE = 60_000;
type TimeoutTime = string | number | null | undefined;

// 节点数据始终保留原始毫秒值，只在输入框边界换算，避免重开或保存时重复转换。
function displayMinutes(timeoutTime: TimeoutTime) {
    if (timeoutTime == null || String(timeoutTime).trim() === '') return null;
    const milliseconds = Number(timeoutTime);
    return Number.isFinite(milliseconds) ? milliseconds / MILLISECONDS_PER_MINUTE : null;
}

/**
 * 超时策略配置
 * @constructor
 */
export const TimeoutStrategy:React.FC = () => {

    const [form] = Form.useForm();

    return (
        <Form
            form={form}
            className={styles.fullWidth}
            layout="vertical"
        >
            <Form.Item
                label={
                    <FieldTip
                        label={"超时类型"}
                        description={"节点超时后自动执行的动作。"}
                        items={[
                            {label: "自动提醒", detail: "超时后发送提醒，不改变审批状态。"},
                            {label: "自动同意", detail: "超时后自动通过该节点。"},
                            {label: "自动拒绝", detail: "超时后自动拒绝该节点。"},
                        ]}
                    />
                }
                name={["TimeoutStrategy","type"]}
            >
                <Field<string>
                    name={"TimeoutStrategy.type"}
                    render={({field: {value, onChange}}) => (
                        <>
                            <Select
                                value={value}
                                onChange={onChange}
                                options={[
                                    { label: '自动提醒', value: 'REMIND' },
                                    { label: '自动同意', value: 'PASS' },
                                    { label: '自动拒绝', value: 'REJECT' },
                                ]}
                            />
                        </>
                    )}
                />
            </Form.Item>

            <Form.Item
                label={
                    <FieldTip
                        label={"超时时间(分钟)"}
                        description={"触发超时动作的等待时长，单位为分钟。"}
                    />
                }
                name={["TimeoutStrategy","timeoutTime"]}
            >
                <Field<TimeoutTime>
                    name={"TimeoutStrategy.timeoutTime"}
                    render={({field: {value, onChange}}) => (
                        <InputNumber<number>
                            aria-label="超时时间(分钟)"
                            className={styles.fullWidth}
                            controls={false}
                            value={displayMinutes(value)}
                            onChange={minutes => {
                                // 清空属于中间编辑状态，后端只接受整数毫秒。
                                if (minutes == null || minutes < 0) return;
                                const milliseconds = Math.round(minutes * MILLISECONDS_PER_MINUTE);
                                if (Number.isSafeInteger(milliseconds)) onChange(String(milliseconds));
                            }}
                        />
                    )}
                />
            </Form.Item>
        </Form>
    )
}
