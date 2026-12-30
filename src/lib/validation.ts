import { z } from "zod";
import { storableText } from "./text";

const email = z
  .string("Enter an email address.")
  .trim()
  .toLowerCase()
  .max(254)
  .pipe(z.email("Enter a valid email address."));
const title = z
  .string()
  .trim()
  .min(1, "The title cannot be empty.")
  .max(200, "The title can be at most 200 characters.")
  .transform(storableText);
const role = z.enum(["viewer", "editor"], "Choose viewer or editor access.");
const revision = z.number().int().positive();

export const loginInput = z.object({ email, password: z.string("Enter your password.").max(200) });
export const signUpInput = z.object({
  name: z.string().trim().min(1, "Enter your name.").max(100, "The name can be at most 100 characters.")
    .regex(/^\P{C}+$/u, "The name contains characters that cannot be used."),
  email,
  password: z
    .string()
    .min(8, "The password must be at least 8 characters.")
    .max(200, "The password can be at most 200 characters."),
});
export const updateInput = z
  .object({ baseRevision: revision, title: title.optional(), content: z.unknown().optional() })
  .refine((value) => value.title !== undefined || value.content !== undefined, "There is nothing to save.");
export const shareInput = z.object({ email, role });
export const publicLinkInput = z.object({ enabled: z.boolean() });
export const restoreInput = z.object({ baseRevision: revision });
