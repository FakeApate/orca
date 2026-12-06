import { expect, test } from 'bun:test';
import {
    S,
    SAMPLE,
    VIEWS,
    buildNavGraph,
    fromJSON,
    suggestPatterns,
    toCatalog,
    toJSON,
    validate,
    type ModelJSON,
    type OrcaObject,
} from '../src/model';

const load = (j: unknown): ModelJSON => {
    S.objects = fromJSON(j);
    return toJSON();
};

// the pre-views format: no views, card_size, placements or safeguard
const OLD = {
    objects: [
        {
            name: 'Image',
            attributes: [{ name: 'picture', kind: 'core' }],
            relationships: [{ target: 'Collection', cardinality: 'one' }],
            ctas: [{ verb: 'delete', role: 'user', destructive: true }],
        },
        { name: 'Collection', relationships: [{ target: 'Image', cardinality: 'many' }], ctas: [{ verb: 'create' }] },
    ],
};

const FULL: ModelJSON = {
    objects: [
        {
            name: 'A',
            description: 'd',
            views: { card: true, collection: false, detail: true },
            card_size: 2,
            patterns: { collection: 'table', detail: 'drawer' },
            attributes: [{ name: 'x', kind: 'metadata', type: 'date', note: '' }],
            relationships: [{ target: 'A', cardinality: 'many', note: 'self' }],
            ctas: [
                {
                    verb: 'delete',
                    role: 'user',
                    destructive: true,
                    note: '',
                    placements: ['card', 'detail'],
                    safeguard: 'undo',
                },
            ],
        },
    ],
};

test('the sample round-trips unchanged', () => {
    const once = load(SAMPLE);
    expect(JSON.stringify(load(once))).toBe(JSON.stringify(once));
});

test('old-format JSON imports with every new field at its default', () => {
    load(OLD);
    for (const o of S.objects) {
        expect(VIEWS.every((v) => o.views[v])).toBe(true);
        expect(o.cardSize).toBe(3);
        expect(o.patterns).toEqual({ collection: '', detail: '' });
        expect(o.attrs.every((a) => a.type === 'text')).toBe(true);
        for (const c of o.ctas) {
            expect(c.placements).toEqual([]);
            expect(c.safeguard).toBe('none');
        }
    }
});

test('new-format JSON survives export and import unchanged', () => {
    expect(JSON.stringify(load(FULL))).toBe(JSON.stringify(FULL));
});

test('invalid values fall back to defaults', () => {
    const [o] = fromJSON({
        objects: [
            {
                name: 'B',
                views: 'all',
                card_size: 99,
                attributes: [{ name: 'a', type: 'video' }],
                ctas: [{ verb: 'v', placements: ['detail', 'bogus', 'detail'], safeguard: 'maybe' }],
            },
        ],
    });
    expect(o.cardSize).toBe(3);
    expect(o.attrs[0].type).toBe('text');
    expect(o.views).toEqual({ card: true, collection: true, detail: true });
    expect(o.ctas[0].placements).toEqual(['detail']);
    expect(o.ctas[0].safeguard).toBe('none');
});

test('input without an objects array is rejected', () => {
    expect(() => fromJSON({ items: [] })).toThrow('Expected an object with an "objects" array');
    expect(() => fromJSON(null)).toThrow();
});

test('the sample has no errors or notes', () => {
    load(SAMPLE);
    expect(validate()).toEqual([]);
});

test('a placement in a view the object lacks is an error and is kept', () => {
    load(FULL);
    S.objects[0].ctas[0].placements = ['collection'];
    const errors = validate().filter((p) => p.lvl === 'e');
    expect(errors.map((p) => p.msg)).toEqual([
        'CTA "delete" on A is placed in the collection view, which the object does not have',
    ]);
    expect(toJSON().objects[0].ctas[0].placements).toEqual(['collection']);
});

