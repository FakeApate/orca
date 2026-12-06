# orca

Browser editor for ORCA object models (Objects, Relationships, CTAs, Attributes) with a live class diagram, a CTA placement matrix and a generated low-fi prototype.

## Install

ORCA is a static web app. Build it from source (see Development) and serve `dist/` from any static host. The `pages` workflow deploys `dist/` to GitHub Pages on every push to `main`.

```sh
git clone https://github.com/FakeApate/orca.git
cd orca
bun install --frozen-lockfile
bun run build
```

## Usage

Start the app locally:

```sh
bun run dev
```

Open the URL Vite prints. The editor loads a sample model on first start and saves every change to the browser's `localStorage`.

- Pick an object in the left column and fill its Attributes, Relationships and CTAs.
- Fix what the Problems list flags. Errors mark the object with a red dot.
- Set the views an object gets and how many attributes its card shows in the object header.
- Choose a collection and a detail pattern in the object header. Suggestions with their reason appear under each select; Apply takes one.
- Use the right panel: the Diagram tab shows a Mermaid class diagram, the Navigation tab shows how a user moves from the collections (the entry points) through detail views along relationships, with unreachable views and dead ends outlined in dashed red and listed in Problems, the CTA matrix tab places CTAs in views and sets safeguards, the Wireframes tab shows a clickable grayscale prototype drawn in the chosen patterns. Its toolbar previews other patterns for the object on screen; Use this saves the preview, Reset drops it.
- Click a class in the diagram or an object heading in the matrix to open that object.
- Below 1840px window width, the Panel button switches between the editor and the panel.
- Use Import / export JSON to download, copy, load or replace the model.

## Configuration

The model is one JSON file. [`public/orca.schema.json`](public/orca.schema.json) describes it as JSON Schema; the app serves it as `orca.schema.json`. Import fills missing fields with their defaults and replaces invalid values (wrong type, out of range, unknown or repeated placements) with the default. Export always writes every field.

| Field | Type | Default | Description |
| --- | --- | --- | --- |
| `objects` | array | required | Objects in priority order |
| `objects[].name` | string | required | Singular noun, unique in the model |
| `objects[].description` | string | `""` | One sentence: what the object is |
| `objects[].views` | object of booleans `card`, `collection`, `detail` | all `true` | Views the object gets |
| `objects[].card_size` | integer 1-6 | `3` | Number of attributes, in priority order, shown on the card |
| `objects[].patterns.collection` | pattern id or `""` | `""` | Collection pattern from `patterns.json` |
| `objects[].patterns.detail` | pattern id or `""` | `""` | Detail pattern from `patterns.json` |
| `objects[].attributes[].name` | string | required | Attribute name, unique in the object |
| `objects[].attributes[].kind` | `"core"`, `"metadata"` | `"core"` | Core content or sort and filter data |
| `objects[].attributes[].type` | `"text"`, `"image"`, `"number"`, `"date"`, `"enum"` | `"text"` | Kind of value; sets the wireframe placeholder |
| `objects[].attributes[].note` | string | `""` | Free text |
| `objects[].relationships[].target` | string | required | Name of the related object |
| `objects[].relationships[].cardinality` | `"one"`, `"many"` | `"one"` | How many targets one instance has |
| `objects[].relationships[].note` | string | `""` | Free text, shown as the diagram edge label |
| `objects[].ctas[].verb` | string | required | Action as a verb, e.g. `delete` |
| `objects[].ctas[].role` | string | `""` | Who may perform the action |
| `objects[].ctas[].destructive` | boolean | `false` | The action destroys data |
| `objects[].ctas[].note` | string | `""` | Free text |
| `objects[].ctas[].placements` | array of `"card"`, `"collection"`, `"detail"` | `[]` | Views the CTA appears in |
| `objects[].ctas[].safeguard` | `"none"`, `"confirm"`, `"undo"` | `"none"` | Protection step for a destructive CTA |

A pattern id missing from the catalog is kept on import and export, and the Problems list flags it as an error.

