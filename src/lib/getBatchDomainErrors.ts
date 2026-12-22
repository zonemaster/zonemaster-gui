export function getBatchDomainErrors(error: any, domains: string[]): string {
    if (!Array.isArray(error?.data)) return '';

    return error.data
        .flatMap(({ path, message }: { path: string; message: string }) => {
            const index = path?.match(/^\/domains\/(\d+)$/)?.[1];
            const domain = index && domains[Number(index)];

            return domain ? [`${domain}: ${message}`] : [];
        })
        .join('; ');
}
