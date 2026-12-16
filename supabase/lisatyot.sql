-- Lisätyö on toteutunut, erikseen vahvistettava työaika – ei työvuoroluonnoksen osa.
CREATE TABLE singbox_workforce.extra_work (
 id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
 employee_id bigint NOT NULL REFERENCES singbox_workforce.employees(id),
 starts_at timestamptz NOT NULL, ends_at timestamptz NOT NULL,
 note text CHECK(length(note)<=500),
 status text NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','approved','rejected','withdrawn')),
 review_note text CHECK(length(review_note)<=500),
 created_at timestamptz NOT NULL DEFAULT now(),
 reviewed_at timestamptz,
 CHECK(ends_at>starts_at AND ends_at<=starts_at+interval '24 hours'),
 CHECK((status='pending' AND reviewed_at IS NULL) OR (status<>'pending' AND reviewed_at IS NOT NULL))
);
CREATE INDEX workforce_extra_employee_time_idx ON singbox_workforce.extra_work(employee_id,starts_at);
CREATE INDEX workforce_extra_pending_idx ON singbox_workforce.extra_work(created_at) WHERE status='pending';
ALTER TABLE singbox_workforce.extra_work ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE singbox_workforce.extra_work FROM PUBLIC,anon,authenticated,service_role;
REVOKE ALL ON SEQUENCE singbox_workforce.extra_work_id_seq FROM PUBLIC,anon,authenticated,service_role;

-- Käytetään samaa työntekijäkohtaista transaktiolukkoa kuin työvuoron luonnoksen tallennuksessa.
-- Näin vahvistettu lisätyö ei voi myöhemmin mennä päällekkäin työvuoron kanssa.
CREATE FUNCTION singbox_workforce.check_shift_extra_overlap()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
BEGIN
 PERFORM pg_advisory_xact_lock(hashtextextended('singbox-workforce-employee:'||NEW.employee_id,0));
 IF EXISTS(SELECT 1 FROM singbox_workforce.extra_work x WHERE x.employee_id=NEW.employee_id AND x.status='approved'
       AND x.starts_at<NEW.ends_at AND x.ends_at>NEW.starts_at) THEN
  RAISE EXCEPTION 'Vuoro menee päällekkäin vahvistetun lisätyön kanssa. Tarkista lisätyö.' USING ERRCODE='22023';
 END IF;
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION singbox_workforce.check_shift_extra_overlap() FROM PUBLIC,anon,authenticated,service_role;
CREATE TRIGGER workforce_extra_overlap_draft BEFORE INSERT OR UPDATE OF employee_id,starts_at,ends_at ON singbox_workforce.shifts
 FOR EACH ROW EXECUTE FUNCTION singbox_workforce.check_shift_extra_overlap();
CREATE TRIGGER workforce_extra_overlap_published BEFORE INSERT OR UPDATE OF employee_id,starts_at,ends_at ON singbox_workforce.published_shifts
 FOR EACH ROW EXECUTE FUNCTION singbox_workforce.check_shift_extra_overlap();

CREATE FUNCTION singbox_workforce.extra_submit(p_start_local text,p_end_local text,p_note text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE v_employee bigint:=singbox_workforce.require_employee();v_start timestamptz;v_end timestamptz;v_id bigint;
BEGIN
 IF p_start_local IS NULL OR p_end_local IS NULL OR p_start_local !~ '^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$' OR p_end_local !~ '^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$'
    OR length(p_note)>500 THEN RAISE EXCEPTION 'Tarkista lisätyön tiedot.' USING ERRCODE='22023'; END IF;
 v_start:=p_start_local::timestamp AT TIME ZONE 'Europe/Helsinki';v_end:=p_end_local::timestamp AT TIME ZONE 'Europe/Helsinki';
 IF v_end<=v_start OR v_end>v_start+interval '24 hours' OR v_end>now()
    OR (v_start AT TIME ZONE 'Europe/Helsinki') IS DISTINCT FROM p_start_local::timestamp
    OR (v_end AT TIME ZONE 'Europe/Helsinki') IS DISTINCT FROM p_end_local::timestamp THEN
    RAISE EXCEPTION 'Ilmoita jo päättynyt lisätyö, jonka alku- ja loppuaika ovat oikein (enintään 24 h).' USING ERRCODE='22023'; END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended('singbox-workforce-employee:'||v_employee,0));
 IF NOT EXISTS(SELECT 1 FROM singbox_workforce.employees WHERE id=v_employee AND active AND auth_user_id=auth.uid()) THEN
  RAISE EXCEPTION 'Työntekijätunnus ei ole aktiivinen.' USING ERRCODE='42501'; END IF;
 IF EXISTS(SELECT 1 FROM singbox_workforce.published_shifts s WHERE s.employee_id=v_employee AND s.starts_at<v_end AND s.ends_at>v_start) THEN
  RAISE EXCEPTION 'Ilmoita vain varsinaisen julkaistun työvuoron ulkopuolinen lisätyö.' USING ERRCODE='22023'; END IF;
 IF EXISTS(SELECT 1 FROM singbox_workforce.extra_work x WHERE x.employee_id=v_employee AND x.status IN ('pending','approved') AND x.starts_at<v_end AND x.ends_at>v_start) THEN
  RAISE EXCEPTION 'Sinulla on jo samalle ajalle odottava tai vahvistettu lisätyö.' USING ERRCODE='22023'; END IF;
 INSERT INTO singbox_workforce.extra_work(employee_id,starts_at,ends_at,note)
 VALUES(v_employee,v_start,v_end,nullif(btrim(p_note),'')) RETURNING id INTO v_id;
 RETURN jsonb_build_object('id',v_id,'status','pending');
