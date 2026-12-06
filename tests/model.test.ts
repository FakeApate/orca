import { expect, test } from 'bun:test';
import { S, SAMPLE, VIEWS, fromJSON, toJSON, validate, type ModelJSON } from '../src/model';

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
            attributes: [{ name: 'x', kind: 'metadata', note: '' }],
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
                ctas: [{ verb: 'v', placements: ['detail', 'bogus', 'detail'], safeguard: 'maybe' }],
            },
        ],
    });
    expect(o.cardSize).toBe(3);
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
