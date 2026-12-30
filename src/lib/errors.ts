/** An expected failure whose message is safe to show to the user. */
export class AppError extends Error {
  constructor(
    public readonly status: number,
    message: string,
    public readonly code?: string,
  ) {
    super(message);
  }
}

export const notFound = () => new AppError(404, "Document not found, or you don't have access to it.");
export const forbidden = (message: string) => new AppError(403, message);
