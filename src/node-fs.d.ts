/** The few Node fs calls the asset tests use; the project ships no @types/node. */
declare module 'node:fs' {
  export function existsSync(path: URL): boolean;
  export function readdirSync(path: URL): string[];
  export function statSync(path: URL): { size: number };
}
