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
 * 全局默认查询参数提供者：每次请求都会被调用，返回的键值会合并到请求的 query 参数中。
 *
 * <p>用于宿主向所有接口声明公共上下文（例如当前操作者身份 {@code operatorIdentity}），
 * 避免每个页面、每个包各自拼参数。返回空对象表示不注入。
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


    private addRequestInterceptors() {
        this.api.interceptors.request.use((config: any) => {
            const token = localStorage.getItem("token");
            if (token) {
                config.headers = {
                    Authorization: `${token}`,
                } as any;
            }
            // 合并宿主注入的公共 query 参数（例如当前操作者身份），
            // POST 请求同样以 query 形式携带，后端用 request.getParameter 统一读取
            const defaultParams = HttpClient.defaultQueryParams();
            if (defaultParams && Object.keys(defaultParams).length > 0) {
                config.params = {
                    ...(config.params || {}),
                    ...defaultParams,
                };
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
                                localStorage.clear();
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