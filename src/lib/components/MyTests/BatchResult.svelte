<script lang="ts">
    import { onMount } from 'svelte';
    import config from '@/config';
    import BatchProgress from '@/lib/components/BatchTest/BatchProgress.svelte';
    import { getStoredTest } from '@/lib/testStorage.ts';
    import * as m from '@/messages';
    import TestHistoryTable from './TestHistoryTable.svelte';

    const { batchId }: { batchId: string } = $props();
    const myTestsUrl = `${import.meta.env.BASE_URL}${m.getLocale()}/my-tests/`;
    let createdAt = $state<number>();
    let isStoredBatch = $state(false);

    onMount(() => {
        document.title = config.setTitle(m.batchTestResult());
        getStoredTest(batchId).then((test) => {
            if (test?.type !== 'batch') return;
            isStoredBatch = true;
            createdAt = test.createdAt;
            if (test.name) document.title = config.setTitle(test.name);
        }).catch((error) => console.warn('Unable to read test history.', error));
    });
</script>

<h1 class="zm-faq-title zm-u-align-center u-m-x-auto">{m.batchTestResult()}</h1>
<p class="preamble zm-u-align-center u-m-x-auto">{batchId}</p>
<section class="rhythm zm-faq-section">
    <BatchProgress {batchId}>
        {#snippet children(tests)}
            <TestHistoryTable
                caption={m.batchTestTests()}
                animateRows
                showTime
                rows={tests.map((test) => ({
                    id: test.id,
                    name: test.domain,
                    type: 'single',
                    status: test.status,
                    resultUrl: test.resultUrl,
                    createdAt,
                }))}
            />
        {/snippet}
    </BatchProgress>
    {#if isStoredBatch}
        <div class="zm-batch-tests__back">
            <a class="zm-button" href={myTestsUrl}>
                <i class="bi bi-arrow-left" aria-hidden="true"></i>
                {m.myTestsNav()}
            </a>
        </div>
    {/if}
</section>
