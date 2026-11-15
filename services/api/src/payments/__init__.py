"""
Payment Provider Interface and Adapters for Artifex.
Features a working OfflineInvoice (bilingual proforma invoice with GST fields,
artisan UPI/bank details, manual confirmation toggle) and Razorpay/Cashfree
adapters disabled behind empty keys and feature flags.
"""

import uuid
from abc import ABC, abstractmethod
from datetime import datetime, timezone
from typing import Any, Dict, List, Optional

from pydantic import BaseModel, Field

from src.config import get_settings


class GSTBreakdown(BaseModel):
    hsn_sac_code: str = "9701"  # Paintings/handicrafts HSN
    taxable_amount: float
    cgst_rate: float = 0.025  # 2.5%
    cgst_amount: float
    sgst_rate: float = 0.025  # 2.5%
    sgst_amount: float
    igst_rate: float = 0.05   # 5% for inter-state
    igst_amount: float
    total_tax: float


class ProformaInvoice(BaseModel):
    invoice_number: str
    order_id: str
    issue_date: str
    due_date: str
    language: str = "bilingual_hi_en"
    buyer_name: str
    buyer_gstin: Optional[str] = None
    buyer_address: Dict[str, Any]
    artisan_name: str
    artisan_craft: str
    artisan_upi_id: str
    artisan_bank_details: Dict[str, str]
    items: List[Dict[str, Any]]
    subtotal: float
    shipping_charges: float
    gst_breakdown: GSTBreakdown
    total_amount: float
    payment_status: str = "unpaid"
    pdf_download_url: str
    instructions: Dict[str, str] = Field(
        default_factory=lambda: {
            "en": "Please pay via UPI or Bank Transfer using details above and share screenshot.",
            "hi": "कृपया ऊपर दिए गए विवरण का उपयोग करके यूपीआई या बैंक खाते में भुगतान करें और स्क्रीनशॉट साझा करें।",
            "ta": "மேலே உள்ள விவரங்களைப் பயன்படுத்தி UPI அல்லது வங்கி பரிமாற்றம் மூலம் பணம் செலுத்துங்கள்.",
        }
    )


class PaymentResult(BaseModel):
    order_id: str
    payment_id: str
    provider: str
    amount: float
    status: str
    verified: bool


class PaymentProvider(ABC):
    """Abstract Base Class for Payment Providers."""

    @abstractmethod
    def create_invoice(self, order: Dict[str, Any], artisan: Dict[str, Any], buyer: Dict[str, Any]) -> ProformaInvoice:
        pass

    @abstractmethod
    def confirm_payment(self, order_id: str, actor_id: str, payment_ref: Optional[str] = None) -> PaymentResult:
        pass


