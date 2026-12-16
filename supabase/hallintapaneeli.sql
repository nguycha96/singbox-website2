-- SiNG BOX: hallintapaneelin ensimmäinen versio.
-- Ei muutoksia nykyisten taulujen skeemoihin, RLS-käytäntöihin tai julkisiin lukuoikeuksiin.
CREATE SCHEMA singbox_management;
REVOKE ALL ON SCHEMA singbox_management FROM PUBLIC, anon, authenticated, service_role;
GRANT USAGE ON SCHEMA singbox_management TO authenticated;
COMMENT ON SCHEMA singbox_management IS 'SiNG BOX – ylläpidon suojattu palvelinlogiikka. Ei Data API:n exposed schemas -listalle.';

CREATE TABLE singbox_management.audit_log (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  happened_at timestamptz NOT NULL DEFAULT now(),
  actor_id uuid NOT NULL,
  entity text NOT NULL,
  row_id bigint NOT NULL,
  action text NOT NULL CHECK (action IN ('insert','update','delete')),
  before_value jsonb,
  after_value jsonb
);
ALTER TABLE singbox_management.audit_log ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE singbox_management.audit_log FROM PUBLIC, anon, authenticated, service_role;
COMMENT ON TABLE singbox_management.audit_log IS 'Hallintapaneelin muutosten loki. Vain tietokannan ylläpitäjälle, ei julkiselle API:lle.';

CREATE FUNCTION singbox_management.require_admin()
RETURNS uuid LANGUAGE plpgsql SECURITY INVOKER SET search_path = '' AS $$
DECLARE v_uid uuid := auth.uid();
BEGIN
  IF v_uid IS NULL OR NOT EXISTS (SELECT 1 FROM public.report_admins WHERE auth_user_id=v_uid) THEN
    RAISE EXCEPTION 'Sinulla ei ole hallintapaneelin käyttöoikeutta.' USING ERRCODE='42501';
  END IF;
  RETURN v_uid;
END $$;
REVOKE ALL ON FUNCTION singbox_management.require_admin() FROM PUBLIC, anon, authenticated, service_role;

CREATE FUNCTION singbox_management.catalog()
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  PERFORM singbox_management.require_admin();
  RETURN jsonb_build_object(
    'products', (SELECT COALESCE(jsonb_agg(to_jsonb(t) ORDER BY t.sort_order,t.id),'[]'::jsonb) FROM public.products t),
    'offers', (SELECT COALESCE(jsonb_agg(to_jsonb(t) ORDER BY t.sort_order,t.id),'[]'::jsonb) FROM public.offers t),
    'offer_items', (SELECT COALESCE(jsonb_agg(to_jsonb(t) ORDER BY t.offer_id,t.sort_order,t.id),'[]'::jsonb) FROM public.offer_items t),
    'rooms', (SELECT COALESCE(jsonb_agg(to_jsonb(t) ORDER BY t.display_order,t.id),'[]'::jsonb) FROM public.rooms t),
    'pricing_rules', (SELECT COALESCE(jsonb_agg(to_jsonb(t) ORDER BY t.room_id,t.day_group,t.start_time,t.id),'[]'::jsonb) FROM public.pricing_rules t),
    'opening_hours', (SELECT COALESCE(jsonb_agg(to_jsonb(t) ORDER BY (t.weekday+6)%7),'[]'::jsonb) FROM public.opening_hours t),
    'opening_exceptions', (SELECT COALESCE(jsonb_agg(to_jsonb(t) ORDER BY t.exception_date DESC),'[]'::jsonb) FROM public.opening_exceptions t)
  );
END $$;
REVOKE ALL ON FUNCTION singbox_management.catalog() FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION singbox_management.catalog() TO authenticated;

