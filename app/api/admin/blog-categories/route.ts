import { taxonomyCollection } from "@/lib/cms/blogs/taxonomy";

export const runtime = "nodejs";
export const { GET, POST } = taxonomyCollection("category");
