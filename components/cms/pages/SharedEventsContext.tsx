"use client";

import { createContext } from "react";
import type { HomeSection } from "@/lib/cms/homepage/content";

export type SharedEventsState = {
  sections: HomeSection[] | null;
  version: number;
  status: "none" | "draft" | "published";
  savedStatus: "draft" | "published" | null;
  dirty: boolean;
  saving: boolean;
  error: string;
  setSections: (next: HomeSection[] | ((current: HomeSection[] | null) => HomeSection[] | null)) => void;
  save: (action: "draft" | "publish" | "unpublish") => Promise<boolean>;
  reload: () => Promise<void>;
};

export const SharedEventsContext = createContext<SharedEventsState | null>(null);