CREATE FUNCTION singbox_management.save_catalog(p_entity text, p_id bigint, p_values jsonb, p_expected jsonb, p_action text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_uid uuid := singbox_management.require_admin();
  v_columns text[];
  v_column_list text;
  v_select_list text;
  v_before jsonb;
  v_after jsonb;
  v_action text;
  v_room bigint;
  v_day text;
  v_start numeric;
  v_end numeric;
BEGIN
  -- Vain nämä taulut ja sarakkeet ovat hallintapaneelin kirjoitettavissa.
  CASE p_entity
    WHEN 'products' THEN v_columns := ARRAY['name','name_fi','name_en','category','price','description_fi','description_en','available','sort_order','cost_price','vat_rate'];
    WHEN 'offers' THEN v_columns := ARRAY['title_fi','title_en','description_fi','description_en','price','starts_at','ends_at','active','sort_order'];
    WHEN 'offer_items' THEN v_columns := ARRAY['offer_id','name_fi','name_en','price','active','sort_order'];
    WHEN 'rooms' THEN v_columns := ARRAY['name','capacity','weekday_price','weekend_price','is_active','image_path','display_order'];
    WHEN 'pricing_rules' THEN v_columns := ARRAY['room_id','day_group','start_time','end_time','price'];
    WHEN 'opening_hours' THEN v_columns := ARRAY['weekday','opens_at','closes_at','closes_next_day','closed'];
    WHEN 'opening_exceptions' THEN v_columns := ARRAY['exception_date','exception_type','opens_at','closes_at','closes_next_day','blocks_booking','message_fi','message_en','blocked_from','blocked_until'];
    ELSE RAISE EXCEPTION 'Tuntematon hallinnan kohde.' USING ERRCODE='22023';
  END CASE;
  IF p_action IS NULL OR p_action NOT IN ('save','delete') THEN
    RAISE EXCEPTION 'Tuntematon toiminto.' USING ERRCODE='22023';
  END IF;
  IF p_id IS NOT NULL THEN
    EXECUTE format('SELECT to_jsonb(t) FROM public.%I t WHERE t.id=$1 FOR UPDATE',p_entity)
      INTO v_before USING p_id;
    IF v_before IS NULL THEN RAISE EXCEPTION 'Tietoa ei enää löydy. Päivitä lista.' USING ERRCODE='P0002'; END IF;
    IF p_expected IS DISTINCT FROM v_before THEN RAISE EXCEPTION 'Tietoa on muutettu toisessa näkymässä. Päivitä lista ja yritä uudelleen.' USING ERRCODE='40001'; END IF;
  ELSIF p_expected IS NOT NULL THEN
    RAISE EXCEPTION 'Virheellinen uusi tietue.' USING ERRCODE='22023';
  END IF;
  IF p_action='delete' THEN
    IF p_entity NOT IN ('opening_exceptions','pricing_rules') OR p_id IS NULL THEN
      RAISE EXCEPTION 'Tätä tietoa ei voi poistaa hallintapaneelista. Käytä tarvittaessa aktiivisuusasetusta.' USING ERRCODE='22023';
    END IF;
    EXECUTE format('DELETE FROM public.%I WHERE id=$1',p_entity) USING p_id;
    INSERT INTO singbox_management.audit_log(actor_id,entity,row_id,action,before_value)
      VALUES(v_uid,p_entity,p_id,'delete',v_before);
    RETURN jsonb_build_object('deleted',true,'id',p_id);
  END IF;

  IF jsonb_typeof(p_values) IS DISTINCT FROM 'object' OR NOT (p_values ?& v_columns)
     OR EXISTS(SELECT 1 FROM jsonb_object_keys(p_values) k WHERE NOT (k=ANY(v_columns))) THEN
    RAISE EXCEPTION 'Tallennettavat kentät eivät vastaa sallittuja kenttiä.' USING ERRCODE='22023';
  END IF;
  IF EXISTS(SELECT 1 FROM jsonb_each(p_values) f WHERE jsonb_typeof(f.value) IN ('object','array')) THEN
    RAISE EXCEPTION 'Virheellinen kentän arvo.' USING ERRCODE='22023';
  END IF;
  -- Nykyisissä julkisissa sivuissa käytetään osin HTML-mallipohjia.
  IF EXISTS(SELECT 1 FROM jsonb_each_text(p_values) f
      WHERE (length(f.value)>3000 OR f.value ~ '[<>]') AND f.value IS DISTINCT FROM (v_before->>f.key)) THEN
    RAISE EXCEPTION 'Tekstikentässä on liian pitkä teksti tai HTML-merkkejä.' USING ERRCODE='22023';
  END IF;
  IF EXISTS(SELECT 1 FROM jsonb_each_text(p_values) f
      WHERE f.key IN ('price','cost_price','weekday_price','weekend_price','sort_order','display_order')
      AND f.value IS NOT NULL AND (f.value::numeric<0 OR f.value::numeric>10000000)) THEN
    RAISE EXCEPTION 'Hinta tai järjestysnumero on virheellinen.' USING ERRCODE='22023';
  END IF;

  CASE p_entity
    WHEN 'products' THEN
      IF nullif(btrim(p_values->>'name'),'') IS NULL OR nullif(btrim(p_values->>'name_fi'),'') IS NULL
          OR nullif(btrim(p_values->>'name_en'),'') IS NULL OR p_values->>'price' IS NULL
          OR p_values->>'category' IS NULL THEN
        RAISE EXCEPTION 'Täytä tuotteen nimet, tuoteryhmä ja hinta.' USING ERRCODE='22023';
      END IF;
      IF (p_values->>'category'='combos') IS DISTINCT FROM COALESCE(v_before->>'category'='combos',false) THEN
        RAISE EXCEPTION 'Yhdistelmätuotteen luonti tai tuoteryhmän muutos edellyttää erillistä ALV-jaon määritystä.' USING ERRCODE='22023';
      END IF;
      IF (p_values->>'vat_rate')::numeric NOT BETWEEN 0 AND 100
         OR (p_values->>'category'<>'combos' AND p_values->>'vat_rate' IS NULL) THEN
        RAISE EXCEPTION 'Anna myynnin ALV-prosentti 0–100.' USING ERRCODE='22023';
      END IF;
    WHEN 'offers' THEN
      IF nullif(btrim(p_values->>'title_fi'),'') IS NULL OR nullif(btrim(p_values->>'title_en'),'') IS NULL THEN
        RAISE EXCEPTION 'Täytä tarjouksen nimet.' USING ERRCODE='22023';
      END IF;
      IF (p_values->>'starts_at' IS NULL) <> (p_values->>'ends_at' IS NULL)
        OR (p_values->>'starts_at' IS NOT NULL AND (p_values->>'starts_at')::time=(p_values->>'ends_at')::time) THEN
        RAISE EXCEPTION 'Anna tarjoukselle molemmat kellonajat tai jätä molemmat tyhjiksi.' USING ERRCODE='22023';
      END IF;
    WHEN 'offer_items' THEN
      IF nullif(btrim(p_values->>'name_fi'),'') IS NULL OR nullif(btrim(p_values->>'name_en'),'') IS NULL
           OR p_values->>'price' IS NULL OR p_values->>'offer_id' IS NULL THEN
        RAISE EXCEPTION 'Valitse tarjous ja täytä tuotteen nimet sekä hinta.' USING ERRCODE='22023';
      END IF;
    WHEN 'rooms' THEN
      IF nullif(btrim(p_values->>'name'),'') IS NULL OR (p_values->>'capacity')::int NOT BETWEEN 1 AND 1000
          OR p_values->>'capacity' IS NULL OR p_values->>'weekday_price' IS NULL OR p_values->>'weekend_price' IS NULL THEN
        RAISE EXCEPTION 'Täytä huoneen nimi, kapasiteetti ja hinnat.' USING ERRCODE='22023';
      END IF;
      IF p_values->>'image_path' IS NOT NULL AND p_values->>'image_path' !~ '^images/[A-Za-z0-9_./-]+\.(png|jpg|jpeg|webp)$'
          AND p_values->>'image_path' IS DISTINCT FROM v_before->>'image_path' THEN
        RAISE EXCEPTION 'Valitse olemassa oleva kuva images-hakemistosta.' USING ERRCODE='22023';
      END IF;
    WHEN 'pricing_rules' THEN
      IF p_values->>'room_id' IS NULL OR p_values->>'day_group' IS NULL OR p_values->>'day_group' NOT IN ('mon_thu','fri','sat','sun')
          OR p_values->>'start_time' IS NULL OR p_values->>'end_time' IS NULL OR p_values->>'price' IS NULL
          OR (p_values->>'start_time')::time=(p_values->>'end_time')::time THEN
        RAISE EXCEPTION 'Valitse huone ja päivät sekä anna eri alku- ja loppuaika ja hinta.' USING ERRCODE='22023';
      END IF;
      v_room := (p_values->>'room_id')::bigint; v_day := p_values->>'day_group';
      v_start := extract(epoch FROM (p_values->>'start_time')::time);
      v_end := extract(epoch FROM (p_values->>'end_time')::time);
      IF v_end<v_start THEN v_end:=v_end+86400; END IF;
      -- Estä päällekkäiset saman huoneen ja päiväryhmän hinnat.
      PERFORM pg_advisory_xact_lock(hashtextextended('singbox-price:'||v_room||':'||v_day,0));
      IF EXISTS(SELECT 1 FROM public.pricing_rules r
            WHERE r.room_id=v_room AND r.day_group=v_day AND r.id IS DISTINCT FROM p_id
              AND v_start < extract(epoch FROM r.end_time)+CASE WHEN r.end_time<r.start_time THEN 86400 ELSE 0 END
              AND extract(epoch FROM r.start_time)<v_end) THEN
        RAISE EXCEPTION 'Tälle kellonajalle on jo hinnoittelusääntö. Muokkaa olemassa olevaa sääntöä.' USING ERRCODE='22023';
      END IF;
    WHEN 'opening_hours' THEN
      IF p_id IS NULL OR (p_values->>'weekday')::int IS DISTINCT FROM (v_before->>'weekday')::int THEN
        RAISE EXCEPTION 'Viikonpäivää ei voi vaihtaa.' USING ERRCODE='22023';
      END IF;
      IF (p_values->>'closed')::boolean THEN
        IF p_values->>'opens_at' IS NOT NULL OR p_values->>'closes_at' IS NOT NULL OR (p_values->>'closes_next_day')::boolean THEN
          RAISE EXCEPTION 'Suljetulle päivälle ei merkitä aikoja.' USING ERRCODE='22023';
        END IF;
      ELSE
        IF p_values->>'opens_at' IS NULL OR p_values->>'closes_at' IS NULL
           OR (p_values->>'opens_at')::time=(p_values->>'closes_at')::time
           OR ((p_values->>'closes_at')::time<(p_values->>'opens_at')::time) IS DISTINCT FROM (p_values->>'closes_next_day')::boolean THEN
          RAISE EXCEPTION 'Tarkista aukioloajat ja seuraavan päivän sulkemisvalinta.' USING ERRCODE='22023';
        END IF;
      END IF;
    WHEN 'opening_exceptions' THEN
      IF p_values->>'exception_date' IS NULL OR p_values->>'exception_type' IS NULL THEN
        RAISE EXCEPTION 'Valitse poikkeuspäivä ja poikkeuksen tyyppi.' USING ERRCODE='22023';
      END IF;
      IF p_values->>'exception_type'='custom_hours' AND
         (p_values->>'opens_at' IS NULL OR p_values->>'closes_at' IS NULL
         OR (p_values->>'opens_at')::time=(p_values->>'closes_at')::time
         OR ((p_values->>'closes_at')::time<(p_values->>'opens_at')::time) IS DISTINCT FROM (p_values->>'closes_next_day')::boolean) THEN
        RAISE EXCEPTION 'Tarkista poikkeuksen aukioloajat.' USING ERRCODE='22023';
      END IF;
    ELSE NULL;
  END CASE;

  SELECT string_agg(format('%I',c),','),string_agg(format('v.%I',c),',')
    INTO v_column_list,v_select_list FROM unnest(v_columns) c;
  IF p_id IS NULL THEN
    v_action:='insert';
    EXECUTE format('INSERT INTO public.%I AS t (%s) SELECT %s FROM jsonb_populate_record(NULL::public.%I,$1) v RETURNING to_jsonb(t)',
      p_entity,v_column_list,v_select_list,p_entity) INTO v_after USING p_values;
  ELSE
    v_action:='update';
    EXECUTE format('UPDATE public.%I AS t SET (%s) = (SELECT %s FROM jsonb_populate_record(NULL::public.%I,$1) v) WHERE t.id=$2 RETURNING to_jsonb(t)',
      p_entity,v_column_list,v_select_list,p_entity) INTO v_after USING p_values,p_id;
  END IF;
  INSERT INTO singbox_management.audit_log(actor_id,entity,row_id,action,before_value,after_value)
    VALUES(v_uid,p_entity,(v_after->>'id')::bigint,v_action,v_before,v_after);
  RETURN v_after;
END $$;
REVOKE ALL ON FUNCTION singbox_management.save_catalog(text,bigint,jsonb,jsonb,text) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION singbox_management.save_catalog(text,bigint,jsonb,jsonb,text) TO authenticated;

-- Vain SECURITY INVOKER -kääreet ovat julkisessa API-skeemassa.
CREATE FUNCTION public.singbox_admin_catalog()
RETURNS jsonb LANGUAGE sql STABLE SECURITY INVOKER SET search_path = '' AS $$
  SELECT singbox_management.catalog();
$$;
CREATE FUNCTION public.singbox_admin_save(p_entity text,p_id bigint,p_values jsonb,p_expected jsonb,p_action text DEFAULT 'save')
RETURNS jsonb LANGUAGE sql SECURITY INVOKER SET search_path = '' AS $$
  SELECT singbox_management.save_catalog(p_entity,p_id,p_values,p_expected,p_action);
$$;
REVOKE ALL ON FUNCTION public.singbox_admin_catalog() FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON FUNCTION public.singbox_admin_save(text,bigint,jsonb,jsonb,text) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.singbox_admin_catalog() TO authenticated;
GRANT EXECUTE ON FUNCTION public.singbox_admin_save(text,bigint,jsonb,jsonb,text) TO authenticated;
COMMENT ON FUNCTION public.singbox_admin_catalog() IS 'Hallintapaneeli: ylläpitäjän tuotetiedot, tarjoukset, huoneet, hinnat ja aukioloajat.';
COMMENT ON FUNCTION public.singbox_admin_save(text,bigint,jsonb,jsonb,text) IS 'Hallintapaneeli: validoitu muutos, erillinen ylläpitäjätarkistus, ristiriitatarkistus ja muutosloki.';
NOTIFY pgrst,'reload schema';
