const formatter = new Intl.DateTimeFormat('en-US', {
    dateStyle: 'medium',
    timeStyle: 'medium',
});

export function formatTestTimestamp(date: Date): string {
    return formatter.format(date);
}