END $$;

CREATE FUNCTION singbox_workforce.extra_withdraw(p_id bigint)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE v_employee bigint:=singbox_workforce.require_employee();
BEGIN
 PERFORM pg_advisory_xact_lock(hashtextextended('singbox-workforce-employee:'||v_employee,0));
 UPDATE singbox_workforce.extra_work SET status='withdrawn',reviewed_at=clock_timestamp()
 WHERE id=p_id AND employee_id=v_employee AND status='pending';
 IF NOT FOUND THEN RAISE EXCEPTION 'Vain oman odottavan ilmoituksen voi perua.' USING ERRCODE='42501'; END IF;
 RETURN jsonb_build_object('id',p_id,'status','withdrawn');
END $$;

CREATE FUNCTION singbox_workforce.extra_review(p_id bigint,p_decision text,p_note text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE v_actor uuid:=singbox_management.require_admin();v_row singbox_workforce.extra_work%ROWTYPE;v_employee bigint;v_status text;
BEGIN
 IF p_decision IS NULL OR p_decision NOT IN ('approve','reject','revoke') OR length(p_note)>500
    OR (p_decision='revoke' AND nullif(btrim(p_note),'') IS NULL) THEN
   RAISE EXCEPTION 'Tarkista päätös ja mahdollinen perustelu.' USING ERRCODE='22023'; END IF;
 SELECT employee_id INTO v_employee FROM singbox_workforce.extra_work WHERE id=p_id;
 IF NOT FOUND THEN RAISE EXCEPTION 'Lisätyöilmoitusta ei löydy.' USING ERRCODE='P0002'; END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended('singbox-workforce-employee:'||v_employee,0));
 SELECT * INTO v_row FROM singbox_workforce.extra_work WHERE id=p_id FOR UPDATE;
 IF NOT FOUND OR (p_decision='revoke' AND v_row.status<>'approved') OR (p_decision<>'revoke' AND v_row.status<>'pending') THEN
   RAISE EXCEPTION 'Ilmoituksen tila on muuttunut. Päivitä näkymä.' USING ERRCODE='40001'; END IF;
 IF p_decision='approve' THEN
   IF EXISTS(SELECT 1 FROM singbox_workforce.shifts s WHERE s.employee_id=v_employee AND s.starts_at<v_row.ends_at AND s.ends_at>v_row.starts_at)
      OR EXISTS(SELECT 1 FROM singbox_workforce.published_shifts s WHERE s.employee_id=v_employee AND s.starts_at<v_row.ends_at AND s.ends_at>v_row.starts_at)
      OR EXISTS(SELECT 1 FROM singbox_workforce.extra_work x WHERE x.employee_id=v_employee AND x.id<>p_id AND x.status='approved' AND x.starts_at<v_row.ends_at AND x.ends_at>v_row.starts_at) THEN
       RAISE EXCEPTION 'Lisätyö on päällekkäinen työvuoron tai vahvistetun lisätyön kanssa. Tarkista työvuorolista.' USING ERRCODE='22023'; END IF;
   v_status:='approved';
 ELSE v_status:='rejected';
 END IF;
 UPDATE singbox_workforce.extra_work SET status=v_status,review_note=nullif(btrim(p_note),''),reviewed_at=clock_timestamp() WHERE id=p_id;
 INSERT INTO singbox_management.audit_log(actor_id,entity,row_id,action,before_value,after_value)
 VALUES(v_actor,'workforce_extra_work',p_id,'update',jsonb_build_object('status',v_row.status),jsonb_build_object('status',v_status,'operation',p_decision));
 RETURN jsonb_build_object('id',p_id,'status',v_status);
