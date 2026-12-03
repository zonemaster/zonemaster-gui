export function batchRowAnimationDuration() {
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 350;
}
