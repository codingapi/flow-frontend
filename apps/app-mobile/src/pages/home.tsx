import {Button, Space } from "antd-mobile";
import React from "react";
import { useNavigate } from "react-router";
import {routers} from "@/config/routers.tsx";
import IdentitySwitch from "@/components/identity-switch";


const HomePage:React.FC = ()=>{

    const navigate = useNavigate();

    return (
        <div>
            <div style={{
                display: "flex",
                flexDirection: "column",
                justifyContent: "center",
                alignItems:'center'
            }}><h1>Flow-Engine Home Page</h1></div>
            {/*
              操作身份切换（issue #297）：身份决定取人脚本走哪条分支、本次操作写哪个身份留痕，
              但不影响列表可见范围。入口固定在首页，待办列表与审批页不再为它让出空间。
            */}
            <IdentitySwitch/>
            <Space>
                {routers.filter(item=>item.path!=='/' && !item.hidden).map(item => {
                    return (
                        <Button
                            onClick={()=>navigate(item.path)}
                        >{item.name}
                        </Button>
                    )
                })}
            </Space>
        </div>
    )
}

export default HomePage;