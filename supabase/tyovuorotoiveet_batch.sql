-- Tallenna työntekijän yhden jakson muuttuneet toiveet atomisesti yhdellä painalluksella.
CREATE FUNCTION singbox_workforce.preferences_save_batch(p_period_id bigint,p_items jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE v_row jsonb;v_count int:=0;
BEGIN
 PERFORM singbox_workforce.require_employee();
 IF jsonb_typeof(p_items) IS DISTINCT FROM 'array' OR jsonb_array_length(p_items)>42
    OR EXISTS(SELECT 1 FROM jsonb_array_elements(p_items) x WHERE jsonb_typeof(x) IS DISTINCT FROM 'object' OR x->>'date' IS NULL)
    OR (SELECT count(DISTINCT x->>'date') FROM jsonb_array_elements(p_items) x)<>jsonb_array_length(p_items) THEN
   RAISE EXCEPTION 'Tarkista työvuorotoiveiden päivät.' USING ERRCODE='22023';
 END IF;
 FOR v_row IN SELECT value FROM jsonb_array_elements(p_items) LOOP
   PERFORM singbox_workforce.preference_save(p_period_id,(v_row->>'date')::date,v_row->>'kind',
      (v_row->>'from')::time,(v_row->>'until')::time,v_row->>'note');
   v_count:=v_count+1;
 END LOOP;
 RETURN jsonb_build_object('saved',v_count);
END $$;
REVOKE ALL ON FUNCTION singbox_workforce.preferences_save_batch(bigint,jsonb) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION singbox_workforce.preferences_save_batch(bigint,jsonb) TO authenticated;
CREATE FUNCTION public.singbox_workforce_preferences_save_batch(p_period_id bigint,p_items jsonb)
RETURNS jsonb LANGUAGE sql SECURITY INVOKER SET search_path='' AS $$
 SELECT singbox_workforce.preferences_save_batch(p_period_id,p_items);
$$;
REVOKE ALL ON FUNCTION public.singbox_workforce_preferences_save_batch(bigint,jsonb) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.singbox_workforce_preferences_save_batch(bigint,jsonb) TO authenticated;
NOTIFY pgrst,'reload schema';
