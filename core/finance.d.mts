// Loose typing for the alpha oracle so TS tests can import it. Alpha stays plain JS.
declare const mod: Record<string, (...args: any[]) => any>;
export = mod;
