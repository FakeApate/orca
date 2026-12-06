import { expect, test } from 'bun:test';
import { S, fromJSON } from '../src/model';
import { mtxt, toMermaid } from '../src/mermaid-source';

test('mtxt strips characters Mermaid treats as syntax', () => {
    expect(mtxt('My {weird} : name ("x") <y>; ~z [w] #1 %% `q` $*|=&\n')).toBe('My weird name x y z w 1 q');
    expect(mtxt("Bob's pic, v2/3 ok? yes! a+b-c")).toBe("Bob's pic, v2/3 ok? yes! a+b-c");
});

test('toMermaid maps objects, attributes, CTAs and relationships', () => {
    S.objects = fromJSON({
        objects: [
            {
                name: 'My {weird} : name',
                attributes: [{ name: 'picture' }, { name: 'size', kind: 'metadata' }],
                relationships: [
                    { target: 'Collection', cardinality: 'many', note: 'in: albums' },
                    { target: 'Ghost' },
                ],
                ctas: [{ verb: 'delete', destructive: true }],
            },
            { name: '', relationships: [{ target: 'My {weird} : name' }] },
        ],
    });
    expect(toMermaid().split('\n')).toEqual([
        'classDiagram',
        '  class o0["My weird name"]',
        '  o0 : +core picture',
        '  o0 : +metadata size',
        '  o0 : +delete!()',
        '  class o1["(unnamed)"]',
        '  o1 --> "1" o0',
    ]);
});
