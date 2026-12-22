<svelte:options customElement={{ tag: 'zm-domain-test', shadow: 'none' }} />

<script lang="ts">
    import { onMount } from 'svelte';
    import * as m from '@/messages';
    import Button from '../Button/Button.svelte';
    import Input from '../Input/Input.svelte';
    import Switch from '@/lib/components/Switch/Switch.svelte';
    import Advanced from '@/lib/components/DomainTest/Advanced.svelte';
    import Grid from '@/lib/components/Grid/Grid.svelte';
    import Stack from '@/lib/components/Stack/Stack.svelte';
    import Result from '@/lib/components/DomainTest/Result.svelte';
    import RadioButtonSlider from '@/lib/components/RadioButtonSlider/RadioButtonSlider.svelte';
    import { machine, transition } from '@/lib/machine.svelte.ts';
    import Route from '@/lib/components/Route/Route.svelte';
    import { createBatch, maxAnonymousBatchSize } from '@/lib/client.ts';
    import { ClientError } from '@/lib/ClientError.ts';
    import formToObj from '@/lib/formToObj.ts';
    import { getBatchDomainErrors } from '@/lib/getBatchDomainErrors.ts';
    import { getValidationErrorByPath } from '@/lib/getValidationErrorByPath.ts';
    import { saveTest } from '@/lib/testStorage.ts';
    import { resultUrl } from '@/lib/localeUrl.ts';
    import type { FaqItem } from '@/content.config.ts';

    const {
        aboutLevels,
        batchTesting = false,
    }: { aboutLevels: FaqItem | null; batchTesting?: boolean } = $props();
    const batchModeKey = 'zm:batch-testing-toggle';

    let advanced = $state(false);
    let batchMode = $state(false);
    let maxBatchDomains = $state(0);
    let batchName = $state('');
    let batchDomains = $state('');
    let batchInput = $state<HTMLTextAreaElement>();
    let batchError = $state('');
    let creatingBatch = $state(false);

    const batchDomainList = $derived(
        batchDomains
            .split(/\r?\n/)
            .map((line) => line.trim())
            .filter(Boolean),
    );
    const remainingDomains = $derived(maxBatchDomains - batchDomainList.length);
    const tooManyBatchDomains = $derived(batchMode && remainingDomains < 0);
    const batchFeedback = $derived(
        tooManyBatchDomains
            ? m.batchTooManyDomains({ count: maxBatchDomains })
            : batchError,
    );
    const { currentState, currentContext, previousState } = $derived(machine);
    const isTesting = $derived(currentState === 'testing');
    const submitDisabled = $derived(isTesting || creatingBatch || tooManyBatchDomains);
    const domainError = $derived(
        getValidationErrorByPath(currentContext.error, '/domain') ||
            (currentContext.error ? currentContext.error.message : false),
    );

    async function loadBatchLimit() {
        const limit = await maxAnonymousBatchSize().catch(() => 0);
        if (!Number.isInteger(limit) || limit <= 0) return;

        batchMode = sessionStorage.getItem(batchModeKey) === 'true';
        maxBatchDomains = limit;
    }

    function rememberBatchMode(
        event: Event & { currentTarget: HTMLInputElement },
    ) {
        sessionStorage.setItem(
            batchModeKey,
            String(event.currentTarget.checked),
        );
    }

    async function startBatch() {
        if (!batchDomainList.length) {
            batchDomains = '';
            if (batchInput) {
                batchInput.value = '';
                batchInput.reportValidity();
            }
            return;
        }

        batchError = '';
        creatingBatch = true;
        const name = batchName.trim();
        const domains = batchDomainList;
        let id: string;

        try {
            id = await createBatch(domains);
        } catch (error) {
            batchError =
                getBatchDomainErrors(error, domains) ||
                getValidationErrorByPath(error, '/domains') ||
                (error instanceof ClientError
                    ? error.message
                    : m.batchTestCreateFailed());
            creatingBatch = false;
            return;
        }

        await saveTest({
            id,
            type: 'batch',
            name,
            createdAt: Date.now(),
            finished: false,
        }).catch((error) => console.warn('Unable to save test history.', error));

        document.location.href = resultUrl(id);
    }

    function startTest(
        event: SubmitEvent & { currentTarget: HTMLFormElement },
    ) {
        event.preventDefault();
        if (submitDisabled || !event.currentTarget.reportValidity()) return;

        if (batchMode) {
            void startBatch();
            return;
        }

        const formData: Record<string, any> = formToObj(event.currentTarget);
        if (!formData.domain) return;

        if (formData.iptype) {
            formData.ipv4 = formData.iptype !== 'ipv6';
            formData.ipv6 = formData.iptype !== 'ipv4';
            delete formData.iptype;
        }

        transition('START', formData);
    }

    $effect(() => {
        if (currentState === 'complete' && previousState === 'testing' && currentContext.testId) {
            document.location.href = resultUrl(currentContext.testId);
            transition('RESET');
        }
    });

    onMount(() => {
        m.setLocale(document.documentElement.lang);
        document.body.dataset.domainTestHydrated = 'true';
        if (batchTesting) void loadBatchLimit();
    });
