// Object list, problems list and the object card editor.
import { $, esc, opt, targetEl } from './dom';
import {
    S,
    byId,
    findPattern,
    suggestPatterns,
    LEVELS,
    TYPES,
    VIEWS,
    VLABEL,
    toCardSize,
    fromJSON,
    validate,
    save,
    type OrcaObject,
    type PatternLevel,
} from './model';
import { renderMatrix } from './matrix';
import { queuePanel, setView } from './panel';

const HELP = {
    obj: 'An object is a noun users care about that has many instances, its own attributes, and could get its own detail view. If it only describes something else, make it an attribute instead.',
    attrs: 'Core content is what the object is (image, prompt, title) and shows on its cards and detail view. Metadata is what users sort and filter by (created date, size, status).',
    rels: "How objects nest in each other, from this object's point of view: one Image belongs to one Collection; one Collection has many Images. Record both directions - the reverse goes on the other object.",
    ctas: 'Actions a user can take on this object, named as verbs (create, view, delete, share). Role says who may do it. Mark destructive actions so the UI gets a confirm or undo step.',
};

const MAX_SUGGESTIONS = 2;

type ListKey = 'attrs' | 'rels' | 'ctas';
const isList = (k: string | undefined): k is ListKey => k === 'attrs' || k === 'rels' || k === 'ctas';

// "obj" or "reset" while a destructive button waits for its second click
let armed: string | null = null;

/** Redraw the object list and problems list, save, and refresh the panel. Runs on every edit. */
export function renderSide(): void {
    const iss = validate();
    const bad = new Set(iss.filter((i) => i.lvl === 'e').map((i) => i.id));
    $('#list').innerHTML =
        S.objects
            .map(
                (o) =>
                    `<li><button data-sel="${esc(o.id)}" aria-current="${o.id === S.sel}"><span>${bad.has(o.id) ? '<i class="dot" aria-label="has errors"></i>' : ''}${esc(o.name.trim() || '(unnamed)')}</span><small>${o.attrs.length}A ${o.rels.length}R ${o.ctas.length}C</small></button></li>`,
            )
            .join('') || '<li class="empty">No objects yet.</li>';
    $('#issues').innerHTML =
        iss
            .map(
                (i) =>
                    `<li class="${i.lvl}"><a href="#" data-sel="${esc(i.id)}">${i.lvl === 'e' ? 'Error' : 'Note'}: ${esc(i.msg)}</a></li>`,
            )
            .join('') || '<li>None. The model is consistent.</li>';
    save();
    renderMatrix();
    queuePanel();
}

const help = (k: keyof typeof HELP): string =>
    `<details class="help"><summary>What goes here</summary><p>${HELP[k]}</p></details>`;

const acts = (k: ListKey, i: number, n: number, lbl: string): string => `<span class="acts">
    <button class="x" data-mv="${k}.${i}" data-d="-1" aria-label="Move ${lbl} up"${i ? '' : ' disabled'}>&uarr;</button>
    <button class="x" data-mv="${k}.${i}" data-d="1" aria-label="Move ${lbl} down"${i < n - 1 ? '' : ' disabled'}>&darr;</button>
    <button class="x" data-rm="${k}.${i}" aria-label="Remove ${lbl}">&times;</button></span>`;

/** Return the options of a pattern select, or null when the catalog is unavailable. An unknown id stays selectable. */
export function patternOptions(level: PatternLevel, cur: string): string | null {
    if (!S.catalog) return null;
    const unknown = cur && !findPattern(cur, level) ? opt(cur, cur, `Unknown: ${cur}`) : '';
    return (
        opt('', cur, '(none)') +
        unknown +
        S.catalog
            .filter((e) => e.level === level)
            .map((e) => opt(e.id, cur, e.name))
            .join('')
    );
}

