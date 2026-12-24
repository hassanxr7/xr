"""Database tables. Money is always stored as integer cents (USD)."""
from datetime import date, datetime

from sqlalchemy import (
    BigInteger, Boolean, CheckConstraint, Date, DateTime, Float, ForeignKey, Integer, String, Text, UniqueConstraint, func,
)
from sqlalchemy.orm import Mapped, mapped_column, relationship

from .db import Base


def _now():
    return mapped_column(DateTime(timezone=True), server_default=func.now(), nullable=False)


class Category(Base):
    __tablename__ = "categories"
    id: Mapped[int] = mapped_column(primary_key=True)
    slug: Mapped[str] = mapped_column(String(80), unique=True)
    name_en: Mapped[str] = mapped_column(String(120))
    name_so: Mapped[str] = mapped_column(String(120))
    sort: Mapped[int] = mapped_column(Integer, default=0)
    is_active: Mapped[bool] = mapped_column(Boolean, default=True)


class Product(Base):
    __tablename__ = "products"
    __table_args__ = (
        CheckConstraint("price_cents >= 0", name="price_nonneg"),
        CheckConstraint("commission_cents >= 0", name="commission_nonneg"),
    )
    id: Mapped[int] = mapped_column(primary_key=True)
    slug: Mapped[str] = mapped_column(String(140), unique=True)
    name_en: Mapped[str] = mapped_column(String(160))
    name_so: Mapped[str] = mapped_column(String(160))
    description_en: Mapped[str] = mapped_column(Text, default="")
    description_so: Mapped[str] = mapped_column(Text, default="")
    category_id: Mapped[int | None] = mapped_column(ForeignKey("categories.id", ondelete="SET NULL"))
    gender: Mapped[str] = mapped_column(String(10), default="unisex")  # men | women | kids | unisex
    garment: Mapped[str] = mapped_column(String(20), default="shirt")  # used by the showroom and size charts
    color_name: Mapped[str] = mapped_column(String(60), default="")
    color_hex: Mapped[str] = mapped_column(String(9), default="#222222")
    price_cents: Mapped[int] = mapped_column(Integer)
    compare_at_cents: Mapped[int | None] = mapped_column(Integer)
    commission_cents: Mapped[int] = mapped_column(Integer, default=0)  # fixed partner payout per unit (phase 2)
    cost_cents: Mapped[int | None] = mapped_column(Integer)  # what the shop paid per piece (owner and managers only)
    min_price_cents: Mapped[int | None] = mapped_column(Integer)  # lowest price a cashier may discount to
    family: Mapped[str | None] = mapped_column(String(40), index=True)  # same piece in other colours
    is_demo: Mapped[bool] = mapped_column(Boolean, default=False, server_default="false")
    is_active: Mapped[bool] = mapped_column(Boolean, default=True)
    is_featured: Mapped[bool] = mapped_column(Boolean, default=False)
    # Where the piece stands in the 3D showroom: auto | mannequin | rail | table | hidden
    showroom_display: Mapped[str] = mapped_column(String(10), default="auto", server_default="auto")
    created_at: Mapped[datetime] = _now()
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now(), onupdate=func.now())

    category: Mapped[Category | None] = relationship()
    images: Mapped[list["ProductImage"]] = relationship(
        order_by="ProductImage.sort", cascade="all, delete-orphan", back_populates="product")
    variants: Mapped[list["Variant"]] = relationship(
        order_by="Variant.sort", cascade="all, delete-orphan", back_populates="product")


class ProductImage(Base):
    __tablename__ = "product_images"
    id: Mapped[int] = mapped_column(primary_key=True)
    product_id: Mapped[int] = mapped_column(ForeignKey("products.id", ondelete="CASCADE"), index=True)
    path: Mapped[str] = mapped_column(String(255))
    thumb_path: Mapped[str] = mapped_column(String(255), default="")
    sort: Mapped[int] = mapped_column(Integer, default=0)
    kind: Mapped[str] = mapped_column(String(10), default="product", server_default="product")  # product | model
    product: Mapped[Product] = relationship(back_populates="images")


