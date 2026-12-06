// Entry point: loads the saved model (or the sample) and draws the page.
import './styles/base.css';
import './styles/layout.css';
import './styles/editor.css';
import './styles/panel.css';
import './styles/wireframes.css';
import { S, KEY, SAMPLE, fromJSON } from './model';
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
