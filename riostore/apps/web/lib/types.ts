export type L10n = { en: string; so: string };

export type ProductCard = {
  id: number;
  slug: string;
  name: L10n;
  price_cents: number;
  compare_at_cents: number | null;
  image: string;
  image_alt: string;
  color_name: string;
  color_hex: string;
  gender: string;
  garment: string;
  category: string | null;
  in_stock: boolean;
  sizes: { id: number; size: string; in_stock: boolean }[];
  is_featured: boolean;
};

export type ProductDetail = ProductCard & {
  description: L10n;
  images: { id: number; url: string; thumb: string; kind?: "product" | "model" }[];
  variants: { id: number; size: string; stock: number; low_stock: boolean }[];
  colors?: { slug: string; color_name: string; color_hex: string; current: boolean; in_stock: boolean }[];
  label_ai?: boolean;
  social?: { sold_7d: number; views_today: number };
  category_name: L10n | null;
  reviews: { count: number; average: number | null; fit: Record<string, number> };
  related: ProductCard[];
};

export type Review = {
  id: number;
  rating: number;
  body: string;
  fit: "small" | "true" | "large";
  height_cm: number | null;
  size_bought: string;
  author: string;
  created_at: string;
};

export type Category = { id: number; slug: string; name: L10n };

export type Zone = { id: number; name: string; country: string; fee_cents: number; eta: L10n };

export type PayMethod = { id: string; label: string; kind: "mobile" | "card"; number?: string; ussd?: string };

export type PublicSettings = {
  store_name: string;
  store_tagline_en: string;
  store_tagline_so: string;
  store_phone: string;
  store_whatsapp: string;
  store_email: string;
  store_address: string;
  pickup_address: string;
  pickup_enabled: boolean;
  payment_methods: PayMethod[];
  currency: string;
};

export type OrderView = {
  number: string;
  status: string;
  created_at: string;
  payment_method: string;
  payment_submitted: boolean;
  paid_at: string | null;
  fulfilment: "delivery" | "pickup";
  zone_name: string;
  address: string;
  is_gift: boolean;
  recipient_name: string;
  buyer_name: string;
  items: { name: string; size: string; qty: number; image: string; unit_price_cents: number; line_total_cents: number }[];
  subtotal_cents: number;
  delivery_fee_cents: number;
  discount_cents: number;
  total_cents: number;
  currency: string;
  otp: string | null;
  events: { kind: string; at: string; message?: string; staff_id?: number | null }[];
  pay_to?: PayMethod | null;
  token?: string;
};

export type Me = { id: number; name: string; phone: string | null; email: string | null; country: string; is_partner: boolean; partner_code: string | null };
