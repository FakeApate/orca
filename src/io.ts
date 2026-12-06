// Import / export panel, with Monaco as the JSON editor when it loads.
import { $, errText } from './dom';
import { S, fromJSON, toJSON } from './model';
import { render } from './editor';

const msg = (t: string): void => {
    $('#ioMsg').textContent = t;
};
const box = (): HTMLTextAreaElement => $<HTMLTextAreaElement>('#json');
// Monaco (public/vendor/monaco/vs/) takes over from the textarea once loaded; without it the textarea stays the editor.
let mon: MonacoEditor | null = null;
const getJ = (): string => (mon ? mon.getValue() : box().value);
const setJ = (t: string): void => {
    if (mon) mon.setValue(t);
    else box().value = t;
};
const exportText = (): string => JSON.stringify(toJSON(), null, 2);

$('#ioBtn').addEventListener('click', () => {
    const io = $('#io');
    io.hidden = !io.hidden;
    if (io.hidden) return;
    setJ(exportText());
    msg('');
    (mon ?? box()).focus();
});
$('#ioClose').addEventListener('click', () => {
    $('#io').hidden = true;
});
$('#copy').addEventListener('click', async () => {
    setJ(exportText());
    try {
        await navigator.clipboard.writeText(getJ());
        msg('Copied.');
    } catch {
        // clipboard permission denied: fall back to selecting the text for Ctrl+C
        const model = mon?.getModel();
        if (mon && model) {
            mon.setSelection(model.getFullModelRange());
            mon.focus();
        } else box().select();
        msg('Clipboard blocked - text is selected, press Ctrl+C.');
    }
});
$('#dl').addEventListener('click', () => {
    const text = exportText();
    setJ(text);
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([text + '\n'], { type: 'application/json' }));
    a.download = 'orca-model.json';
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    msg('Download started. If nothing happens, this browser blocks downloads - use Copy.');
});
$('#apply').addEventListener('click', () => {
    try {
        S.objects = fromJSON(JSON.parse(getJ()));
        S.sel = S.objects[0]?.id ?? null;
        render();
        msg(`Imported ${S.objects.length} object(s).`);
    } catch (err) {
        msg('Not imported: ' + errText(err));
    }
});
$('#file').addEventListener('change', async (e) => {
    const input = e.currentTarget as HTMLInputElement;
    const f = input.files?.[0];
    if (!f) return;
    try {
        setJ(await f.text());
        msg('File loaded - check it, then press Replace.');
    } catch (err) {
        msg('Could not read file: ' + errText(err));
    }
    input.value = '';
});

function startMonaco(monaco: MonacoApi): void {
    // Monaco fetches the served public/orca.schema.json itself, so there is one copy of the format.
    // Mismatches are warnings because import coerces or drops them.
    monaco.languages.json.jsonDefaults.setDiagnosticsOptions({
        validate: true,
        enableSchemaRequest: true,
        schemaValidation: 'warning',
        schemas: [{ uri: new URL('orca.schema.json', location.href).href, fileMatch: ['*'] }],
    });
    monaco.editor.defineTheme('orca-light', {
        base: 'vs',
        inherit: true,
        rules: [],
        colors: { 'editor.background': '#ffffff' },
    });
    monaco.editor.defineTheme('orca-dark', {
        base: 'vs-dark',
        inherit: true,
        rules: [],
        colors: { 'editor.background': '#0a2219' },
    });
    const dark = matchMedia('(prefers-color-scheme: dark)');
    const theme = (): string => (dark.matches ? 'orca-dark' : 'orca-light');
    dark.addEventListener('change', () => monaco.editor.setTheme(theme()));
    $('#jsonEd').hidden = false;
    box().hidden = true;
    mon = monaco.editor.create($('#jsonEd'), {
        value: box().value,
        language: 'json',
        theme: theme(),
        automaticLayout: true,
        // #jsonEd clips with overflow:hidden (needed for resize); fixed hovers escape it, so warning text shows
        fixedOverflowWidgets: true,
        minimap: { enabled: false },
        scrollBeyondLastLine: false,
        fontSize: 14,
        ariaLabel: 'Model as JSON',
    });
}

const req = window.require;
if (req?.config) {
    req.config({ paths: { vs: 'vendor/monaco/vs' } });
    req(
        ['vs/editor/editor.main'],
        () => {
            if (window.monaco) startMonaco(window.monaco);
            else console.error('Monaco loaded without defining window.monaco, using the plain textarea');
        },
        (err) => console.error('Monaco failed to load, using the plain textarea', err),
    );
}
