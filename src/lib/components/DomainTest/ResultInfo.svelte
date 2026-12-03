<script lang="ts">
    import {
        getTldUrl,
        type ResultData,
        type ResultLevel,
    } from '@/lib/client.ts';
    import Stack from '@/lib/components/Stack/Stack.svelte';
    import Button from '@/lib/components/Button/Button.svelte';
    import FilterToggle from '@/lib/components/FilterToggle/FilterToggle.svelte';
    import RadioButtonSlider from '@/lib/components/RadioButtonSlider/RadioButtonSlider.svelte';
    import ResultModule from '@/lib/components/DomainTest/ResultModule.svelte';
    import stack from '@/lib/components/Stack/stack.module.css';
    import Input from '@/lib/components/Input/Input.svelte';
    import {
        collapseAll,
        expandAll,
    } from '@/lib/components/DomainTest/store.svelte.ts';
    import History from '@/lib/components/DomainTest/History.svelte';
    import Collapsible from '@/lib/components/Collapsible/Collapsible.svelte';
    import type { FaqItem } from '@/content.config.ts';
    import {
        exportCSV,
        exportHTML,
        exportJson,
        exportText,
    } from '@/lib/export.ts';
    import Copy from '../Copy/Copy.svelte';
    import { resultIcon } from '@/lib/resultIcon.ts';
    import * as m from '@/messages';
    import { getLocale } from '@/messages';
    import { groupResult } from '@/lib/groupResult.ts';
    import { decodeDomain } from '@/lib/decodeDomain.ts';
    import type { ResultFilter } from '@/types.ts';

    type Props = {
        data: ResultData;
        aboutLevels: FaqItem | null;
    };

    const { data, aboutLevels }: Props = $props();
    let filter: ResultFilter = $state({
        levels: {
            ALL: true,
            INFO: false,
            NOTICE: false,
            WARNING: false,
            ERROR: false,
            CRITICAL: false,
        },
        query: '',
    });
    const result = $derived.by(() => {
        const newResult = groupResult(data.results);
        const filtered = groupResult(
            data.results.filter(
                (r) =>
                    (filter.levels[r.level] || filter.levels['ALL']) &&
                    (!filter.query.length ||
                        r.message
                            .toLowerCase()
                            .includes(filter.query.toLowerCase())),
            ),
        );

        newResult.modules = filtered.modules;
        newResult.modulesMap = filtered.modulesMap;

        return newResult;
    });
    let showExport = $state(false);
    let showShare = $state(false);
    let showURL = $state(false);

    function onCheck({ target }: Event) {
        const { value, checked } = target as HTMLInputElement;
        const level = value as ResultLevel | 'ALL';

        filter.levels[level] = checked;

        if (level === 'ALL' && checked) {
            filter.levels['INFO'] = false;
            filter.levels['NOTICE'] = false;
            filter.levels['WARNING'] = false;
            filter.levels['ERROR'] = false;
            filter.levels['CRITICAL'] = false;
        } else {
            filter.levels['ALL'] = false;
        }

        // If no level is selected, select ALL
        if (Object.values(filter.levels).every((v) => !v)) {
            filter.levels['ALL'] = true;
        }
    }

    function onQueryChange({ target }: Event) {
        filter.query = (target as HTMLInputElement).value;
    }

    function toggleAllModules(event: Event & { currentTarget: HTMLInputElement }) {
        const modules = Object.keys(result.modulesMap);

        if (event.currentTarget.checked) {
            expandAll(modules);
            return;
        }

        collapseAll(modules);
    }

    // Handle popover close on click outside
    function onDocumentClick(e: MouseEvent) {
        const target = e.target as Element;
        if (!target.closest('.zm-popover')) {
            showExport = false;
            showShare = false;
            showURL = false;
        }
    }

    // Handle popover close on escape key
    function onDocumentKeydown(e: KeyboardEvent) {
        if (e.key === 'Escape') {
            showExport = false;
            showShare = false;
            showURL = false;
        }
    }

    const shareUrl = window.location.href.split('#')[0];

    let tldUrl = $state('');
    let tld = $state('');
    const shortTld = $derived.by(() => {
        const characters = Array.from(tld);
        return characters.length > 7
            ? `${characters.slice(0, 7).join('')}...`
            : tld;
    });
    // Depend on the domain only, so a new result object for the same domain
    // doesn't refetch the URL.
    const domain = $derived(data.params.domain);
    const unicodeDomain = $derived(decodeDomain(domain));
    const faqUrl = `${import.meta.env.BASE_URL}${getLocale()}/faq/#tldurl`;

    $effect(() => {
        let active = true;
        tldUrl = '';
        tld = '';
        showURL = false;

        getTldUrl(domain)
            .then(({ url, tld: resultTld }) => {
                if (active) {
                    tldUrl = url ?? '';
                    tld = decodeDomain(resultTld ?? '');
                }
            })
            .catch(() => {
                // The optional TLD URL must not prevent displaying the results.
            });

        return () => {
            active = false;
        };
    });
