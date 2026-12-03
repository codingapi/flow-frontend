// 默认发起人范围设置脚本，任意人员
export const SCRIPT_DEFAULT_OPERATOR_CREATE =
`// @SCRIPT_TITLE 任意人员
// @SCRIPT_META {"type":"any"}
def run(request){
    return true;
}
`;


// 默认操作人配置脚本，流程创建者（带身份，issue #303）
export const SCRIPT_DEFAULT_OPERATOR_LOAD =
`// @SCRIPT_TITLE 流程创建者  
// @SCRIPT_META {"type":"creator"}
def run(request){
    return [request.getCreatedOperatorKey()]
}
`;

// 发起人设定操作人脚本
export const SCRIPT_INITIATOR_SELECT =
`// @SCRIPT_TITLE 发起人设定
// @SCRIPT_META {"type":"initiator_select"}
def run(request){
    return []
}
`;

// 审批人设定操作人脚本
export const SCRIPT_APPROVER_SELECT =
`// @SCRIPT_TITLE 审批人设定
// @SCRIPT_META {"type":"approver_select"}
def run(request){
    return []
}
`;

// 默认节点标题配置脚本，您有一条待办消息
export const SCRIPT_DEFAULT_NODE_TITLE =
`// @SCRIPT_TITLE 您有一条待办消息
def run(request){
    return "您有一条待办消息"
}
        `


// 默认异常提示文案（issue #296）
export const DEFAULT_ERROR_TRIGGER_MESSAGE =
    '流程未匹配到审批人，无法继续处理，请联系流程管理员';

// 默认异常触发，异常提示（issue #296）
// 不再默认回退到开始节点：回退会让流程停留在发起人手里，但发起人看到的是「发起成功」
export const SCRIPT_DEFAULT_ERROR_TRIGGER =
`// @SCRIPT_TITLE 异常提示
// @SCRIPT_META {"type":"prompt","message":"${DEFAULT_ERROR_TRIGGER_MESSAGE}"}
def run(request){ 
    return [type:'prompt', message:'${DEFAULT_ERROR_TRIGGER_MESSAGE}']
}
`

// 默认条件脚本，默认条件（允许执行）
export const SCRIPT_DEFAULT_CONDITION =
`// @SCRIPT_TITLE 默认条件（允许执行）
def run(request){
    return true;
}
`

// 默认路由脚本，发起节点
export const SCRIPT_DEFAULT_ROUTER =
`// @SCRIPT_TITLE 发起节点
// @SCRIPT_META {"node":"START"}
def run(request){
    return request.getStartNode().getId();
}
`

// 默认触发脚本，示例触发节点（打印触发日志）
export const SCRIPT_DEFAULT_TRIGGER =
`// @SCRIPT_TITLE 示例触发节点（打印触发日志） 
def run(request){ 
    print('hello trigger node.\\n'); 
}
`

// 自定义脚本，默认返回通过
export const SCRIPT_DEFAULT_CUSTOM =
`// @SCRIPT_TITLE 触发通过
// @SCRIPT_META {"trigger":"PASS"}
def run(request){ 
    return 'PASS'; 
}
`

// 子流程脚本，创建当前流程
export const SCRIPT_DEFAULT_SUB_PROCESS =
`// @SCRIPT_TITLE 创建当前流程  
def run(request){ 
    return request.toCreateRequest() 
}
`

// 子流程结果判定脚本，默认等待全部子流程结束
export const SCRIPT_DEFAULT_SUB_PROCESS_RESULT =
`// @SCRIPT_TITLE 全部子流程结束后继续
def run(request){
    return request.findSubProcessRecords(request.getCurrentNode().getId()).size()
        == request.getSubProcessTotal();
}
`
