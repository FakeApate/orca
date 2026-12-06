// The right panel: debounced redraws, tabs, and the narrow-window Editor/Panel toggle.
import { $, targetEl } from './dom';
import { drawDiagram, drawNav } from './diagram';
import { drawWire } from './wireframes';

let pTimer = 0;

/** Redraw the diagrams and wireframes 300 ms after the last call. */
export function queuePanel(): void {
    clearTimeout(pTimer);
    pTimer = window.setTimeout(() => {
        void drawDiagram();
        void drawNav();
        drawWire();
    }, 300);
}

// Panel tabs (WAI-ARIA tabs: arrow keys move between them).
const TABS = ['dia', 'nav', 'mx', 'wf'];
function setTab(t: string): void {
    TABS.forEach((k) => {
        const on = k === t;
        const tab = $('#tab-' + k);
        tab.setAttribute('aria-selected', String(on));
        tab.tabIndex = on ? 0 : -1;
        $('#p-' + k).hidden = !on;
    });
}
$('.tabs').addEventListener('click', (e) => {
    const b = targetEl(e)?.closest('[role=tab]');
    if (b) setTab(b.id.slice(4));
});
$('.tabs').addEventListener('keydown', (e) => {
    const d = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
    const from = targetEl(e)?.id.slice(4);
    if (!d || from === undefined) return;
    const t = TABS[(TABS.indexOf(from) + d + TABS.length) % TABS.length];
    setTab(t);
    $('#tab-' + t).focus();
});

// Narrow windows show the editor or the panel; wide ones show both and hide the toggle (CSS).
const wideMq = matchMedia('(min-width: 1840px)');
let lastField: HTMLElement | null = null;

/** Show the editor or the panel in a narrow window. Wide windows always show both. */
export function setView(v: 'editor' | 'diagram'): void {
    $('.main').dataset.view = v;
    $('#viewBtn').setAttribute('aria-pressed', String(v === 'diagram'));
}

$('.main').addEventListener('focusin', (e) => {
    const t = targetEl(e);
    if (t instanceof HTMLElement && !t.closest('#dia')) lastField = t;
});
$('#viewBtn').addEventListener('click', () => {
    const toEd = $('.main').dataset.view === 'diagram';
    setView(toEd ? 'editor' : 'diagram');
    if (!toEd) return;
    // renderEd may have replaced the field meanwhile: find it again by its data-p
    const p = lastField?.dataset.p;
    const back = lastField?.isConnected
        ? lastField
        : p
          ? document.querySelector<HTMLElement>(`#ed [data-p="${p}"]`)
          : null;
    back?.focus();
});
wideMq.addEventListener('change', () => {
    if (wideMq.matches) setView('editor');
});
