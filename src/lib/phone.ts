/** "+14165550100" as "(416) 555-0100". A number from elsewhere, or one written another way, stays as it is. */
export const phoneWords = (phone: string | null | undefined): string => (phone ?? '').replace(/^\+1(\d{3})(\d{3})(\d{4})$/, '($1) $2-$3');
