// Mermaid source for the model: the class diagram and the navigation map. No DOM access, so tests can import it.
import { S, buildNavGraph } from './model';

/** Keep letters, digits and harmless punctuation only: user text is untrusted diagram source. */
export const mtxt = (v: unknown): string =>
    String(v ?? '')
        .replace(/[^\p{L}\p{N} _.,'/!?+-]/gu, ' ')
        .replace(/\s+/g, ' ')
        .trim();

/** Return the model as Mermaid classDiagram source. Class ids are o0, o1, ... in list order. */
export function toMermaid(): string {
    const ids = new Map(S.objects.map((o, i) => [o.id, 'o' + i]));
    const out = ['classDiagram'];
    S.objects.forEach((o, i) => {
        const id = 'o' + i;
        out.push(`  class ${id}["${mtxt(o.name) || '(unnamed)'}"]`);
        o.attrs.forEach((a) => out.push(`  ${id} : +${a.kind} ${mtxt(a.name) || '?'}`));
        o.ctas.forEach((c) => out.push(`  ${id} : +${mtxt(c.verb) || '?'}${c.destructive ? '!' : ''}()`));
        // unknown targets are skipped here; validate() already lists them
        o.rels.forEach((r) => {
            const t = ids.get(r.target);
            if (!t) return;
            const n = mtxt(r.note);
            out.push(`  ${id} --> "${r.card === 'many' ? '*' : '1'}" ${t}${n ? ' : ' + n : ''}`);
        });
    });
    return out.join('\n');
}

/** Return the navigation map as Mermaid flowchart source. Node ids are n0, n1, ... in graph order. */
export function toNavMermaid(): string {
    const g = buildNavGraph(S.objects);
    const ids = new Map(g.nodes.map((nd, i) => [nd.key, 'n' + i]));
    const out = ['flowchart LR', '  st(["Start"])'];
    g.nodes.forEach((nd, i) => out.push(`  n${i}["${mtxt(nd.label) || '?'}"]`));
    g.entries.forEach((k) => out.push(`  st --> ${ids.get(k)}`));
    g.edges.forEach((e) => out.push(`  ${ids.get(e.from)} -->|"${mtxt(e.label) || '?'}"| ${ids.get(e.to)}`));
    const warn = [...new Set([...g.unreachable, ...g.deadEnds])].map((k) => ids.get(k));
    if (warn.length) {
        out.push('  classDef warn stroke:#d1123f,stroke-width:3px,stroke-dasharray:6 4', `  class ${warn.join(',')} warn`);
    }
    return out.join('\n');
}
