/** "2026-12-01" → "1 tháng 12, 2026" without depending on the server's locale data. */
export const dateVi = (iso: string) => { const [y, m, d] = iso.split('-').map(Number); return `${d} tháng ${m}, ${y}`; };