class Variant(Base):
    __tablename__ = "variants"
    __table_args__ = (
        UniqueConstraint("product_id", "size", name="variant_size_unique"),
        CheckConstraint("stock >= 0", name="stock_nonneg"),
    )
    id: Mapped[int] = mapped_column(primary_key=True)
    product_id: Mapped[int] = mapped_column(ForeignKey("products.id", ondelete="CASCADE"), index=True)
    size: Mapped[str] = mapped_column(String(20))
    sku: Mapped[str | None] = mapped_column(String(60), unique=True)
    barcode: Mapped[str | None] = mapped_column(String(64), unique=True)
    stock: Mapped[int] = mapped_column(Integer, default=0)
    sort: Mapped[int] = mapped_column(Integer, default=0)
    product: Mapped[Product] = relationship(back_populates="variants")


class User(Base):
    """A customer. Partners (phase 2) are customers with is_partner = true."""
    __tablename__ = "users"
    id: Mapped[int] = mapped_column(primary_key=True)
    name: Mapped[str] = mapped_column(String(120))
    phone: Mapped[str | None] = mapped_column(String(32), unique=True)
    email: Mapped[str | None] = mapped_column(String(190), unique=True)
    password_hash: Mapped[str] = mapped_column(String(255))
    country: Mapped[str] = mapped_column(String(2), default="SO")
    signup_ref_code: Mapped[str | None] = mapped_column(String(40))
    is_partner: Mapped[bool] = mapped_column(Boolean, default=False)
    partner_code: Mapped[str | None] = mapped_column(String(40), unique=True)
    referred_by_id: Mapped[int | None] = mapped_column(ForeignKey("users.id", ondelete="SET NULL"), index=True)
    partner_since: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    partner_active: Mapped[bool] = mapped_column(Boolean, default=True, server_default="true")
    payout_method: Mapped[str] = mapped_column(String(10), default="", server_default="")
    payout_account: Mapped[str] = mapped_column(String(120), default="", server_default="")
    phone_verified: Mapped[bool] = mapped_column(Boolean, default=False, server_default="false")
    is_active: Mapped[bool] = mapped_column(Boolean, default=True)
    created_at: Mapped[datetime] = _now()


class Staff(Base):
    __tablename__ = "staff"
    id: Mapped[int] = mapped_column(primary_key=True)
    name: Mapped[str] = mapped_column(String(120))
    email: Mapped[str] = mapped_column(String(190), unique=True)
    password_hash: Mapped[str] = mapped_column(String(255))
    role: Mapped[str] = mapped_column(String(20), default="cashier")  # admin | manager | cashier
    totp_secret: Mapped[str | None] = mapped_column(String(64))
    totp_enabled: Mapped[bool] = mapped_column(Boolean, default=False)
    is_active: Mapped[bool] = mapped_column(Boolean, default=True)
    pin_hash: Mapped[str | None] = mapped_column(String(255))  # 4-digit PIN for switching at the shop till
    pin_failures: Mapped[int] = mapped_column(Integer, default=0, server_default="0")
    pin_locked_until: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    created_by_id: Mapped[int | None] = mapped_column(ForeignKey("staff.id", ondelete="SET NULL"), index=True)
    last_login_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    created_at: Mapped[datetime] = _now()


class AuthSession(Base):
    __tablename__ = "auth_sessions"
    id: Mapped[int] = mapped_column(primary_key=True)
    token_hash: Mapped[str] = mapped_column(String(64), unique=True)
    kind: Mapped[str] = mapped_column(String(10))  # user | staff
    subject_id: Mapped[int] = mapped_column(Integer, index=True)
    expires_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    ip: Mapped[str] = mapped_column(String(64), default="")
    user_agent: Mapped[str] = mapped_column(String(255), default="")
    created_at: Mapped[datetime] = _now()


class DeliveryZone(Base):
    __tablename__ = "delivery_zones"
    id: Mapped[int] = mapped_column(primary_key=True)
    name: Mapped[str] = mapped_column(String(120))
    country: Mapped[str] = mapped_column(String(2), default="SO")
    fee_cents: Mapped[int] = mapped_column(Integer, default=0)
    eta_en: Mapped[str] = mapped_column(String(80), default="")
    eta_so: Mapped[str] = mapped_column(String(80), default="")
    sort: Mapped[int] = mapped_column(Integer, default=0)
    is_active: Mapped[bool] = mapped_column(Boolean, default=True)


