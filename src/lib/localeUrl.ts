import { getLocale } from '@/messages';

export function localeUrl(path: string): string {
    return `${import.meta.env.BASE_URL}${getLocale()}/${path}`;
}

export function resultUrl(id: string | number): string {
    return localeUrl(`result/${id}/`);
}
