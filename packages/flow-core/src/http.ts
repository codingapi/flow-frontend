import axios, {AxiosInstance} from "axios";
import {sleep} from "./sleep";
import {Base64Utils} from "./base64";
import {FlowMessageKey, FlowMessageRegistry} from "./message";

export interface MessageBox {
    success: (msg: string) => void;
    error: (msg: string) => void;
}

/**
 * 接口请求超时时间（毫秒）在 localStorage 中的配置键。
 * 未配置时使用默认值 {@link DEFAULT_HTTP_TIMEOUT}。
 */
export const FLOW_HTTP_TIMEOUT_KEY = 'flow_http_timeout';

/** 默认接口请求超时时间（毫秒），未配置 localStorage 时生效。 */
const DEFAULT_HTTP_TIMEOUT = 10000;

/**
 * 解析接口请求超时时间（毫秒）。
 * 优先读取 localStorage 中 {@link FLOW_HTTP_TIMEOUT_KEY} 对应的配置，
 * 未配置或配置值非法（非正数）时回退到默认值。
 */
export function resolveHttpTimeout(): number {
    const raw = localStorage.getItem(FLOW_HTTP_TIMEOUT_KEY);
    if (!raw) {
        return DEFAULT_HTTP_TIMEOUT;
    }
    const value = Number(raw);
    return Number.isFinite(value) && value > 0 ? value : DEFAULT_HTTP_TIMEOUT;
}

export type Response = {
    success: boolean;
    errCode?: string;
    errMessage?: string;
    data?: any;
    total?: number;
}

/**
 * 全局默认请求头提供者：每次请求都会被调用，返回的键值会合并到请求头中（issue #301）。
 *
 * <p>请求上下文（例如当前操作身份）应放在请求头而不是 query：引擎的查询接口用
 * `SearchRequest` 接收请求，会把 query 参数当作实体过滤字段解析，多带一个
 * `operatorIdentity` 就会报 `Field operatorIdentity not found in class hierarchy`。
 *
 * <p>返回值约定：`undefined` / `null` 的键会被忽略；空字符串会被保留，
 * 用于表达「显式选择默认身份」与「未携带」的区别。
 */
export type DefaultHeadersProvider = () => Record<string, string | undefined>;

/**
 * 把宿主注入的默认请求头合并到已有请求头上（issue #301）。
 *
 * <p>合并规则：`undefined` / `null` 的键跳过（表示本次不携带）；空字符串保留，
 * 用于表达「显式选择默认身份」与「未携带该头」的区别。已有请求头中同名的值会被覆盖。
 *
 * @param headers  已有请求头
 * @param provider 默认请求头提供者
 * @returns 合并后的新对象，不修改入参
 */
export function mergeDefaultHeaders(
    headers: Record<string, any>,
    provider: DefaultHeadersProvider
): Record<string, any> {
    const merged: Record<string, any> = {...headers};
    const defaults = provider ? provider() : undefined;
    if (defaults) {
        Object.keys(defaults).forEach((key) => {
            const value = defaults[key];
            if (value !== undefined && value !== null) {
                merged[key] = value;
            }
        });
    }
    return merged;
}

/**
 * 全局默认查询参数提供者：每次请求都会被调用，返回的键值会合并到请求的 query 参数中。
 *
 * <p>用于宿主向所有接口声明公共上下文（例如当前操作者身份 {@code operatorIdentity}），
 * 避免每个页面、每个包各自拼参数。返回空对象表示不注入。
 *
 * <p>注意：身份等请求上下文请改用 {@link HttpClient.defaultHeaders}，不要放进 query，
 * 否则会污染基于 `SearchRequest` 的列表接口（issue #301）。
 */
export type DefaultQueryParamsProvider = () => Record<string, any>;

export class HttpClient {
    /**
     * 全局默认查询参数提供者。宿主应在应用启动时设置一次，对所有 HttpClient 实例生效。
     *
     * <pre>
     * HttpClient.defaultQueryParams = () => ({ operatorIdentity: localStorage.getItem('flow_operator_identity') || undefined });
     * </pre>
     */
    public static defaultQueryParams: DefaultQueryParamsProvider = () => ({});

