-- Database-level integrity rules that Prisma's schema language cannot express.
-- Prisma does not manage CHECK constraints, so they do not cause schema drift.

ALTER TABLE "Product" ADD CONSTRAINT "Product_price_nonnegative" CHECK ("basePriceCents" >= 0);
ALTER TABLE "Product" ADD CONSTRAINT "Product_vat_range" CHECK ("vatRateBps" BETWEEN 0 AND 10000);
ALTER TABLE "ProductVariant" ADD CONSTRAINT "ProductVariant_price_nonnegative" CHECK ("priceCents" >= 0);
ALTER TABLE "ProductOption" ADD CONSTRAINT "ProductOption_select_bounds" CHECK ("minSelect" >= 0 AND "maxSelect" >= "minSelect" AND "maxSelect" >= 1);
ALTER TABLE "Inventory" ADD CONSTRAINT "Inventory_threshold_nonnegative" CHECK ("lowStockThreshold" >= 0);
ALTER TABLE "CoffeeTable" ADD CONSTRAINT "CoffeeTable_number_positive" CHECK ("number" > 0);

ALTER TABLE "Order" ADD CONSTRAINT "Order_amounts_consistent" CHECK ("subtotalCents" >= 0 AND "vatCents" >= 0 AND "totalCents" = "subtotalCents");
ALTER TABLE "Order" ADD CONSTRAINT "Order_currency_eur" CHECK ("currency" = 'EUR');
ALTER TABLE "Order" ADD CONSTRAINT "Order_dine_in_has_table" CHECK ("type" <> 'DINE_IN' OR "tableId" IS NOT NULL OR "status" IN ('CANCELLED', 'EXPIRED', 'COMPLETED'));
ALTER TABLE "Order" ADD CONSTRAINT "Order_collection_only_takeaway" CHECK ("collectionNumber" IS NULL OR "type" = 'TAKEAWAY');

ALTER TABLE "OrderItem" ADD CONSTRAINT "OrderItem_quantity_range" CHECK ("quantity" BETWEEN 1 AND 50);
ALTER TABLE "OrderItem" ADD CONSTRAINT "OrderItem_line_total" CHECK ("lineTotalCents" = "unitPriceCents" * "quantity" AND "unitPriceCents" >= 0);

ALTER TABLE "Payment" ADD CONSTRAINT "Payment_amount_positive" CHECK ("amountCents" > 0);
ALTER TABLE "Payment" ADD CONSTRAINT "Payment_refunds_bounded" CHECK ("refundedCents" >= 0 AND "refundedCents" <= "amountCents");
ALTER TABLE "Refund" ADD CONSTRAINT "Refund_amount_positive" CHECK ("amountCents" > 0);

ALTER TABLE "OpeningHours" ADD CONSTRAINT "OpeningHours_weekday_iso" CHECK ("weekday" BETWEEN 1 AND 7);
ALTER TABLE "OpeningHours" ADD CONSTRAINT "OpeningHours_time_format" CHECK ("opensAt" ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$' AND "closesAt" ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$');
ALTER TABLE "BusinessSettings" ADD CONSTRAINT "BusinessSettings_singleton" CHECK ("id" = 1);
ALTER TABLE "BusinessSettings" ADD CONSTRAINT "BusinessSettings_vat_range" CHECK ("defaultVatRateBps" BETWEEN 0 AND 10000);

-- Audit log is append-only: block UPDATE and DELETE at the database level.
CREATE OR REPLACE FUNCTION buna_audit_log_immutable() RETURNS trigger AS $$
BEGIN
  RAISE EXCEPTION 'AuditLog is append-only';
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER "AuditLog_no_update" BEFORE UPDATE ON "AuditLog" FOR EACH ROW EXECUTE FUNCTION buna_audit_log_immutable();
CREATE TRIGGER "AuditLog_no_delete" BEFORE DELETE ON "AuditLog" FOR EACH ROW EXECUTE FUNCTION buna_audit_log_immutable();

-- Historical order lines are immutable once the order is paid (price snapshot protection).
CREATE OR REPLACE FUNCTION buna_order_item_immutable() RETURNS trigger AS $$
DECLARE
  s "OrderStatus";
BEGIN
  SELECT "status" INTO s FROM "Order" WHERE "id" = COALESCE(OLD."orderId", NEW."orderId");
  IF s IS NOT NULL AND s <> 'PENDING_PAYMENT' THEN
    -- Only the "unavailable" flag may change after payment (kitchen reports a missing product).
    IF TG_OP = 'UPDATE'
       AND NEW."unitPriceCents" = OLD."unitPriceCents"
       AND NEW."quantity" = OLD."quantity"
       AND NEW."lineTotalCents" = OLD."lineTotalCents"
       AND NEW."productNameFr" = OLD."productNameFr"
       AND NEW."productNameEn" = OLD."productNameEn"
       AND NEW."vatRateBps" = OLD."vatRateBps"
       AND NEW."orderId" = OLD."orderId" THEN
      RETURN NEW;
    END IF;
    RAISE EXCEPTION 'OrderItem of a paid order cannot be modified';
  END IF;
  RETURN COALESCE(NEW, OLD);
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER "OrderItem_immutable_after_payment" BEFORE UPDATE ON "OrderItem" FOR EACH ROW EXECUTE FUNCTION buna_order_item_immutable();

-- Order totals cannot change after the order leaves PENDING_PAYMENT.
CREATE OR REPLACE FUNCTION buna_order_totals_immutable() RETURNS trigger AS $$
BEGIN
  IF OLD."status" <> 'PENDING_PAYMENT'
     AND (NEW."totalCents" <> OLD."totalCents" OR NEW."subtotalCents" <> OLD."subtotalCents" OR NEW."vatCents" <> OLD."vatCents") THEN
    RAISE EXCEPTION 'Order totals are immutable after payment';
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER "Order_totals_immutable" BEFORE UPDATE ON "Order" FOR EACH ROW EXECUTE FUNCTION buna_order_totals_immutable();
