// Entry point: loads the saved model (or the sample) and draws the page.
import './styles/base.css';
import './styles/layout.css';
import './styles/editor.css';
import './styles/panel.css';
import './styles/wireframes.css';
import { S, KEY, SAMPLE, fromJSON, toCatalog } from './model';
import { render } from './editor';
import './io';

try {
    const raw = localStorage.getItem(KEY);
    S.objects = fromJSON(raw ? JSON.parse(raw) : SAMPLE);
} catch (err) {
    console.error('Saved model could not be read, loading the sample', err);
    S.objects = fromJSON(SAMPLE);
}
S.sel = S.objects[0]?.id ?? null;
render();

// The catalog is optional: without it the pattern selects say so, the wireframes draw without patterns,
// and pattern ids in the model are left as they are.
fetch('patterns.json')
    .then((r) => {
        if (!r.ok) throw new Error(`HTTP ${r.status}`);
        return r.json();
    })
    .then((j: unknown) => {
        S.catalog = toCatalog(j);
        render();
    })
    .catch((err: unknown) => console.error('Pattern catalog could not be loaded, patterns are unavailable', err));

// Another tab saved: take its model, or this tab's next save would overwrite it with an older copy.
// The event fires only in other tabs, and not at all when the value is unchanged, so render()'s save cannot loop.
addEventListener('storage', (e) => {
    if (e.key !== KEY || !e.newValue) return;
    const at = S.objects.findIndex((o) => o.id === S.sel);
    S.objects = fromJSON(JSON.parse(e.newValue));
    S.sel = (S.objects[at] ?? S.objects[0])?.id ?? null;
    // ids are new now; the matrix skips its redraw while focused, which would leave it on the old ids
    (document.activeElement as HTMLElement | null)?.blur();
    render();
});
