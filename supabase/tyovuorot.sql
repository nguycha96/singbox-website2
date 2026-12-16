-- SiNG BOX työvuorot: tiedot vain suojattujen RPC-toimintojen kautta.
CREATE SCHEMA singbox_workforce;
REVOKE ALL ON SCHEMA singbox_workforce FROM PUBLIC, anon, authenticated, service_role;
GRANT USAGE ON SCHEMA singbox_workforce TO authenticated, service_role;

CREATE TABLE singbox_workforce.employees (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  name text NOT NULL CHECK (length(btrim(name)) BETWEEN 1 AND 120),
  email text NOT NULL UNIQUE CHECK (email=lower(btrim(email)) AND length(email)<=254),
  auth_user_id uuid UNIQUE REFERENCES auth.users(id) ON DELETE SET NULL,
  active boolean NOT NULL DEFAULT true,
  invite_hash bytea, invite_expires_at timestamptz,
  claim_nonce uuid, claim_expires_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE singbox_workforce.periods (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  starts_on date NOT NULL, ends_on date NOT NULL,
  preference_deadline timestamptz NOT NULL,
  draft_version integer NOT NULL DEFAULT 0,
  published_version integer, published_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK (ends_on>=starts_on AND ends_on-starts_on<=41),
  CHECK (preference_deadline < (starts_on::timestamp AT TIME ZONE 'Europe/Helsinki'))
);
CREATE TABLE singbox_workforce.preferences (
  period_id bigint NOT NULL REFERENCES singbox_workforce.periods(id),
  employee_id bigint NOT NULL REFERENCES singbox_workforce.employees(id),
  pref_date date NOT NULL,
  kind text NOT NULL CHECK (kind IN ('prefer','available','unavailable')),
  from_time time, until_time time,
  note text CHECK (length(note)<=500), updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY(period_id,employee_id,pref_date),
  CHECK ((from_time IS NULL AND until_time IS NULL) OR (from_time IS NOT NULL AND until_time IS NOT NULL AND from_time<>until_time))
);
CREATE TABLE singbox_workforce.shifts (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  period_id bigint NOT NULL REFERENCES singbox_workforce.periods(id),
  employee_id bigint NOT NULL REFERENCES singbox_workforce.employees(id),
  starts_at timestamptz NOT NULL, ends_at timestamptz NOT NULL,
  label text CHECK(length(label)<=120), note text CHECK(length(note)<=500),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK (ends_at>starts_at AND ends_at<=starts_at+interval '24 hours')
);
CREATE INDEX workforce_shifts_period_idx ON singbox_workforce.shifts(period_id, starts_at);
CREATE INDEX workforce_shifts_employee_idx ON singbox_workforce.shifts(employee_id, starts_at);
-- Julkaisu on erillinen tilannekuva: luonnoksen muokkaus ei vuoda työntekijälle.
CREATE TABLE singbox_workforce.published_shifts (
  period_id bigint NOT NULL REFERENCES singbox_workforce.periods(id),
  shift_id bigint NOT NULL,
  employee_id bigint NOT NULL REFERENCES singbox_workforce.employees(id),
  starts_at timestamptz NOT NULL, ends_at timestamptz NOT NULL,
  label text, note text,
  PRIMARY KEY(period_id,shift_id)
);
CREATE INDEX workforce_published_employee_idx ON singbox_workforce.published_shifts(employee_id, starts_at);
ALTER TABLE singbox_workforce.employees ENABLE ROW LEVEL SECURITY;
ALTER TABLE singbox_workforce.periods ENABLE ROW LEVEL SECURITY;
ALTER TABLE singbox_workforce.preferences ENABLE ROW LEVEL SECURITY;
ALTER TABLE singbox_workforce.shifts ENABLE ROW LEVEL SECURITY;
ALTER TABLE singbox_workforce.published_shifts ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON ALL TABLES IN SCHEMA singbox_workforce FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON ALL SEQUENCES IN SCHEMA singbox_workforce FROM PUBLIC, anon, authenticated, service_role;
COMMENT ON SCHEMA singbox_workforce IS 'SiNG BOX – henkilöstö, työvuorotoiveet, luonnokset ja julkaistu työvuorolista. Ei exposed schemas -listalle.';

CREATE FUNCTION singbox_workforce.require_employee()
RETURNS bigint LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
DECLARE v_id bigint;
BEGIN
  SELECT id INTO v_id FROM singbox_workforce.employees WHERE auth_user_id=auth.uid() AND active;
  IF v_id IS NULL THEN RAISE EXCEPTION 'Sinulla ei ole aktiivista työntekijätunnusta.' USING ERRCODE='42501'; END IF;
  RETURN v_id;
END $$;
CREATE FUNCTION singbox_workforce.admin_view()
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
BEGIN
  PERFORM singbox_management.require_admin();
  RETURN jsonb_build_object(
    'employees',(SELECT coalesce(jsonb_agg(jsonb_build_object('id',id,'name',name,'email',email,'active',active,'linked',auth_user_id IS NOT NULL,'invite_expires_at',invite_expires_at) ORDER BY active DESC,name,id),'[]') FROM singbox_workforce.employees),
    'periods',(SELECT coalesce(jsonb_agg(to_jsonb(p) ORDER BY starts_on DESC),'[]') FROM singbox_workforce.periods p),
    'preferences',(SELECT coalesce(jsonb_agg(to_jsonb(p) ORDER BY pref_date,employee_id),'[]') FROM singbox_workforce.preferences p),
    'shifts',(SELECT coalesce(jsonb_agg(to_jsonb(s) ORDER BY starts_at,employee_id),'[]') FROM singbox_workforce.shifts s)
  );
END $$;
CREATE FUNCTION singbox_workforce.employee_view()
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
DECLARE v_employee bigint:=singbox_workforce.require_employee();
BEGIN
  RETURN jsonb_build_object(
    'employee',(SELECT jsonb_build_object('id',id,'name',name) FROM singbox_workforce.employees WHERE id=v_employee),
    'periods',(SELECT coalesce(jsonb_agg(jsonb_build_object('id',id,'starts_on',starts_on,'ends_on',ends_on,'preference_deadline',preference_deadline,'published_at',published_at) ORDER BY starts_on DESC),'[]') FROM singbox_workforce.periods),
    'preferences',(SELECT coalesce(jsonb_agg(to_jsonb(p) ORDER BY pref_date),'[]') FROM singbox_workforce.preferences p WHERE employee_id=v_employee),
    'shifts',(SELECT coalesce(jsonb_agg(to_jsonb(s) ORDER BY starts_at),'[]') FROM singbox_workforce.published_shifts s WHERE employee_id=v_employee)
  );
END $$;

CREATE FUNCTION singbox_workforce.admin_action(p_action text,p_payload jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE
 v_actor uuid:=singbox_management.require_admin();
 v_id bigint; v_employee bigint; v_period bigint; v_code text; v_name text; v_email text;
 v_start_date date; v_end_date date; v_deadline timestamptz; v_start timestamptz; v_end timestamptz;
 v_p singbox_workforce.periods%ROWTYPE; v_s singbox_workforce.shifts%ROWTYPE;
 v_e singbox_workforce.employees%ROWTYPE; v_count integer; v_result jsonb; v_entity text; v_audit_action text:='update';
BEGIN
 IF jsonb_typeof(p_payload) IS DISTINCT FROM 'object' THEN RAISE EXCEPTION 'Virheelliset tiedot.' USING ERRCODE='22023'; END IF;
 CASE p_action
 WHEN 'employee_create' THEN
   v_name:=btrim(p_payload->>'name');v_email:=lower(btrim(p_payload->>'email'));
   IF v_name IS NULL OR length(v_name) NOT BETWEEN 1 AND 120 OR v_email IS NULL OR length(v_email)>254 OR v_email !~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$' THEN
     RAISE EXCEPTION 'Anna työntekijän nimi ja kelvollinen sähköpostiosoite.' USING ERRCODE='22023'; END IF;
   v_code:=encode(extensions.gen_random_bytes(18),'hex');
   INSERT INTO singbox_workforce.employees(name,email,invite_hash,invite_expires_at)
     VALUES(v_name,v_email,extensions.digest(v_code,'sha256'),now()+interval '7 days') RETURNING * INTO v_e;
   v_id:=v_e.id;v_entity:='workforce_employees';v_audit_action:='insert';
   v_result:=jsonb_build_object('id',v_id,'name',v_e.name,'email',v_e.email,'invite_code',v_code,'expires_at',v_e.invite_expires_at);
 WHEN 'employee_invite' THEN
   v_id:=(p_payload->>'id')::bigint;
   SELECT * INTO v_e FROM singbox_workforce.employees WHERE id=v_id FOR UPDATE;
   IF NOT FOUND OR NOT v_e.active OR v_e.auth_user_id IS NOT NULL THEN RAISE EXCEPTION 'Uusi kutsu voidaan luoda vain aktiiviselle työntekijälle, jonka tunnusta ei ole vielä liitetty.' USING ERRCODE='22023'; END IF;
   v_code:=encode(extensions.gen_random_bytes(18),'hex');
   UPDATE singbox_workforce.employees SET invite_hash=extensions.digest(v_code,'sha256'),invite_expires_at=now()+interval '7 days',claim_nonce=NULL,claim_expires_at=NULL WHERE id=v_id RETURNING * INTO v_e;
   v_entity:='workforce_employees';v_result:=jsonb_build_object('id',v_id,'name',v_e.name,'email',v_e.email,'invite_code',v_code,'expires_at',v_e.invite_expires_at);
 WHEN 'employee_active' THEN
   v_id:=(p_payload->>'id')::bigint;
   IF jsonb_typeof(p_payload->'active') IS DISTINCT FROM 'boolean' THEN RAISE EXCEPTION 'Virheellinen tila.' USING ERRCODE='22023'; END IF;
   UPDATE singbox_workforce.employees SET active=(p_payload->>'active')::boolean,
     invite_hash=NULL,invite_expires_at=NULL,claim_nonce=NULL,claim_expires_at=NULL WHERE id=v_id RETURNING * INTO v_e;
   IF NOT FOUND THEN RAISE EXCEPTION 'Työntekijää ei löydy.' USING ERRCODE='P0002'; END IF;
   v_entity:='workforce_employees';v_result:=jsonb_build_object('id',v_id,'active',v_e.active);
 WHEN 'period_create' THEN
   v_start_date:=(p_payload->>'starts_on')::date;v_end_date:=(p_payload->>'ends_on')::date;
   v_deadline:=(p_payload->>'deadline_local')::timestamp AT TIME ZONE 'Europe/Helsinki';
   IF v_start_date IS NULL OR v_end_date IS NULL OR v_deadline IS NULL OR v_end_date<v_start_date OR v_end_date-v_start_date>41 OR v_deadline>=(v_start_date::timestamp AT TIME ZONE 'Europe/Helsinki') THEN
     RAISE EXCEPTION 'Jakson tulee olla 1–42 päivää ja toiveiden määräajan ennen jakson alkua.' USING ERRCODE='22023'; END IF;
   PERFORM pg_advisory_xact_lock(hashtextextended('singbox-workforce-periods',0));
   IF EXISTS(SELECT 1 FROM singbox_workforce.periods WHERE starts_on<=v_end_date AND ends_on>=v_start_date) THEN RAISE EXCEPTION 'Jakso menee päällekkäin olemassa olevan jakson kanssa.' USING ERRCODE='22023'; END IF;
   INSERT INTO singbox_workforce.periods(starts_on,ends_on,preference_deadline) VALUES(v_start_date,v_end_date,v_deadline) RETURNING id INTO v_id;
   v_entity:='workforce_periods';v_audit_action:='insert';v_result:=jsonb_build_object('id',v_id);
 WHEN 'period_deadline' THEN
   v_id:=(p_payload->>'id')::bigint;v_deadline:=(p_payload->>'deadline_local')::timestamp AT TIME ZONE 'Europe/Helsinki';
   SELECT * INTO v_p FROM singbox_workforce.periods WHERE id=v_id FOR UPDATE;
   IF NOT FOUND OR v_p.published_at IS NOT NULL OR v_deadline IS NULL OR v_deadline>=(v_p.starts_on::timestamp AT TIME ZONE 'Europe/Helsinki') THEN RAISE EXCEPTION 'Tarkista määräaika. Julkaistun jakson toiveaikaa ei voi muuttaa.' USING ERRCODE='22023'; END IF;
   UPDATE singbox_workforce.periods SET preference_deadline=v_deadline WHERE id=v_id;
   v_entity:='workforce_periods';v_result:=jsonb_build_object('id',v_id);
 WHEN 'shift_save' THEN
   v_id:=(p_payload->>'id')::bigint;v_period:=(p_payload->>'period_id')::bigint;v_employee:=(p_payload->>'employee_id')::bigint;
   v_start:=(p_payload->>'start_local')::timestamp AT TIME ZONE 'Europe/Helsinki';v_end:=(p_payload->>'end_local')::timestamp AT TIME ZONE 'Europe/Helsinki';
   SELECT * INTO v_p FROM singbox_workforce.periods WHERE id=v_period FOR UPDATE;
   IF NOT FOUND THEN RAISE EXCEPTION 'Jaksoa ei löydy.' USING ERRCODE='P0002'; END IF;
   IF v_start IS NULL OR v_end IS NULL OR v_end<=v_start OR v_end>v_start+interval '24 hours'
      OR (v_start AT TIME ZONE 'Europe/Helsinki')::date NOT BETWEEN v_p.starts_on AND v_p.ends_on THEN RAISE EXCEPTION 'Tarkista vuoron päivämäärä ja alku- sekä loppuaika.' USING ERRCODE='22023'; END IF;
   IF NOT EXISTS(SELECT 1 FROM singbox_workforce.employees WHERE id=v_employee AND active) THEN RAISE EXCEPTION 'Valitse aktiivinen työntekijä.' USING ERRCODE='22023'; END IF;
   IF length(p_payload->>'label')>120 OR length(p_payload->>'note')>500 THEN RAISE EXCEPTION 'Teksti on liian pitkä.' USING ERRCODE='22023'; END IF;
   PERFORM pg_advisory_xact_lock(hashtextextended('singbox-workforce-employee:'||v_employee,0));
   IF EXISTS(SELECT 1 FROM singbox_workforce.shifts WHERE employee_id=v_employee AND id IS DISTINCT FROM v_id AND starts_at<v_end AND ends_at>v_start) THEN RAISE EXCEPTION 'Työntekijällä on jo päällekkäinen vuoro.' USING ERRCODE='22023'; END IF;
   IF v_id IS NOT NULL THEN
     SELECT * INTO v_s FROM singbox_workforce.shifts WHERE id=v_id AND period_id=v_period FOR UPDATE;
     IF NOT FOUND OR (p_payload->>'expected_updated_at')::timestamptz IS DISTINCT FROM v_s.updated_at THEN RAISE EXCEPTION 'Vuoroa on muutettu. Päivitä lista.' USING ERRCODE='40001'; END IF;
     UPDATE singbox_workforce.shifts SET employee_id=v_employee,starts_at=v_start,ends_at=v_end,label=nullif(btrim(p_payload->>'label'),''),note=nullif(btrim(p_payload->>'note'),''),updated_at=clock_timestamp() WHERE id=v_id;
   ELSE
     INSERT INTO singbox_workforce.shifts(period_id,employee_id,starts_at,ends_at,label,note) VALUES(v_period,v_employee,v_start,v_end,nullif(btrim(p_payload->>'label'),''),nullif(btrim(p_payload->>'note'),'')) RETURNING id INTO v_id;
     v_audit_action:='insert';
   END IF;
   UPDATE singbox_workforce.periods SET draft_version=draft_version+1 WHERE id=v_period;
   v_entity:='workforce_shifts';v_result:=jsonb_build_object('id',v_id);
 WHEN 'shift_delete' THEN
   v_id:=(p_payload->>'id')::bigint;v_period:=(p_payload->>'period_id')::bigint;
   PERFORM 1 FROM singbox_workforce.periods WHERE id=v_period FOR UPDATE;
   SELECT * INTO v_s FROM singbox_workforce.shifts WHERE id=v_id AND period_id=v_period FOR UPDATE;
   IF NOT FOUND OR (p_payload->>'expected_updated_at')::timestamptz IS DISTINCT FROM v_s.updated_at THEN RAISE EXCEPTION 'Vuoroa on muutettu. Päivitä lista.' USING ERRCODE='40001'; END IF;
   DELETE FROM singbox_workforce.shifts WHERE id=v_id;
   UPDATE singbox_workforce.periods SET draft_version=draft_version+1 WHERE id=v_period;
   v_entity:='workforce_shifts';v_audit_action:='delete';v_result:=jsonb_build_object('id',v_id);
 WHEN 'publish' THEN
   v_id:=(p_payload->>'id')::bigint;
   SELECT * INTO v_p FROM singbox_workforce.periods WHERE id=v_id FOR UPDATE;
   IF NOT FOUND OR (p_payload->>'expected_version')::int IS DISTINCT FROM v_p.draft_version THEN RAISE EXCEPTION 'Luonnos on muuttunut. Päivitä lista ennen julkaisua.' USING ERRCODE='40001'; END IF;
   IF EXISTS(SELECT 1 FROM singbox_workforce.shifts s JOIN singbox_workforce.employees e ON e.id=s.employee_id WHERE s.period_id=v_id AND NOT e.active) THEN RAISE EXCEPTION 'Luonnoksessa on poistettu käytöstä olevan työntekijän vuoroja. Muokkaa ne ennen julkaisua.' USING ERRCODE='22023'; END IF;
   DELETE FROM singbox_workforce.published_shifts WHERE period_id=v_id;
   INSERT INTO singbox_workforce.published_shifts(period_id,shift_id,employee_id,starts_at,ends_at,label,note)
     SELECT period_id,id,employee_id,starts_at,ends_at,label,note FROM singbox_workforce.shifts WHERE period_id=v_id;
   GET DIAGNOSTICS v_count=ROW_COUNT;
   UPDATE singbox_workforce.periods SET published_version=draft_version,published_at=now() WHERE id=v_id;
   v_entity:='workforce_periods';v_result:=jsonb_build_object('id',v_id,'published_count',v_count);
 ELSE RAISE EXCEPTION 'Tuntematon toiminto.' USING ERRCODE='22023';
 END CASE;
 -- Loki ei sisällä työntekijän nimeä, sähköpostia, kutsukoodia tai toivetta.
 INSERT INTO singbox_management.audit_log(actor_id,entity,row_id,action,after_value)
   VALUES(v_actor,v_entity,v_id,v_audit_action,jsonb_build_object('operation',p_action));
 RETURN v_result;
END $$;

CREATE FUNCTION singbox_workforce.preference_save(p_period_id bigint,p_date date,p_kind text,p_from time,p_until time,p_note text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE v_employee bigint:=singbox_workforce.require_employee();v_period singbox_workforce.periods%ROWTYPE;
BEGIN
 SELECT * INTO v_period FROM singbox_workforce.periods WHERE id=p_period_id FOR UPDATE;
 IF NOT FOUND OR v_period.published_at IS NOT NULL OR now()>=v_period.preference_deadline THEN RAISE EXCEPTION 'Työvuorotoiveiden ilmoitusaika on päättynyt.' USING ERRCODE='22023'; END IF;
 IF p_date IS NULL OR p_date NOT BETWEEN v_period.starts_on AND v_period.ends_on THEN RAISE EXCEPTION 'Päivä ei kuulu jaksoon.' USING ERRCODE='22023'; END IF;
 IF p_kind IS NULL THEN
   DELETE FROM singbox_workforce.preferences WHERE period_id=p_period_id AND employee_id=v_employee AND pref_date=p_date;
 ELSE
   IF p_kind NOT IN ('prefer','available','unavailable') OR (p_from IS NULL)<>(p_until IS NULL) OR (p_from IS NOT NULL AND p_from=p_until) OR length(p_note)>500 THEN RAISE EXCEPTION 'Tarkista toiveen tiedot. Anna molemmat kellonajat tai jätä molemmat tyhjiksi.' USING ERRCODE='22023'; END IF;
   INSERT INTO singbox_workforce.preferences(period_id,employee_id,pref_date,kind,from_time,until_time,note)
     VALUES(p_period_id,v_employee,p_date,p_kind,p_from,p_until,nullif(btrim(p_note),''))
     ON CONFLICT(period_id,employee_id,pref_date) DO UPDATE SET kind=excluded.kind,from_time=excluded.from_time,until_time=excluded.until_time,note=excluded.note,updated_at=clock_timestamp();
 END IF;
 RETURN jsonb_build_object('saved',true);
END $$;

-- Kutsu liittää olemassa olevan, tunnistetun Auth-käyttäjän vain omaan profiiliinsa.
CREATE FUNCTION singbox_workforce.claim_existing(p_code text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE v_uid uuid:=auth.uid();v_email text;v_e singbox_workforce.employees%ROWTYPE;
BEGIN
 IF v_uid IS NULL OR p_code IS NULL OR p_code !~ '^[0-9a-f]{36}$' THEN RAISE EXCEPTION 'Virheellinen kutsukoodi.' USING ERRCODE='22023'; END IF;
 SELECT lower(email) INTO v_email FROM auth.users WHERE id=v_uid AND email_confirmed_at IS NOT NULL;
 SELECT * INTO v_e FROM singbox_workforce.employees WHERE email=v_email AND active AND auth_user_id IS NULL
   AND invite_expires_at>now() AND invite_hash=extensions.digest(p_code,'sha256') FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Kutsu ei kelpaa, on vanhentunut tai kuuluu eri tunnukselle.' USING ERRCODE='42501'; END IF;
 UPDATE singbox_workforce.employees SET auth_user_id=v_uid,invite_hash=NULL,invite_expires_at=NULL,claim_nonce=NULL,claim_expires_at=NULL WHERE id=v_e.id;
 RETURN jsonb_build_object('linked',true);
END $$;
-- Vain palvelinrooli voi varata kutsun ja viimeistellä Auth-käyttäjän luonnin.
CREATE FUNCTION singbox_workforce.reserve_invite(p_email text,p_code text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE v_e singbox_workforce.employees%ROWTYPE;v_nonce uuid:=gen_random_uuid();
BEGIN
 IF p_email IS NULL OR p_code IS NULL OR p_code !~ '^[0-9a-f]{36}$' THEN RAISE EXCEPTION 'Kutsu ei kelpaa.' USING ERRCODE='42501'; END IF;
 SELECT * INTO v_e FROM singbox_workforce.employees WHERE email=lower(btrim(p_email)) AND active AND auth_user_id IS NULL
  AND invite_expires_at>now() AND invite_hash=extensions.digest(p_code,'sha256') FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Kutsu ei kelpaa tai on vanhentunut.' USING ERRCODE='42501'; END IF;
 IF EXISTS(SELECT 1 FROM auth.users WHERE lower(email)=v_e.email) THEN RETURN jsonb_build_object('existing_account',true); END IF;
 IF v_e.claim_expires_at>now() THEN RAISE EXCEPTION 'Kutsua käsitellään parhaillaan. Yritä hetken päästä.' USING ERRCODE='40001'; END IF;
 UPDATE singbox_workforce.employees SET claim_nonce=v_nonce,claim_expires_at=now()+interval '2 minutes' WHERE id=v_e.id;
 RETURN jsonb_build_object('id',v_e.id,'email',v_e.email,'nonce',v_nonce,'existing_account',false);
END $$;
CREATE FUNCTION singbox_workforce.finalize_invite(p_id bigint,p_nonce uuid,p_user uuid)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
BEGIN
 UPDATE singbox_workforce.employees e SET auth_user_id=p_user,invite_hash=NULL,invite_expires_at=NULL,claim_nonce=NULL,claim_expires_at=NULL
  WHERE e.id=p_id AND e.active AND e.auth_user_id IS NULL AND e.claim_nonce=p_nonce AND e.claim_expires_at>now() AND e.invite_expires_at>now()
   AND EXISTS(SELECT 1 FROM auth.users u WHERE u.id=p_user AND lower(u.email)=e.email AND u.email_confirmed_at IS NOT NULL);
 RETURN FOUND;
END $$;
CREATE FUNCTION singbox_workforce.release_invite(p_id bigint,p_nonce uuid)
RETURNS void LANGUAGE sql SECURITY DEFINER SET search_path='' AS $$
 UPDATE singbox_workforce.employees SET claim_nonce=NULL,claim_expires_at=NULL WHERE id=p_id AND claim_nonce=p_nonce;
$$;
REVOKE ALL ON ALL FUNCTIONS IN SCHEMA singbox_workforce FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION singbox_workforce.admin_view(),singbox_workforce.admin_action(text,jsonb),singbox_workforce.employee_view(),singbox_workforce.preference_save(bigint,date,text,time,time,text),singbox_workforce.claim_existing(text) TO authenticated;
GRANT EXECUTE ON FUNCTION singbox_workforce.reserve_invite(text,text),singbox_workforce.finalize_invite(bigint,uuid,uuid),singbox_workforce.release_invite(bigint,uuid) TO service_role;

-- Julkisen skeeman kääreet eivät käytä SECURITY DEFINER -oikeuksia.
CREATE FUNCTION public.singbox_workforce_admin_view() RETURNS jsonb LANGUAGE sql STABLE SECURITY INVOKER SET search_path='' AS $$ SELECT singbox_workforce.admin_view(); $$;
CREATE FUNCTION public.singbox_workforce_admin_action(p_action text,p_payload jsonb) RETURNS jsonb LANGUAGE sql SECURITY INVOKER SET search_path='' AS $$ SELECT singbox_workforce.admin_action(p_action,p_payload); $$;
CREATE FUNCTION public.singbox_workforce_employee_view() RETURNS jsonb LANGUAGE sql STABLE SECURITY INVOKER SET search_path='' AS $$ SELECT singbox_workforce.employee_view(); $$;
CREATE FUNCTION public.singbox_workforce_preference_save(p_period_id bigint,p_date date,p_kind text,p_from time,p_until time,p_note text) RETURNS jsonb LANGUAGE sql SECURITY INVOKER SET search_path='' AS $$ SELECT singbox_workforce.preference_save(p_period_id,p_date,p_kind,p_from,p_until,p_note); $$;
CREATE FUNCTION public.singbox_workforce_claim(p_code text) RETURNS jsonb LANGUAGE sql SECURITY INVOKER SET search_path='' AS $$ SELECT singbox_workforce.claim_existing(p_code); $$;
CREATE FUNCTION public.singbox_workforce_reserve_invite(p_email text,p_code text) RETURNS jsonb LANGUAGE sql SECURITY INVOKER SET search_path='' AS $$ SELECT singbox_workforce.reserve_invite(p_email,p_code); $$;
CREATE FUNCTION public.singbox_workforce_finalize_invite(p_id bigint,p_nonce uuid,p_user uuid) RETURNS boolean LANGUAGE sql SECURITY INVOKER SET search_path='' AS $$ SELECT singbox_workforce.finalize_invite(p_id,p_nonce,p_user); $$;
CREATE FUNCTION public.singbox_workforce_release_invite(p_id bigint,p_nonce uuid) RETURNS void LANGUAGE sql SECURITY INVOKER SET search_path='' AS $$ SELECT singbox_workforce.release_invite(p_id,p_nonce); $$;
REVOKE ALL ON FUNCTION public.singbox_workforce_admin_view(),public.singbox_workforce_admin_action(text,jsonb),public.singbox_workforce_employee_view(),public.singbox_workforce_preference_save(bigint,date,text,time,time,text),public.singbox_workforce_claim(text),public.singbox_workforce_reserve_invite(text,text),public.singbox_workforce_finalize_invite(bigint,uuid,uuid),public.singbox_workforce_release_invite(bigint,uuid) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.singbox_workforce_admin_view(),public.singbox_workforce_admin_action(text,jsonb),public.singbox_workforce_employee_view(),public.singbox_workforce_preference_save(bigint,date,text,time,time,text),public.singbox_workforce_claim(text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.singbox_workforce_reserve_invite(text,text),public.singbox_workforce_finalize_invite(bigint,uuid,uuid),public.singbox_workforce_release_invite(bigint,uuid) TO service_role;
NOTIFY pgrst,'reload schema';
