import config from '@/config.ts';
import { ClientError } from '@/lib/ClientError.ts';

type RpcParams = {
    [key: string]: any;
};

export let language = () => document.documentElement.lang;

export async function rpc(
    method: string,
    params: RpcParams = {},
    guiInfo: boolean = true,
): Promise<any> {
    const id = Date.now();

    if (guiInfo) {
        params['client_version'] = config.clientInfo.version;
        params['client_id'] = config.clientInfo.id;
    }

    const data = {
        jsonrpc: '2.0',
        id,
        method,
        params,
    };

    const response = await fetch(config.apiBaseUrl, {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json',
        },
        body: JSON.stringify(data),
    });

    if (!response.ok) {
        throw new Error(response.statusText);
    }

    const json = await response.json();

    if (json.error) {
        throw new ClientError(
            json.error.message,
            json.error.code,
            json.error.data,
        );
    }

    return json.result;
}

export async function versionInfo(): Promise<any> {
    return rpc('version_info', {}, false);
}

export async function profileNames(): Promise<string[]> {
    return rpc('profile_names', {}, false);
}

export async function maxAnonymousBatchSize(): Promise<number> {
    const result: number | string | { value: number | string } = await rpc(
        'conf_max_anonymous_batch_size',
        {},
        false,
    );
    // Some backends return the limit directly instead of wrapping it in an object.
    const value = typeof result === 'object' ? result.value : result;
    return typeof value === 'string' ? Number(value) : value;
}

export async function createBatch(domains: string[]): Promise<string> {
    return rpc('batch_create', { domains }, false);
}

export type BatchStatus = {
    waiting_count: number;
    running_count: number;
    finished_count: number;
    waiting_tests?: string[];
    running_tests?: string[];
    finished_tests?: string[];
};

export function isBatchFinished(status: BatchStatus): boolean {
    return Number(status.waiting_count) === 0 && Number(status.running_count) === 0;
}

export async function getBatchStatus(batchId: string, includeTests = true): Promise<BatchStatus> {
    return rpc(
        'batch_status',
        {
            batch_id: batchId,
            ...(includeTests ? {
                list_waiting_tests: true,
                list_running_tests: true,
                list_finished_tests: true,
            } : {}),
        },
        false,
    );
}

export type Nameservers = {
    ns: string;
    ip?: string;
};

export type DSInfo = {
    digest: string;
    algorithm: number;
    digtype: number;
    keytag: number;
};

export type StartDomainTestData = {
    domain: string;
    ipv4?: boolean;
    ipv6?: boolean;
    nameservers?: Nameservers[];
    ds_info?: DSInfo[];
    profile?: string;
    client_id?: string;
    client_version?: string;
    priority?: number;
    queue?: number;
    language?: string;
};

export type ResultLevel = 'INFO' | 'NOTICE' | 'WARNING' | 'ERROR' | 'CRITICAL';

export type ResultDataResult = {
    level: ResultLevel;
    message: string;
    module: string;
    testcase: string;
};

export type ResultData = {
    created_at: string;
    hash_id: string;
    params: StartDomainTestData;
    results: ResultDataResult[];
    testcase_descriptions: Record<string, string>;
};

export async function startDomainTest(
    data: StartDomainTestData,
): Promise<string> {
    return rpc('start_domain_test', { ...data, language: language() });
}

export type TestProgress = {
    result: number;
};

export async function testProgress(testId: string): Promise<number> {
    return rpc('test_progress', { test_id: testId }, false);
}

export async function hasTestFailed(testId: string): Promise<boolean> {
    const { state } = await rpc('job_status', { job_id: testId }, false);
    return state === 'cancelled' || state === 'crashed';
}

export async function getTestResults(testId: string): Promise<ResultData> {
    return rpc('get_test_results', { id: testId, language: language() }, false);
}

export async function getTestParams(testId: string): Promise<StartDomainTestData> {
    return rpc('get_test_params', { test_id: testId }, false);
}

export type TldUrlData = {
    tld?: string;
    url?: string;
};

export async function getTldUrl(domain: string): Promise<TldUrlData> {
    return rpc('get_tld_url', { domain }, false);
}

export type ParentZoneData = {
    ds_list: DSInfo[];
    ns_list: Nameservers[];
};

export async function fetchFromParent(domain: string): Promise<ParentZoneData> {
    return rpc(
        'get_data_from_parent_zone',
        {
            language: language(),
            domain,
        },
        false,
    );
}

export type TestHistoryFilter = 'all' | 'delegated' | 'undelegated';

export type TestHistoryData = {
    domain: string;
};

export type TestHistoryItem = {
    id: number;
    created_at: string;
    overall_result: 'ok' | 'warning' | 'error' | 'critical';
    undelegated: boolean;
};

export async function getTestHistory(
    { domain }: TestHistoryData,
    offset: number = 0,
    limit: number = 100,
    filter: TestHistoryFilter = 'all',
): Promise<TestHistoryItem[]> {
    return rpc(
        'get_test_history',
        {
            offset,
            limit,
            filter,
            frontend_params: { domain },
        },
        false,
    );
}
