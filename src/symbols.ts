// Símbolos de las postas: los mismos en placas, papeles y anotador. Trazos en una grilla de 24 × 24.
import type { PostId } from './rules/round.ts';

const gear = (() => {
    const p: string[] = [];
    for (let i = 0; i < 32; i++) {
        const a = (i / 32) * Math.PI * 2;
        const r = i % 4 < 2 ? 9.4 : 6.9;
        p.push(`${i ? 'L' : 'M'}${(12 + Math.cos(a) * r).toFixed(2)} ${(12 + Math.sin(a) * r).toFixed(2)}`);
    }
    return `${p.join('')}ZM15.2 12a3.2 3.2 0 1 1-6.4 0a3.2 3.2 0 1 1 6.4 0Z`;
})();
export const SYMBOL: Record<PostId, string> = {
    entrada: 'M3 21V4H6.5V21M17.5 21V4H21V21M6.5 7.5H17.5M6.5 18.5H17.5M9.3 7.5V18.5M12 7.5V18.5M14.7 7.5V18.5',
    luz: 'M8.5 6.5a3.5 3.5 0 0 1 7 0M7.5 6.5H16.5M8.5 6.5L7 17.5H17L15.5 6.5M6.5 17.5H17.5V20.5H6.5ZM12 15.5c2.4-1.4 1.6-3.6 0-6c-1.6 2.4-2.4 4.6 0 6Z',
    maquina: gear,
    agua: 'M12 2.5C15.5 7.5 18.5 10.8 18.5 14.8A6.5 6.5 0 0 1 5.5 14.8C5.5 10.8 8.5 7.5 12 2.5ZM9 15a3.2 3.2 0 0 0 3 3'
};
export const symbolSvg = (id: PostId, label: string) =>
    `<svg class="symbol" viewBox="0 0 24 24" role="img" aria-label="${label}"><path d="${SYMBOL[id]}"/></svg>`;