### Pattern catalog

[`public/patterns.json`](public/patterns.json) lists the patterns the editor offers, served as `patterns.json`. It is a JSON array of entries:

| Field | Type | Description |
| --- | --- | --- |
| `id` | string | Stable id, stored in the model |
| `level` | `"collection"`, `"detail"` | View the pattern applies to |
| `name` | string | Display name |
| `use_when` | string | When the pattern fits |
| `avoid_when` | string | When to pick another pattern |
| `url` | string | PatternFly design guidelines page, or `""`. Only `https://` links are shown |

The app ships these ids: collection `card-view`, `data-list`, `table`, `primary-detail`; detail `page`, `side-panel`, `drawer`, `modal`. The suggestions and the wireframes know only these. If the catalog fails to load, the pattern selects show "Catalog unavailable", the wireframes draw without patterns, and pattern ids in the model stay unchanged.

## Development

**Prerequisites:**

- [Bun](https://bun.sh) 1.4.5 or later

Bun installs the two dev dependencies, Vite and TypeScript, with exact versions from `bun.lock`. `bunfig.toml` refuses package versions published less than 7 days ago, and Bun does not run dependency install scripts. The app has no runtime packages.

**Run:**

```sh
bun run dev
```

**Build:**

```sh
bun run build
```

`bun run build` type-checks and writes the static site to `dist/`. Preview it with `bun run preview`.

**Test:**

```sh
bun test
```

**Type check:**

```sh
bun run check
```

### Vendored libraries

`public/vendor/` holds the two runtime libraries and the font as plain files. Vite copies them to `dist/` unchanged and `index.html` loads them with classic script tags and a stylesheet link.

All three publish their built files only as registry packages. Update them by hand, never through `bun add`: download the package tarball, check it against the registry's published integrity hash, review the diff, and commit the files.

```sh
curl -fsSLO https://registry.npmjs.org/mermaid/-/mermaid-<version>.tgz
curl -fsSL https://registry.npmjs.org/mermaid/<version> | grep -o '"integrity":"[^"]*"'
openssl dgst -sha512 -binary mermaid-<version>.tgz | openssl base64 -A
```

- Monaco 0.57.0 (MIT), the JSON editor: the package's `min/vs` folder and `LICENSE` in `public/vendor/monaco/vs/`, trimmed to what JSON needs. To update, copy `min/vs` and `LICENSE` from the new package, then delete `language/`, `nls/`, the `ts`, `css` and `html` workers in `assets/`, the `cssMode`, `htmlMode` and `tsMode` chunks, and the per-language tokenizer chunks (`abap-*.js` ... `yaml-*.js`). Without it, the import panel uses a plain textarea.
- Mermaid 11.17.2 (MIT), the class diagram: `dist/mermaid.min.js` and `LICENSE` of the package in `public/vendor/mermaid/`. Update the version in the comment next to its script tag. It must load before Monaco's `loader.js`, whose global `define()` breaks the bundle. Without it, the Diagram tab shows an error and Copy Mermaid still works.
- Schibsted Grotesk from `@fontsource-variable/schibsted-grotesk` 5.3.0 (OFL-1.1), the UI font: the package's `index.css`, `LICENSE` and the two `files/*-wght-normal.woff2` files in `public/vendor/fontsource/schibsted-grotesk/`. Update the version in the comment next to its link tag. Without it, the page falls back to `system-ui`.

Diagram nodes become clickable by reading Mermaid's internal node ids (`src/diagram.ts`). Check clicking after a Mermaid upgrade.

### CI

GitHub Actions run with every action pinned by commit SHA:

- `ci`: type check, test and build on every push and pull request.
- `pages`: build and deploy to GitHub Pages on every push to `main`. Set the repository's Pages source to GitHub Actions.
- `release`: tags and releases from conventional commits. It runs only on manual dispatch until it is switched to the production trigger in its header comment.

## License

MIT License. See [LICENSE](LICENSE).
