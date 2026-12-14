export function observeTableScroll(wrapper: HTMLElement) {
    const container = wrapper.querySelector<HTMLElement>('[data-table-scroll-container]');
    const indicator = wrapper.querySelector<HTMLElement>('[data-table-scroll-indicator]');
    if (!container || !indicator) return;

    const updateIndicator = () => {
        const hasOverflow = container.scrollWidth > container.clientWidth;
        const isAtEnd = container.scrollLeft + container.clientWidth >= container.scrollWidth - 1;
        indicator.hidden = !hasOverflow || isAtEnd;
    };

    const observer = new ResizeObserver(updateIndicator);
    observer.observe(container);
    const table = container.querySelector('table');
    if (table) observer.observe(table);
    container.addEventListener('scroll', updateIndicator, { passive: true });
    window.addEventListener('resize', updateIndicator, { passive: true });
    updateIndicator();

    return () => {
        observer.disconnect();
        container.removeEventListener('scroll', updateIndicator);
        window.removeEventListener('resize', updateIndicator);
    };
}
