import { writable } from 'svelte/store';

export const activeBatchId = writable<string | null>(null);
