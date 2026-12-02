import React from 'react';
import ReactDOM from 'react-dom/client';
import { RouterProvider } from 'react-router';
import { hashRouters } from './config/routers';
import { ConfigProvider } from "antd";
import zhCN from 'antd/locale/zh_CN';
import dayjs from 'dayjs';
import 'dayjs/locale/zh-cn';
import "./index.css";
import IdentitySwitch from "@/components/identity-switch";

dayjs.locale('zh');


// 注册逻辑动态加载：注册依赖（antd Form、表单组件、flow-design 等）不进入首屏 chunk
const Registrations = React.lazy(() => import('@/hooks/registrations'));

/**
 * 身份切换器只在登录后的页面展示（登录页没有身份概念）
 */
const IdentitySwitchHost: React.FC = () => {
    const [visible, setVisible] = React.useState(() => !window.location.hash.startsWith('#/login'));

    React.useEffect(() => {
        const sync = () => setVisible(!window.location.hash.startsWith('#/login'));
        window.addEventListener('hashchange', sync);
        return () => window.removeEventListener('hashchange', sync);
    }, []);

    return visible ? <IdentitySwitch/> : null;
}

const App = () => {

    return (
        <React.StrictMode>
            <ConfigProvider locale={zhCN}>
                {/* 注册组件必须在渲染期执行（registerFormItems 内部调用了 hook），
                    不能放在 useEffect 异步回调里调用 */}
                <React.Suspense fallback={null}>
                    <Registrations />
                </React.Suspense>
                {/* 路由页面均为 React.lazy 动态加载，必须提供 Suspense 兜底 */}
                <React.Suspense fallback={null}>
                    <RouterProvider router={hashRouters} />
                </React.Suspense>
                {/* 全局操作身份切换：身份只影响脚本匹配与操作留痕，不影响列表可见范围 */}
                <IdentitySwitchHost/>
            </ConfigProvider>
        </React.StrictMode>
    )
}

const rootEl = document.getElementById('root');
if (rootEl) {
    const root = ReactDOM.createRoot(rootEl);
    root.render(<App />);
}