class OfflineInvoiceProvider(PaymentProvider):
    """
    Working bilingual offline proforma invoice generator supporting rural artisans:
    includes GST breakdown, artisan UPI VPA / bank account, and manual toggle.
    """

    def create_invoice(self, order: Dict[str, Any], artisan: Dict[str, Any], buyer: Dict[str, Any]) -> ProformaInvoice:
        subtotal = float(order.get("subtotal") or order.get("total_amount") or 0.0)
        shipping = float(order.get("shipping") or 0.0)

        # 5% composite handicraft GST
        cgst = round(subtotal * 0.025, 2)
        sgst = round(subtotal * 0.025, 2)
        igst = round(subtotal * 0.05, 2)
        total = round(subtotal + shipping + cgst + sgst, 2)

        gst = GSTBreakdown(
            taxable_amount=subtotal,
            cgst_amount=cgst,
            sgst_amount=sgst,
            igst_amount=igst,
            total_tax=round(cgst + sgst, 2),
        )

        inv_id = f"ART-INV-{order['id'][:8].upper()}"
        now = datetime.now(timezone.utc).strftime("%Y-%m-%d")

        upi_id = artisan.get("upi_id") or f"{artisan.get('phone', 'artisan')}@upi"
        bank = artisan.get("bank_details") or {
            "bank_name": "State Bank of India",
            "account_number": "XXXX-XXXX-4589",
            "ifsc": "SBIN0001234",
            "branch": "Rural Cluster Branch",
        }

        return ProformaInvoice(
            invoice_number=inv_id,
            order_id=order["id"],
            issue_date=now,
            due_date=now,
            buyer_name=buyer.get("full_name") or buyer.get("business_name") or "Verified Buyer",
            buyer_gstin=buyer.get("gst_number") or "URP (Unregistered Person)",
            buyer_address=order.get("delivery_address") or order.get("ship_address") or {"city": "India"},
            artisan_name=artisan.get("full_name", "Master Artisan"),
            artisan_craft=artisan.get("craft_type", "Traditional Indian Craft"),
            artisan_upi_id=upi_id,
            artisan_bank_details=bank,
            items=order.get("items", []),
            subtotal=subtotal,
            shipping_charges=shipping,
            gst_breakdown=gst,
            total_amount=total,
            payment_status=order.get("payment_status", "unpaid"),
            pdf_download_url=f"/api/v1/orders/{order['id']}/invoice.pdf",
        )

    def confirm_payment(self, order_id: str, actor_id: str, payment_ref: Optional[str] = None) -> PaymentResult:
        ref = payment_ref or f"OFFLINE-ACK-{uuid.uuid4().hex[:8].upper()}"
        return PaymentResult(
            order_id=order_id,
            payment_id=ref,
            provider="offline_invoice",
            amount=0.0,
            status="paid",
            verified=True,
        )


class RazorpayAdapter(PaymentProvider):
    """Razorpay Gateway Stub behind empty env keys and feature flag."""

    def __init__(self) -> None:
        cfg = get_settings()
        self.key_id = cfg.RAZORPAY_KEY_ID
        self.key_secret = cfg.RAZORPAY_KEY_SECRET
        self.enabled = cfg.PAYMENT_GATEWAY_ENABLED and bool(self.key_id and self.key_secret)

    def create_invoice(self, order: Dict[str, Any], artisan: Dict[str, Any], buyer: Dict[str, Any]) -> ProformaInvoice:
        # Fall back to offline invoice generator
        return OfflineInvoiceProvider().create_invoice(order, artisan, buyer)

    def confirm_payment(self, order_id: str, actor_id: str, payment_ref: Optional[str] = None) -> PaymentResult:
        if not self.enabled:
            return OfflineInvoiceProvider().confirm_payment(order_id, actor_id, payment_ref)

        return PaymentResult(
            order_id=order_id,
            payment_id=payment_ref or f"pay_{uuid.uuid4().hex[:14]}",
            provider="razorpay",
            amount=0.0,
            status="captured",
            verified=True,
        )


class CashfreeAdapter(PaymentProvider):
    """Cashfree Gateway Stub behind empty env keys and feature flag."""

    def __init__(self) -> None:
        cfg = get_settings()
        self.app_id = cfg.CASHFREE_APP_ID
        self.secret_key = cfg.CASHFREE_SECRET_KEY
        self.enabled = cfg.PAYMENT_GATEWAY_ENABLED and bool(self.app_id and self.secret_key)

    def create_invoice(self, order: Dict[str, Any], artisan: Dict[str, Any], buyer: Dict[str, Any]) -> ProformaInvoice:
        return OfflineInvoiceProvider().create_invoice(order, artisan, buyer)

    def confirm_payment(self, order_id: str, actor_id: str, payment_ref: Optional[str] = None) -> PaymentResult:
        if not self.enabled:
            return OfflineInvoiceProvider().confirm_payment(order_id, actor_id, payment_ref)

        return PaymentResult(
            order_id=order_id,
            payment_id=payment_ref or f"cf_{uuid.uuid4().hex[:14]}",
            provider="cashfree",
            amount=0.0,
            status="PAID",
            verified=True,
        )


def get_payment_provider(provider_name: Optional[str] = None) -> PaymentProvider:
    name = (provider_name or "").lower()
    if name == "razorpay":
        return RazorpayAdapter()
    elif name == "cashfree":
        return CashfreeAdapter()
    return OfflineInvoiceProvider()
