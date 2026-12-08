/* The mark of a payment method. The owner can upload each company's official logo in Settings;
   until then a clean mark in the company's colours is shown. */

const MARKS: Record<string, { bg: string; fg: string; text: string }> = {
  evc: { bg: "#0b8e45", fg: "#fff", text: "EVC" },
  zaad: { bg: "#f7941d", fg: "#fff", text: "ZAAD" },
  sahal: { bg: "#d71920", fg: "#fff", text: "SAHAL" },
  edahab: { bg: "#0a4ea2", fg: "#ffd34d", text: "eDAHAB" },
  premier: { bg: "#14254a", fg: "#d8b25a", text: "PW" },
};

export const PAY_NAMES: Record<string, string> = {
  evc: "EVC Plus", zaad: "Zaad", sahal: "Sahal", edahab: "eDahab", premier: "Premier Wallet", card: "Card", cash: "Cash",
};

export function PayLogo({ method, logo, size = 34 }: { method: string; logo?: string; size?: number }) {
  if (logo) return <img className="pay-logo img" src={logo} alt="" width={size} height={size} style={{ width: size, height: size }} />;
  const box = { width: size, height: size };
  if (method === "cash") {
    return (
      <svg className="pay-logo" viewBox="0 0 40 40" style={box} aria-hidden>
        <rect width="40" height="40" rx="10" fill="#1f7a4d" />
        <rect x="7" y="12" width="26" height="16" rx="2.5" fill="none" stroke="#fff" strokeWidth="2" />
        <circle cx="20" cy="20" r="4" fill="none" stroke="#fff" strokeWidth="2" />
      </svg>
    );
  }
  if (method === "card") {
    return (
      <svg className="pay-logo" viewBox="0 0 40 40" style={box} aria-hidden>
        <rect width="40" height="40" rx="10" fill="#1a1d24" />
        <rect x="7" y="11" width="26" height="18" rx="3" fill="none" stroke="#fff" strokeWidth="2" />
        <rect x="7" y="15.5" width="26" height="3.5" fill="#fff" />
        <rect x="11" y="23" width="7" height="2" rx="1" fill="#fff" />
      </svg>
    );
  }
  const m = MARKS[method] || { bg: "#555", fg: "#fff", text: method.slice(0, 3).toUpperCase() };
  const fs = m.text.length > 5 ? 7 : m.text.length > 3 ? 8.5 : 11;
  return (
    <svg className="pay-logo" viewBox="0 0 40 40" style={box} aria-hidden>
      <rect width="40" height="40" rx="10" fill={m.bg} />
      <text x="20" y="20" dy=".36em" textAnchor="middle" fill={m.fg} fontFamily="Inter, Arial, sans-serif" fontWeight="800"
        fontSize={fs} letterSpacing="-.02em">{m.text}</text>
    </svg>
  );
}
