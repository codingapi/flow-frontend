import {FlowApprovalApi, FlowActionPrecheckResult} from "@coding-flow/flow-approval-presenter";
import {action as actionRecord, create as createRecord, processNodes as postProcessNodes,revoke as revokeRecord,urge as urgeRecord,resetSubProcess as resetSubProcessRecord,reissue as reissueRecord, precheck as precheckRecord} from "@/api/record";

export class FlowApprovalApiImpl implements FlowApprovalApi {

    create = async (body: Record<string, any>,mockKey:string)=> {
        const response = await createRecord(body,mockKey);
        if(response.success){
            return response.data;
        }
    }

    action =async (body: Record<string, any>,mockKey:string)=> {
        return await actionRecord(body,mockKey);
    }

    precheck = async (body: Record<string, any>, mockKey: string): Promise<FlowActionPrecheckResult[]> => {
        const response = await precheckRecord(body, mockKey);
        if (!response.success) {
            throw new Error(response.errMessage || '预检失败');
        }
        const data = response.data;
        if (Array.isArray(data)) {
            return data as FlowActionPrecheckResult[];
        }
        if (data && Array.isArray(data.list)) {
            return data.list as FlowActionPrecheckResult[];
        }
        return [];
    }

    processNodes =async (body: Record<string, any>,mockKey:string)=> {
        const response =  await postProcessNodes(body,mockKey);
        if(response.success){
            return response.data.list;
        }
        return []
    }

    revoke =async (id:any,mockKey:string)=> {
        return await revokeRecord(id,mockKey);
    }

    urge =async (id:any,mockKey:string)=> {
        return await urgeRecord(id,mockKey);
    }

    resetSubProcess =async (body:Record<string, any>,mockKey:string)=> {
        return await resetSubProcessRecord(body,mockKey);
    }

    reissue =async (body:Record<string, any>,mockKey:string)=> {
        return await reissueRecord(body,mockKey);
    }

}