import type {FlowContent} from '@coding-flow/flow-types';

// 默认没有管理权限，场景只需给出实际可用的动作与记录。
export const approvalFixture = (overrides: Partial<FlowContent>): FlowContent => ({
    recordId: 36, processId: 'leave-1', workId: '1', workCode: 'leave',
    workTitle: '请假', workDescription: '', createTime: 0,
    nodeId: 'review', nodeName: '审批', nodeType: 'APPROVAL', title: '审批请假',
    view: 'default', code: 'review', adviceRequired: false, signRequired: false,
    form: {name: '请假单', code: 'leave', fields: [], subForms: []},
    fieldPermissions: [], todos: [], actions: [], actionList: [], mergeable: false,
    createOperator: {id: 1, name: '发起人'}, currentOperator: {id: 2, name: '审批人'},
    flowState: 0, recordState: 0, histories: [], nodes: [],
    revoke: false, urge: false, resetSubProcess: false, reissue: false,
    ...overrides,
});
