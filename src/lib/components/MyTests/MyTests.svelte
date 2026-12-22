<script lang="ts">
    import { onMount } from 'svelte';
    import { SvelteSet } from 'svelte/reactivity';
    import config from '@/config';
    import Button from '@/lib/components/Button/Button.svelte';
    import * as m from '@/messages';
    import { getBatchStatus, hasTestFailed, isBatchFinished, testProgress } from '@/lib/client.ts';
    import { deleteStoredTest, finishStoredTest, getStoredTests, type StoredTest } from '@/lib/testStorage.ts';
    import { resultUrl } from '@/lib/localeUrl.ts';
    import TestHistoryTable, { type TestHistoryRow } from './TestHistoryTable.svelte';

    let tests = $state<StoredTest[] | null>(null);
    let loadFailed = $state(false);
    let deleteFailed = $state(false);
    const deleting = new SvelteSet<string>();

    const maxConsecutiveFailures = 10;
    const unavailable = new SvelteSet<string>();
    const stopPollingById = new Map<string, () => void>();

    let deleteDialog: HTMLDialogElement;
    let selectedTest = $state<StoredTest | undefined>();

    function requestDelete(id: string) {
        selectedTest = tests?.find((test) => test.id === id);
        if (selectedTest && !deleting.has(id)) deleteDialog.showModal();
    }

    async function deleteTest() {
        const id = selectedTest?.id;
        if (!id || deleting.has(id)) return;

        deleteDialog.close();
        deleting.add(id);
        deleteFailed = false;

        try {
            await deleteStoredTest(id);
            tests = tests?.filter((test) => test.id !== id) ?? null;

            stopPollingById.get(id)?.();
        } catch {
            deleteFailed = true;
        } finally {
            deleting.delete(id);
        }
    }

    async function getTestStatus(test: StoredTest) {
        try {
            if (test.type === 'batch') {
                return isBatchFinished(await getBatchStatus(test.id, false)) ? 'finished' : 'ongoing';
            }

            if (Number(await testProgress(test.id)) !== 100) return 'ongoing';

            return (await hasTestFailed(test.id).catch(() => false)) ? 'failed' : 'finished';
        } catch {
            return 'unavailable';
        }
    }

    function pollTest(test: StoredTest) {
        const { id } = test;
        let failures = 0;
        let timer: ReturnType<typeof setTimeout> | undefined;

        function stop() {
            clearTimeout(timer);
            window.removeEventListener('focus', poll);
            unavailable.delete(id);
            stopPollingById.delete(id);
        }

        async function poll() {
            const status = await getTestStatus(test);
            if (!stopPollingById.has(id)) return;

            if (status === 'finished' || status === 'failed') {
                const failed = status === 'failed';

                await finishStoredTest(id, failed).catch((error) => {
                    console.warn('Unable to update test history.', error);
                });

                if (stopPollingById.has(id)) {
                    test.failed = failed;
                    test.finished = true;
                }

                stop();
                return;
            }

            if (status === 'unavailable') {
                unavailable.add(id);
                failures++;
            } else {
                unavailable.delete(id);
                failures = 0;
            }

            if (failures >= maxConsecutiveFailures) {
                window.addEventListener('focus', poll, { once: true });
            } else {
                timer = setTimeout(poll, config.pollingInterval);
            }
        }

        stopPollingById.set(id, stop);
        void poll();
    }

    onMount(() => {
        m.setLocale(document.documentElement.lang);
        let stopped = false;

        getStoredTests().then((savedTests) => {
            if (stopped) return;

            tests = savedTests;

            for (const test of tests) {
                if (!test.finished) pollTest(test);
            }
        }).catch(() => {
            if (!stopped) loadFailed = true;
        });

        return () => {
            stopped = true;

            for (const stop of stopPollingById.values()) stop();
        };
    });

    function displayName(test: StoredTest) {
        return test.type === 'single' ? test.domain : test.name || test.id;
    }

    function toHistoryRow(test: StoredTest): TestHistoryRow {
        const showResult = test.finished || test.type === 'batch';
        let status: TestHistoryRow['status'] = 'ongoing';
        if (test.finished) status = test.failed ? 'failed' : 'finished';
        else if (unavailable.has(test.id)) status = 'unavailable';

        return {
            id: test.id,
            name: displayName(test),
            type: test.type,
            createdAt: test.createdAt,
            status,
            resultUrl: showResult ? resultUrl(test.id) : undefined,
        };
    }
</script>

{#if deleteFailed}
    <p role="alert">{m.myTestsDeleteFailed()}</p>
{/if}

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
        onDelete={requestDelete}
        {deleting}
    />
{/if}

<dialog class="zm-dialog" bind:this={deleteDialog} aria-labelledby="delete-test-title" aria-describedby="delete-test-message">
    <header>
        <h2 id="delete-test-title">{m.myTestsDeleteTitle()}</h2>
    </header>
    <div class="zm-my-tests__dialog-content">
        {#if selectedTest}
            {@const [before, after] = m.myTestsDeleteConfirm({ name: '__TEST_NAME__' }).split('__TEST_NAME__')}
            <p id="delete-test-message">{before}<strong>{displayName(selectedTest)}</strong>{after}</p>
        {/if}
    </div>
    <footer class="zm-my-tests__dialog-actions">
        <Button variant="secondary" size="small" onClick={() => deleteDialog.close()}>{m.cancel()}</Button>
        <Button variant="danger" size="small" onClick={deleteTest}>{m.myTestsDelete()}</Button>
    </footer>
</dialog>
