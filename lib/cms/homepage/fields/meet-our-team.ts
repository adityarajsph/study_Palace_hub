import type { HomeField } from "@/lib/cms/homepage-fields";
import { size } from "@/lib/cms/image-guidance";

/** Editable fields of components/homepage/MeetOurTeam.tsx (keys match its DEFAULT_CONTENT). */
export const FIELDS: HomeField[] = [
  { key: "eyebrow", label: "Small heading above the title", kind: "text" },
  { key: "title", label: "Section title", kind: "text" },
  { key: "featuredName", label: "Featured (big card) member name", kind: "text", hint: "Also used as the photo's alt text." },
  { key: "featuredRole", label: "Featured (big card) member role", kind: "text" },
  { key: "featuredPhoto", label: "Featured (big card) member photo", kind: "image", size: size(1290, 1612) },
  {
    key: "members",
    label: "Team members (small cards)",
    kind: "rows",
    itemLabel: "Member",
    hint: "The first 4 fill the 2×2 block beside the big card; the rest fill rows of 4 below.",
    fields: [
      { key: "name", label: "Name", kind: "text", hint: "Also used as the photo's alt text." },
      { key: "role", label: "Role", kind: "text" },
      { key: "photo", label: "Photo", kind: "image", size: size(636, 910) },
    ],
  },
];
