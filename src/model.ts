// The ORCA model: state, JSON import/export, validation and storage. No DOM access, so tests can import it.

/** A view an object can have in the generated UI. */
export type View = 'card' | 'collection' | 'detail';
/** Protection step for a destructive CTA. */
export type Safeguard = 'none' | 'confirm' | 'undo';

/** An attribute of an object. Order is priority order. */
export interface Attribute {
    name: string;
    kind: 'core' | 'metadata';
    note: string;
}

/** A relationship from one object to another. target is an object id, or "?name" for an unknown object. */
export interface Relationship {
    target: string;
    card: 'one' | 'many';
    note: string;
}

/** An action a user can take on an object. */
export interface Cta {
    verb: string;
    role: string;
    destructive: boolean;
    note: string;
    placements: View[];
    safeguard: Safeguard;
}

/** An object as the editor holds it. */
export interface OrcaObject {
    id: string;
    name: string;
    desc: string;
    views: Record<View, boolean>;
    cardSize: number;
    attrs: Attribute[];
    rels: Relationship[];
    ctas: Cta[];
}

/** A finding of validate(): lvl "e" is an error, "w" a note. */
export interface Problem {
    lvl: 'e' | 'w';
    id: string;
    msg: string;
}

/** One object in the JSON file format. */
export interface ObjectJSON {
    name: string;
    description: string;
    views: Record<View, boolean>;
    card_size: number;
    attributes: { name: string; kind: Attribute['kind']; note: string }[];
    relationships: { target: string; cardinality: Relationship['card']; note: string }[];
    ctas: { verb: string; role: string; destructive: boolean; note: string; placements: View[]; safeguard: Safeguard }[];
}

/** The model in its JSON file format. */
export interface ModelJSON {
    objects: ObjectJSON[];
}

/** localStorage key of the saved model. */
export const KEY = 'orca-editor-v1';
/** Views in display order. */
export const VIEWS: readonly View[] = ['card', 'collection', 'detail'];
/** Safeguards in display order. */
export const SAFE: readonly Safeguard[] = ['none', 'confirm', 'undo'];
/** Display label of each view. */
export const VLABEL: Record<View, string> = { card: 'Card', collection: 'Collection', detail: 'Detail' };

/** Editor state: the objects, and the id of the object open in the editor. */
export const S: { objects: OrcaObject[]; sel: string | null } = { objects: [], sel: null };

/** Return the object with the given id. */
export const byId = (id: string | null | undefined): OrcaObject | undefined => S.objects.find((o) => o.id === id);

let seq = 0;
const nid = (): string => 'o' + Date.now().toString(36) + seq++;

// Import coercion (trust boundary): anything invalid falls back to the default.
const rec = (v: unknown): Record<string, unknown> =>
    typeof v === 'object' && v !== null ? (v as Record<string, unknown>) : {};
const arr = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);
const str = (v: unknown): string => String(v ?? '');
const flag = (v: unknown): boolean => (typeof v === 'boolean' ? v : true);
const toViews = (v: unknown): Record<View, boolean> => {
    const r = rec(v);
    return { card: flag(r.card), collection: flag(r.collection), detail: flag(r.detail) };
};
// drops unknown names and duplicates, keeps display order
const toPlaces = (v: unknown): View[] => VIEWS.filter((k) => arr(v).includes(k));

/** Return v if it is a valid card size (an integer 1-6), else the default 3. */
export const toCardSize = (v: unknown): number =>
    typeof v === 'number' && Number.isInteger(v) && v >= 1 && v <= 6 ? v : 3;

/** Return v if it is a known safeguard, else "none". */
export const toSafe = (v: unknown): Safeguard => SAFE.find((s) => s === v) ?? 'none';

/**
 * Model loaded when nothing is saved yet. Uses every feature and passes validate() with no findings;
 * omitted fields take their defaults (all views, card size 3, empty notes).
 */
