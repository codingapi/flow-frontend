import React from 'react';
import ReactDOM from 'react-dom/client';
import { RouterProvider } from 'react-router';
import { hashRouters } from './config/routers';


// 注册逻辑动态加载：注册依赖（antd-mobile Form、表单组件等）不进入首屏 chunk
const Registrations = React.lazy(() => import('@/hooks/registrations'));

const App = () => {
    return (
        <React.StrictMode>
            {/* 注册与路由必须处在同一个 Suspense 边界内，且路由作为注册组件的子节点：
                注册结果写入 @coding-form/form-engine 的模块级单例 FormRegistry，
                若两个边界并列，路由页面可能先于注册 commit（表单实例未注册，
                打开审批详情会抛 Form Instance must register）；同时 lazy chunk
                加载期间 fallback 为空，注册失败会被静默吞掉。
                由 Registrations 包住路由后，路由一定在注册完成后才挂载。 */}
            <React.Suspense fallback={null}>
                <Registrations>
                    <RouterProvider router={hashRouters}/>
                </Registrations>
            </React.Suspense>
        </React.StrictMode>
    )
}

const rootEl = document.getElementById('root');
if (rootEl) {
  const root = ReactDOM.createRoot(rootEl);
  root.render(<App/>);
}