class Order(Base):
    __tablename__ = "orders"
    id: Mapped[int] = mapped_column(primary_key=True)
    number: Mapped[str] = mapped_column(String(20), unique=True)
    public_token: Mapped[str] = mapped_column(String(64))
    user_id: Mapped[int | None] = mapped_column(ForeignKey("users.id", ondelete="SET NULL"), index=True)
    channel: Mapped[str] = mapped_column(String(10), default="online")  # online | store
    status: Mapped[str] = mapped_column(String(20), index=True)
    # awaiting_payment -> paid -> shipped -> delivered ; or cancelled / refunded
    payment_method: Mapped[str] = mapped_column(String(10))  # evc | zaad | sahal | edahab | card | cash
    payment_ref: Mapped[str] = mapped_column(String(120), default="")
    payer_phone: Mapped[str] = mapped_column(String(32), default="")
    paid_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    buyer_name: Mapped[str] = mapped_column(String(120))
    buyer_phone: Mapped[str] = mapped_column(String(32))
    buyer_email: Mapped[str] = mapped_column(String(190), default="")
    buyer_country: Mapped[str] = mapped_column(String(2), default="SO")
    is_gift: Mapped[bool] = mapped_column(Boolean, default=False)
    recipient_name: Mapped[str] = mapped_column(String(120), default="")
    recipient_phone: Mapped[str] = mapped_column(String(32), default="")
    gift_message: Mapped[str] = mapped_column(String(500), default="")
    fulfilment: Mapped[str] = mapped_column(String(10), default="delivery")  # delivery | pickup
    zone_id: Mapped[int | None] = mapped_column(ForeignKey("delivery_zones.id", ondelete="SET NULL"))
    zone_name: Mapped[str] = mapped_column(String(120), default="")
    address: Mapped[str] = mapped_column(String(500), default="")
    delivery_otp: Mapped[str] = mapped_column(String(8), default="")
    shipped_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    delivered_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    subtotal_cents: Mapped[int] = mapped_column(Integer)
    discount_cents: Mapped[int] = mapped_column(Integer, default=0)
    delivery_fee_cents: Mapped[int] = mapped_column(Integer, default=0)
    total_cents: Mapped[int] = mapped_column(Integer)
    currency: Mapped[str] = mapped_column(String(3), default="USD")
    ref_code: Mapped[str] = mapped_column(String(40), default="")  # partner code from a link or typed promo code
    link_partner_id: Mapped[int | None] = mapped_column(ForeignKey("users.id", ondelete="SET NULL"), index=True)
    referrer_id: Mapped[int | None] = mapped_column(ForeignKey("users.id", ondelete="SET NULL"), index=True)
    staff_id: Mapped[int | None] = mapped_column(ForeignKey("staff.id", ondelete="SET NULL"), index=True)
    cash_tendered_cents: Mapped[int | None] = mapped_column(Integer)
    notes: Mapped[str] = mapped_column(Text, default="")
    created_at: Mapped[datetime] = _now()
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now(), onupdate=func.now())

    items: Mapped[list["OrderItem"]] = relationship(cascade="all, delete-orphan", back_populates="order")
    events: Mapped[list["OrderEvent"]] = relationship(
        cascade="all, delete-orphan", order_by="OrderEvent.id", back_populates="order")


class OrderItem(Base):
    __tablename__ = "order_items"
    id: Mapped[int] = mapped_column(primary_key=True)
    order_id: Mapped[int] = mapped_column(ForeignKey("orders.id", ondelete="CASCADE"), index=True)
    product_id: Mapped[int | None] = mapped_column(ForeignKey("products.id", ondelete="SET NULL"))
    variant_id: Mapped[int | None] = mapped_column(ForeignKey("variants.id", ondelete="SET NULL"))
    name: Mapped[str] = mapped_column(String(160))
    size: Mapped[str] = mapped_column(String(20))
    image: Mapped[str] = mapped_column(String(255), default="")
    unit_price_cents: Mapped[int] = mapped_column(Integer)
    qty: Mapped[int] = mapped_column(Integer)
    line_total_cents: Mapped[int] = mapped_column(Integer)
    commission_unit_cents: Mapped[int] = mapped_column(Integer, default=0)
    list_price_cents: Mapped[int | None] = mapped_column(Integer)  # shelf price before a till discount
    unit_cost_cents: Mapped[int | None] = mapped_column(Integer)  # cost at the time of sale, for profit
    order: Mapped[Order] = relationship(back_populates="items")


