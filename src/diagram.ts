// Diagram tab: the model as a Mermaid classDiagram, with class boxes that select their object.
import { $, targetEl, errText } from './dom';
import { S, byId } from './model';
import { toMermaid } from './mermaid-source';

const darkMq = matchMedia('(prefers-color-scheme: dark)');
const isDark = (): boolean => (document.documentElement.dataset.theme || (darkMq.matches ? 'dark' : 'light')) === 'dark';
const mermaidApi = (): MermaidApi | undefined =>
    typeof window.mermaid?.render === 'function' ? window.mermaid : undefined;
const mmdInit = (m: MermaidApi): void =>
    m.initialize({
        startOnLoad: false,
        securityLevel: 'strict',
        theme: isDark() ? 'dark' : 'default',
        fontFamily: '"Schibsted Grotesk",system-ui,sans-serif',
    });
const diaErr = (t: string): void => {
    const el = $('#diaErr');
    el.textContent = t;
    el.hidden = !t;
};
let mSeq = 0;
let mLast: string | null = null;

/** Render the diagram unless the model is unchanged. On a render error the last good diagram stays. */
export async function drawDiagram(): Promise<void> {
    const src = toMermaid();
    const objIds = S.objects.map((o) => o.id);
    const key = src + '\n' + objIds.join();
    $<HTMLTextAreaElement>('#mmd').value = src;
    if (key === mLast) return;
    if (!S.objects.length) {
        mLast = key;
        diaErr('');
        $('#diaOut').innerHTML = '<p class="empty">No objects yet. Add one to see the diagram.</p>';
        return;
    }
    const m = mermaidApi();
    if (!m) {
        diaErr('The diagram renderer (vendor/mermaid/mermaid.min.js) did not load. Copy Mermaid still works.');
        return;
    }
    const id = 'mmd' + ++mSeq;
    const mine = mSeq;
    try {
        const { svg } = await m.render(id, src);
        if (mine !== mSeq) return;
        mLast = key;
        diaErr('');
        $('#diaOut').innerHTML = svg;
        // Class boxes select their object through the document [data-sel] click handler.
        // shortcut: reads Mermaid's undocumented node id "<renderId>-classId-o<i>-<n>"; recheck after a Mermaid upgrade
        $('#diaOut')
            .querySelectorAll<SVGGElement>('g.node')
            .forEach((g) => {
                const i = g.id.match(/-classId-o(\d+)-/)?.[1];
                const oid = i === undefined ? undefined : objIds[Number(i)];
                if (!oid) return;
                g.dataset.sel = oid;
                g.setAttribute('tabindex', '0');
                g.setAttribute('role', 'button');
                g.setAttribute('aria-label', 'Select ' + (byId(oid)?.name.trim() || '(unnamed)'));
            });
    } catch (err) {
        // a failed render can leave its scratch element in <body>; the last good diagram stays in place
        document.getElementById('d' + id)?.remove();
        document.getElementById(id)?.remove();
        if (mine === mSeq) diaErr('Diagram not updated: ' + errText(err));
    }
}

const initial = mermaidApi();
if (initial) {
    mmdInit(initial);
    darkMq.addEventListener('change', () => {
        mmdInit(initial);
        mLast = null;
        void drawDiagram();
    });
}

$('#diaOut').addEventListener('keydown', (e) => {
    const g = targetEl(e)?.closest('[data-sel]');
    if (!g || (e.key !== 'Enter' && e.key !== ' ')) return;
    e.preventDefault();
    g.dispatchEvent(new MouseEvent('click', { bubbles: true }));
});

$('#copyMmd').addEventListener('click', async () => {
    const src = toMermaid();
    const ta = $<HTMLTextAreaElement>('#mmd');
    const note = $('#mmdMsg');
    ta.value = src;
    try {
        await navigator.clipboard.writeText(src);
        note.textContent = 'Copied.';
    } catch {
        // clipboard permission denied: fall back to selecting the text for Ctrl+C
        $<HTMLDetailsElement>('#mmdSrc').open = true;
        ta.focus();
        ta.select();
        note.textContent = 'Clipboard blocked - text is selected, press Ctrl+C.';
    }
});
