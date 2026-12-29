"use client";

import { createContext, useContext, type ReactNode } from "react";
import { NOTHING_HIDDEN, type HiddenCatalogue } from "@/lib/cms/hidden-catalogue";

const HiddenCatalogueContext = createContext<HiddenCatalogue>(NOTHING_HIDDEN);

/** Set once by the public site layout. Without it (admin editors and previews) nothing is hidden. */
export default function HiddenCatalogueProvider({ hidden, children }: { hidden: HiddenCatalogue; children: ReactNode }) {
  return <HiddenCatalogueContext.Provider value={hidden}>{children}</HiddenCatalogueContext.Provider>;
}

export const useHiddenCatalogue = () => useContext(HiddenCatalogueContext);
