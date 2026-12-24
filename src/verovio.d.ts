import 'verovio/esm';

/** The package has these, but its types leave them out. */
declare module 'verovio/esm' {
  export const LOG_OFF: number;
  export function enableLog(level: number, module: unknown): void;
}
