import {ActionSheet} from "antd-mobile";
import React from "react";

interface PopconfirmProps {
    title: string;
    onConfirm?: () => void;
    children?: React.ReactNode;
}

export const Popconfirm: React.FC<PopconfirmProps> = (props) => {

    // 收起动画期间弹层仍在页面上，只允许打开状态下的确认触发回调。
    const [visible, setVisible] = React.useState(false);

    return (
        <>
            <ActionSheet
                extra={props.title}
                cancelText='取消'
                visible={visible}
                actions={[{text: '确认', key: 'ok', onClick: visible ? props.onConfirm : undefined}]}
                closeOnAction
                onClose={() => setVisible(false)}
            />
            <div
                onClick={() => {
                    setVisible(true);
                }}
            >
                {props.children}
            </div>
        </>
    )
}
