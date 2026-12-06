import { expect, test } from 'bun:test';
import { S, fromJSON } from '../src/model';
import { mtxt, toMermaid, toNavMermaid } from '../src/mermaid-source';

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

test('toNavMermaid starts at every entry and marks unreachable views and dead ends', () => {
    S.objects = fromJSON({
        objects: [
            // reached through Col, but no links and no actions: a dead end
            { name: 'Image', views: { card: true, collection: false, detail: true } },
            { name: 'Col {x}', relationships: [{ target: 'Image', cardinality: 'many', note: 'holds "all"' }] },
            // nothing links here: unreachable
            {
                name: 'Lost',
                views: { card: false, collection: false, detail: true },
                ctas: [{ verb: 'view', placements: ['detail'] }],
            },
        ],
    });
    expect(toNavMermaid().split('\n')).toEqual([
        'flowchart LR',
        '  st(["Start"])',
        '  n0["Image detail"]',
        '  n1["Col x collection"]',
        '  n2["Col x detail"]',
        '  n3["Lost detail"]',
        '  st --> n1',
        '  n1 -->|"opens"| n2',
        '  n2 -->|"holds all"| n0',
        '  classDef warn stroke:#d1123f,stroke-width:3px,stroke-dasharray:6 4',
        '  class n3,n0 warn',
    ]);
});
