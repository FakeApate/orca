// Wireframes tab: a clickable grayscale prototype, rebuilt from the model with the diagram.
import { $, esc, targetEl } from './dom';
import { S, byId, findPattern, LEVELS, VLABEL, type Attribute, type OrcaObject, type PatternLevel, type View } from './model';
import { patternOptions, render } from './editor';

interface Screen {
    id: string;
    view: 'collection' | 'detail';
    // item number: shown on a detail page, selected in a primary-detail list
    k: number;
}

// Only this navigation state survives a rebuild, in memory; the model changes only through "Use this".
let wfAt: (Screen & { from: Screen | null }) | null = null;
// an item shown beside or over the screen by its side-panel, drawer or modal detail pattern
let wfOpen: { id: string; k: number } | null = null;
// switcher choice for the object on screen, drawn but not yet in the model; base is the model's choice it started from
let wfPrev: ({ id: string; base: Record<PatternLevel, string> } & Record<PatternLevel, string>) | null = null;
let wfUndoT = 0;

const ITEMS = [0, 1, 2, 3];
const PANELS = ['side-panel', 'drawer', 'modal'];

const wfName = (o: OrcaObject): string => o.name.trim() || '(unnamed)';

// Placeholders, never realistic values, so nobody reads the prototype as data.
function wfVal(a: Attribute): string {
    if (a.type === 'image') return '<i class="wf-img"></i>';
    if (a.type === 'number') return '<i class="wf-num">0,000</i>';
    if (a.type === 'date') return '<i class="wf-ph">YYYY-MM-DD</i>';
    if (a.type === 'enum') return '<i class="wf-pill">option</i>';
    return `<i class="wf-g${a.kind === 'metadata' ? ' wf-short' : ''}"></i>`;
}
const wfAttr = (a: Attribute): string => `<div class="wf-attr"><span>${esc(a.name.trim() || '?')}</span>${wfVal(a)}</div>`;

// A preview is relative to the model's choice: once the editor, Apply or an import changes that, the preview is stale
// and must go, or "Use this" would write the old value back.
function dropStalePrev(): void {
    const o = byId(wfPrev?.id);
    if (wfPrev && !(o && LEVELS.every((l) => o.patterns[l] === wfPrev?.base[l]))) wfPrev = null;
}

/** Return the pattern drawn for o: the preview, else the model's; "" (the plain rendering) when unknown or the view is off. */
function pat(o: OrcaObject, l: PatternLevel): string {
    const id = wfPrev?.id === o.id ? wfPrev[l] : o.patterns[l];
    return o.views[l] && findPattern(id, l) ? id : '';
}

function wfActs(o: OrcaObject, place: View): string {
    const b = o.ctas
        .map((c, i) =>
            c.placements.includes(place)
                ? `<button data-wf-cta="${esc(o.id)}.${i}"${c.destructive ? ' class="wf-x"' : ''}>${esc(c.verb.trim() || '(no verb)')}</button>`
                : '',
        )
        .join('');
    return b ? `<div class="wf-acts">${b}<span class="wf-note" role="status"></span></div>` : '';
}

const itemName = (o: OrcaObject, k: number): string => esc(`${wfName(o)} ${k + 1}`);
const itemLink = (o: OrcaObject, k: number): string =>
    o.views.detail
        ? `<button class="wf-link" data-wf-open="${esc(o.id)}.${k}">${itemName(o, k)}</button>`
        : `<b>${itemName(o, k)}</b>`;
const opener = (o: OrcaObject, k: number): string => (o.views.detail ? ` data-wf-open="${esc(o.id)}.${k}"` : '');

function wfCard(o: OrcaObject, k: number): string {
    return `<article class="wf-card"${opener(o, k)}>${itemLink(o, k)}
    ${o.attrs.slice(0, o.cardSize).map(wfAttr).join('')}${wfActs(o, 'card')}</article>`;
}

// data-list rows; pick marks the selected row of a primary-detail list, which leaves out the row CTAs
function wfRows(o: OrcaObject, pick?: number): string {
    const rows = ITEMS.map(
        (k) =>
            `<li class="wf-row"${opener(o, k)}${k === pick ? ' aria-current="true"' : ''}>${itemLink(o, k)}<div class="wf-cells">${o.attrs.slice(0, o.cardSize).map(wfAttr).join('')}</div>${pick === undefined ? wfActs(o, 'card') : ''}</li>`,
    ).join('');
    return `<ul class="wf-rows">${rows}</ul>`;
}

function wfTable(o: OrcaObject): string {
    const head = o.attrs.map((a) => `<th scope="col">${esc(a.name.trim() || '?')}</th>`).join('');
    const body = ITEMS.map(
        (k) =>
            `<tr${opener(o, k)}><th scope="row">${itemLink(o, k)}</th>${o.attrs.map((a) => `<td>${wfVal(a)}</td>`).join('')}<td>${wfActs(o, 'card')}</td></tr>`,
    ).join('');
    return `<div class="wf-tbl"><table><thead><tr><th scope="col">Name</th>${head}<th scope="col">Actions</th></tr></thead><tbody>${body}</tbody></table></div>`;
}

