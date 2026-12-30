/** Replaces the characters Postgres cannot store: NUL, and halves of broken emoji. */
export const storableText = (value: string) => value.replaceAll("\0", "\ufffd").toWellFormed();
