import { redirect } from "next/navigation";

/** Blog templates are no longer a separate screen: new Blog posts start from the approved design. */
export default function BlogTemplatesPage() {
  redirect("/admin/dashboard/blogs");
}
