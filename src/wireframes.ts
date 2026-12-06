// Wireframes tab: a clickable grayscale prototype, rebuilt from the model with the diagram.
import { $, esc, targetEl } from './dom';
import { S, byId, type Attribute, type OrcaObject, type View } from './model';

interface Screen {
    id: string;
    view: 'collection' | 'detail';
}

// Only the current screen survives a rebuild, in memory; the model is never changed from here.
let wfAt: (Screen & { from: Screen | null }) | null = null;
let wfUndoT = 0;

const wfName = (o: OrcaObject): string => o.name.trim() || '(unnamed)';
const wfAttr = (a: Attribute): string =>
    `<div class="wf-attr"><span>${esc(a.name.trim() || '?')}</span>${a.kind === 'core' ? '<i class="wf-g"></i>' : '<i class="wf-m">value</i>'}</div>`;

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

function wfCard(o: OrcaObject, k: number): string {
    const t = esc(`${wfName(o)} ${k + 1}`);
    return `<article class="wf-card"${o.views.detail ? ` data-wf-open="${esc(o.id)}"` : ''}>
    ${o.views.detail ? `<button class="wf-link" data-wf-go="${esc(o.id)}.detail">${t}</button>` : `<b>${t}</b>`}
    ${o.attrs.slice(0, o.cardSize).map(wfAttr).join('')}${wfActs(o, 'card')}</article>`;
}

/** Rebuild the prototype, staying on the current screen while it still exists. */
export function drawWire(): void {
    clearTimeout(wfUndoT);
    const tops = S.objects.filter((o) => o.views.collection);
    let o = byId(wfAt?.id);
    if (!o || !wfAt || !o.views[wfAt.view]) {
        o = tops[0];
        wfAt = o ? { id: o.id, view: 'collection', from: null } : null;
    }
    if (!o || !wfAt) {
        $('#wf').innerHTML = '<p class="wf-empty">No object has a collection view yet.</p>';
        return;
    }
    const at = wfAt;
    const cur = o;
    const nav = tops
        .map(
            (t) =>
                `<button data-wf-go="${esc(t.id)}.collection" aria-current="${t === cur && at.view === 'collection'}">${esc(wfName(t))}</button>`,
        )
        .join('');
    let body: string;
    if (at.view === 'collection') {
        const grid = o.views.card
            ? `<div class="wf-grid">${[0, 1, 2, 3].map((k) => wfCard(cur, k)).join('')}</div>`
            : `<p class="wf-empty">${esc(wfName(o))} has no card view, so there is nothing to list.</p>`;
        body = `<h3 tabindex="-1">${esc(wfName(o))}</h3>${wfActs(o, 'collection')}${grid}`;
    } else {
        const back: Screen | null = o.views.collection ? { id: o.id, view: 'collection' } : at.from;
        const bo = back ? byId(back.id) : undefined;
        // only objects with a card view nest; unknown targets are skipped (validate() lists them)
        const rels = o.rels
            .map((r) => {
                const t = byId(r.target);
                if (!t || !t.views.card) return '';
                const many = r.card === 'many';
                return `<section><h4>${esc(wfName(t))} <small>(${many ? 'has many' : 'has one'})</small></h4><div class="wf-grid">${(many ? [0, 1, 2] : [0]).map((k) => wfCard(t, k)).join('')}</div></section>`;
            })
            .join('');
        const backLink =
            back && bo?.views[back.view]
                ? `<button class="wf-link" data-wf-go="${esc(bo.id)}.${back.view}">&larr; Back to ${esc(wfName(bo))}</button>`
                : '';
        body = `${backLink}<h3 tabindex="-1">${esc(wfName(o))} 1</h3>${o.attrs.map(wfAttr).join('')}${wfActs(o, 'detail')}${rels}`;
    }
    $('#wf').innerHTML =
        `<nav class="wf-top" aria-label="Prototype screens">${nav}</nav><div class="wf-screen">${body}</div><div class="wf-undo" role="status" hidden></div>`;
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
    const card = t?.closest<HTMLElement>('[data-wf-open]');
    const go = b ? b.dataset.wfGo : card ? card.dataset.wfOpen + '.detail' : undefined;
    if (go) {
        const [id, v] = go.split('.');
        const view = v === 'detail' ? 'detail' : 'collection';
        wfAt = { id, view, from: view === 'detail' && wfAt ? { id: wfAt.id, view: wfAt.view } : null };
        drawWire();
        document.querySelector<HTMLElement>('#wf h3')?.focus();
        return;
    }
    if (!b) return;
    const note = b.closest('.wf-acts')?.querySelector('.wf-note');
    const undo = $('#wf .wf-undo');
    const { wfCta, wfYes, wfNo, wfUndo } = b.dataset;
    if (wfCta) {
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