// The detail content: on a detail page, in a panel, an overlay or the primary-detail pane.
function wfDetail(o: OrcaObject, k: number): string {
    // only objects with a card view nest; unknown targets are skipped (validate() lists them)
    const rels = o.rels
        .map((r) => {
            const t = byId(r.target);
            if (!t || !t.views.card) return '';
            const many = r.card === 'many';
            return `<section><h4>${esc(wfName(t))} <small>(${many ? 'has many' : 'has one'})</small></h4><div class="wf-grid">${(many ? [0, 1, 2] : [0]).map((i) => wfCard(t, i)).join('')}</div></section>`;
        })
        .join('');
    return `<h3 tabindex="-1">${itemName(o, k)}</h3>${o.attrs.map(wfAttr).join('')}${wfActs(o, 'detail')}${rels}`;
}

function wfCollection(o: OrcaObject, pick: number): string {
    const c = pat(o, 'collection');
    const head = `<h3 tabindex="-1">${esc(wfName(o))}</h3>${wfActs(o, 'collection')}`;
    if (c === 'table') return head + wfTable(o);
    if (c === 'data-list') return head + wfRows(o);
    if (c === 'primary-detail' && o.views.detail) {
        return `${head}<div class="wf-split wf-pd">${wfRows(o, pick)}<section class="wf-side" aria-label="Selected ${esc(wfName(o))}">${wfDetail(o, pick)}</section></div>`;
    }
    return o.views.card
        ? `${head}<div class="wf-grid">${ITEMS.map((k) => wfCard(o, k)).join('')}</div>`
        : `${head}<p class="wf-empty">${esc(wfName(o))} has no card view, so there is nothing to list.</p>`;
}

function wfSwitcher(o: OrcaObject): string {
    if (!S.catalog) return '<div class="wf-bar"><span class="wf-note">Pattern catalog unavailable.</span></div>';
    const sel = (l: PatternLevel): string =>
        `<label>${VLABEL[l]} pattern<select data-wf-pv="${l}"${o.views[l] ? '' : ' disabled'}>${patternOptions(l, wfPrev ? wfPrev[l] : o.patterns[l])}</select></label>`;
    const off = wfPrev ? '' : ' disabled';
    return `<div class="wf-bar" role="group" aria-label="Preview patterns for ${esc(wfName(o))}">${LEVELS.map(sel).join('')}<button data-wf-use${off}>Use this</button><button data-wf-reset${off}>Reset</button><span class="wf-note">${wfPrev ? 'Preview, not saved' : ''}</span></div>`;
}

/** Rebuild the prototype, staying on the current screen while it still exists. */
export function drawWire(): void {
    clearTimeout(wfUndoT);
    const tops = S.objects.filter((o) => o.views.collection);
    let o = byId(wfAt?.id);
    if (!o || !wfAt || !o.views[wfAt.view]) {
        o = tops[0];
        wfAt = o ? { id: o.id, view: 'collection', k: 0, from: null } : null;
        wfOpen = null;
    }
    if (wfPrev?.id !== wfAt?.id) wfPrev = null;
    dropStalePrev();
    if (!o || !wfAt) {
        $('#wf').innerHTML = '<p class="wf-empty">No object has a collection view yet.</p>';
        return;
    }
    const at = wfAt;
    const cur = o;
    const op = byId(wfOpen?.id);
    const dp = op ? pat(op, 'detail') : '';
    if (!op?.views.detail || !PANELS.includes(dp)) wfOpen = null;
    const nav = tops
        .map(
            (t) =>
                `<button data-wf-go="${esc(t.id)}.collection.0" aria-current="${t === cur && at.view === 'collection'}">${esc(wfName(t))}</button>`,
        )
        .join('');
    let body: string;
    if (at.view === 'collection') {
        body = wfCollection(o, at.k);
    } else {
        const back: Screen | null = o.views.collection ? { id: o.id, view: 'collection', k: 0 } : at.from;
        const bo = back ? byId(back.id) : undefined;
        const backLink =
            back && bo?.views[back.view]
                ? `<button class="wf-link" data-wf-go="${esc(bo.id)}.${back.view}.${back.k}">&larr; Back to ${esc(wfName(bo))}</button>`
                : '';
        body = backLink + wfDetail(o, at.k);
    }
    let over = '';
    if (wfOpen && op) {
        const close = `<button class="wf-close" data-wf-close aria-label="Close ${itemName(op, wfOpen.k)}">Close</button>`;
        const inner = close + wfDetail(op, wfOpen.k);
        if (dp === 'side-panel') {
            body = `<div class="wf-split">${body}<section class="wf-side wf-open" aria-label="${itemName(op, wfOpen.k)}">${inner}</section></div>`;
        } else {
            over = `<div class="wf-shade"><div class="wf-${dp} wf-open" role="dialog" aria-label="${itemName(op, wfOpen.k)}">${inner}</div></div>`;
        }
    }
    $('#wf').innerHTML =
        `${wfSwitcher(o)}<nav class="wf-top" aria-label="Prototype screens">${nav}</nav><div class="wf-screen">${body}</div>${over}<div class="wf-undo" role="status" hidden></div>`;
}

