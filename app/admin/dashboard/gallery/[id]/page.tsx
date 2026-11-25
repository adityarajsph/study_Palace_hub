import { redirect } from "next/navigation";
import { hasAdminPermission, verifyAdmin } from "@/lib/cms/auth";
import GalleryAlbumBuilder from "@/components/cms/gallery/GalleryAlbumBuilder";

export const dynamic = "force-dynamic";

/** Album builder for an existing album (its draft). ?view=public opens the public preview first. */
export default async function GalleryAlbumEditorPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ view?: string }> }) {
  const admin = await verifyAdmin();
  if (!admin) redirect("/admin/login");
  if (!(await hasAdminPermission(admin.id, "cms.gallery.write"))) redirect("/admin/dashboard");
  const { id } = await params;
  const { view } = await searchParams;
  const canPublish = await hasAdminPermission(admin.id, "cms.gallery.publish");
  return <GalleryAlbumBuilder albumId={id} canPublish={canPublish} initialView={view === "public" ? "public" : "editor"} />;
}
