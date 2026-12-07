<script lang="ts">
    import { onMount } from 'svelte';
    import { SvelteSet } from 'svelte/reactivity';
    import config from '@/config';
    import * as m from '@/messages';
    import { getBatchStatus, isBatchFinished, testProgress } from '@/lib/client.ts';
    import { finishStoredTest, getStoredTests, type StoredTest } from '@/lib/testStorage.ts';
    import TestHistoryTable, { type TestHistoryRow } from './TestHistoryTable.svelte';

    let tests = $state<StoredTest[] | null>(null);
    let loadFailed = $state(false);
    const unavailable = new SvelteSet<string>();

    async function checkFinished(test: StoredTest) {
        if (test.type === 'batch') return isBatchFinished(await getBatchStatus(test.id, false));
        return Number(await testProgress(test.id)) === 100;
    }

    onMount(() => {
        m.setLocale(document.documentElement.lang);
        let stopped = false;
        let timer: ReturnType<typeof setTimeout> | undefined;

        const checkPending = async () => {
            const pending = tests?.filter((test) => !test.finished);
            if (!pending?.length) return;

            await Promise.all(pending.map(async (test) => {
                let finished: boolean;
                try {
                    finished = await checkFinished(test);
                } catch {
                    if (!stopped) unavailable.add(test.id);
                    return;
                }

                if (stopped) return;
                unavailable.delete(test.id);
                if (!finished) return;

                await finishStoredTest(test.id).catch((error) => console.warn('Unable to update test history.', error));
                if (!stopped) test.finished = true;
            }));

            if (!stopped && pending.some((test) => !test.finished)) {
                timer = setTimeout(checkPending, config.pollingInterval);
            }
        };

        getStoredTests().then((savedTests) => {
            if (stopped) return;
            tests = savedTests;
            void checkPending();
        }).catch(() => {
            if (!stopped) loadFailed = true;
        });

        return () => {
            stopped = true;
            clearTimeout(timer);
        };
    });

    function toHistoryRow(test: StoredTest): TestHistoryRow {
        const showResult = test.finished || test.type === 'batch';
        let status: TestHistoryRow['status'] = 'ongoing';
        if (test.finished) status = 'finished';
        else if (unavailable.has(test.id)) status = 'unavailable';

        return {
            id: test.id,
            name: test.type === 'single' ? test.domain : test.name || test.id,
            type: test.type,
            createdAt: test.createdAt,
            status,
            resultUrl: showResult ? `${import.meta.env.BASE_URL}${m.getLocale()}/result/${test.id}/` : undefined,
        };
    }
</script>

{#if loadFailed}
    <p role="status">{m.myTestsLoadFailed()}</p>
{:else if !tests}
    <p role="status">{m.fetching()}</p>
{:else if tests.length === 0}
    <div class="zm-u-align-center">
        <p class="u-m-x-auto">{m.myTestsEmpty()}</p>
    </div>
{:else}
    <TestHistoryTable
        caption={m.testHistory()}
        nameHeading={m.myTestsDomainOrBatchName()}
        rows={tests.map(toHistoryRow)}
    />
{/if}
