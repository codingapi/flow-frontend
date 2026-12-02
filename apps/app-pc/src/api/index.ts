import {HttpClient, resolveHttpTimeout} from "@coding-flow/flow-core";
import { message } from "antd";
import { getOperatorIdentity } from "@/config/identity";

/**
 * 全局向流程引擎接口注入当前身份（issue #288）。
 *
 * <p>引擎的身份来自「操作者对象」，而后端控制器统一用请求参数 {@code operatorIdentity} 声明当前身份，
 * 因此这里在 HttpClient 的公共查询参数里注入。发起 / 审批 / 待办 / 设计等包共用同一个 HttpClient 出口，
 * 不需要每个页面各自拼参数。
 *
 * <p>注入范围仅限 {@code /api/} 前缀（flow-core 的 {@code defaultQueryParamsPathPrefixes} 默认值）：
 * 宿主自有接口（如 {@code /user/list} 这类基于 SearchRequest 的列表接口）会把 query 参数当成
 * 查询字段解析，多带一个 {@code operatorIdentity} 就会报
 * `Field operatorIdentity not found in class hierarchy`。
 *
 * <p>返回值约定：未设置过身份时返回空对象，让后端回退到登录用户自身的身份；
 * 设置过（包括显式选择「默认身份」）时始终携带该参数，保证「切回默认身份」能被后端识别。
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
