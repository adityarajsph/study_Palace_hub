import InformationPage, { informationPageMetadata } from "@/components/site-pages/InformationPage";

// Website pages › Legal & Information: the published CMS version, or a neutral "being prepared" notice.
export const generateMetadata = () => informationPageMetadata("social-awareness");

export default function SocialAwarenessPage() {
  return <InformationPage pageKey="social-awareness" />;
}
