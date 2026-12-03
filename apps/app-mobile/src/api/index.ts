import {HttpClient, resolveHttpTimeout} from "@coding-flow/flow-core";
import { message } from "antd";
import { getOperatorIdentity } from "@/config/identity";

/**
 * 全局向流程引擎接口注入当前操作身份（issue #288 / #297 / #301）。
 *
 * <p>与 {@code app-pc} 同一做法：后端控制器统一声明当前身份，因此在 HttpClient 的公共请求头里注入，
 * 待办查询、审批、发起等包共用一个出口，页面之间不需要各自拼参数。
 *
 * <p>必须走请求头而不是 query：引擎的查询接口用 {@code SearchRequest} 接收请求，会把 query 参数
 * 当作实体过滤字段解析，多带一个 {@code operatorIdentity} 就会报
 * `Field operatorIdentity not found in class hierarchy`，待办/已办/抄送/流程列表全部 500（issue #301）。
 *
 * <p>返回值约定：未设置过身份时返回空对象，让后端回退到登录用户自身的身份；
 * 设置过（包括显式选择「默认身份」的空串）时始终携带该请求头，保证「切回默认身份」能被后端识别。
 */
HttpClient.defaultHeaders = () => {
    const identity = getOperatorIdentity();
    return identity === null ? {} : {"X-Operator-Identity": identity};
};

export const httpClient = new HttpClient(resolveHttpTimeout(),{
    success:(msg:string)=>{
        message.success(msg)
    },
    error:(msg:string)=>{
        console.log(msg);
        message.error(msg)
    }
})
