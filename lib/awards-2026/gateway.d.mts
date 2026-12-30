export const ROOT_FILES: Set<string>;
export const MIME: Readonly<Record<string, string>>;
export function approvedPath(segments: unknown): string | null;
export function createGateway(options?: {
  directory?: string;
  files?: Readonly<Record<string, number>>;
  enabled?: () => boolean;
  authorize?: (request: Request) => Promise<boolean> | boolean;
}): (request: Request, segments: unknown) => Promise<Response>;