class OrderEvent(Base):
    __tablename__ = "order_events"
    id: Mapped[int] = mapped_column(BigInteger, primary_key=True)
    order_id: Mapped[int] = mapped_column(ForeignKey("orders.id", ondelete="CASCADE"), index=True)
    kind: Mapped[str] = mapped_column(String(30))
    message: Mapped[str] = mapped_column(String(500), default="")
    staff_id: Mapped[int | None] = mapped_column(ForeignKey("staff.id", ondelete="SET NULL"))
    created_at: Mapped[datetime] = _now()
    order: Mapped[Order] = relationship(back_populates="events")


class Commission(Base):
    """What a partner earns from one order. kind: link (fixed amount per item bought through their link),
    referral (a percentage of everything their referred customers buy) or store (walk-in sale with their code).
    status: pending (inside the returns window) -> available (credited to the wallet) | reversed."""
    __tablename__ = "commissions"
    __table_args__ = (UniqueConstraint("partner_id", "order_id", "kind", name="one_commission_per_kind"),)
    id: Mapped[int] = mapped_column(primary_key=True)
    partner_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    order_id: Mapped[int] = mapped_column(ForeignKey("orders.id", ondelete="CASCADE"), index=True)
    kind: Mapped[str] = mapped_column(String(10))
    base_cents: Mapped[int] = mapped_column(Integer)
    rate_bp: Mapped[int | None] = mapped_column(Integer)
    amount_cents: Mapped[int] = mapped_column(Integer)
    status: Mapped[str] = mapped_column(String(10), default="pending", index=True)
    available_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    released_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    created_at: Mapped[datetime] = _now()
    order: Mapped["Order"] = relationship()


class WalletTx(Base):
    """The partner wallet ledger. The balance is the sum of amount_cents; rows are never edited or deleted."""
    __tablename__ = "wallet_tx"
    id: Mapped[int] = mapped_column(BigInteger, primary_key=True)
    partner_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    amount_cents: Mapped[int] = mapped_column(Integer)
    kind: Mapped[str] = mapped_column(String(20))  # commission | reversal | withdrawal | withdrawal_refund | adjustment
    commission_id: Mapped[int | None] = mapped_column(ForeignKey("commissions.id", ondelete="SET NULL"))
    withdrawal_id: Mapped[int | None] = mapped_column(ForeignKey("withdrawals.id", ondelete="SET NULL"))
    staff_id: Mapped[int | None] = mapped_column(ForeignKey("staff.id", ondelete="SET NULL"))
    note: Mapped[str] = mapped_column(String(300), default="")
    created_at: Mapped[datetime] = _now()


class Withdrawal(Base):
    __tablename__ = "withdrawals"
    __table_args__ = (CheckConstraint("amount_cents > 0", name="withdrawal_positive"),)
    id: Mapped[int] = mapped_column(primary_key=True)
    partner_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    amount_cents: Mapped[int] = mapped_column(Integer)
    method: Mapped[str] = mapped_column(String(10))
    account: Mapped[str] = mapped_column(String(120))
    status: Mapped[str] = mapped_column(String(10), default="requested", index=True)  # requested | paid | rejected
    reference: Mapped[str] = mapped_column(String(120), default="")
    note: Mapped[str] = mapped_column(String(300), default="")
    staff_id: Mapped[int | None] = mapped_column(ForeignKey("staff.id", ondelete="SET NULL"))
    processed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    created_at: Mapped[datetime] = _now()
    partner: Mapped[User] = relationship()


