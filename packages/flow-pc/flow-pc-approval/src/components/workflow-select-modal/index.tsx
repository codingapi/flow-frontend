import React from "react";
import {options} from "@/api/workflow";
import {Button, Modal, Space, Spin} from "antd";
import {formatErrorMessage} from "./format_error";
import styles from "./workflow_select_modal.module.scss";

interface Select {
    label: string;
    value: string;
}

interface WorkflowSelectModalProps {
    open: boolean;
    onClose: () => void;
    onSelect?:(code: string) => void;
}

const LOAD_ERROR_MESSAGE = '加载流程列表失败，请稍后重试';

export const WorkflowSelectModal: React.FC<WorkflowSelectModalProps> = (props) => {

    const [option, setOption] = React.useState<Select[]>([]);
    const [loading, setLoading] = React.useState(true);
    const [error, setError] = React.useState<string | null>(null);

    React.useEffect(() => {
        let active = true;
        setLoading(true);
        setError(null);

        options()
            .then((res) => {
                if (!active) {
                    return;
                }
                if (res?.success) {
                    const list = Array.isArray(res.data?.list) ? res.data.list : [];
                    setOption(list);
                    setError(null);
                } else {
                    setOption([]);
                    setError(formatErrorMessage(res?.errMessage, LOAD_ERROR_MESSAGE));
                }
            })
            .catch((err: unknown) => {
                if (!active) {
                    return;
                }
                setOption([]);
                setError(formatErrorMessage(err, LOAD_ERROR_MESSAGE));
            })
            .finally(() => {
                if (active) {
                    setLoading(false);
                }
            });

        return () => {
            active = false;
        };
    }, []);

    const renderContent = () => {
        if (loading) {
            return (
                <div className={styles.state}>
                    <Spin size="small"/>
                    <span>加载中...</span>
                </div>
            );
        }
        if (error) {
            return (
                <div className={styles.error} role="alert">
                    {error}
                </div>
            );
        }
        if (option.length === 0) {
            return (
                <div className={styles.empty}>
                    暂无可发起的流程
                </div>
            );
        }
        return (
            <Space wrap className={styles.optionList} data-testid="workflow-option-list">
                {option.map((item) => {
                    return (
                        <Button
                            key={item.value}
                            type={'primary'}
                            title={item.label}
                            className={styles.optionButton}
                            onClick={() => {
                                props.onSelect?.(item.value);
                            }}
                        >
                            {item.label}
                        </Button>
                    );
                })}
            </Space>
        );
    };

    return (
        <Modal
            open={props.open}
            onCancel={props.onClose}
            title={"请选择发起流程"}
            width={"min(720px, 90vw)"}
            footer={false}
        >
            <div className={styles.content} data-testid="workflow-select-content">
                {renderContent()}
            </div>
        </Modal>
    );
};