import InformationPage, { informationPageMetadata } from "@/components/site-pages/InformationPage";

// Website pages › Legal & Information: the published CMS version, or a neutral "being prepared" notice.
export const generateMetadata = () => informationPageMetadata("refund-policy");

export default function RefundPolicyPage() {
  return <InformationPage pageKey="refund-policy" />;
}
