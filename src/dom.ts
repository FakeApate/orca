// DOM helpers shared by every module. All user text goes through esc() or textContent.

/**
 * Return the element that matches selector.
 *
 * @throws {Error} If the page has no such element.
 */
export function $<T extends HTMLElement = HTMLElement>(selector: string): T {
    const el = document.querySelector<T>(selector);
    if (!el) throw new Error(`ORCA page is missing ${selector}`);
    return el;
}

const ENTITIES: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };

/** Escape text for use in HTML markup and attribute values. */
export const esc = (v: unknown): string => String(v ?? '').replace(/[&<>"']/g, (c) => ENTITIES[c] ?? c);

/** Render an option element, selected when value equals current. */
export const opt = (value: string, current: string | null, label: string): string =>
    `<option value="${esc(value)}"${value === current ? ' selected' : ''}>${esc(label)}</option>`;

/** Return the element an event started on, or null when it was not an element. */
export const targetEl = (e: Event): Element | null => (e.target instanceof Element ? e.target : null);

/** Return a readable message for a caught value. */
export const errText = (err: unknown): string => (err instanceof Error ? err.message : String(err));