    /**
     * 全局默认请求头提供者。宿主应在应用启动时设置一次，对所有 HttpClient 实例生效。
     *
     * <pre>
     * HttpClient.defaultHeaders = () => ({ 'X-Operator-Identity': getOperatorIdentity() ?? undefined });
     * </pre>
     */
    public static defaultHeaders: DefaultHeadersProvider = () => ({});

    /**
     * 公共查询参数生效的接口路径前缀，默认只注入流程引擎自身的接口（{@code /api/}）。
     *
     * <p>**不要**把默认值放宽成「所有请求」：宿主的自有接口常把 query 参数直接映射成查询条件
     * （例如基于 `SearchRequest` / `FastRepository` 的列表接口），多一个未声明的参数就会
     * 抛 `Field xxx not found in class hierarchy`，表现为页面 500。缩到 {@code /api/} 前缀
     * 即可避免污染宿主接口，同时不影响流程的发起、查询、审批等全部引擎接口。
     */
    public static defaultQueryParamsPathPrefixes: string[] = ['/api/'];

    private readonly api: AxiosInstance;
    private messageBox: MessageBox;

    constructor(timeout: number, messageBox: MessageBox, baseUrl = '') {
        this.messageBox = messageBox;
        this.api = axios.create({
            timeout: timeout,
            baseURL: baseUrl,
            headers: {
                "Content-Type": "application/json",
            },
        });

        this.addRequestInterceptors();
        this.addResponseInterceptors();
    }


    public setMessageBox(messageBox: MessageBox) {
        this.messageBox = messageBox;
    }


    /**
     * 判断当前请求是否落在公共查询参数的注入范围内。
     *
     * <p>比较时把 {@code baseURL} 与 {@code url} 拼成完整路径，避免宿主配置了 baseURL 后前缀匹配失效。
     * 白名单为空时不注入任何请求（显式关闭）。
     */
    private static matchesDefaultQueryScope(config: any): boolean {
        const prefixes = HttpClient.defaultQueryParamsPathPrefixes;
        if (!prefixes || prefixes.length === 0) {
            return false;
        }
        const baseURL: string = config?.baseURL || '';
        const url: string = config?.url || '';
        // 绝对地址（http/https）说明请求发往第三方，不注入身份等上下文
        if (/^https?:\/\//i.test(url)) {
            return false;
        }
        const target = `${baseURL.replace(/\/$/, '')}${url}`;
        return prefixes.some(prefix => target.startsWith(prefix));
    }

    private addRequestInterceptors() {
        this.api.interceptors.request.use((config: any) => {
            let headers: Record<string, any> = {...(config.headers || {})};
            const token = localStorage.getItem("token");
            if (token) {
                headers.Authorization = `${token}`;
            }
            // 合并宿主注入的公共请求头（例如当前操作身份）。
            // 身份等上下文必须走请求头：query 会被 SearchRequest 当成实体字段解析（issue #301）。
            headers = mergeDefaultHeaders(headers, HttpClient.defaultHeaders);
            config.headers = headers;
            // 合并宿主注入的公共 query 参数（例如当前操作者身份），
            // POST 请求同样以 query 形式携带，后端用 request.getParameter 统一读取。
            // 仅对白名单前缀（默认流程引擎的 /api/）生效，避免污染宿主自有接口的查询参数解析。
            if (HttpClient.matchesDefaultQueryScope(config)) {
                const defaultParams = HttpClient.defaultQueryParams();
                if (defaultParams && Object.keys(defaultParams).length > 0) {
                    config.params = {
                        ...(config.params || {}),
                        ...defaultParams,
                    };
                }
            }
            return config;
        }, (error: any) => {
            return Promise.reject(error);
        });
    }

