<script lang="ts">
    import { onMount } from 'svelte';
    import { flip } from 'svelte/animate';
    import { batchRowAnimationDuration } from '@/lib/batchRowAnimation.ts';
    import { createDateFormatter } from '@/lib/formatDate.ts';
    import * as m from '@/messages';
    import { observeTableScroll } from '@/lib/observeTableScroll.ts';

    export type TestHistoryRow = {
        id: string;
        name: string;
        type: 'single' | 'batch';
        status: 'ongoing' | 'finished' | 'failed' | 'unavailable';
        createdAt?: number;
        resultUrl?: string;
    };

    const {
        caption,
        rows,
        animateRows = false,
        showStatusLegend = false,
        showHistoryColumns = true,
        nameHeading = m.batchTestDomain(),
        onDelete,
        deleting,
    }: {
        caption: string;
        rows: TestHistoryRow[];
        animateRows?: boolean;
        showStatusLegend?: boolean;
        showHistoryColumns?: boolean;
        nameHeading?: string;
        onDelete?: (id: string) => void;
        deleting?: Set<string>;
    } = $props();
    let wrapper: HTMLDivElement;
    const formatDate = createDateFormatter();

    const statuses = {
        ongoing: { icon: 'arrow-repeat', label: m.batchTestOngoing },
        finished: { icon: 'check-circle-fill', label: m.batchTestFinished },
        failed: { icon: 'x-circle-fill', label: m.batchTestFailed },
        unavailable: { icon: 'question-circle', label: m.myTestsStatusUnavailable },
    };
    const legendStatuses = ['finished', 'failed', 'ongoing'] as const;
    const columnCount = $derived((showHistoryColumns ? 6 : 4) + Number(Boolean(onDelete)));

    onMount(() => observeTableScroll(wrapper));
</script>

<div class="zm-my-tests-wrapper" data-table-scroll bind:this={wrapper}>
    <span
        class="zm-my-tests__scroll-indicator"
        aria-hidden="true"
        data-table-scroll-indicator
        hidden
    >
        {m.scroll()} <i class="bi bi-arrow-right"></i>
    </span>
    <div class="zm-batch-test zm-my-tests" data-table-scroll-container>
        <table>
            <caption>{caption}</caption>
            <thead>
                <tr>
                    <th scope="col">{nameHeading}</th>
                    {#if showHistoryColumns}
                        <th class="zm-my-tests__metadata" scope="col">{m.myTestsTestType()}</th>
                    {/if}
                    <th class="zm-my-tests__metadata" scope="col">{m.myTestsTestId()}</th>
                    {#if showHistoryColumns}
                        <th class="zm-my-tests__metadata" scope="col">{m.myTestsDate()}</th>
                    {/if}
                    <th scope="col">{m.batchTestStatus()}</th>
                    <th class="zm-batch-test__view-cell" scope="col">{m.myTestsLink()}</th>
                    {#if onDelete}<th class="zm-batch-test__view-cell zm-my-tests__delete-heading" scope="col">{m.myTestsDelete()}</th>{/if}
                </tr>
            </thead>
            <tbody>
                {#each rows as row (row.id)}
                    {@const status = statuses[row.status]}
                    {@const statusLabel = status.label()}
                    {@const resultLabel = row.type === 'batch' ? m.myTestsShowBatchTests() : m.batchTestGoToResult()}
                    <tr class={`zm-batch-test__row zm-batch-test__row--${row.status}`} animate:flip={{ duration: animateRows ? batchRowAnimationDuration : 0 }}>
                        <td data-row-header="true" title={row.name}>{row.name || '—'}</td>
                        {#if showHistoryColumns}
                            <td class="zm-my-tests__metadata">{row.type === 'batch' ? m.myTestsBatch() : m.myTestsSingle()}</td>
                        {/if}
                        <td class="zm-my-tests__metadata">{row.id}</td>
                        {#if showHistoryColumns}
                            <td class="zm-my-tests__metadata">
                                {#if row.createdAt !== undefined}
                                    {@const date = new Date(row.createdAt)}
                                    <time datetime={date.toISOString()}>
                                        {formatDate(date)}
                                    </time>
                                {:else}
                                    —
                                {/if}
                            </td>
                        {/if}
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
                        {#if onDelete}
                            <td class="zm-batch-test__view-cell">
                                <button class="zm-my-tests__delete" type="button" aria-label={m.myTestsDeleteNamed({ name: row.name || row.id })} title={m.myTestsRemoveTooltip()} disabled={deleting?.has(row.id)} onclick={() => onDelete(row.id)}>
                                    <i class="bi bi-trash" aria-hidden="true"></i>
                                </button>
                            </td>
                        {/if}
                    </tr>
                {/each}
            </tbody>
            {#if showStatusLegend}
                <tfoot>
                    <tr>
                        <td colspan={columnCount}>
                            <h3 class="zm-batch-test__legend-heading">{m.batchTestIconLegendHeading()}</h3>
                            <div class="zm-batch-test__legend">
                                {#each legendStatuses as status (status)}
                                    <span>
                                        <i
                                            class={`bi bi-${statuses[status].icon} zm-batch-test__icon zm-batch-test__icon--${status}`}
                                            aria-hidden="true"
                                        ></i>
                                        <em>{statuses[status].label()}</em>
                                    </span>
                                {/each}
                            </div>
                        </td>
                    </tr>
                </tfoot>
            {/if}
        </table>
    </div>
</div>
