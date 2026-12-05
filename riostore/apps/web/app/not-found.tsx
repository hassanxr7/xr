import Link from "next/link";

export default function NotFound() {
  return (
    <main className="wrap" style={{ minHeight: "70vh", display: "grid", placeItems: "center", textAlign: "center" }}>
      <div style={{ display: "grid", gap: 18, justifyItems: "center" }}>
        <p className="eyebrow">404</p>
        <h1 style={{ fontSize: "clamp(2.6rem, 7vw, 5rem)" }}>Bogga lama helin.<br /><span className="muted">Page not found.</span></h1>
        <Link href="/" className="btn btn-amber">Rio Store →</Link>
      </div>
    </main>
  );
}