class Review(Base):
    __tablename__ = "reviews"
    __table_args__ = (
        UniqueConstraint("product_id", "user_id", name="one_review_per_product"),
        CheckConstraint("rating between 1 and 5", name="rating_range"),
    )
    id: Mapped[int] = mapped_column(primary_key=True)
    product_id: Mapped[int] = mapped_column(ForeignKey("products.id", ondelete="CASCADE"), index=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"))
    rating: Mapped[int] = mapped_column(Integer)
    body: Mapped[str] = mapped_column(Text, default="")
    fit: Mapped[str] = mapped_column(String(10), default="true")  # small | true | large
    height_cm: Mapped[int | None] = mapped_column(Integer)
    size_bought: Mapped[str] = mapped_column(String(20), default="")
    is_approved: Mapped[bool] = mapped_column(Boolean, default=True)
    created_at: Mapped[datetime] = _now()
    user: Mapped[User] = relationship()


class WishlistItem(Base):
    __tablename__ = "wishlist_items"
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), primary_key=True)
    product_id: Mapped[int] = mapped_column(ForeignKey("products.id", ondelete="CASCADE"), primary_key=True)
    created_at: Mapped[datetime] = _now()


class ProductView(Base):
    """How often a product is looked at, per day and place (showroom or product page)."""
    __tablename__ = "product_views"
    product_id: Mapped[int] = mapped_column(ForeignKey("products.id", ondelete="CASCADE"), primary_key=True)
    day: Mapped[date] = mapped_column(Date, primary_key=True)
    source: Mapped[str] = mapped_column(String(10), primary_key=True)  # showroom | page
    views: Mapped[int] = mapped_column(Integer, default=0)


class FitProfile(Base):
    """A customer's measurements from Your Fit (numbers only, never photos)."""
    __tablename__ = "fit_profiles"
    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), unique=True)
    gender: Mapped[str] = mapped_column(String(10), default="men")
    fit_pref: Mapped[str] = mapped_column(String(10), default="regular")
    method: Mapped[str] = mapped_column(String(10), default="camera")  # camera | manual
    height_cm: Mapped[float] = mapped_column(Float)
    weight_kg: Mapped[float | None] = mapped_column(Float)
    chest_cm: Mapped[float | None] = mapped_column(Float)
    waist_cm: Mapped[float | None] = mapped_column(Float)
    hip_cm: Mapped[float | None] = mapped_column(Float)
    inseam_cm: Mapped[float | None] = mapped_column(Float)
    shoulder_cm: Mapped[float | None] = mapped_column(Float)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now(), onupdate=func.now())


class Setting(Base):
    __tablename__ = "settings"
    key: Mapped[str] = mapped_column(String(80), primary_key=True)
    value: Mapped[str] = mapped_column(Text, default="")


class AuditLog(Base):
    __tablename__ = "audit_log"
    id: Mapped[int] = mapped_column(BigInteger, primary_key=True)
    staff_id: Mapped[int | None] = mapped_column(ForeignKey("staff.id", ondelete="SET NULL"), index=True)
    action: Mapped[str] = mapped_column(String(60))
    detail: Mapped[str] = mapped_column(String(1000), default="")
    ip: Mapped[str] = mapped_column(String(64), default="")
    created_at: Mapped[datetime] = _now()


class Conversation(Base):
    """A live-chat thread with one customer, from the website or WhatsApp."""
    __tablename__ = "conversations"
    id: Mapped[int] = mapped_column(primary_key=True)
    token: Mapped[str] = mapped_column(String(64), unique=True)  # the customer's secret for this thread
    user_id: Mapped[int | None] = mapped_column(ForeignKey("users.id", ondelete="SET NULL"), index=True)
    name: Mapped[str] = mapped_column(String(120), default="")
    phone: Mapped[str] = mapped_column(String(40), default="")
    channel: Mapped[str] = mapped_column(String(12), default="web")  # web | whatsapp
    wa_id: Mapped[str | None] = mapped_column(String(32), index=True)
    status: Mapped[str] = mapped_column(String(12), default="open", index=True)  # open | waiting (needs staff) | closed
    ai_on: Mapped[bool] = mapped_column(Boolean, default=True)
    staff_id: Mapped[int | None] = mapped_column(ForeignKey("staff.id", ondelete="SET NULL"))
    staff_unread: Mapped[int] = mapped_column(Integer, default=0)
    customer_unread: Mapped[int] = mapped_column(Integer, default=0)
    page: Mapped[str] = mapped_column(String(300), default="")
    last_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now(), index=True)
    last_customer_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    created_at: Mapped[datetime] = _now()
    user: Mapped["User | None"] = relationship()
    staff: Mapped["Staff | None"] = relationship()