    private addResponseInterceptors() {
        this.api.interceptors.response.use(async (response: any) => {
                const headers = response.headers;
                const token = headers['authorization'];

                const state = response.status;
                if (state === 200) {
                    if (token) {
                        console.log('reset token', token);
                        localStorage.setItem("token", token)
                    }

                    if (response.data) {
                        const success = response.data.success;
                        if (!success) {
                            const errMessage = response.data.errMessage;
                            const errCode = response.data.errCode;
                            if ("token.expire" === errCode || "token.error" === errCode) {
                                this.messageBox.error(FlowMessageRegistry.getInstance().get(FlowMessageKey.HTTP_TOKEN_EXPIRED));
                                await sleep(1500);
                                // 只清登录态，不能 localStorage.clear()：
                                // 那会顺手抹掉宿主存放的身份（operatorIdentity）、接口超时等配置，
                                // 表现为「切换器显示 department1、请求却按默认身份发出」，排查成本很高
                                localStorage.removeItem("token");
                                window.location.href = '/#login';
                            } else {
                                if ("login.error" === errCode) {
                                    return response;
                                }
                                this.messageBox.error(errMessage)
                            }
                        }
                    } else {
                        this.messageBox.error(FlowMessageRegistry.getInstance().get(FlowMessageKey.HTTP_NO_PERMISSION));
                    }
                }
                return response;
            },
            (error: any) => {
                const response = error.response;
                const state = response.data.status;

                if (state === 403) {
                    this.messageBox.error('抱歉，该账户无权限访问');
                    return {
                        data: {
                            success: false,
                        }
                    }
                }
                return Promise.reject(error);
            }
        )
    }

    public get = async (url: string, params?: any): Promise<Response> => {
        try {
            const response = await this.api.get(url, {
                params
            });
            return response.data as Response;
        } catch (err:any) {
            return {
                success: false,
                errMessage:err.message,
                errCode:'http.error'
            }
        }
    }

    public put = async (url: string, data: any): Promise<Response> => {
        try {
            const response = await this.api.put(url, data);
            return response.data as Response;
        } catch (err:any) {
            return {
                success: false,
                errMessage:err.message,
                errCode:'http.error'
            }
        }
    }

    public delete = async (url: string, params?: any): Promise<Response> => {
        try {
            const response = await this.api.delete(url, {
                params
            });
            return response.data as Response;
        } catch (err:any) {
            return {
                success: false,
                errMessage:err.message,
                errCode:'http.error'
            }
        }
    }

    public post = async (url: string, data: any): Promise<Response> => {
        try {
            const response = await this.api.post(url, data);
            return response.data as Response;
        } catch (err:any) {
            return {
                success: false,
                errMessage:err.message,
                errCode:'http.error'
            }
        }
    }


    public page = async (url: string, params: any, sort: any, filter: any, match: {
        key: string,
        type: string
    }[]): Promise<Response> => {
        const base64Match = Base64Utils.stringToBase64(JSON.stringify(match));
        const base64Sort = Base64Utils.stringToBase64(JSON.stringify(sort));
        const base64Filter = Base64Utils.stringToBase64(JSON.stringify(filter));

        const response = await this.get(url, {
            ...params,
            sort: base64Sort,
            filter: base64Filter,
            params: base64Match,
        });

        if (response.success) {
            const list = response.data.total > 0 ? response.data.list : [];
            return {
                data: list,
                success: response.success,
                total: response.data.total
            };
        } else {
            return {
                data: [],
                success: response.success,
                total: 0
            }
        }
    }


    public download = async (url: string, filename?: string) => {
        try {
            const token = localStorage.getItem("token");
            const response = await axios.get(url, {
                responseType: 'blob',
                headers: {
                    'Authorization': token,
                }
            });
            const bytes = await response.data;
            const blob = new Blob([bytes]);
            const downloadUrl = window.URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = downloadUrl;
            a.download = filename || 'result.csv';
            a.click();
        } catch (e) {
            console.log(e);
        }
    }

    public postDownload = async (url: string, data: any, filename?: string) => {
        try {
            const token = localStorage.getItem("token");
            const response = await axios.post(url, data, {
                responseType: 'blob',
                headers: {
                    'Authorization': token,
                }
            });
            const bytes = await response.data;
            const blob = new Blob([bytes]);
            const downloadUrl = window.URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = downloadUrl;
            a.download = filename || 'result.csv';
            a.click();
        } catch (e) {
            console.log(e);
        }
    }

}