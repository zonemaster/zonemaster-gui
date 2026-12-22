<script lang="ts">
    import * as m from '@/messages';
    import { location } from '@/lib/router.svelte.ts';
    import { getTestResults, type ResultData } from '@/lib/client.js';
    import { decodeDomain } from '@/lib/decodeDomain.ts';
    import ResultInfo from '@/lib/components/DomainTest/ResultInfo.svelte';
    import type { FaqItem } from '@/content.config.ts';
    import config from '@/config.ts';

    type Props = {
        aboutLevels: FaqItem | null;
        testId?: string;
    };

    const { aboutLevels, testId }: Props = $props();

    const id = $derived(
        testId ?? location.pathname.match(/\/result\/([^/]+)/)?.[1] ?? null,
    );

    let loading = $state(true);
    let loadFailed = $state(false);
    let result: ResultData | null = $state(null);

    $effect(() => {
        const currentId = id;

        result = null;
        loadFailed = false;

        if (!currentId) {
            loading = false;
            return;
        }

        loading = true;
        let cancelled = false;

        getTestResults(currentId)
            .then((data) => {
                if (cancelled) return;

                result = data;

                document.title = config.setTitle(
                    decodeDomain(data.params.domain),
                );
            })
            .catch((error) => {
                if (cancelled) return;

                console.warn('Unable to load test result.', error);
                loadFailed = true;
            })
            .finally(() => {
                if (!cancelled) loading = false;
            });

        return () => {
            cancelled = true;
        };
    });
</script>
{#if id && loading}
    {m.loading()}
{/if}
{#if loadFailed}
    <p role="alert" class="zm-u-align-center u-m-x-auto">{m.resultLoadFailed()}</p>
{/if}
{#if id && result}
    {#key id}
        <ResultInfo {aboutLevels} data={result} />
    {/key}
{/if}