export const SAMPLE = {
    objects: [
        {
            name: 'Image',
            description: 'A generated picture and its generation parameters',
            card_size: 2,
            attributes: [
                { name: 'picture', kind: 'core' },
                { name: 'prompt', kind: 'core', note: 'copied from the Prompt at generation time' },
                { name: 'created_at', kind: 'metadata' },
                { name: 'size', kind: 'metadata' },
                { name: 'seed', kind: 'metadata' },
            ],
            relationships: [
                { target: 'Prompt', cardinality: 'one' },
                { target: 'User', cardinality: 'one', note: 'creator' },
                { target: 'Collection', cardinality: 'many', note: 'optional' },
                { target: 'Tag', cardinality: 'many' },
                { target: 'Comment', cardinality: 'many' },
            ],
            ctas: [
                { verb: 'generate', role: 'user', placements: ['collection'] },
                { verb: 'download', role: 'user', placements: ['card', 'detail'] },
                { verb: 'add to collection', role: 'user', placements: ['detail'] },
                { verb: 'delete', role: 'creator', destructive: true, placements: ['card', 'detail'], safeguard: 'undo' },
            ],
        },
        {
            name: 'Collection',
            description: 'A named group of images',
            attributes: [
                { name: 'name', kind: 'core' },
                { name: 'cover', kind: 'core', note: 'first image unless chosen' },
                { name: 'image_count', kind: 'metadata' },
                { name: 'updated_at', kind: 'metadata' },
            ],
            relationships: [
                { target: 'Image', cardinality: 'many' },
                { target: 'User', cardinality: 'one', note: 'owner' },
            ],
            ctas: [
                { verb: 'create', role: 'user', placements: ['collection'] },
                { verb: 'rename', role: 'owner', placements: ['detail'] },
                { verb: 'share', role: 'owner', placements: ['card', 'detail'] },
                {
                    verb: 'delete',
                    role: 'owner',
                    destructive: true,
                    note: 'images stay',
                    placements: ['detail'],
                    safeguard: 'confirm',
                },
            ],
        },
        {
            name: 'Prompt',
            description: 'Reusable text that images are generated from',
            attributes: [
                { name: 'text', kind: 'core' },
                { name: 'negative_text', kind: 'core' },
                { name: 'style', kind: 'metadata' },
                { name: 'used_count', kind: 'metadata' },
            ],
            relationships: [
                { target: 'Image', cardinality: 'many' },
                { target: 'User', cardinality: 'one', note: 'author' },
            ],
            ctas: [
                { verb: 'write', role: 'user', placements: ['collection'] },
                { verb: 'generate image', role: 'user', placements: ['card', 'detail'] },
                { verb: 'edit', role: 'author', placements: ['detail'] },
                { verb: 'delete', role: 'author', destructive: true, placements: ['detail'], safeguard: 'confirm' },
            ],
        },
        {
            name: 'Tag',
            description: 'A label for finding images by theme',
            card_size: 1,
            attributes: [
                { name: 'label', kind: 'core' },
                { name: 'image_count', kind: 'metadata' },
            ],
            relationships: [{ target: 'Image', cardinality: 'many' }],
            ctas: [
                { verb: 'follow', role: 'user', placements: ['card', 'detail'] },
                { verb: 'create', role: 'admin', placements: ['collection'] },
                { verb: 'delete', role: 'admin', destructive: true, placements: ['detail'], safeguard: 'confirm' },
            ],
        },
        {
            name: 'User',
            description: 'A person who creates and collects images',
            views: { card: true, collection: false, detail: true },
            attributes: [
                { name: 'avatar', kind: 'core' },
                { name: 'display_name', kind: 'core' },
                { name: 'bio', kind: 'core' },
                { name: 'joined_at', kind: 'metadata' },
            ],
            relationships: [
                { target: 'Image', cardinality: 'many' },
                { target: 'Collection', cardinality: 'many' },
                { target: 'Prompt', cardinality: 'many' },
                { target: 'Comment', cardinality: 'many' },
            ],
            ctas: [
                { verb: 'follow', role: 'user', placements: ['card', 'detail'] },
                { verb: 'edit profile', role: 'self', placements: ['detail'] },
                { verb: 'block', role: 'user', destructive: true, placements: ['detail'], safeguard: 'confirm' },
            ],
        },
        {
            name: 'Comment',
            description: 'A short reply on an image',
            views: { card: true, collection: false, detail: false },
            attributes: [
                { name: 'text', kind: 'core' },
                { name: 'posted_at', kind: 'metadata' },
            ],
            relationships: [
                { target: 'Image', cardinality: 'one' },
                { target: 'User', cardinality: 'one', note: 'author' },
            ],
            ctas: [
                { verb: 'reply', role: 'user', placements: ['card'] },
                { verb: 'edit', role: 'author', placements: ['card'] },
                { verb: 'delete', role: 'author', destructive: true, placements: ['card'], safeguard: 'undo' },
            ],
        },
    ],
};

/**
 * Read objects from parsed model JSON. Missing or invalid fields get their defaults.
 *
 * @throws {Error} If j has no "objects" array.
 */
