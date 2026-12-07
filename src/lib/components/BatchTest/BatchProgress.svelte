<script lang="ts">
    import type { Snippet } from 'svelte';
    import config from '@/config';
    import { getBatchStatus, getTestParams, isBatchFinished } from '@/lib/client.ts';
    import { finishStoredTest } from '@/lib/testStorage.ts';
    import * as m from '@/messages';
    import BatchTest, { type BatchTestEntry } from './BatchTest.svelte';

    const {
        batchId,
        children,
        onComplete,
    }: { batchId: string; children?: Snippet<[BatchTestEntry[]]>; onComplete?: () => void } = $props();
    let tests = $state<BatchTestEntry[] | null>(null);
    let loadFailed = $state(false);
    let announcement = $state('');

    $effect(() => {
        const currentId = batchId;

        tests = null;
        loadFailed = false;
        announcement = '';
        const domains = new Map<string, string>();
        let previousStatuses: Map<string, BatchTestEntry['status']> | undefined;
        const resultBase = `${import.meta.env.BASE_URL}${m.getLocale()}/result/`;
        let stopped = false;
        let timer: ReturnType<typeof setTimeout> | undefined;

        async function getDomain(id: string) {
            const cachedDomain = domains.get(id);
            if (cachedDomain !== undefined) return cachedDomain;

            const params = await getTestParams(id).catch(() => null);
            if (!params) return '';

            domains.set(id, params.domain);
            return params.domain;
        }

        const poll = async () => {
            try {
                const status = await getBatchStatus(currentId);
                if (stopped) return;

                const groups = [
                    { ids: status.waiting_tests, status: 'ongoing' },
                    { ids: status.running_tests, status: 'ongoing' },
                    { ids: status.finished_tests, status: 'finished' },
                ] as const;
                const entries = groups.flatMap(({ ids, status }) =>
                    (ids ?? []).map((id) => ({ id, status })),
                );

                const rows = await Promise.all(entries.map(async ({ id, status }) => ({
                    id,
                    status,
                    domain: await getDomain(id),
                    resultUrl: status === 'finished' ? `${resultBase}${id}/` : undefined,
                })));
                if (stopped) return;

                if (previousStatuses) {
                    const finished = rows.filter((row) =>
                        row.status === 'finished' && previousStatuses?.get(row.id) !== 'finished',
                    );
                    if (finished.length) {
                        announcement = `${m.batchTestFinished()}: ${finished.map((row) => row.domain || row.id).join(', ')}`;
                    }
                }
                previousStatuses = new Map(rows.map((row) => [row.id, row.status]));
                tests = rows.sort((first, second) =>
                    Number(second.status === 'finished') - Number(first.status === 'finished') ||
                    first.domain.localeCompare(second.domain) || first.id.localeCompare(second.id),
                );
                loadFailed = false;
                if (isBatchFinished(status)) {
                    void finishStoredTest(currentId).catch((error) => console.warn('Unable to update test history.', error));
                    onComplete?.();
                    return;
                }
            } catch {
                if (stopped) return;
                loadFailed = true;
            }

            timer = setTimeout(poll, config.pollingInterval);
        };

        void poll();

        return () => {
            stopped = true;
            clearTimeout(timer);
        };
    });
</script>

<div class="zm-u-visually-hidden" role="status" aria-live="polite" aria-atomic="true">{announcement}</div>

{#if loadFailed}
    <p role="status">{m.batchTestProgressUnavailable()}</p>
{/if}

{#if tests && children}
    {@render children(tests)}
{:else if tests}
    <BatchTest {tests} />
{/if}