</script>

<svelte:document onclick={onDocumentClick} onkeydown={onDocumentKeydown} />

<div class="zm-result">
    <h2 class="zm-result__title">
        {m.testResultFor()} <bdi>{unicodeDomain}</bdi>{#if unicodeDomain !== domain}
            {' '}(<bdi>{domain}</bdi>)
        {/if}
    </h2>
    <Stack middle wrap spaceBetween>
        <div>
            {m.createdOn()}
            <time datetime={data.created_at}
                >{new Intl.DateTimeFormat('en-US', {
                    dateStyle: 'medium',
                    timeStyle: 'medium',
                }).format(new Date(data.created_at))}</time
            >
        </div>
        <Stack middle wrap gap="xs" class="zm-popover-row">
            {#if tldUrl}
                <div class="zm-popover zm-popover--start">
                    <Button
                        variant="secondary"
                        size="small"
                        type="button"
                        aria-controls="copyTLDURLDialog"
                        aria-expanded={showURL}
                        title={tld ? `.${tld} ${m.info()}` : undefined}
                        onclick={() => {
                            showURL = !showURL;
                            showExport = false;
                            showShare = false;
                        }}
                        id="zmTLDURLButton"
                    >
                        <i class="bi bi-link-45deg"></i>
                        {#if tld}
                            .{shortTld} {m.info()}
                        {:else}
                            {m.tldURL()}
                        {/if}
                    </Button>
                    <div
                        class="zm-popover__content"
                        role="dialog"
                        aria-labelledby="zmTLDURLButton"
                        id="copyTLDURLDialog"
                        style:display={showURL ? 'block' : 'none'}
                    >
                        {#if tld}
                            <p class="u-m-b-1 u-font-size-medium">
                                {m.tldURLInfo({ topdomain: tld })}
                            </p>
                        {/if}
                        <div
                            class="{stack.stack} {stack.stretch} {stack.spaceBetween} {stack[
                                'gap--s'
                            ]}"
                        >
                            <Input
                                matchContentWidth
                                autoScroll
                                size="small"
                                type="text"
                                readonly
                                name="url"
                                aria-label={m.tldURL()}
                                value={tldUrl}
                                title={tldUrl}
                            />
                            <div class="zm-tld-url-actions">
                                <a
                                    class="zm-copy"
                                    href={tldUrl}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    aria-label={m.openTldURLInNewTab()}
                                    title={m.openTldURLInNewTab()}
                                >
                                    <i class="bi bi-box-arrow-up-right"></i>
                                </a>
                                <a
                                    class="zm-copy"
                                    href={faqUrl}
                                    aria-label={m.readMoreAboutTopLevelDomains()}
                                    title={m.readMoreAboutTopLevelDomains()}
                                >
                                    <i class="bi bi-question-circle"></i>
                                </a>
                            </div>
                        </div>
                    </div>
                </div>
            {/if}
            <History {data} />
            <div class="zm-popover">
                <Button
                    variant="secondary"
                    size="small"
                    type="button"
                    aria-controls="zmExportDialog"
                    onclick={() => {
                        showExport = !showExport;
                        showShare = false;
                        showURL = false;
                    }}
                    id="zmExportButton"
                >
                    <i class="bi bi-cloud-arrow-down"></i>
                    {m.exportResult()}
                </Button>
                <div
                    class="zm-popover__content"
                    role="dialog"
                    id="zmExportDialog"
                    style:display={showExport ? 'block' : 'none'}
                >
                    <div
                        class="{stack.stack} {stack.middle} {stack.spaceBetween} {stack[
                            'gap--s'
                        ]}"
                    >
                        <button
                            class="zm-popover__plain-btn"
                            onmousedown={() => exportJson(data)}
                        >
                            {m.exportJson()}</button
                        >
                        <button
                            class="zm-popover__plain-btn"
                            onmousedown={() => exportHTML(data)}
                        >
                            {m.exportHtml()}</button
                        >
                        <button
                            class="zm-popover__plain-btn"
                            onmousedown={() => exportCSV(data)}
                        >
                            {m.exportCsv()}</button
                        >
                        <button
                            class="zm-popover__plain-btn"
                            onmousedown={() => exportText(data)}
                        >
                            {m.exportText()}</button
                        >
                    </div>
                </div>
            </div>
            <div class="zm-popover zm-popover--end">
                <Button
                    variant="secondary"
                    size="small"
                    type="button"
                    aria-controls="copyURLDialog"
                    aria-expanded={showShare}
                    onclick={() => {
                        showShare = !showShare;
                        showExport = false;
                        showURL = false;
                    }}
                >
                    <i class="bi bi-share"></i>
                    {m.share()}
                </Button>
                <div
                    class="zm-popover__content"
                    role="dialog"
                    id="copyURLDialog"
                    style:display={showShare ? 'block' : 'none'}
                >
                    <div
                        class="{stack.stack} {stack.stretch} {stack.spaceBetween} {stack[
                            'gap--s'
                        ]}"
                    >
                        <Input
                            matchContentWidth
                            autoScroll
                            size="small"
                            type="text"
                            readonly
                            name="url"
                            value={shareUrl}
                            title={shareUrl}
                        />
                        <Copy value={shareUrl} />
                    </div>
                </div>
            </div>
        </Stack>
    </Stack>
    <Stack vertical gap="m">
        <fieldset class="zm-fieldset">
            <legend>{m.filterSeverityLevels()}</legend>
            <Stack gap="xs" middle wrap>
                <FilterToggle
                    name="filter[all]"
                    label={m.all()}
                    badge={result.counts.ALL}
                    bind:checked={filter.levels.ALL}
                    {onCheck}
                    value="ALL"
                />
                <FilterToggle
                    name="filter[info]"
                    label={m.info()}
                    badge={result.counts.INFO}
                    icon={resultIcon('INFO')}
                    bind:checked={filter.levels.INFO}
                    {onCheck}
                    severity="info"
                    value="INFO"
                />
                <FilterToggle
                    name="filter[notice]"
                    label={m.notice()}
                    badge={result.counts.NOTICE}
                    icon={resultIcon('NOTICE')}
                    bind:checked={filter.levels.NOTICE}
                    {onCheck}
                    severity="notice"
                    value="NOTICE"
                />
                <FilterToggle
                    name="filter[warning]"
                    label={m.warning()}
                    badge={result.counts.WARNING}
                    icon={resultIcon('WARNING')}
                    bind:checked={filter.levels.WARNING}
                    {onCheck}
                    severity="warning"
                    value="WARNING"
                />
                <FilterToggle
                    name="filter[error]"
                    label={m.error()}
                    badge={result.counts.ERROR}
                    icon={resultIcon('ERROR')}
                    bind:checked={filter.levels.ERROR}
                    {onCheck}
                    severity="error"
                    value="ERROR"
                />
                <FilterToggle
                    name="filter[critical]"
                    label={m.critical()}
                    badge={result.counts.CRITICAL}
                    icon={resultIcon('CRITICAL')}
                    bind:checked={filter.levels.CRITICAL}
                    {onCheck}
                    severity="critical"
                    value="CRITICAL"
                />
            </Stack>
        </fieldset>
        {#if aboutLevels}
            <Collapsible
                title={aboutLevels.question}
                id={'helper'}
                content={aboutLevels.answer}
            ></Collapsible>
        {/if}
        <fieldset class="zm-fieldset">
            <label class="zm-u-visually-hidden" for="filterQuery"
                >{m.searchInText()}</label
            >
            <Stack middle wrap gap="xs" class="zm-result__module-toggle-row">
                <div class={stack.expand}>
                    <Input
                        id="filterQuery"
                        type="search"
                        placeholder={m.searchInText()}
                        name="q"
                        bind:value={filter.query}
                        onInput={onQueryChange}
                    />
                </div>
                <RadioButtonSlider
                    id="expand-all-modules-toggle"
                    label={m.expandAll()}
                    controls="result-modules"
                    onChange={toggleAllModules}
                />
            </Stack>
        </fieldset>
        <div id="result-modules">
            <Stack vertical gap="xs">
                {#each result.modules as module}
                    {#key module}
                        <ResultModule
                            data={module}
                            summary={result.moduleSummary[module.name]}
                            descriptions={data.testcase_descriptions}
                        />
                    {/key}
                {/each}
            </Stack>
        </div>
    </Stack>
</div>

<style>
    .zm-tld-url-actions {
        display: flex;
        gap: calc(var(--spacing-s) * 0.5);
    }
</style>
