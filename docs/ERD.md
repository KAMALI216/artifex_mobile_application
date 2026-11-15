# Artifex Database: Entity-Relationship Diagram (ERD)

This document diagrams the complete schema relationships across all 27 core tables of the Artifex platform.

```mermaid
erDiagram
    %% Core Personas
    auth_users ||--|| profiles : "1:1 via id"
    profiles ||--o| artisan_profiles : "1:1 via profile_id"
    profiles ||--o| buyer_profiles : "1:1 via profile_id"
    profiles ||--o{ device_tokens : "user_id"
    profiles ||--o{ notifications : "user_id"
    profiles ||--o{ events : "user_id"
    profiles ||--o{ audit_log : "actor_id"

    %% Catalog Taxonomy & Products
    categories ||--o{ categories : "parent_id"
    categories ||--o{ products : "category_id"
    categories ||--o{ market_prices : "category_id"
    categories ||--o{ rfqs : "category_id"
    categories ||--o{ demand_index : "category_id"

    profiles ||--o{ products : "artisan_id"
    products ||--o{ product_images : "product_id"
    products ||--o{ voice_notes : "product_id"
    products ||--o{ cost_sheets : "product_id"
    products ||--o{ price_suggestions : "product_id"
    cost_sheets ||--o| price_suggestions : "cost_sheet_id"
    products ||--o{ favorites : "product_id"
    profiles ||--o{ favorites : "user_id"

    %% AI Pipeline Queue
    profiles ||--o{ ai_jobs : "user_id"
    profiles ||--o{ voice_notes : "artisan_id"

    %% B2B Marketplace & Quotes
    profiles ||--o{ rfqs : "buyer_id"
    rfqs ||--o{ rfq_quotes : "rfq_id"
    profiles ||--o{ rfq_quotes : "artisan_id"
    products ||--o{ rfq_quotes : "product_id"

    %% Direct Messaging
    profiles ||--o{ conversations : "buyer_id"
    profiles ||--o{ conversations : "artisan_id"
    products ||--o| conversations : "product_id"
    rfqs ||--o| conversations : "rfq_id"
    conversations ||--o{ messages : "conversation_id"
    profiles ||--o{ messages : "sender_id"

    %% Orders, Fulfillment & Reviews
    profiles ||--o{ orders : "buyer_id"
    profiles ||--o{ orders : "artisan_id"
    rfqs ||--o| orders : "rfq_id"
    orders ||--o{ order_items : "order_id"
    products ||--o{ order_items : "product_id"
    orders ||--o{ order_events : "order_id"
    profiles ||--o{ order_events : "actor_id"
    orders ||--o| reviews : "order_id"
    profiles ||--o{ reviews : "buyer_id"
    profiles ||--o{ reviews : "artisan_id"
```
