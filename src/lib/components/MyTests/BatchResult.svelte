<script lang="ts">
    import { onMount } from 'svelte';
    import config from '@/config';
    import type { Severity } from '@/lib/alert.svelte.ts';
    import Alert from '@/lib/components/Alert/Alert.svelte';
    import { createDateFormatter } from '@/lib/formatDate.ts';
    import { ClientError } from '@/lib/ClientError.ts';
    import { getBatchStatus, getTestParams, hasTestFailed, isBatchFinished } from '@/lib/client.ts';
    import { decodeDomain } from '@/lib/decodeDomain.ts';
    import { finishStoredTest, getStoredTest, type StoredTest } from '@/lib/testStorage.ts';
    import * as m from '@/messages';
    import { localeUrl, resultUrl } from '@/lib/localeUrl.ts';
    import TestHistoryTable, { type TestHistoryRow } from './TestHistoryTable.svelte';

    const { batchId }: { batchId: string } = $props();
    const formatDate = createDateFormatter();
    let storedBatch = $state<StoredTest>();
    let tests = $state<TestHistoryRow[]>();
    let loadError = $state<{ severity: Severity; message: string }>();
    let announcement = $state('');

    onMount(() => {
        let stopped = false;
        let timer: ReturnType<typeof setTimeout> | undefined;

        document.title = config.setTitle(m.batchTestResult());
        getStoredTest(batchId).then((test) => {
            if (stopped || test?.type !== 'batch') return;
            storedBatch = test;
            if (test.name) document.title = config.setTitle(test.name);
        }).catch((error) => console.warn('Unable to read test history.', error));

        const domains = new Map<string, string>();
        const failedTests = new Map<string, boolean>();
        let previousFinishedIds: Set<string> | undefined;

        async function getDomain(id: string) {
            const cachedDomain = domains.get(id);
            if (cachedDomain !== undefined) return cachedDomain;

            const params = await getTestParams(id).catch(() => null);
            if (!params) return '';

            const domain = decodeDomain(params.domain);
            domains.set(id, domain);
            return domain;
        }

        async function getFinishedStatus(id: string) {
            if (!failedTests.has(id)) {
                const failed = await hasTestFailed(id).catch(() => null);
                if (failed !== null) failedTests.set(id, failed);
            }

            return failedTests.get(id) ? 'failed' : 'finished';
        }

        async function poll() {
            try {
                const batchStatus = await getBatchStatus(batchId);
                if (stopped) return;

                loadError = undefined;
                const finishedIds = new Set(batchStatus.finished_tests);
                const testIds = new Set([
                    ...finishedIds,
                    ...(batchStatus.running_tests ?? []),
                    ...(batchStatus.waiting_tests ?? []),
                ]);
                const rows = await Promise.all(Array.from(testIds, async (id): Promise<TestHistoryRow> => {
                    const finished = finishedIds.has(id);
                    const [name, status] = await Promise.all([
                        getDomain(id),
                        finished ? getFinishedStatus(id) : ('ongoing' as const),
                    ]);
                    return {
                        id,
                        name,
                        type: 'single',
                        status,
                        resultUrl: finished ? resultUrl(id) : undefined,
                    };
                }));
                if (stopped) return;

                const previous = previousFinishedIds;
                if (previous) {
                    const newlyFinished = rows.filter(({ id }) => finishedIds.has(id) && !previous.has(id));
                    if (newlyFinished.length) {
                        const names = (status: TestHistoryRow['status']) => newlyFinished
                            .filter((row) => row.status === status)
                            .map((row) => row.name || row.id)
                            .join(', ');
                        const finishedNames = names('finished');
                        const failedNames = names('failed');

                        announcement = [
                            finishedNames && `${m.batchTestFinished()}: ${finishedNames}`,
                            failedNames && `${m.batchTestFailed()}: ${failedNames}`,
                        ].filter(Boolean).join('. ');
                    }
                }
                previousFinishedIds = finishedIds;
                tests = rows.sort((first, second) =>
                    Number(finishedIds.has(second.id)) - Number(finishedIds.has(first.id)) ||
                    first.name.localeCompare(second.name) || first.id.localeCompare(second.id),
                );

                if (isBatchFinished(batchStatus)) {
                    void finishStoredTest(batchId).catch((error) => console.warn('Unable to update test history.', error));
                    return;
                }
            } catch (error) {
                if (stopped) return;
                // The backend uses a generic JSON-RPC error code for unknown batches.
                if (
                    error instanceof ClientError &&
                    (error.message === 'Unknown batch' || Number(error.code) === -32602)
                ) {
                    loadError = { severity: 'error', message: m.batchTestNotFound() };
                    return;
                }
                loadError = { severity: 'warning', message: m.batchTestProgressUnavailable() };
            }

            timer = setTimeout(poll, config.pollingInterval);
        }

        void poll();

        return () => {
            stopped = true;
            clearTimeout(timer);
        };
    });
</script>

<h1 class="zm-faq-title zm-u-align-center u-m-x-auto">{m.batchTestResult()}</h1>
<p class="preamble zm-u-align-center u-m-x-auto">
    {batchId}
    {#if storedBatch}
        {@const date = new Date(storedBatch.createdAt)}
        · <time datetime={date.toISOString()}>{formatDate(date)}</time>
    {/if}
</p>
<section class="rhythm zm-faq-section">
    <div class="zm-u-visually-hidden" role="status" aria-live="polite" aria-atomic="true">{announcement}</div>
    {#if loadError}
        <Alert severity={loadError.severity} variant="centered">{loadError.message}</Alert>
    {/if}
    {#if tests}
        <TestHistoryTable
            caption={m.batchTestTests()}
            animateRows
            showStatusLegend
            showHistoryColumns={false}
            rows={tests}
        />
    {/if}
    {#if storedBatch}
        <div class="zm-batch-tests__back">
            <a class="zm-button" href={localeUrl('my-tests/')}>
                <i class="bi bi-arrow-left" aria-hidden="true"></i>
                {m.myTestsNav()}
            </a>
        </div>
    {/if}
</section>
