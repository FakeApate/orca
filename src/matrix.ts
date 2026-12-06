// CTA matrix tab: placements and safeguards for the whole model.
import { $, esc, opt } from './dom';
import { S, byId, VIEWS, SAFE, VLABEL, toSafe } from './model';
import { renderSide } from './editor';

/** Rebuild the matrix. Skipped while it has focus, so ticking a box keeps focus on it. */
export function renderMatrix(): void {
    if ($('#p-mx').contains(document.activeElement)) return;
    if (!S.objects.length) {
        $('#mx').innerHTML = '<p class="empty">No objects yet.</p>';
        return;
    }
    const body = S.objects
        .map((o) => {
            const n = o.name.trim() || '(unnamed)';
            const rows =
                o.ctas
                    .map((c, i) => {
                        const v = c.verb.trim() || '(no verb)';
                        const cells = VIEWS.map((k) => {
                            const on = c.placements.includes(k);
                            const off = !o.views[k];
                            // a placement in a disabled view stays tickable so the error can be fixed here
                            return `<td${off ? ' class="off"' : ''}><input type="checkbox" data-mx="${esc(o.id)}.${i}.${k}" aria-label="${esc(v)} on ${esc(n)}: ${VLABEL[k]}${off ? ' (view off)' : ''}"${on ? ' checked' : ''}${off && !on ? ' disabled' : ''}></td>`;
                        }).join('');
                        const sg = c.destructive
                            ? `<select data-sg="${esc(o.id)}.${i}" aria-label="Safeguard for ${esc(v)} on ${esc(n)}">${SAFE.map((x) => opt(x, c.safeguard, x)).join('')}</select>`
                            : '';
                        return `<tr><th scope="row">${esc(v)}${c.destructive ? ' <small>destructive</small>' : ''}</th>${cells}<td>${sg}</td></tr>`;
                    })
                    .join('') || '<tr><td colspan="5" class="empty">No CTAs yet.</td></tr>';
            return `<tbody><tr class="oh"><th colspan="5" scope="colgroup"><button data-sel="${esc(o.id)}" aria-current="${o.id === S.sel}">${esc(n)}</button></th></tr>${rows}</tbody>`;
        })
        .join('');
    $('#mx').innerHTML =
        `<table><thead><tr><th scope="col">CTA</th>${VIEWS.map((k) => `<th scope="col">${VLABEL[k]}</th>`).join('')}<th scope="col">Safeguard</th></tr></thead>${body}</table>`;
}

$('#mx').addEventListener('change', (e) => {
    const el = e.target as HTMLInputElement | HTMLSelectElement;
    const { mx, sg } = el.dataset;
    const [oid, i, k] = (mx || sg || '').split('.');
    const c = byId(oid)?.ctas[Number(i)];
    if (!c) return;
    if (mx && el instanceof HTMLInputElement) {
        c.placements = VIEWS.filter((v) => (v === k ? el.checked : c.placements.includes(v)));
    } else {
        c.safeguard = toSafe(el.value);
    }
    renderSide();
});
