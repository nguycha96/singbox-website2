-- Restrict direct execution of trigger-only functions. PostgreSQL triggers are
-- already installed and continue to invoke these functions internally.
REVOKE EXECUTE ON FUNCTION public.log_order_item_ordered_event() FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.singbox_check_booking_room_active() FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.singbox_log_item_discount_event() FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.singbox_prevent_mixed_discounts() FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.singbox_protect_discounted_order_items() FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.singbox_validate_item_discount() FROM PUBLIC, anon, authenticated;

-- These functions reference public.products explicitly; use a fixed, safe path.
ALTER FUNCTION public.set_order_item_unit_cost() SET search_path = pg_catalog, pg_temp;
ALTER FUNCTION public.set_stock_movement_unit_cost() SET search_path = pg_catalog, pg_temp;
