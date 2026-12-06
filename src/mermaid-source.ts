// Mermaid classDiagram source for the model. No DOM access, so tests can import it.
import { S } from './model';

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
