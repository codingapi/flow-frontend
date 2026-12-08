import { httpClient } from ".";

export const compile = (body: any) => {
    return httpClient.post('/api/script/compile', body);
}

export const getMetadata = (metaType: string) => {
    return httpClient.get(`/api/script/metadata/${metaType}`);
}
