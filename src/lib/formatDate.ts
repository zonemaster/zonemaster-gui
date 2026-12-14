import { getLocale } from '@/messages';

export function createDateFormatter(
    options: Intl.DateTimeFormatOptions = { dateStyle: 'medium', timeStyle: 'short' },
) {
    const locale = getLocale();
    const formatter = new Intl.DateTimeFormat(locale === 'en' ? 'en-GB' : locale, options);

    return (value: string | Date): string => {
        const date = new Date(value);
        return Number.isNaN(date.getTime()) ? date.toString() : formatter.format(date);
    };
}