class ChatMessage(Base):
    __tablename__ = "chat_messages"
    id: Mapped[int] = mapped_column(BigInteger, primary_key=True)
    conversation_id: Mapped[int] = mapped_column(ForeignKey("conversations.id", ondelete="CASCADE"), index=True)
    sender: Mapped[str] = mapped_column(String(10))  # customer | staff | ai | system
    staff_id: Mapped[int | None] = mapped_column(ForeignKey("staff.id", ondelete="SET NULL"))
    body: Mapped[str] = mapped_column(Text)
    created_at: Mapped[datetime] = _now()
    staff: Mapped["Staff | None"] = relationship()


class TillDevice(Base):
    """A shop computer a manager has opened as a till: staff on it switch with their name and PIN."""
    __tablename__ = "till_devices"
    id: Mapped[int] = mapped_column(primary_key=True)
    token_hash: Mapped[str] = mapped_column(String(64), unique=True)
    owner_id: Mapped[int] = mapped_column(ForeignKey("staff.id", ondelete="CASCADE"), index=True)
    name: Mapped[str] = mapped_column(String(80), default="")
    expires_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    created_at: Mapped[datetime] = _now()
    owner: Mapped[Staff] = relationship()


class PaymentSms(Base):
    """A mobile-money message received on the shop phone (through Telerivet) and the sale it paid for."""
    __tablename__ = "payment_sms"
    id: Mapped[int] = mapped_column(BigInteger, primary_key=True)
    provider: Mapped[str] = mapped_column(String(20), default="telerivet")
    external_id: Mapped[str] = mapped_column(String(80), unique=True)
    from_number: Mapped[str] = mapped_column(String(40), default="")
    to_number: Mapped[str] = mapped_column(String(40), default="")
    content: Mapped[str] = mapped_column(Text, default="")
    received_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), index=True)
    method: Mapped[str] = mapped_column(String(10), default="")
    amount_cents: Mapped[int | None] = mapped_column(Integer, index=True)
    sender_phone: Mapped[str] = mapped_column(String(20), default="")
    reference: Mapped[str] = mapped_column(String(60), default="")
    status: Mapped[str] = mapped_column(String(10), default="unmatched", index=True)  # unmatched | matched | ignored
    note: Mapped[str] = mapped_column(String(200), default="")
    order_id: Mapped[int | None] = mapped_column(ForeignKey("orders.id", ondelete="SET NULL"), index=True)
    matched_by_id: Mapped[int | None] = mapped_column(ForeignKey("staff.id", ondelete="SET NULL"))
    matched_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    created_at: Mapped[datetime] = _now()


class StudioJob(Base):
    """AI product studio: the photos a manager uploaded, what Claude read from them, and the pictures made."""
    __tablename__ = "studio_jobs"
    id: Mapped[int] = mapped_column(primary_key=True)
    staff_id: Mapped[int | None] = mapped_column(ForeignKey("staff.id", ondelete="SET NULL"))
    status: Mapped[str] = mapped_column(String(12), default="new")  # new | analyzing | ready | generating | done | failed
    error: Mapped[str] = mapped_column(String(300), default="")
    inputs: Mapped[str] = mapped_column(Text, default="[]")  # JSON: [{path, thumb, color, angle}]
    analysis: Mapped[str] = mapped_column(Text, default="{}")  # JSON from Claude, edited by the manager
    outputs: Mapped[str] = mapped_column(Text, default="[]")  # JSON: [{id, kind, color, angle, look, path, thumb, status}]
    product_ids: Mapped[str] = mapped_column(String(300), default="")
    created_at: Mapped[datetime] = _now()
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now(), onupdate=func.now())


class Contact(Base):
    """A customer's phone number, saved automatically when a payment from it succeeds (for offers by SMS or WhatsApp)."""
    __tablename__ = "contacts"
    id: Mapped[int] = mapped_column(primary_key=True)
    phone: Mapped[str] = mapped_column(String(20), unique=True)  # 252 + 9 digits
    name: Mapped[str] = mapped_column(String(120), default="")
    source: Mapped[str] = mapped_column(String(10), default="store")  # store | online | sms
    user_id: Mapped[int | None] = mapped_column(ForeignKey("users.id", ondelete="SET NULL"))
    opted_out: Mapped[bool] = mapped_column(Boolean, default=False, server_default="false")
    first_seen: Mapped[datetime] = _now()
    last_seen: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())