export function fromJSON(j: unknown): OrcaObject[] {
    const list = rec(j).objects;
    if (!Array.isArray(list)) throw new Error('Expected an object with an "objects" array');
    const ids = new Map<string, string>();
    const objs = list.map((raw): OrcaObject => {
        const o = rec(raw);
        const id = nid();
        const name = str(o.name);
        // a blank name never matches (a blank target means "not chosen"); a repeated name keeps its first object
        if (name && !ids.has(name)) ids.set(name, id);
        return {
            id,
            name,
            desc: str(o.description),
            views: toViews(o.views),
            cardSize: toCardSize(o.card_size),
            attrs: arr(o.attributes).map((x): Attribute => {
                const a = rec(x);
                return { name: str(a.name), kind: a.kind === 'metadata' ? 'metadata' : 'core', note: str(a.note) };
            }),
            rels: arr(o.relationships).map((x): Relationship => {
                const r = rec(x);
                return { target: str(r.target), card: r.cardinality === 'many' ? 'many' : 'one', note: str(r.note) };
            }),
            ctas: arr(o.ctas).map((x): Cta => {
                const c = rec(x);
                return {
                    verb: str(c.verb),
                    role: str(c.role),
                    destructive: !!c.destructive,
                    note: str(c.note),
                    placements: toPlaces(c.placements),
                    safeguard: toSafe(c.safeguard),
                };
            }),
        };
    });
    // unknown target names are kept as '?name' so validation can report them instead of dropping them
    objs.forEach((o) =>
        o.rels.forEach((r) => {
            r.target = ids.get(r.target) ?? '?' + r.target;
        }),
    );
    return objs;
}

/** Return the current model in the JSON file format, with every field written. */
export function toJSON(): ModelJSON {
    return {
        objects: S.objects.map((o) => ({
            name: o.name,
            description: o.desc,
            views: { ...o.views },
            card_size: o.cardSize,
            attributes: o.attrs.map((a) => ({ name: a.name, kind: a.kind, note: a.note })),
            relationships: o.rels.map((r) => ({
                target: byId(r.target)?.name ?? r.target.replace(/^\?/, ''),
                cardinality: r.card,
                note: r.note,
            })),
            ctas: o.ctas.map((c) => ({
                verb: c.verb,
                role: c.role,
                destructive: c.destructive,
                note: c.note,
                placements: [...c.placements],
                safeguard: c.safeguard,
            })),
        })),
    };
}

/** Return the problems of the current model, in object order. */
export function validate(): Problem[] {
    const out: Problem[] = [];
    const seen = new Map<string, number>();
    const add = (lvl: Problem['lvl'], o: OrcaObject, msg: string): void => {
        out.push({ lvl, id: o.id, msg });
    };
    S.objects.forEach((o) => {
        const k = o.name.trim().toLowerCase();
        seen.set(k, (seen.get(k) ?? 0) + 1);
    });
    for (const o of S.objects) {
        const n = o.name.trim() || '(unnamed)';
        if (!o.name.trim()) add('e', o, 'An object has no name');
        else if ((seen.get(o.name.trim().toLowerCase()) ?? 0) > 1) add('e', o, `Duplicate object name "${n}"`);
        if (!o.attrs.length) add('w', o, `${n}: no attributes yet`);
        if (!o.ctas.length) add('w', o, `${n}: no CTAs yet`);
        const names = new Set<string>();
        o.attrs.forEach((a) => {
            const k = a.name.trim().toLowerCase();
            if (!k) add('e', o, `${n}: an attribute has no name`);
            else if (names.has(k)) add('e', o, `${n}: duplicate attribute "${a.name.trim()}"`);
            names.add(k);
        });
        if (!VIEWS.some((v) => o.views[v])) add('w', o, `${n} has no views`);
        if (o.views.card && Math.min(o.cardSize, o.attrs.length) > 3) {
            add('w', o, `${n} shows more than 3 attributes on its card`);
        }
        o.ctas.forEach((c) => {
            const v = c.verb.trim();
            if (!v) add('e', o, `${n}: a CTA has no verb`);
            const cv = v || '(no verb)';
            if (!c.placements.length) add('w', o, `CTA "${cv}" on ${n} is not placed in any view`);
            if (c.destructive && c.safeguard === 'none') {
                add('w', o, `destructive CTA "${cv}" on ${n} has no confirm or undo`);
            }
            // placement data is kept so re-enabling the view restores it
            c.placements.forEach((p) => {
                if (!o.views[p]) {
                    add('e', o, `CTA "${cv}" on ${n} is placed in the ${p} view, which the object does not have`);
                }
            });
        });
        o.rels.forEach((r) => {
            const t = byId(r.target);
            if (!t) {
                add('e', o, `${n}: relationship points to unknown object "${r.target.replace(/^\?/, '') || '(none)'}"`);
            } else if (t !== o && !t.rels.some((x) => x.target === o.id)) {
                const tn = t.name || '(unnamed)';
                add('w', o, `${n} -> ${tn}: no reverse relationship on ${tn}`);
            }
        });
    }
    return out;
}

/**
 * Save the model to localStorage.
 * Storage can be unavailable (private mode, full quota); the model then lives in memory and JSON export only,
 * which is why a failed write is ignored.
 */
export function save(): void {
    try {
        localStorage.setItem(KEY, JSON.stringify(toJSON()));
    } catch {
        // see the doc comment: no storage is a supported mode, not an error
    }
}
