import {HttpClient, resolveHttpTimeout} from "@coding-flow/flow-core";
import { message } from "antd";
import { getOperatorIdentity } from "@/config/identity";

/**
 * 全局向流程引擎接口注入当前操作身份（issue #288 / #297）。
 *
 * <p>与 {@code app-pc} 同一做法：后端控制器统一用请求参数 {@code operatorIdentity} 声明当前身份，
 * 因此在 HttpClient 的公共查询参数里注入，待办查询、审批、发起等包共用一个出口，
 * 页面之间不需要各自拼参数。
 *
 * <p>注入范围仅限 {@code /api/} 前缀（flow-core 的 {@code defaultQueryParamsPathPrefixes} 默认值）：
 * 宿主自有接口（如 {@code /user/login}）多带一个未声明的 query 参数会报解析错误。
 *
 * <p>返回值约定：未设置过身份时返回空对象，让后端回退到登录用户自身的身份；
 * 设置过（包括显式选择「默认身份」的空串）时始终携带该参数，保证「切回默认身份」能被后端识别。
 */
HttpClient.defaultQueryParams = () => {
    const identity = getOperatorIdentity();
    return identity === null ? {} : { operatorIdentity: identity };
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
