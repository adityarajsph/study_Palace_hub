import { redirect } from "next/navigation";
import { hasAdminPermission, verifyAdmin } from "@/lib/cms/auth";
import GalleryAlbumBuilder from "@/components/cms/gallery/GalleryAlbumBuilder";

export const dynamic = "force-dynamic";

/** Create Album: the saved Gallery components load automatically; nothing is saved until Create draft / Save Draft. */
export default async function NewGalleryAlbumPage() {
  const admin = await verifyAdmin();
  if (!admin) redirect("/admin/login");
  if (!(await hasAdminPermission(admin.id, "cms.gallery.write"))) redirect("/admin/dashboard");
  const canPublish = await hasAdminPermission(admin.id, "cms.gallery.publish");
  return <GalleryAlbumBuilder albumId={null} canPublish={canPublish} initialView="editor" />;
}
