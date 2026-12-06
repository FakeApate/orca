// Diagram and Navigation tabs: the model as Mermaid diagrams. Class boxes select their object.
import { $, targetEl, errText } from './dom';
import { S, byId } from './model';
import { toMermaid, toNavMermaid } from './mermaid-source';

const darkMq = matchMedia('(prefers-color-scheme: dark)');
const mermaidApi = (): MermaidApi | undefined =>
    typeof window.mermaid?.render === 'function' ? window.mermaid : undefined;
const mmdInit = (m: MermaidApi): void =>
    m.initialize({
        startOnLoad: false,
        securityLevel: 'strict',
        theme: darkMq.matches ? 'dark' : 'default',
        fontFamily: '"Schibsted Grotesk Variable",system-ui,sans-serif',
    });

interface DiagramTab {
    src: () => string;
    // element ids: rendered SVG, error line, source textarea, copy button, its status, source <details>
    out: string;
    err: string;
    ta: string;
    copy: string;
    msg: string;
    det: string;
    // runs on the new SVG with the object ids its source was made from
    decorate?: (out: HTMLElement, objIds: string[]) => void;
}

let renderSeq = 0;
const redraws: (() => void)[] = [];

/** Return a draw function for one Mermaid tab and wire its Copy Mermaid button. */
function diagramTab(t: DiagramTab): () => Promise<void> {
    const showErr = (msg: string): void => {
        const el = $(t.err);
        el.textContent = msg;
        el.hidden = !msg;
    };
    let seq = 0;
    let last: string | null = null;

    /** Render unless the model is unchanged. On a render error the last good diagram stays. */
    const draw = async (): Promise<void> => {
        const src = t.src();
        const objIds = S.objects.map((o) => o.id);
        const key = src + '\n' + objIds.join();
        $<HTMLTextAreaElement>(t.ta).value = src;
        if (key === last) return;
        if (!S.objects.length) {
            last = key;
            showErr('');
            $(t.out).innerHTML = '<p class="empty">No objects yet. Add one to see the diagram.</p>';
            return;
        }
        const m = mermaidApi();
        if (!m) {
            showErr('The diagram renderer (vendor/mermaid/mermaid.min.js) did not load. Copy Mermaid still works.');
            return;
        }
        // render ids are unique across tabs; seq is per tab, so one tab's render never cancels the other's
        const id = 'mmd' + ++renderSeq;
        const mine = ++seq;
        try {
            const { svg } = await m.render(id, src);
            if (mine !== seq) return;
            last = key;
            showErr('');
            $(t.out).innerHTML = svg;
            t.decorate?.($(t.out), objIds);
        } catch (err) {
            // a failed render can leave its scratch element in <body>; the last good diagram stays in place
            document.getElementById('d' + id)?.remove();
            document.getElementById(id)?.remove();
            if (mine === seq) showErr('Diagram not updated: ' + errText(err));
        }
    };

    $(t.copy).addEventListener('click', async () => {
        const src = t.src();
        const ta = $<HTMLTextAreaElement>(t.ta);
        const note = $(t.msg);
        ta.value = src;
        try {
            await navigator.clipboard.writeText(src);
            note.textContent = 'Copied.';
        } catch {
            // clipboard permission denied: fall back to selecting the text for Ctrl+C
            $<HTMLDetailsElement>(t.det).open = true;
            ta.focus();
            ta.select();
            note.textContent = 'Clipboard blocked - text is selected, press Ctrl+C.';
        }
    });
    redraws.push(() => {
        last = null;
        void draw();
    });
    return draw;
}

/** Render the class diagram unless the model is unchanged. */
export const drawDiagram = diagramTab({
    src: toMermaid,
    out: '#diaOut',
    err: '#diaErr',
    ta: '#mmd',
    copy: '#copyMmd',
    msg: '#mmdMsg',
    det: '#mmdSrc',
    decorate: (out, objIds) => {
        // Class boxes select their object through the document [data-sel] click handler.
        // shortcut: reads Mermaid's undocumented node id "<renderId>-classId-o<i>-<n>"; recheck after a Mermaid upgrade
        out.querySelectorAll<SVGGElement>('g.node').forEach((g) => {
            const i = g.id.match(/-classId-o(\d+)-/)?.[1];
            const oid = i === undefined ? undefined : objIds[Number(i)];
            if (!oid) return;
            g.dataset.sel = oid;
            g.setAttribute('tabindex', '0');
            g.setAttribute('role', 'button');
            g.setAttribute('aria-label', 'Select ' + (byId(oid)?.name.trim() || '(unnamed)'));
        });
    },
});

/** Render the navigation map unless the model is unchanged. */
export const drawNav = diagramTab({
    src: toNavMermaid,
    out: '#navOut',
    err: '#navErr',
    ta: '#navMmd',
    copy: '#copyNav',
    msg: '#navMsg',
    det: '#navSrc',
    decorate: (out) => {
        // fit the panel, but shrink to no less than 3/4 size and scroll sideways beyond that:
        // fitted whole, a big model's map is too small to read
        const svg = out.querySelector('svg');
        const natural = parseFloat(svg?.style.maxWidth ?? '');
        if (svg && natural > 0) svg.style.minWidth = `${Math.round(natural * 0.75)}px`;
    },
});

const initial = mermaidApi();
if (initial) {
    mmdInit(initial);
    darkMq.addEventListener('change', () => {
        mmdInit(initial);
        redraws.forEach((r) => r());
    });
}

$('#diaOut').addEventListener('keydown', (e) => {
    const g = targetEl(e)?.closest('[data-sel]');
    if (!g || (e.key !== 'Enter' && e.key !== ' ')) return;
    e.preventDefault();
    g.dispatchEvent(new MouseEvent('click', { bubbles: true }));
});
