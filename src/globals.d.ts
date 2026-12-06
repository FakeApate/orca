// Types for the vendored libraries loaded by classic script tags in index.html (public/vendor/).
// Only the parts ORCA calls are declared.

interface MermaidApi {
    initialize(config: Record<string, unknown>): void;
    render(id: string, text: string): Promise<{ svg: string }>;
}

interface MonacoEditor {
    getValue(): string;
    setValue(value: string): void;
    focus(): void;
    setSelection(range: unknown): void;
    getModel(): { getFullModelRange(): unknown } | null;
}

interface MonacoApi {
    editor: {
        create(el: HTMLElement, options: Record<string, unknown>): MonacoEditor;
        defineTheme(name: string, theme: Record<string, unknown>): void;
        setTheme(name: string): void;
    };
    languages: {
        json: { jsonDefaults: { setDiagnosticsOptions(options: Record<string, unknown>): void } };
    };
}

interface AmdRequire {
    (deps: string[], onLoad: () => void, onError: (err: unknown) => void): void;
    config(config: Record<string, unknown>): void;
}

interface Window {
    mermaid?: MermaidApi;
    monaco?: MonacoApi;
    require?: AmdRequire;
}