test('a reload keeps relationships on the objects they pointed to', () => {
    // a relationship with no target chosen must not attach to an unnamed object
    load({ objects: [{ name: 'A', relationships: [{ target: '' }] }, { name: '' }] });
    expect(S.objects[0].rels[0].target).toBe('?');
    expect(validate().some((p) => p.msg === 'A: relationship points to unknown object "(none)"')).toBe(true);
    // a repeated name resolves to its first object every time
    load({ objects: [{ name: 'X', relationships: [{ target: 'I' }] }, { name: 'I' }, { name: 'I' }] });
    expect(S.objects[0].rels[0].target).toBe(S.objects[1].id);
});

test('unknown relationship targets are reported and exported by name', () => {
    load({ objects: [{ name: 'A', relationships: [{ target: 'Ghost' }] }] });
    expect(validate().some((p) => p.msg === 'A: relationship points to unknown object "Ghost"')).toBe(true);
    expect(toJSON().objects[0].relationships[0].target).toBe('Ghost');
});

const catalog = async (): Promise<void> => {
    S.catalog = toCatalog(await Bun.file('public/patterns.json').json());
};

test('the shipped catalog has every pattern the suggestions use', async () => {
    await catalog();
    expect(S.catalog?.map((e) => `${e.level}:${e.id}`)).toEqual([
        'collection:card-view',
        'collection:data-list',
        'collection:table',
        'collection:primary-detail',
        'detail:page',
        'detail:side-panel',
        'detail:drawer',
        'detail:modal',
    ]);
});

test('catalog entries without an id or level are dropped and non-https links cleared', () => {
    const c = toCatalog([
        { id: 'a', level: 'detail', url: 'javascript:alert(1)' },
        { id: 'b', level: 'board' },
        { level: 'detail' },
    ]);
    expect(c).toEqual([{ id: 'a', level: 'detail', name: 'a', use_when: '', avoid_when: '', url: '' }]);
    expect(() => toCatalog({})).toThrow('Expected a JSON array of patterns');
});

test('an unknown pattern id survives a round trip and is flagged once the catalog is known', async () => {
    const j = { objects: [{ name: 'A', patterns: { collection: 'board', detail: '' }, attributes: [{ name: 'x' }] }] };
    S.catalog = null;
    expect(load(j).objects[0].patterns).toEqual({ collection: 'board', detail: '' });
    expect(validate().filter((p) => p.lvl === 'e')).toEqual([]);
    await catalog();
    expect(validate().filter((p) => p.lvl === 'e').map((p) => p.msg)).toEqual(['A uses unknown pattern "board"']);
});

test('pattern notes: a missing view, and a detail pattern under primary-detail', async () => {
    await catalog();
    load({
        objects: [
            {
                name: 'A',
                views: { card: true, collection: true, detail: false },
                patterns: { collection: 'primary-detail', detail: 'drawer' },
            },
        ],
    });
    const msgs = validate().map((p) => p.msg);
    expect(msgs).toContain('A has a detail pattern but no detail view');
    expect(msgs).toContain(
        'A uses primary-detail; its detail pattern "drawer" is ignored, since primary-detail always shows detail beside the list',
    );
});

const first = (j: unknown, level: 'collection' | 'detail'): string | undefined => {
    const [o]: OrcaObject[] = fromJSON({ objects: [j] });
    return suggestPatterns(o).find((s) => s.level === level)?.id;
};

test('suggestPatterns ranks the expected pattern first', () => {
    const many = [{ target: 'X', cardinality: 'many' }];
    // image-first object
    expect(first({ attributes: [{ name: 'p', type: 'image' }], relationships: many }, 'collection')).toBe('card-view');
    // metadata-heavy object
    const meta = ['a', 'b', 'c', 'd'].map((name) => ({ name, kind: 'metadata' }));
    expect(first({ attributes: meta, relationships: many }, 'collection')).toBe('table');
    // small object with a short detail view
    expect(first({ attributes: [{ name: 't' }] }, 'collection')).toBe('primary-detail');
    expect(first({ attributes: [{ name: 't' }] }, 'detail')).toBe('side-panel');
    // long or nesting detail views get a page; nothing else matched gives a data list
    const long = Array.from({ length: 9 }, (_, i) => ({ name: 'a' + i }));
    expect(first({ attributes: long }, 'detail')).toBe('page');
    expect(first({ attributes: long }, 'collection')).toBe('data-list');
    // no view, no suggestion
    expect(first({ views: { collection: false, detail: false } }, 'collection')).toBeUndefined();
    expect(first({ views: { collection: false, detail: false } }, 'detail')).toBeUndefined();
});

