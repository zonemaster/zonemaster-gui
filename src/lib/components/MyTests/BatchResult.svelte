<script lang="ts">
    import { onMount } from 'svelte';
    import config from '@/config';
    import { createDateFormatter } from '@/lib/formatDate.ts';
    import { ClientError } from '@/lib/ClientError.ts';
    import { getBatchStatus, getTestParams, isBatchFinished } from '@/lib/client.ts';
    import { finishStoredTest, getStoredTest, type StoredTest } from '@/lib/testStorage.ts';
    import * as m from '@/messages';
    import { localeUrl, resultUrl } from '@/lib/localeUrl.ts';
    import TestHistoryTable, { type TestHistoryRow } from './TestHistoryTable.svelte';

    const { batchId }: { batchId: string } = $props();
    const formatDate = createDateFormatter();
    let storedBatch = $state<StoredTest>();
    let tests = $state<TestHistoryRow[]>();
    let loadError = $state('');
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
        let previousFinishedIds: Set<string> | undefined;

        async function getDomain(id: string) {
            const cachedDomain = domains.get(id);
            if (cachedDomain !== undefined) return cachedDomain;

            const params = await getTestParams(id).catch(() => null);
            if (!params) return '';

            domains.set(id, params.domain);
            return params.domain;
        }

        async function poll() {
            try {
                const batchStatus = await getBatchStatus(batchId);
                if (stopped) return;

                loadError = '';
                const finishedIds = new Set(batchStatus.finished_tests);
                const testIds = new Set([
                    ...finishedIds,
                    ...(batchStatus.running_tests ?? []),
                    ...(batchStatus.waiting_tests ?? []),
                ]);
                const rows = await Promise.all(Array.from(testIds, async (id): Promise<TestHistoryRow> => {
                    const finished = finishedIds.has(id);
                    return {
                        id,
                        name: await getDomain(id),
                        type: 'single',
                        status: finished ? 'finished' : 'ongoing',
                        resultUrl: finished ? resultUrl(id) : undefined,
                    };
                }));
                if (stopped) return;

                const previous = previousFinishedIds;
                if (previous) {
                    const newlyFinished = rows.filter(({ id }) => finishedIds.has(id) && !previous.has(id));
                    if (newlyFinished.length) {
                        announcement = `${m.batchTestFinished()}: ${newlyFinished.map((row) => row.name || row.id).join(', ')}`;
                    }
                }
                previousFinishedIds = finishedIds;
                tests = rows.sort((first, second) =>
                    Number(second.status === 'finished') - Number(first.status === 'finished') ||
                    first.name.localeCompare(second.name) || first.id.localeCompare(second.id),
                );

                if (isBatchFinished(batchStatus)) {
                    void finishStoredTest(batchId).catch((error) => console.warn('Unable to update test history.', error));
                    return;
                }
            } catch (error) {
                if (stopped) return;
                // The backend uses a generic JSON-RPC error code for unknown batches.
                if (error instanceof ClientError && error.message === 'Unknown batch') {
                    loadError = m.batchTestNotFound();
                    return;
                }
                loadError = m.batchTestProgressUnavailable();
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
        <p role="status" class="zm-u-align-center u-m-x-auto">{loadError}</p>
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
