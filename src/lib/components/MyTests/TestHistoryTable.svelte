<script lang="ts">
    import { onMount } from 'svelte';
    import { flip } from 'svelte/animate';
    import { batchRowAnimationDuration } from '@/lib/batchRowAnimation.ts';
    import * as m from '@/messages';
    import type { BatchTestEntry } from '@/lib/components/BatchTest/BatchTest.svelte';
    import { observeTableScroll } from '@/lib/observeTableScroll.ts';
    import { formatTestTimestamp } from '@/lib/formatTestTimestamp.ts';

    export type TestHistoryRow = {
        id: string;
        name: string;
        type: 'single' | 'batch';
        status: BatchTestEntry['status'] | 'unavailable';
        createdAt?: number;
        resultUrl?: string;
    };

    const {
        caption,
        rows,
        animateRows = false,
        showTime = false,
        nameHeading = m.batchTestDomain(),
    }: {
        caption: string;
        rows: TestHistoryRow[];
        animateRows?: boolean;
        showTime?: boolean;
        nameHeading?: string;
    } = $props();
    let wrapper: HTMLDivElement;
    const dateLabel = new Intl.DateTimeFormat(m.getLocale(), { dateStyle: 'short' });
    const dateTimeLabel = new Intl.DateTimeFormat(m.getLocale(), { dateStyle: 'short', timeStyle: 'short' });

    const statuses = {
        ongoing: { icon: 'arrow-repeat', label: m.batchTestOngoing },
        finished: { icon: 'check-circle-fill', label: m.batchTestFinished },
        failed: { icon: 'x-circle-fill', label: m.batchTestFailed },
        unavailable: { icon: 'question-circle', label: m.myTestsStatusUnavailable },
    };

    onMount(() => observeTableScroll(wrapper));
</script>

<div class="zm-my-tests-wrapper" data-table-scroll bind:this={wrapper}>
    <span
        class="zm-my-tests__scroll-indicator"
        aria-hidden="true"
        data-table-scroll-indicator
        hidden
    >
        Scroll <i class="bi bi-arrow-right"></i>
    </span>
    <div class="zm-batch-test zm-my-tests" data-table-scroll-container>
        <table>
            <caption>{caption}</caption>
            <thead>
                <tr>
                    <th scope="col">{nameHeading}</th>
                    <th scope="col">{m.myTestsTestType()}</th>
                    <th scope="col">{m.myTestsTestId()}</th>
                    <th scope="col">{m.myTestsDate()}</th>
                    <th scope="col">{m.batchTestStatus()}</th>
                    <th class="zm-batch-test__view-cell" scope="col">{m.myTestsLink()}</th>
                </tr>
            </thead>
            <tbody>
                {#each rows as row (row.id)}
                    {@const status = statuses[row.status]}
                    {@const statusLabel = status.label()}
                    {@const resultLabel = row.type === 'batch' ? m.myTestsShowBatchTests() : m.batchTestGoToResult()}
                    <tr class={`zm-batch-test__row zm-batch-test__row--${row.status}`} animate:flip={{ duration: animateRows ? batchRowAnimationDuration : 0 }}>
                        <td data-row-header="true" title={row.name}>{row.name || '—'}</td>
                        <td>{row.type === 'batch' ? m.myTestsBatch() : m.myTestsSingle()}</td>
                        <td>{row.id}</td>
                        <td>
                            {#if row.createdAt !== undefined}
                                {@const date = new Date(row.createdAt)}
                                {@const dateTime = showTime ? formatTestTimestamp(date) : dateTimeLabel.format(date)}
                                <time datetime={date.toISOString()} title={dateTime} aria-label={dateTime}>
                                    {showTime ? dateTime : dateLabel.format(date)}
                                </time>
                            {:else}
                                —
                            {/if}
                        </td>
                        <td>
                            <i
                                class={`bi bi-${status.icon} zm-batch-test__icon zm-batch-test__icon--${row.status}`}
                                class:zm-batch-test__ongoing={row.status === 'ongoing'}
                                role="img"
                                aria-label={statusLabel}
                                title={statusLabel}
                            ></i>
                        </td>
                        <td class="zm-batch-test__view-cell">
                            {#if row.resultUrl}
                                <a
                                    class="zm-batch-test__result-link zm-batch-test__result-link--icon"
                                    href={row.resultUrl}
                                    aria-label={resultLabel}
                                    title={resultLabel}
                                >
                                    <i class="bi bi-link-45deg" aria-hidden="true"></i>
                                </a>
                            {/if}
                        </td>
                    </tr>
                {/each}
            </tbody>
        </table>
    </div>
</div>
