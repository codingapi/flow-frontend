import React from "react";

/**
 *  视图绑定插件，提供视图组件注册和获取功能
 */
export class ViewBindPlugin {

    private readonly cache:Map<string,React.ComponentType<any>>;

    private  static readonly instance:ViewBindPlugin = new ViewBindPlugin();

    private constructor(){
        this.cache = new Map();
    }

    public static getInstance(){
        return this.instance;
    }

    public register(name:string,view:React.ComponentType<any>){
        this.cache.set(name,view);
    }

    /**
     * 注销已注册的视图组件，注销后回退到框架默认实现。
     */
    public unregister(name:string){
        this.cache.delete(name);
    }

    public get(name:string){
        return this.cache.get(name);
    }

}
