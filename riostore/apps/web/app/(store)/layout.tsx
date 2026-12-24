import { ChatWidget } from "@/components/chat/ChatWidget";
import { Footer } from "@/components/Footer";
import { Header } from "@/components/Header";
import { Motion } from "@/components/Motion";
import { VisitPing } from "@/components/Rails";
import { getLang, serverGet } from "@/lib/server";
import type { PublicSettings } from "@/lib/types";

export default async function StoreLayout({ children }: { children: React.ReactNode }) {
  const [lang, settings] = await Promise.all([getLang(), serverGet<PublicSettings>("/api/settings/public")]);
  return (
    <>
      <Motion />
      <VisitPing />
      <Header />
      <main>{children}</main>
      <Footer lang={lang} settings={settings} />
      <ChatWidget />
    </>
  );
}
