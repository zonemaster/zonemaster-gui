<script lang="ts">
    import type { Snippet } from 'svelte';
    import config from '@/config';
    import { getBatchStatus, getTestParams, isBatchFinished } from '@/lib/client.ts';
    import { finishStoredTest } from '@/lib/testStorage.ts';
    import * as m from '@/messages';
    import { activeBatchId } from './activeBatchId.ts';
    import BatchTest, { type BatchTestEntry } from './BatchTest.svelte';

    const { batchId, children }: { batchId?: string; children?: Snippet<[BatchTestEntry[]]> } = $props();
    const id = $derived(batchId ?? $activeBatchId);
    let tests = $state<BatchTestEntry[] | null>(null);
    let loadFailed = $state(false);

    $effect(() => {
        const currentId = id;
        if (!currentId) return;

        tests = null;
        loadFailed = false;
        const domains = new Map<string, string>();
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

                tests = rows.sort((first, second) =>
                    first.domain.localeCompare(second.domain) || first.id.localeCompare(second.id),
                );
                loadFailed = false;
                if (isBatchFinished(status)) {
                    void finishStoredTest(currentId).catch((error) => console.warn('Unable to update test history.', error));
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

{#if id}
    {#if loadFailed}
        <p role="status">{m.batchTestProgressUnavailable()}</p>
    {/if}

    {#if tests && children}
        {@render children(tests)}
    {:else if tests}
        <BatchTest {tests} />
    {/if}
{/if}