function patternField(o: OrcaObject, l: PatternLevel): string {
    const cur = o.patterns[l];
    const opts = patternOptions(l, cur);
    // disabled selects fire no change, so the model keeps its value
    const sel =
        opts === null
            ? `<select id="f-pat-${l}" disabled><option>Catalog unavailable</option></select>`
            : `<select id="f-pat-${l}" data-p="patterns.${l}"${o.views[l] ? '' : ' disabled'}>${opts}</select>`;
    const e = findPattern(cur, l);
    const info = e
        ? `<p class="pat-info"><b>Use when:</b> ${esc(e.use_when)}<br><b>Avoid when:</b> ${esc(e.avoid_when)}${e.url ? ` <a href="${esc(e.url)}" target="_blank" rel="noopener noreferrer">PatternFly guidelines</a>` : ''}</p>`
        : '';
    const sugs = suggestPatterns(o)
        .filter((s) => s.level === l)
        .slice(0, MAX_SUGGESTIONS)
        .map(
            (s) =>
                `<li><span><b>${esc(findPattern(s.id, l)?.name ?? s.id)}</b> - ${esc(s.reason)}</span>${s.id === cur ? '<small>in use</small>' : `<button data-apply="${l}.${esc(s.id)}" aria-label="Apply ${esc(s.id)} as ${l} pattern">Apply</button>`}</li>`,
        )
        .join('');
    return `<div class="pat"><label for="f-pat-${l}">${VLABEL[l]} pattern</label>${sel}${info}${sugs ? `<ul class="sugs" aria-label="Suggested ${l} patterns">${sugs}</ul>` : ''}</div>`;
}

function renderEd(): void {
    armed = null;
    const o = byId(S.sel);
    if (!o) {
        $('#ed').innerHTML =
            '<div class="none"><h2>No object selected</h2><p>Add an object with "New object", or import a JSON model.</p></div>';
        return;
    }
    const attrs = o.attrs
        .map(
            (a, i) => `<div class="row attr"><span class="oc"></span>
    <input data-p="attrs.${i}.name" value="${esc(a.name)}" placeholder="name, e.g. prompt" aria-label="Attribute name">
    <select data-p="attrs.${i}.kind" aria-label="Attribute kind">${opt('core', a.kind, 'Core content')}${opt('metadata', a.kind, 'Metadata')}</select>
    <select data-p="attrs.${i}.type" aria-label="Attribute type">${TYPES.map((t) => opt(t, a.type, t)).join('')}</select>
    <input class="n" data-p="attrs.${i}.note" value="${esc(a.note)}" placeholder="note (optional)" aria-label="Attribute note">
    ${acts('attrs', i, o.attrs.length, 'attribute')}</div>`,
        )
        .join('');
    const targets = S.objects.map((t) => opt(t.id, null, t.name.trim() || '(unnamed)')).join('');
    const rels = o.rels
        .map(
            (r, i) => `<div class="row">
    <select data-p="rels.${i}.target" aria-label="Related object">${byId(r.target) ? '' : `<option value="${esc(r.target)}" selected>Unknown: ${esc(r.target.replace(/^\?/, '') || 'choose')}</option>`}${targets.replace(`value="${esc(r.target)}"`, `value="${esc(r.target)}" selected`)}</select>
    <select data-p="rels.${i}.card" aria-label="Cardinality">${opt('one', r.card, 'has one')}${opt('many', r.card, 'has many')}</select>
    <input class="n" data-p="rels.${i}.note" value="${esc(r.note)}" placeholder="note, e.g. optional" aria-label="Relationship note">
    ${acts('rels', i, o.rels.length, 'relationship')}</div>`,
        )
        .join('');
    const ctas = o.ctas
        .map(
            (c, i) => `<div class="row cta">
    <input data-p="ctas.${i}.verb" value="${esc(c.verb)}" placeholder="verb, e.g. delete" aria-label="CTA verb">
    <input data-p="ctas.${i}.role" value="${esc(c.role)}" placeholder="role, e.g. user" aria-label="CTA role">
    <label class="chk"><input type="checkbox" data-p="ctas.${i}.destructive"${c.destructive ? ' checked' : ''}>destructive</label>
    <input class="n" data-p="ctas.${i}.note" value="${esc(c.note)}" placeholder="note (optional)" aria-label="CTA note">
    ${acts('ctas', i, o.ctas.length, 'CTA')}</div>`,
        )
        .join('');
    const none = (w: string): string => `<p class="empty">No ${w} yet.</p>`;
    const at = S.objects.indexOf(o);
    $('#ed').innerHTML = `<article class="card">
    <div class="head">
      <label for="f-name">Object name</label><input id="f-name" data-p="name" value="${esc(o.name)}" placeholder="singular noun, e.g. Image">
      ${help('obj')}
      <label for="f-desc">Description</label><textarea id="f-desc" data-p="desc" rows="2" placeholder="one sentence: what is it?">${esc(o.desc)}</textarea>
      <fieldset class="views"><legend>Views</legend>
        ${VIEWS.map((v) => `<label class="chk"><input type="checkbox" data-p="views.${v}"${o.views[v] ? ' checked' : ''}>${VLABEL[v]}</label>`).join('')}
        <label class="chk">Attributes on card <input type="number" data-p="cardSize" min="1" max="6" step="1" value="${o.cardSize}"></label>
      </fieldset>
      <fieldset class="pats"><legend>Patterns</legend>${LEVELS.map((l) => patternField(o, l)).join('')}</fieldset>
    </div>
    <section class="sec"><h3><span>A</span>Attributes</h3>${help('attrs')}${attrs || none('attributes')}<button data-add="attrs">Add attribute</button></section>
    <section class="sec"><h3><span>R</span>Relationships</h3>${help('rels')}${rels || none('relationships')}<button data-add="rels">Add relationship</button></section>
    <section class="sec"><h3><span>C</span>CTAs</h3>${help('ctas')}${ctas || none('CTAs')}<button data-add="ctas">Add CTA</button></section>
    <div class="foot"><button data-mvo="-1"${at ? '' : ' disabled'}>Move object up</button><button data-mvo="1"${at < S.objects.length - 1 ? '' : ' disabled'}>Move object down</button><button class="danger" id="delObj">Delete object</button></div>
  </article>`;
    markCard(o);
}

