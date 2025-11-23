import {Client4} from 'mattermost-redux/client';
import {ClientError} from 'mattermost-redux/client/client4';

import manifest from '../manifest';

export default class Client {
    constructor() {
        this.url = `/plugins/${manifest.id}/api/v1`;
    }

    getAttributes = async (userID = '') => {
        return this.doGet(`${this.url}/attributes?user_id=` + userID);
    };

    getMentionGroups = async () => {
        return this.doGet(`${this.url}/mention-groups`);
    };

    createMentionGroup = async (group) => {
        return this.doPost(`${this.url}/mention-groups`, group);
    };

    updateMentionGroup = async (group) => {
        return this.doPut(`${this.url}/mention-groups`, group);
    };

    deleteMentionGroup = async (groupName) => {
        return this.doDelete(`${this.url}/mention-groups?group_name=${groupName}`);
    };

    doGet = async (url, body, headers = {}) => {
        const options = {
            method: 'get',
            headers,
        };

        const response = await fetch(url, Client4.getOptions(options));

        if (response.ok) {
            return response.json();
        }

        const text = await response.text();

        throw new ClientError(Client4.url, {
            message: text || '',
            status_code: response.status,
            url,
        });
    };

    doPost = async (url, body, headers = {}) => {
        const options = {
            method: 'post',
            body: JSON.stringify(body),
            headers,
        };

        const response = await fetch(url, Client4.getOptions(options));

        if (response.ok) {
            return response.json();
        }

        const text = await response.text();

        throw new ClientError(Client4.url, {
            message: text || '',
            status_code: response.status,
            url,
        });
    };

    doPut = async (url, body, headers = {}) => {
        const options = {
            method: 'put',
            body: JSON.stringify(body),
            headers,
        };

        const response = await fetch(url, Client4.getOptions(options));

        if (response.ok) {
            return response.json();
        }

        const text = await response.text();

        throw new ClientError(Client4.url, {
            message: text || '',
            status_code: response.status,
            url,
        });
    };

    doDelete = async (url, headers = {}) => {
        const options = {
            method: 'delete',
            headers,
        };

        const response = await fetch(url, Client4.getOptions(options));

        if (response.ok) {
            return true;
        }

        const text = await response.text();

        throw new ClientError(Client4.url, {
            message: text || '',
            status_code: response.status,
            url,
        });
    };
}
