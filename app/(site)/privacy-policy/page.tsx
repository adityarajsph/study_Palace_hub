import InformationPage, { informationPageMetadata } from "@/components/site-pages/InformationPage";

// Website pages › Legal & Information: the published CMS version, or a neutral "being prepared" notice.
export const generateMetadata = () => informationPageMetadata("privacy-policy");

export default function PrivacyPolicyPage() {
  return <InformationPage pageKey="privacy-policy" />;
}
