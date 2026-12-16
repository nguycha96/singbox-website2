-- SiNG BOX: hallintapaneelin laitteet ja kertakäyttöiset parituskoodit.
-- Nykyiset paritus-RPC:t, laitetunnisteet, RLS ja selainten paritukset säilyvät.

CREATE FUNCTION singbox_management.devices()
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  PERFORM singbox_management.require_admin();
  RETURN (
    SELECT COALESCE(jsonb_agg(jsonb_build_object(
      'id',d.id,'device_name',d.device_name,'device_type',d.device_type,
      'room_id',d.room_id,'room_name',r.name,'active',d.active,
      'code_expires_at',c.expires_at
    ) ORDER BY CASE d.device_type WHEN 'staff' THEN 0 ELSE 1 END,r.display_order NULLS FIRST,d.device_name,d.id),'[]'::jsonb)
    FROM public.tablet_devices d
    LEFT JOIN public.rooms r ON r.id=d.room_id
    LEFT JOIN LATERAL (
      SELECT max(p.created_at) + interval '15 minutes' AS expires_at
      FROM (
        SELECT cs.created_at FROM public.customer_device_pairing_codes cs
          WHERE d.device_type='customer' AND cs.device_id=d.id AND cs.used=false
            AND cs.created_at BETWEEN now()-interval '15 minutes' AND now()
        UNION ALL
        SELECT ss.created_at FROM public.staff_device_pairing_codes ss
          WHERE d.device_type='staff' AND ss.device_id=d.id AND ss.used=false
            AND ss.created_at BETWEEN now()-interval '15 minutes' AND now()
      ) p
    ) c ON true
  );
END $$;
REVOKE ALL ON FUNCTION singbox_management.devices() FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION singbox_management.devices() TO authenticated;

CREATE FUNCTION singbox_management.generate_pairing_code(p_device_id bigint)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_actor uuid := singbox_management.require_admin();
  v_device public.tablet_devices%ROWTYPE;
  v_code text;
  v_raw text;
  v_random bytea;
  v_id bigint;
  v_revoked integer;
  v_created timestamptz := now();
  v_alphabet constant text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
BEGIN
  -- Lukko estää samanaikaiset koodin luomiset samalle laitteelle.
  SELECT * INTO v_device FROM public.tablet_devices WHERE id=p_device_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Laitetta ei löydy.' USING ERRCODE='P0002'; END IF;
  IF NOT v_device.active THEN RAISE EXCEPTION 'Laite ei ole käytössä.' USING ERRCODE='22023'; END IF;
  IF v_device.device_type='customer' AND v_device.room_id IS NULL THEN
    RAISE EXCEPTION 'Asiakastabletille on ensin määritettävä huone.' USING ERRCODE='22023';
  END IF;
  IF v_device.device_type NOT IN ('customer','staff') THEN
    RAISE EXCEPTION 'Tuntematon laitetyyppi.' USING ERRCODE='22023';
  END IF;

  -- 16 tasaisesti valittua merkkiä 32 merkin aakkostosta: 80 bittiä satunnaisuutta.
  FOR attempt IN 1..5 LOOP
    v_random := extensions.gen_random_bytes(16);
    SELECT string_agg(substr(v_alphabet,1+get_byte(v_random,i)%32,1),'' ORDER BY i)
      INTO v_raw FROM generate_series(0,15) i;
    v_code := concat_ws('-',substr(v_raw,1,4),substr(v_raw,5,4),substr(v_raw,9,4),substr(v_raw,13,4));
    IF EXISTS (SELECT 1 FROM public.customer_device_pairing_codes WHERE pairing_code=v_code)
       OR EXISTS (SELECT 1 FROM public.staff_device_pairing_codes WHERE pairing_code=v_code) THEN
      CONTINUE;
    END IF;
    IF v_device.device_type='staff' THEN
      INSERT INTO public.staff_device_pairing_codes(device_id,pairing_code,used,created_at)
        VALUES(v_device.id,v_code,false,v_created)
        ON CONFLICT(pairing_code) DO NOTHING RETURNING id INTO v_id;
    ELSE
      INSERT INTO public.customer_device_pairing_codes(device_id,pairing_code,used,created_at)
        VALUES(v_device.id,v_code,false,v_created)
        ON CONFLICT(pairing_code) DO NOTHING RETURNING id INTO v_id;
    END IF;
    IF v_id IS NOT NULL THEN EXIT; END IF;
  END LOOP;
  IF v_id IS NULL THEN RAISE EXCEPTION 'Koodin luominen ei onnistunut. Yritä uudelleen.'; END IF;

  -- Vanhat vielä käytettävissä olevat koodit samalle laitteelle mitätöidään.
  -- Paritettujen tablettien pysyvää device_uuid-tunnistetta ei vaihdeta.
  IF v_device.device_type='staff' THEN
    UPDATE public.staff_device_pairing_codes SET used=true
      WHERE device_id=v_device.id AND id<>v_id AND NOT used
        AND created_at>=v_created-interval '15 minutes';
  ELSE
    UPDATE public.customer_device_pairing_codes SET used=true
      WHERE device_id=v_device.id AND id<>v_id AND NOT used
        AND created_at>=v_created-interval '15 minutes';
  END IF;
  GET DIAGNOSTICS v_revoked=ROW_COUNT;
  -- Lokissa ei ole koodia eikä pysyvää laitetunnistetta.
  INSERT INTO singbox_management.audit_log(actor_id,entity,row_id,action,after_value)
    VALUES(v_actor,CASE v_device.device_type WHEN 'staff' THEN 'staff_device_pairing_codes' ELSE 'customer_device_pairing_codes' END,
      v_id,'insert',jsonb_build_object('device_id',v_device.id,'device_type',v_device.device_type,
        'expires_at',v_created+interval '15 minutes','revoked_previous',v_revoked));
  RETURN jsonb_build_object('device_id',v_device.id,'device_name',v_device.device_name,
    'code',v_code,'expires_at',v_created+interval '15 minutes');
END $$;
REVOKE ALL ON FUNCTION singbox_management.generate_pairing_code(bigint) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION singbox_management.generate_pairing_code(bigint) TO authenticated;

CREATE FUNCTION public.singbox_admin_devices()
RETURNS jsonb LANGUAGE sql STABLE SECURITY INVOKER SET search_path = '' AS $$
  SELECT singbox_management.devices();
$$;
CREATE FUNCTION public.singbox_admin_generate_pairing_code(p_device_id bigint)
RETURNS jsonb LANGUAGE sql SECURITY INVOKER SET search_path = '' AS $$
  SELECT singbox_management.generate_pairing_code(p_device_id);
$$;
REVOKE ALL ON FUNCTION public.singbox_admin_devices() FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON FUNCTION public.singbox_admin_generate_pairing_code(bigint) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.singbox_admin_devices() TO authenticated;
GRANT EXECUTE ON FUNCTION public.singbox_admin_generate_pairing_code(bigint) TO authenticated;
COMMENT ON FUNCTION public.singbox_admin_devices() IS 'Ylläpidon tablettiluettelo ilman salaisia laitetunnisteita tai parituskoodeja.';
COMMENT ON FUNCTION public.singbox_admin_generate_pairing_code(bigint) IS 'Ylläpitäjän luoma satunnainen kertakäyttökoodi: vain valittu laite, 15 minuuttia. Aiempien voimassa olevien koodien mitätöinti ja muutosloki.';
NOTIFY pgrst,'reload schema';