END $$;

-- Lisätyö näkyy työnantajalle kokonaisuudessaan ja työntekijälle vain omana.
CREATE OR REPLACE FUNCTION singbox_workforce.admin_view()
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
BEGIN
  PERFORM singbox_management.require_admin();
  RETURN jsonb_build_object(
    'employees',(SELECT coalesce(jsonb_agg(jsonb_build_object('id',id,'name',name,'email',email,'active',active,'linked',auth_user_id IS NOT NULL,'invite_expires_at',invite_expires_at) ORDER BY active DESC,name,id),'[]') FROM singbox_workforce.employees),
    'periods',(SELECT coalesce(jsonb_agg(to_jsonb(p) ORDER BY starts_on DESC),'[]') FROM singbox_workforce.periods p),
    'preferences',(SELECT coalesce(jsonb_agg(to_jsonb(p) ORDER BY pref_date,employee_id),'[]') FROM singbox_workforce.preferences p),
    'shifts',(SELECT coalesce(jsonb_agg(to_jsonb(s) ORDER BY starts_at,employee_id),'[]') FROM singbox_workforce.shifts s),
    'extra_work',(SELECT coalesce(jsonb_agg(to_jsonb(x) ORDER BY starts_at DESC,id DESC),'[]') FROM singbox_workforce.extra_work x)
  );
END $$;
CREATE OR REPLACE FUNCTION singbox_workforce.employee_view()
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
DECLARE v_employee bigint:=singbox_workforce.require_employee();
BEGIN
  RETURN jsonb_build_object(
    'employee',(SELECT jsonb_build_object('id',id,'name',name) FROM singbox_workforce.employees WHERE id=v_employee),
    'periods',(SELECT coalesce(jsonb_agg(jsonb_build_object('id',id,'starts_on',starts_on,'ends_on',ends_on,'preference_deadline',preference_deadline,'published_at',published_at) ORDER BY starts_on DESC),'[]') FROM singbox_workforce.periods),
    'preferences',(SELECT coalesce(jsonb_agg(to_jsonb(p) ORDER BY pref_date),'[]') FROM singbox_workforce.preferences p WHERE employee_id=v_employee),
    'shifts',(SELECT coalesce(jsonb_agg(to_jsonb(s) ORDER BY starts_at),'[]') FROM singbox_workforce.published_shifts s WHERE employee_id=v_employee),
    'extra_work',(SELECT coalesce(jsonb_agg(to_jsonb(x) ORDER BY starts_at DESC,id DESC),'[]') FROM singbox_workforce.extra_work x WHERE employee_id=v_employee)
  );
END $$;

REVOKE ALL ON FUNCTION singbox_workforce.extra_submit(text,text,text),singbox_workforce.extra_withdraw(bigint),singbox_workforce.extra_review(bigint,text,text) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION singbox_workforce.extra_submit(text,text,text),singbox_workforce.extra_withdraw(bigint),singbox_workforce.extra_review(bigint,text,text) TO authenticated;
CREATE FUNCTION public.singbox_workforce_extra_submit(p_start_local text,p_end_local text,p_note text)
RETURNS jsonb LANGUAGE sql SECURITY INVOKER SET search_path='' AS $$
 SELECT singbox_workforce.extra_submit(p_start_local,p_end_local,p_note);
$$;
CREATE FUNCTION public.singbox_workforce_extra_withdraw(p_id bigint)
RETURNS jsonb LANGUAGE sql SECURITY INVOKER SET search_path='' AS $$ SELECT singbox_workforce.extra_withdraw(p_id); $$;
CREATE FUNCTION public.singbox_workforce_extra_review(p_id bigint,p_decision text,p_note text)
RETURNS jsonb LANGUAGE sql SECURITY INVOKER SET search_path='' AS $$ SELECT singbox_workforce.extra_review(p_id,p_decision,p_note); $$;
REVOKE ALL ON FUNCTION public.singbox_workforce_extra_submit(text,text,text),public.singbox_workforce_extra_withdraw(bigint),public.singbox_workforce_extra_review(bigint,text,text) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.singbox_workforce_extra_submit(text,text,text),public.singbox_workforce_extra_withdraw(bigint),public.singbox_workforce_extra_review(bigint,text,text) TO authenticated;
NOTIFY pgrst,'reload schema';