// Marks the attributes shown on the object's card; updated in place so typing in card size keeps focus.
function markCard(o: OrcaObject): void {
    document.querySelectorAll<HTMLElement>('#ed .row.attr').forEach((r, i) => {
        const on = o.views.card && i < o.cardSize;
        r.classList.toggle('on', on);
        const label = r.querySelector('.oc');
        if (label) label.textContent = on ? 'on card' : '';
    });
}

/** Redraw the side column and the editor. */
export function render(): void {
    renderSide();
    renderEd();
}

// Writes val at a dotted data-p path such as "attrs.2.name" or "views.card".
function setPath(o: OrcaObject, path: string, val: unknown): void {
    const p = path.split('.');
    let t = o as unknown as Record<string, unknown>;
    for (let i = 0; i < p.length - 1; i++) t = t[p[i]] as Record<string, unknown>;
    t[p[p.length - 1]] = val;
}

function onField(e: Event): void {
    const el = e.target as HTMLInputElement;
    const o = byId(S.sel);
    const path = el.dataset.p;
    if (!o || !path) return;
    let v: unknown = el.type === 'checkbox' ? el.checked : el.value;
    if (el.type === 'number') {
        // an empty or out-of-range card size is ignored until the input holds 1-6 again
        const n = el.valueAsNumber;
        if (toCardSize(n) !== n) return;
        v = n;
    }
    setPath(o, path, v);
    markCard(o);
    if (path === 'name') {
        document.querySelectorAll(`#ed option[value="${o.id}"]`).forEach((op) => {
            op.textContent = o.name.trim() || '(unnamed)';
        });
    }
    renderSide();
}

