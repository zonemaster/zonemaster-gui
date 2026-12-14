<script lang="ts">
    import { onMount } from 'svelte';
    import { SvelteSet } from 'svelte/reactivity';
    import config from '@/config';
    import Button from '@/lib/components/Button/Button.svelte';
    import * as m from '@/messages';
    import { getBatchStatus, isBatchFinished, testProgress } from '@/lib/client.ts';
    import { deleteStoredTest, finishStoredTest, getStoredTests, type StoredTest } from '@/lib/testStorage.ts';
    import { resultUrl } from '@/lib/localeUrl.ts';
    import TestHistoryTable, { type TestHistoryRow } from './TestHistoryTable.svelte';

    let tests = $state<StoredTest[] | null>(null);
    let loadFailed = $state(false);
    let deleteFailed = $state(false);
    const deleting = new SvelteSet<string>();
    const unavailable = new SvelteSet<string>();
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
            unavailable.delete(id);
        } catch {
            deleteFailed = true;
        } finally {
            deleting.delete(id);
        }
    }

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

    function displayName(test: StoredTest) {
        return test.type === 'single' ? test.domain : test.name || test.id;
    }

    function toHistoryRow(test: StoredTest): TestHistoryRow {
        const showResult = test.finished || test.type === 'batch';
        let status: TestHistoryRow['status'] = 'ongoing';
        if (test.finished) status = 'finished';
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
