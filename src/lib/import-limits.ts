// Vercel rejects request bodies above 4.5 MB, so stay under it and show our own message.
export const MAX_IMPORT_BYTES = 4 * 1024 * 1024;
export const IMPORT_ACCEPT = ".txt,.md,.docx";
