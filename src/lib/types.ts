import type { JSONContent } from "@tiptap/core";

export type ShareRole = "viewer" | "editor";
export type Role = "owner" | ShareRole;

export interface User {
  id: string;
  email: string;
  name: string;
}

export interface DocumentSummary {
  id: string;
  title: string;
  role: Role;
  ownerName: string;
  updatedAt: string;
  shareCount: number;
  isPublic: boolean;
}

export interface DocumentDetail {
  id: string;
  title: string;
  content: JSONContent;
  revision: number;
  role: Role;
  ownerName: string;
  updatedAt: string;
}

export interface Share {
  userId: string;
  name: string;
  email: string;
  role: ShareRole;
}

export interface VersionSummary {
  id: string;
  title: string;
  authorName: string | null;
  updatedAt: string;
}

export interface VersionDetail extends VersionSummary {
  content: JSONContent;
}