// Image and Collection, each with every view and a detail action, linked both ways
const nav = (change: (img: Record<string, unknown>, col: Record<string, unknown>) => void = () => {}) => {
    const img: Record<string, unknown> = {
        name: 'Image',
        relationships: [{ target: 'Collection' }],
        ctas: [{ verb: 'view', placements: ['detail'] }],
    };
    const col: Record<string, unknown> = {
        name: 'Collection',
        relationships: [{ target: 'Image', cardinality: 'many' }],
        ctas: [{ verb: 'create', placements: ['collection'] }],
    };
    change(img, col);
    S.objects = fromJSON({ objects: [img, col] });
    const g = buildNavGraph(S.objects);
    const label = (k: string): string | undefined => g.nodes.find((n) => n.key === k)?.label;
    return {
        g,
        entries: g.entries.map(label),
        edges: g.edges.map((e) => `${label(e.from)} -${e.label}-> ${label(e.to)}`),
        unreachable: g.unreachable.map(label),
        deadEnds: g.deadEnds.map(label),
    };
};
const noCollection = { card: true, collection: false, detail: true };

test('nav graph: two entries, the relationship edges, nothing unreachable', () => {
    const r = nav();
    expect(r.entries).toEqual(['Image collection', 'Collection collection']);
    expect(r.edges).toEqual([
        'Image collection -opens-> Image detail',
        'Image detail -has one-> Collection detail',
        'Collection collection -opens-> Collection detail',
        'Collection detail -has many-> Image detail',
    ]);
    expect(r.unreachable).toEqual([]);
    expect(r.deadEnds).toEqual([]);
});

test('nav graph: a detail without its collection is reached through a related detail', () => {
    const r = nav((img) => {
        img.views = noCollection;
    });
    expect(r.entries).toEqual(['Collection collection']);
    expect(r.unreachable).toEqual([]);
});

test('nav graph: a detail no entry reaches is unreachable and noted', () => {
    const r = nav((img, col) => {
        img.views = noCollection;
        col.views = { card: true, collection: true, detail: false };
    });
    expect(r.unreachable).toEqual(['Image detail']);
    expect(validate().map((p) => p.msg)).toContain('Image detail view cannot be reached from any entry point');
});

test('nav graph: primary-detail merges list and detail into one node', () => {
    const r = nav((img) => {
        img.patterns = { collection: 'primary-detail', detail: 'drawer' };
    });
    expect(r.g.nodes.map((n) => n.label)).toEqual(['Image list + detail', 'Collection collection', 'Collection detail']);
    expect(r.edges).toContain('Collection detail -has many-> Image list + detail');
});

test('nav graph: a detail with no links and no placed CTAs is a dead end', () => {
    const r = nav((img) => {
        img.relationships = [];
        img.ctas = [{ verb: 'view' }];
    });
    expect(r.deadEnds).toEqual(['Image detail']);
    expect(validate().map((p) => p.msg)).toContain('Image detail view is a dead end: no links and no actions');
});

test('nav graph: labels use the note and detail pattern; a model without collections has no entry points', () => {
    const r = nav((img) => {
        img.relationships = [{ target: 'Collection', note: 'belongs to' }];
        img.patterns = { detail: 'drawer' };
    });
    expect(r.edges).toContain('Image detail (drawer) -belongs to-> Collection detail');
    nav((img, col) => {
        img.views = noCollection;
        col.views = noCollection;
    });
    expect(validate().map((p) => p.msg)).toContain('no entry points: no object has a collection view');
});