function addBlank(o: OrcaObject, k: ListKey): void {
    if (k === 'attrs') o.attrs.push({ name: '', kind: 'core', type: 'text', note: '' });
    else if (k === 'rels') o.rels.push({ target: '?', card: 'one', note: '' });
    else o.ctas.push({ verb: '', role: 'user', destructive: false, note: '', placements: [], safeguard: 'none' });
}

$('#ed').addEventListener('input', onField);
$('#ed').addEventListener('change', (e) => {
    onField(e);
    const t = targetEl(e);
    const p = t instanceof HTMLElement ? t.dataset.p : undefined;
    // selects and view boxes change suggestions and which pattern selects are enabled
    if (t?.tagName !== 'SELECT' && !p?.startsWith('views.')) return;
    renderEd();
    if (p) document.querySelector<HTMLElement>(`#ed [data-p="${p}"]`)?.focus();
});

$('#ed').addEventListener('click', (e) => {
    const b = targetEl(e)?.closest<HTMLButtonElement>('button');
    const o = byId(S.sel);
    if (!b || !o) return;
    const { add, apply, mv, mvo, rm, d } = b.dataset;
    if (apply) {
        const [l, id] = apply.split('.');
        const lv = LEVELS.find((x) => x === l);
        if (!lv || !id) return;
        o.patterns[lv] = id;
        render();
        $('#f-pat-' + lv).focus();
    } else if (isList(add)) {
        addBlank(o, add);
        render();
        document.querySelector<HTMLElement>(`[data-p^="${add}.${o[add].length - 1}."]`)?.focus();
    } else if (mv) {
        const [k, i] = mv.split('.');
        if (!isList(k)) return;
        const a: unknown[] = o[k];
        const from = Number(i);
        const to = from + Number(d);
        if (to < 0 || to >= a.length) return;
        [a[from], a[to]] = [a[to], a[from]];
        render();
        document.querySelector<HTMLElement>(`[data-mv="${k}.${to}"][data-d="${d}"]:not(:disabled)`)?.focus();
    } else if (mvo) {
        const a = S.objects;
        const from = a.indexOf(o);
        const to = from + Number(mvo);
        if (to < 0 || to >= a.length) return;
        [a[from], a[to]] = [a[to], a[from]];
        render();
        document.querySelector<HTMLElement>(`[data-mvo="${mvo}"]:not(:disabled)`)?.focus();
    } else if (rm) {
        const [k, i] = rm.split('.');
        if (!isList(k)) return;
        o[k].splice(Number(i), 1);
        render();
    } else if (b.id === 'delObj') {
        if (armed !== 'obj') {
            armed = 'obj';
            b.textContent = 'Click again to delete ' + (o.name.trim() || 'this object');
            return;
        }
        armed = null;
        S.objects = S.objects.filter((x) => x !== o);
        S.objects.forEach((x) => {
            x.rels = x.rels.filter((r) => r.target !== o.id);
        });
        S.sel = S.objects[0]?.id ?? null;
        render();
    }
});

// Object list, problems list, matrix headings and diagram boxes all select an object through data-sel.
document.addEventListener('click', (e) => {
    const s = targetEl(e)?.closest<HTMLElement>('[data-sel]');
    if (!s) return;
    e.preventDefault();
    S.sel = s.dataset.sel ?? null;
    armed = null;
    setView('editor');
    render();
    document.querySelector<HTMLElement>('#f-name')?.focus();
});

$('#addObj').addEventListener('click', () => {
    setView('editor');
    const [o] = fromJSON({ objects: [{}] }); // same defaults as an import
    S.objects.push(o);
    S.sel = o.id;
    render();
    $('#f-name').focus();
});

$('#reset').addEventListener('click', (e) => {
    const b = e.currentTarget as HTMLButtonElement;
    if (armed !== 'reset') {
        armed = 'reset';
        b.textContent = 'Click again to clear everything';
        return;
    }
    armed = null;
    b.textContent = 'Clear model';
    S.objects = [];
    S.sel = null;
    render();
});
