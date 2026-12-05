import { Header } from "@/components/Header";

export default function ShowroomLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <Header />
      <main>{children}</main>
    </>
  );
}
