<script lang="ts">
    type Props = {
        id: string;
        label: string;
        controls?: string;
        checked?: boolean;
        disabled?: boolean;
        onChange?: (event: Event & { currentTarget: HTMLInputElement }) => void;
    };

    let {
        id,
        label,
        controls,
        checked = $bindable(false),
        disabled = false,
        onChange,
    }: Props = $props();
</script>

<label class="zm-radio-button-slider" for={id}>
    <span id="{id}-label">{label}</span>
    <input
        {id}
        type="checkbox"
        role="switch"
        bind:checked
        {disabled}
        aria-controls={controls}
        onchange={onChange}
    />
</label>