</script>

<svelte:window onpageshow={(event) => {
    if (event.persisted) creatingBatch = false;
}} />

{#if batchTesting}
    <div class="zm-test-input-heading">
        <h2 id="testInputHeading">
            {batchMode ? m.runBatchTestTitle() : m.runTestTitle()}
        </h2>
        {#if maxBatchDomains > 0}
            <div id="batch-testing-control">
                <RadioButtonSlider
                    id="batch-testing-toggle"
                    label={m.batchTesting()}
                    controls="domain-test-input"
                    bind:checked={batchMode}
                    disabled={creatingBatch || isTesting}
                    onChange={rememberBatchMode}
                />
            </div>
        {/if}
    </div>
{/if}

<form
    id="zmDomainTestForm"
    novalidate
    onsubmit={startTest}
    class="zm-domain-test {isTesting ? 'zm-is-testing' : ''}"
>
    <Stack wrap class="zm-domain-test__controls">
        <div
            id="domain-test-input"
            class="zm-domain-test__progress"
            data-radio-button-slider-state={batchMode ? 'on' : 'off'}
        >
            <div hidden={batchMode}>
                <label class="zm-u-visually-hidden" for="domainInput"
                    >{m.domainName()}</label
                >
                <Input
                    required
                    name="domain"
                    id="domainInput"
                    type="text"
                    placeholder={m.domainName()}
                    disabled={batchMode || isTesting}
                    error={domainError}
                />
            </div>
            {#if batchTesting}
                <div hidden={!batchMode}>
                    <div class="zm-domain-test__batch-name">
                        <Grid cols={2} gap={false}>
                            <div>
                                <label
                                    class="zm-u-visually-hidden"
                                    for="batchTestName"
                                >
                                    {m.batchTestName()}
                                </label>
                                <Input
                                    required
                                    name="batchTestName"
                                    id="batchTestName"
                                    type="text"
                                    bind:value={batchName}
                                    placeholder={m.batchTestName()}
                                    disabled={!batchMode || creatingBatch}
                                />
                            </div>
                        </Grid>
                    </div>
                    <label class="zm-u-visually-hidden" for="batchDomainInput"
                        >{m.domainNames()}</label
                    >
                    <div class="zm-domain-test__batch-input-wrapper">
                        <textarea
                            bind:this={batchInput}
                            required
                            disabled={!batchMode || creatingBatch}
                            name="domain"
                            id="batchDomainInput"
                            class="zm-input zm-domain-test__batch-input"
                            rows="5"
                            bind:value={batchDomains}
                            placeholder={m.batchDomainNamesPlaceholder({
                                count: maxBatchDomains,
                            })}
                            aria-describedby="batch-testing-toggle-label batch-create-feedback"
                            aria-invalid={tooManyBatchDomains}
                        ></textarea>
                        <output
                            class="zm-domain-test__batch-domain-counter"
                            aria-live="polite"
                        >
                            <span aria-hidden="true"
                                >{batchDomainList.length}/{maxBatchDomains}</span
                            >
                            <span class="zm-u-visually-hidden">
                                {m.batchDomainsRemaining({
                                    count: Math.max(0, remainingDomains),
                                })}
                            </span>
                        </output>
                    </div>
                    <div
                        id="batch-create-feedback"
                        role="status"
                        class:zm-input-error={batchFeedback}
                    >
                        {batchFeedback}
                    </div>
                </div>
            {/if}
            {#if isTesting}
                <span
                    class="zm-domain-test__progress-bar"
                    style:width={`${currentContext.progress}%`}
                ></span>
            {/if}
        </div>
        {#if !batchMode}
            <Switch
                id="advanced-toggle"
                controls="advanced-options"
                active={advanced}
                onClick={() => (advanced = !advanced)}
            >
                {advanced ? m.hideOptions() : m.showOptions()}
            </Switch>
        {/if}
        <Button type="submit" disabled={submitDisabled} variant="primary">
            {isTesting ? m.runningTest() : m.startTestBtn()}
            {#if isTesting}
                {currentContext.progress}%
            {/if}
        </Button>
    </Stack>
    <fieldset
        id="advanced-options"
        class="zm-domain-test__options"
        hidden={batchMode || !advanced}
        disabled={batchMode || !advanced}
    >
        <Advanced />
    </fieldset>
</form>
<Route path="/result/:id">
    <Result {aboutLevels} />
</Route>
