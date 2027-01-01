type Child = Node | string | null | false | undefined;
/** Crea un elemento. El texto siempre entra como texto, nunca como HTML. */
export function el<K extends keyof HTMLElementTagNameMap>(
    tag: K,
    props: Record<string, unknown> = {},
    ...kids: Child[]
): HTMLElementTagNameMap[K] {
    const e = document.createElement(tag);
    for (const [k, v] of Object.entries(props)) {
        if (v === undefined || v === false) continue;
        if (k.startsWith('on')) e.addEventListener(k.slice(2), v as EventListener);
        else if (k === 'class') e.className = String(v);
        else if (k in e && k !== 'list') (e as unknown as Record<string, unknown>)[k] = v;
        else e.setAttribute(k, String(v));
    }
    e.append(...kids.filter((c): c is Node | string => !!c || c === ''));
    return e;
}
export function svg(markup: string): Node {
    const t = document.createElement('template');
    t.innerHTML = markup;
    return t.content.firstElementChild!;
}
