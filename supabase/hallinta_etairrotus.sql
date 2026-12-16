-- SiNG BOX: yksittäisen tai kaikkien tablettien paritusten etäkatkaisu.
-- Kertakäyttökoodit ja vanha laitetunniste menettävät käyttökelpoisuutensa.
CREATE FUNCTION singbox_management.revoke_device_pairings(p_device_id bigint,p_all boolean)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_actor uuid := singbox_management.require_admin();
  v_device record;
  v_count int := 0;
  v_staff_codes int;
  v_customer_codes int;
BEGIN
  IF p_all IS NULL OR (p_all AND p_device_id IS NOT NULL) OR (NOT p_all AND p_device_id IS NULL) THEN
    RAISE EXCEPTION 'Valitse yksi laite tai kaikki laitteet.' USING ERRCODE='22023';
  END IF;
  -- Sama rivilukko kuin koodin luomisessa; usean laitteen lukitus aina ID-järjestyksessä.
  FOR v_device IN SELECT id,device_type FROM public.tablet_devices
                  WHERE p_all OR id=p_device_id ORDER BY id FOR UPDATE LOOP
    UPDATE public.staff_device_pairing_codes SET used=true
      WHERE device_id=v_device.id AND NOT used;
    GET DIAGNOSTICS v_staff_codes=ROW_COUNT;
    UPDATE public.customer_device_pairing_codes SET used=true
      WHERE device_id=v_device.id AND NOT used;
    GET DIAGNOSTICS v_customer_codes=ROW_COUNT;
    UPDATE public.tablet_devices SET device_uuid=gen_random_uuid() WHERE id=v_device.id;
    INSERT INTO singbox_management.audit_log(actor_id,entity,row_id,action,after_value)
      VALUES(v_actor,'tablet_devices',v_device.id,'update',jsonb_build_object(
        'operation','revoke_pairings','device_type',v_device.device_type,
        'all_devices',p_all,'invalidated_codes',v_staff_codes+v_customer_codes));
    v_count:=v_count+1;
  END LOOP;
  IF v_count=0 THEN RAISE EXCEPTION 'Laitetta ei löydy.' USING ERRCODE='P0002'; END IF;
  RETURN jsonb_build_object('revoked_devices',v_count,'all_devices',p_all);
END $$;
REVOKE ALL ON FUNCTION singbox_management.revoke_device_pairings(bigint,boolean) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION singbox_management.revoke_device_pairings(bigint,boolean) TO authenticated;
CREATE FUNCTION public.singbox_admin_revoke_pairings(p_device_id bigint,p_all boolean)
RETURNS jsonb LANGUAGE sql SECURITY INVOKER SET search_path = '' AS $$
  SELECT singbox_management.revoke_device_pairings(p_device_id,p_all);
$$;
REVOKE ALL ON FUNCTION public.singbox_admin_revoke_pairings(bigint,boolean) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.singbox_admin_revoke_pairings(bigint,boolean) TO authenticated;
COMMENT ON FUNCTION public.singbox_admin_revoke_pairings(bigint,boolean) IS 'Ylläpitäjän vahvistama etäkatkaisu: vaihda tabletin tai kaikkien tablettien pysyvä tunniste ja mitätöi käyttämättömät parituskoodit. Ei koske Supabase Auth -käyttäjätilejä.';
NOTIFY pgrst,'reload schema';