class Campaign(Base):
    """An offer sent to many customers at once."""
    __tablename__ = "campaigns"
    id: Mapped[int] = mapped_column(primary_key=True)
    channel: Mapped[str] = mapped_column(String(10))  # sms | whatsapp
    audience: Mapped[str] = mapped_column(String(12))  # all | top_amount | top_orders
    top_n: Mapped[int | None] = mapped_column(Integer)
    min_spent_cents: Mapped[int] = mapped_column(Integer, default=0)
    days: Mapped[int | None] = mapped_column(Integer)
    message: Mapped[str] = mapped_column(Text)
    status: Mapped[str] = mapped_column(String(10), default="sending")  # sending | done | failed
    total: Mapped[int] = mapped_column(Integer, default=0)
    sent: Mapped[int] = mapped_column(Integer, default=0)
    failed: Mapped[int] = mapped_column(Integer, default=0)
    error: Mapped[str] = mapped_column(String(300), default="")
    staff_id: Mapped[int | None] = mapped_column(ForeignKey("staff.id", ondelete="SET NULL"))
    created_at: Mapped[datetime] = _now()
    finished_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))


class ItemCode(Base):
    """Any code that names one size of one product: its SKU label, a maker's barcode, or a Rio QR label."""
    __tablename__ = "item_codes"
    id: Mapped[int] = mapped_column(primary_key=True)
    code: Mapped[str] = mapped_column(String(80), unique=True)
    variant_id: Mapped[int] = mapped_column(ForeignKey("variants.id", ondelete="CASCADE"), index=True)
    kind: Mapped[str] = mapped_column(String(10), default="barcode")  # rio | barcode | sku
    created_by_id: Mapped[int | None] = mapped_column(ForeignKey("staff.id", ondelete="SET NULL"))
    created_at: Mapped[datetime] = _now()
    variant: Mapped[Variant] = relationship()


class ScannerDevice(Base):
    """A phone paired with one till (or one staff screen) by scanning the pairing QR shown at the till."""
    __tablename__ = "scanner_devices"
    id: Mapped[int] = mapped_column(primary_key=True)
    token_hash: Mapped[str] = mapped_column(String(64), unique=True)
    name: Mapped[str] = mapped_column(String(80), default="")
    target: Mapped[str] = mapped_column(String(40))  # "till:12" or "staff:3": the screen its scans go to
    paired_by_id: Mapped[int] = mapped_column(ForeignKey("staff.id", ondelete="CASCADE"))
    can_manage: Mapped[bool] = mapped_column(Boolean, default=False)  # paired by a manager: may add stock, link codes
    last_seen: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    expires_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    created_at: Mapped[datetime] = _now()
    paired_by: Mapped[Staff] = relationship()


class ScannerPairing(Base):
    __tablename__ = "scanner_pairings"
    id: Mapped[int] = mapped_column(primary_key=True)
    token_hash: Mapped[str] = mapped_column(String(64), unique=True)
    target: Mapped[str] = mapped_column(String(40))
    staff_id: Mapped[int] = mapped_column(ForeignKey("staff.id", ondelete="CASCADE"))
    used: Mapped[bool] = mapped_column(Boolean, default=False)
    expires_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))


class ScanEvent(Base):
    __tablename__ = "scan_events"
    id: Mapped[int] = mapped_column(primary_key=True)
    device_id: Mapped[int] = mapped_column(ForeignKey("scanner_devices.id", ondelete="CASCADE"), index=True)
    code: Mapped[str] = mapped_column(String(80))
    variant_id: Mapped[int | None] = mapped_column(ForeignKey("variants.id", ondelete="SET NULL"))
    mode: Mapped[str] = mapped_column(String(10))
    acked_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    created_at: Mapped[datetime] = _now()


class DailyEvent(Base):
    """What shoppers do, counted per day (no personal data): visit, search, search_empty, cart_add, checkout."""
    __tablename__ = "daily_events"
    day: Mapped[date] = mapped_column(Date, primary_key=True)
    kind: Mapped[str] = mapped_column(String(20), primary_key=True)
    key: Mapped[str] = mapped_column(String(120), primary_key=True, default="")
    count: Mapped[int] = mapped_column(Integer, default=0)
