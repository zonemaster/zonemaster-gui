<script lang="ts">
    import { onMount } from 'svelte';
    import * as m from '@/messages';
    import type { FaqItem } from '@/content.config.ts';
    import { location } from '@/lib/router.svelte.ts';
    import BatchResult from '@/lib/components/MyTests/BatchResult.svelte';
    import Result from './Result.svelte';

    const { aboutLevels }: { aboutLevels: FaqItem | null } = $props();
    const id = $derived(location.pathname.match(/\/result\/([^/]+)/)?.[1]);

    onMount(() => {
        m.setLocale(document.documentElement.lang);
    });
</script>

{#if id?.startsWith('B-')}
    <BatchResult batchId={id} />
{:else}
    <h1 class="container zm-u-align-center">{m.resultTitle()}</h1>
    <section class="zm-run-test rhythm">
        {#if id}
            <Result {aboutLevels} testId={id} />
        {/if}
    </section>
{/if}