function go(s: Screen): void {
    wfAt = { ...s, from: s.view === 'detail' && wfAt ? { id: wfAt.id, view: wfAt.view, k: wfAt.k } : null };
    wfOpen = null;
}

// Opens item k of t the way its patterns say; returns the selector of the heading to focus.
function openItem(t: OrcaObject, k: number): string {
    if (pat(t, 'collection') === 'primary-detail') {
        go({ id: t.id, view: 'collection', k });
        return '#wf .wf-pd .wf-side h3';
    }
    if (PANELS.includes(pat(t, 'detail'))) {
        wfOpen = { id: t.id, k };
        return '#wf .wf-open h3';
    }
    go({ id: t.id, view: 'detail', k });
    return '#wf .wf-screen h3';
}

function closeOpen(): void {
    if (!wfOpen) return;
    const { id, k } = wfOpen;
    wfOpen = null;
    drawWire();
    document.querySelector<HTMLElement>(`#wf button[data-wf-open="${id}.${k}"]`)?.focus();
}

function hideUndoLater(undo: HTMLElement, ms: number): void {
    clearTimeout(wfUndoT);
    wfUndoT = window.setTimeout(() => {
        undo.hidden = true;
    }, ms);
}

$('#wf').addEventListener('click', (e) => {
    const t = targetEl(e);
    const b = t?.closest<HTMLButtonElement>('button');
    // a CTA inside a card or row acts, it does not open the item
    const open = b ? b.dataset.wfOpen : t?.closest<HTMLElement>('[data-wf-open]')?.dataset.wfOpen;
    if (b?.dataset.wfGo) {
        const [id, v, k] = b.dataset.wfGo.split('.');
        go({ id, view: v === 'detail' ? 'detail' : 'collection', k: Number(k) || 0 });
        drawWire();
        document.querySelector<HTMLElement>('#wf .wf-screen h3')?.focus();
        return;
    }
    if (open) {
        const [id, k] = open.split('.');
        const item = byId(id);
        if (!item?.views.detail) return;
        const focus = openItem(item, Number(k) || 0);
        drawWire();
        document.querySelector<HTMLElement>(focus)?.focus();
        return;
    }
    if (!b) return;
    const note = b.closest('.wf-acts')?.querySelector('.wf-note');
    const undo = $('#wf .wf-undo');
    const { wfCta, wfYes, wfNo, wfUndo, wfClose, wfUse, wfReset } = b.dataset;
    if (wfClose !== undefined) {
        closeOpen();
    } else if (wfUse !== undefined || wfReset !== undefined) {
        const o = byId(wfAt?.id);
        // the panel redraws 300 ms after an edit, so the preview can be stale here
        dropStalePrev();
        if (o && wfPrev && wfUse !== undefined) o.patterns = { collection: wfPrev.collection, detail: wfPrev.detail };
        wfPrev = null;
        if (wfUse !== undefined) render();
        drawWire();
        document.querySelector<HTMLElement>('#wf [data-wf-pv]:not(:disabled)')?.focus();
    } else if (wfCta) {
        const [oid, i] = wfCta.split('.');
        const c = byId(oid)?.ctas[Number(i)];
        if (!c || !note) return;
        const v = c.verb.trim() || '(no verb)';
        if (c.destructive && c.safeguard === 'confirm') {
            note.innerHTML = `Really ${esc(v)}? <button data-wf-yes="${esc(v)}">Yes, ${esc(v)}</button> <button data-wf-no>Cancel</button>`;
            note.querySelector<HTMLElement>('button')?.focus();
        } else if (c.destructive && c.safeguard === 'undo') {
            note.textContent = '';
            undo.innerHTML = `Done: ${esc(v)}. <button data-wf-undo>Undo</button>`;
            undo.hidden = false;
            hideUndoLater(undo, 6000);
        } else {
            note.textContent = `${v} clicked`;
        }
    } else if (wfYes !== undefined && note) {
        note.textContent = `${wfYes} confirmed`;
    } else if (wfNo !== undefined && note) {
        note.textContent = 'Cancelled';
    } else if (wfUndo !== undefined) {
        undo.textContent = 'Undone.';
        hideUndoLater(undo, 2000);
    }
});

// Switcher: previews a pattern without touching the model.
$('#wf').addEventListener('change', (e) => {
    const el = e.target;
    const o = byId(wfAt?.id);
    const l = LEVELS.find((x) => el instanceof HTMLSelectElement && x === el.dataset.wfPv);
    if (!o || !l || !(el instanceof HTMLSelectElement)) return;
    dropStalePrev();
    const next = { id: o.id, base: wfPrev?.base ?? { ...o.patterns }, ...(wfPrev ?? o.patterns), [l]: el.value };
    // a preview equal to the model is no preview
    wfPrev = next.collection === o.patterns.collection && next.detail === o.patterns.detail ? null : next;
    wfOpen = null;
    drawWire();
    document.querySelector<HTMLElement>(`#wf [data-wf-pv="${l}"]`)?.focus();
});

$('#wf').addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && wfOpen) closeOpen();
});
