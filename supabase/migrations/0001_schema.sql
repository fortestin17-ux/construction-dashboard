-- 0001: Construction schema: sites and zones, workers and credentials, SWMS, equipment, incidents, documents, members, access requests, RLS

set check_function_bodies = off;
set search_path = public, extensions;



--
-- Name: _default_admin_on_signup(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public._default_admin_on_signup() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$

begin

  if lower(new.email) = any (select lower(e) from unnest(public._default_admins()) e) then

    insert into public.members (user_id, role) values (new.id, 'admin')

    on conflict (user_id) do update set role = 'admin';

  end if;

  return new;

end $$;


--
-- Name: _default_admins(); Type: FUNCTION; Schema: public; Owner: -
--

-- Emails that become admin on sign-up. Set before the first admin signs up:
--   alter database postgres set app.default_admins = 'owner@example.com,second@example.com';
CREATE FUNCTION public._default_admins() RETURNS text[]
    LANGUAGE sql STABLE
    SET search_path TO ''
    AS $$ select coalesce(string_to_array(nullif(current_setting('app.default_admins', true), ''), ','), array[]::text[]); $$;


--
-- Name: access_requests_list(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.access_requests_list() RETURNS TABLE(id uuid, email text, display_name text, created_at timestamp with time zone)
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$

begin

  if not public.is_admin() then raise exception 'permission denied: admin only' using errcode = '42501'; end if;

  return query select r.id, r.email, r.display_name, r.created_at

                 from public.access_requests r where r.status = 'pending' order by r.created_at;

end $$;


--
-- Name: approve_request(uuid, text); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.approve_request(p_id uuid, p_role text DEFAULT 'staff'::text) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$

declare v_uid uuid;

begin

  if not public.is_admin() then raise exception 'permission denied: admin only' using errcode = '42501'; end if;

  if p_role not in ('admin','manager','staff') then raise exception 'invalid role %', p_role; end if;

  select user_id into v_uid from public.access_requests where id = p_id and status = 'pending';

  if v_uid is null then raise exception 'no pending request %', p_id; end if;

  insert into public.members (user_id, role) values (v_uid, p_role)

    on conflict (user_id) do update set role = excluded.role;

  update public.access_requests set status = 'approved', decided_at = now(), decided_by = (select auth.uid()) where id = p_id;

end $$;


--
-- Name: get_my_access(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.get_my_access() RETURNS jsonb
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO ''
    AS $$

  select jsonb_build_object('userId', u.id, 'email', u.email, 'role', m.role, 'isMember', m.user_id is not null)

    from auth.users u left join public.members m on m.user_id = u.id

   where u.id = auth.uid();

$$;


--
-- Name: is_admin(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.is_admin() RETURNS boolean
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO ''
    AS $$

  select exists (select 1 from public.members where user_id = auth.uid() and role = 'admin');

$$;


--
-- Name: is_member(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.is_member() RETURNS boolean
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO ''
    AS $$ select exists (select 1 from public.members where user_id = auth.uid()); $$;


--
-- Name: reject_request(uuid); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.reject_request(p_id uuid) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$

begin

  if not public.is_admin() then raise exception 'permission denied: admin only' using errcode = '42501'; end if;

  update public.access_requests set status = 'rejected', decided_at = now(), decided_by = (select auth.uid())

   where id = p_id and status = 'pending';

end $$;


--
-- Name: remove_member(text); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.remove_member(p_email text) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$

declare v_id uuid;

begin

  if auth.uid() is not null and not public.is_admin() then raise exception 'admin only'; end if;

  select id into v_id from auth.users where lower(email) = lower(trim(p_email)) limit 1;

  if v_id is null then raise exception 'no account %', p_email; end if;

  if exists (select 1 from public.members where user_id = v_id and role = 'admin')

     and (select count(*) from public.members where role = 'admin') <= 1 then

    raise exception 'cannot remove the last admin';

  end if;

  delete from public.members where user_id = v_id;

end $$;


--
-- Name: request_access(text); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.request_access(p_name text DEFAULT ''::text) RETURNS text
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$

declare v_uid uuid := (select auth.uid()); v_email text; v_name text;

begin

  if v_uid is null then raise exception 'not authenticated' using errcode = '28000'; end if;

  if exists (select 1 from public.members where user_id = v_uid) then return 'member'; end if;

  select u.email,

         coalesce(nullif(trim(p_name), ''),

                  nullif(trim(u.raw_user_meta_data ->> 'full_name'), ''),

                  nullif(trim(u.raw_user_meta_data ->> 'name'), ''),

                  split_part(u.email, '@', 1))

    into v_email, v_name from auth.users u where u.id = v_uid;

  insert into public.access_requests (user_id, email, display_name, status)

  values (v_uid, coalesce(v_email, ''), coalesce(v_name, ''), 'pending')

  on conflict (user_id) do update

     set status = 'pending', decided_at = null, decided_by = null,

         email = excluded.email, display_name = excluded.display_name, created_at = now();

  return 'pending';

end $$;


--
-- Name: set_member(text, text); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.set_member(p_email text, p_role text DEFAULT 'staff'::text) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$

declare v_id uuid;

begin

  if auth.uid() is not null and not public.is_admin() then raise exception 'admin only'; end if;

  if p_role not in ('admin','manager','staff') then raise exception 'invalid role %', p_role; end if;

  select id into v_id from auth.users where lower(email) = lower(trim(p_email)) limit 1;

  if v_id is null then raise exception 'no account % (they must sign in once first)', p_email; end if;

  if p_role <> 'admin' and exists (select 1 from public.members where user_id = v_id and role = 'admin')

     and (select count(*) from public.members where role = 'admin') <= 1 then

    raise exception 'cannot demote the last admin';

  end if;

  insert into public.members (user_id, role) values (v_id, p_role)

  on conflict (user_id) do update set role = excluded.role;

end $$;


--
-- Name: set_updated_at(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.set_updated_at() RETURNS trigger
    LANGUAGE plpgsql
    AS $$

begin

  new.updated_at := now();

  new.updated_by := coalesce(auth.uid(), new.updated_by);

  return new;

end;

$$;




--
-- Name: access_requests; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.access_requests (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    user_id uuid NOT NULL,
    email text NOT NULL,
    display_name text DEFAULT ''::text NOT NULL,
    status text DEFAULT 'pending'::text NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    decided_at timestamp with time zone,
    decided_by uuid,
    CONSTRAINT access_requests_status_check CHECK ((status = ANY (ARRAY['pending'::text, 'approved'::text, 'rejected'::text])))
);


--
-- Name: app_state; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.app_state (
    workspace text NOT NULL,
    data jsonb DEFAULT '{}'::jsonb NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_by uuid
);


--
-- Name: audit_log; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.audit_log (
    id bigint NOT NULL,
    workspace text NOT NULL,
    category text NOT NULL,
    action text NOT NULL,
    message text,
    at timestamp with time zone DEFAULT now() NOT NULL,
    actor uuid
);


--
-- Name: audit_log_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.audit_log_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: audit_log_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.audit_log_id_seq OWNED BY public.audit_log.id;


--
-- Name: certificate_files; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.certificate_files (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    credential_id uuid NOT NULL,
    storage_path text NOT NULL,
    original_name text NOT NULL,
    mime_type text,
    byte_size bigint,
    uploaded_at timestamp with time zone DEFAULT now() NOT NULL,
    uploaded_by uuid,
    deleted_at timestamp with time zone
);


--
-- Name: credentials; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.credentials (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    code text NOT NULL,
    worker_id uuid NOT NULL,
    credential_code text NOT NULL,
    issued date,
    expires date,
    validity_years smallint,
    notes text,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    deleted_at timestamp with time zone,
    created_by uuid,
    updated_by uuid
);


--
-- Name: document_attachments; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.document_attachments (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    entity_type text NOT NULL,
    entity_id text NOT NULL,
    storage_path text NOT NULL,
    original_name text NOT NULL,
    mime_type text,
    byte_size bigint,
    uploaded_at timestamp with time zone DEFAULT now() NOT NULL,
    uploaded_by uuid DEFAULT auth.uid(),
    deleted_at timestamp with time zone,
    CONSTRAINT document_attachments_byte_size_check CHECK (((byte_size IS NULL) OR (byte_size >= 0))),
    CONSTRAINT document_attachments_entity_type_check CHECK ((entity_type = ANY (ARRAY['site'::text, 'zone'::text, 'swms'::text, 'equipment'::text, 'incident'::text, 'contract'::text, 'credential'::text])))
);


--
-- Name: equipment; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.equipment (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    code text NOT NULL,
    equipment_type text NOT NULL,
    serial text,
    site_id uuid,
    last_inspection date,
    next_inspection date,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    deleted_at timestamp with time zone,
    created_by uuid,
    updated_by uuid
);


--
-- Name: members; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.members (
    user_id uuid NOT NULL,
    role text DEFAULT 'staff'::text NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT members_role_check CHECK ((role = ANY (ARRAY['admin'::text, 'manager'::text, 'staff'::text])))
);


--
-- Name: sites; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.sites (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    code text NOT NULL,
    name text NOT NULL,
    address text,
    manager text,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    deleted_at timestamp with time zone,
    created_by uuid,
    updated_by uuid
);


--
-- Name: swms; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.swms (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    code text NOT NULL,
    category text NOT NULL,
    site_id uuid,
    signed_by text,
    signed_at date,
    expires_at date,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    deleted_at timestamp with time zone,
    created_by uuid,
    updated_by uuid
);


--
-- Name: workers; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.workers (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    code text NOT NULL,
    name text NOT NULL,
    role text,
    active boolean DEFAULT true NOT NULL,
    phone text,
    email text,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    deleted_at timestamp with time zone,
    created_by uuid,
    updated_by uuid
);


--
-- Name: zones; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.zones (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    code text NOT NULL,
    site_id uuid NOT NULL,
    name text NOT NULL,
    high_risk boolean DEFAULT false NOT NULL,
    swms_codes text[] DEFAULT '{}'::text[] NOT NULL,
    equipment_codes text[] DEFAULT '{}'::text[] NOT NULL,
    worker_codes text[] DEFAULT '{}'::text[] NOT NULL,
    locked boolean DEFAULT false NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    deleted_at timestamp with time zone,
    created_by uuid,
    updated_by uuid
);


--
-- Name: audit_log id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.audit_log ALTER COLUMN id SET DEFAULT nextval('public.audit_log_id_seq'::regclass);


--
-- Name: access_requests access_requests_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.access_requests
    ADD CONSTRAINT access_requests_pkey PRIMARY KEY (id);


--
-- Name: access_requests access_requests_user_id_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.access_requests
    ADD CONSTRAINT access_requests_user_id_key UNIQUE (user_id);


--
-- Name: app_state app_state_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.app_state
    ADD CONSTRAINT app_state_pkey PRIMARY KEY (workspace);


--
-- Name: audit_log audit_log_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.audit_log
    ADD CONSTRAINT audit_log_pkey PRIMARY KEY (id);


--
-- Name: certificate_files certificate_files_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.certificate_files
    ADD CONSTRAINT certificate_files_pkey PRIMARY KEY (id);


--
-- Name: credentials credentials_code_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.credentials
    ADD CONSTRAINT credentials_code_key UNIQUE (code);


--
-- Name: credentials credentials_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.credentials
    ADD CONSTRAINT credentials_pkey PRIMARY KEY (id);


--
-- Name: credentials credentials_worker_id_credential_code_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.credentials
    ADD CONSTRAINT credentials_worker_id_credential_code_key UNIQUE (worker_id, credential_code);


--
-- Name: document_attachments document_attachments_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.document_attachments
    ADD CONSTRAINT document_attachments_pkey PRIMARY KEY (id);


--
-- Name: document_attachments document_attachments_storage_path_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.document_attachments
    ADD CONSTRAINT document_attachments_storage_path_key UNIQUE (storage_path);


--
-- Name: equipment equipment_code_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.equipment
    ADD CONSTRAINT equipment_code_key UNIQUE (code);


--
-- Name: equipment equipment_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.equipment
    ADD CONSTRAINT equipment_pkey PRIMARY KEY (id);


--
-- Name: members members_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.members
    ADD CONSTRAINT members_pkey PRIMARY KEY (user_id);


--
-- Name: sites sites_code_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.sites
    ADD CONSTRAINT sites_code_key UNIQUE (code);


--
-- Name: sites sites_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.sites
    ADD CONSTRAINT sites_pkey PRIMARY KEY (id);


--
-- Name: swms swms_code_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.swms
    ADD CONSTRAINT swms_code_key UNIQUE (code);


--
-- Name: swms swms_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.swms
    ADD CONSTRAINT swms_pkey PRIMARY KEY (id);


--
-- Name: workers workers_code_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.workers
    ADD CONSTRAINT workers_code_key UNIQUE (code);


--
-- Name: workers workers_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.workers
    ADD CONSTRAINT workers_pkey PRIMARY KEY (id);


--
-- Name: zones zones_code_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.zones
    ADD CONSTRAINT zones_code_key UNIQUE (code);


--
-- Name: zones zones_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.zones
    ADD CONSTRAINT zones_pkey PRIMARY KEY (id);


--
-- Name: audit_log_workspace_at_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX audit_log_workspace_at_idx ON public.audit_log USING btree (workspace, at DESC);


--
-- Name: certificate_files_cred_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX certificate_files_cred_idx ON public.certificate_files USING btree (credential_id) WHERE (deleted_at IS NULL);


--
-- Name: credentials_expires_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX credentials_expires_idx ON public.credentials USING btree (expires) WHERE (deleted_at IS NULL);


--
-- Name: credentials_worker_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX credentials_worker_idx ON public.credentials USING btree (worker_id) WHERE (deleted_at IS NULL);


--
-- Name: document_attachments_entity_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX document_attachments_entity_idx ON public.document_attachments USING btree (entity_type, entity_id) WHERE (deleted_at IS NULL);


--
-- Name: equipment_code_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX equipment_code_idx ON public.equipment USING btree (code) WHERE (deleted_at IS NULL);


--
-- Name: equipment_next_insp_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX equipment_next_insp_idx ON public.equipment USING btree (next_inspection) WHERE (deleted_at IS NULL);


--
-- Name: equipment_site_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX equipment_site_idx ON public.equipment USING btree (site_id) WHERE (deleted_at IS NULL);


--
-- Name: sites_code_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX sites_code_idx ON public.sites USING btree (code) WHERE (deleted_at IS NULL);


--
-- Name: swms_code_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX swms_code_idx ON public.swms USING btree (code) WHERE (deleted_at IS NULL);


--
-- Name: swms_expires_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX swms_expires_idx ON public.swms USING btree (expires_at) WHERE (deleted_at IS NULL);


--
-- Name: swms_site_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX swms_site_idx ON public.swms USING btree (site_id) WHERE (deleted_at IS NULL);


--
-- Name: workers_active_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX workers_active_idx ON public.workers USING btree (active) WHERE (deleted_at IS NULL);


--
-- Name: workers_code_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX workers_code_idx ON public.workers USING btree (code) WHERE (deleted_at IS NULL);


--
-- Name: zones_code_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX zones_code_idx ON public.zones USING btree (code) WHERE (deleted_at IS NULL);


--
-- Name: zones_site_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX zones_site_idx ON public.zones USING btree (site_id) WHERE (deleted_at IS NULL);


--
-- Name: credentials trg_credentials_set_updated_at; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER trg_credentials_set_updated_at BEFORE UPDATE ON public.credentials FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();


--
-- Name: equipment trg_equipment_set_updated_at; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER trg_equipment_set_updated_at BEFORE UPDATE ON public.equipment FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();


--
-- Name: sites trg_sites_set_updated_at; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER trg_sites_set_updated_at BEFORE UPDATE ON public.sites FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();


--
-- Name: swms trg_swms_set_updated_at; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER trg_swms_set_updated_at BEFORE UPDATE ON public.swms FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();


--
-- Name: workers trg_workers_set_updated_at; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER trg_workers_set_updated_at BEFORE UPDATE ON public.workers FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();


--
-- Name: zones trg_zones_set_updated_at; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER trg_zones_set_updated_at BEFORE UPDATE ON public.zones FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();


--
-- Name: access_requests access_requests_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.access_requests
    ADD CONSTRAINT access_requests_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;


--
-- Name: app_state app_state_updated_by_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.app_state
    ADD CONSTRAINT app_state_updated_by_fkey FOREIGN KEY (updated_by) REFERENCES auth.users(id);


--
-- Name: audit_log audit_log_actor_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.audit_log
    ADD CONSTRAINT audit_log_actor_fkey FOREIGN KEY (actor) REFERENCES auth.users(id);


--
-- Name: certificate_files certificate_files_credential_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.certificate_files
    ADD CONSTRAINT certificate_files_credential_id_fkey FOREIGN KEY (credential_id) REFERENCES public.credentials(id) ON DELETE CASCADE;


--
-- Name: certificate_files certificate_files_uploaded_by_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.certificate_files
    ADD CONSTRAINT certificate_files_uploaded_by_fkey FOREIGN KEY (uploaded_by) REFERENCES auth.users(id);


--
-- Name: credentials credentials_created_by_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.credentials
    ADD CONSTRAINT credentials_created_by_fkey FOREIGN KEY (created_by) REFERENCES auth.users(id);


--
-- Name: credentials credentials_updated_by_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.credentials
    ADD CONSTRAINT credentials_updated_by_fkey FOREIGN KEY (updated_by) REFERENCES auth.users(id);


--
-- Name: credentials credentials_worker_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.credentials
    ADD CONSTRAINT credentials_worker_id_fkey FOREIGN KEY (worker_id) REFERENCES public.workers(id) ON DELETE CASCADE;


--
-- Name: document_attachments document_attachments_uploaded_by_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.document_attachments
    ADD CONSTRAINT document_attachments_uploaded_by_fkey FOREIGN KEY (uploaded_by) REFERENCES auth.users(id);


--
-- Name: equipment equipment_created_by_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.equipment
    ADD CONSTRAINT equipment_created_by_fkey FOREIGN KEY (created_by) REFERENCES auth.users(id);


--
-- Name: equipment equipment_site_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.equipment
    ADD CONSTRAINT equipment_site_id_fkey FOREIGN KEY (site_id) REFERENCES public.sites(id) ON DELETE SET NULL;


--
-- Name: equipment equipment_updated_by_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.equipment
    ADD CONSTRAINT equipment_updated_by_fkey FOREIGN KEY (updated_by) REFERENCES auth.users(id);


--
-- Name: members members_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.members
    ADD CONSTRAINT members_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;


--
-- Name: sites sites_created_by_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.sites
    ADD CONSTRAINT sites_created_by_fkey FOREIGN KEY (created_by) REFERENCES auth.users(id);


--
-- Name: sites sites_updated_by_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.sites
    ADD CONSTRAINT sites_updated_by_fkey FOREIGN KEY (updated_by) REFERENCES auth.users(id);


--
-- Name: swms swms_created_by_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.swms
    ADD CONSTRAINT swms_created_by_fkey FOREIGN KEY (created_by) REFERENCES auth.users(id);


--
-- Name: swms swms_site_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.swms
    ADD CONSTRAINT swms_site_id_fkey FOREIGN KEY (site_id) REFERENCES public.sites(id) ON DELETE SET NULL;


--
-- Name: swms swms_updated_by_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.swms
    ADD CONSTRAINT swms_updated_by_fkey FOREIGN KEY (updated_by) REFERENCES auth.users(id);


--
-- Name: workers workers_created_by_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.workers
    ADD CONSTRAINT workers_created_by_fkey FOREIGN KEY (created_by) REFERENCES auth.users(id);


--
-- Name: workers workers_updated_by_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.workers
    ADD CONSTRAINT workers_updated_by_fkey FOREIGN KEY (updated_by) REFERENCES auth.users(id);


--
-- Name: zones zones_created_by_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.zones
    ADD CONSTRAINT zones_created_by_fkey FOREIGN KEY (created_by) REFERENCES auth.users(id);


--
-- Name: zones zones_site_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.zones
    ADD CONSTRAINT zones_site_id_fkey FOREIGN KEY (site_id) REFERENCES public.sites(id) ON DELETE CASCADE;


--
-- Name: zones zones_updated_by_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.zones
    ADD CONSTRAINT zones_updated_by_fkey FOREIGN KEY (updated_by) REFERENCES auth.users(id);


--
-- Name: access_requests; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.access_requests ENABLE ROW LEVEL SECURITY;

--
-- Name: app_state; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.app_state ENABLE ROW LEVEL SECURITY;

--
-- Name: app_state app_state_ins_auth; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY app_state_ins_auth ON public.app_state FOR INSERT TO authenticated WITH CHECK (public.is_member());


--
-- Name: app_state app_state_sel_auth; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY app_state_sel_auth ON public.app_state FOR SELECT TO authenticated USING (public.is_member());


--
-- Name: app_state app_state_upd_auth; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY app_state_upd_auth ON public.app_state FOR UPDATE TO authenticated USING (public.is_member()) WITH CHECK (public.is_member());


--
-- Name: app_state app_state_del_admin; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY app_state_del_admin ON public.app_state FOR DELETE TO authenticated USING (public.is_admin());


--
-- Name: audit_log; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.audit_log ENABLE ROW LEVEL SECURITY;

--
-- Name: audit_log audit_log_ins_auth; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY audit_log_ins_auth ON public.audit_log FOR INSERT TO authenticated WITH CHECK (public.is_member());


--
-- Name: audit_log audit_log_sel_auth; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY audit_log_sel_auth ON public.audit_log FOR SELECT TO authenticated USING (public.is_member());


--
-- Name: audit_log audit_log_del_admin; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY audit_log_del_admin ON public.audit_log FOR DELETE TO authenticated USING (public.is_admin());


--
-- Name: audit_log audit_log_upd_admin; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY audit_log_upd_admin ON public.audit_log FOR UPDATE TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin());


--
-- Name: certificate_files; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.certificate_files ENABLE ROW LEVEL SECURITY;

--
-- Name: certificate_files certificate_files_del_admin; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY certificate_files_del_admin ON public.certificate_files FOR DELETE TO authenticated USING (public.is_admin());


--
-- Name: certificate_files certificate_files_ins_auth; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY certificate_files_ins_auth ON public.certificate_files FOR INSERT TO authenticated WITH CHECK (public.is_member());


--
-- Name: certificate_files certificate_files_sel_auth; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY certificate_files_sel_auth ON public.certificate_files FOR SELECT TO authenticated USING ((public.is_member() AND (deleted_at IS NULL)));


--
-- Name: certificate_files certificate_files_upd_auth; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY certificate_files_upd_auth ON public.certificate_files FOR UPDATE TO authenticated USING (public.is_member()) WITH CHECK (public.is_member());


--
-- Name: credentials; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.credentials ENABLE ROW LEVEL SECURITY;

--
-- Name: credentials credentials_del_admin; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY credentials_del_admin ON public.credentials FOR DELETE TO authenticated USING (public.is_admin());


--
-- Name: credentials credentials_ins_auth; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY credentials_ins_auth ON public.credentials FOR INSERT TO authenticated WITH CHECK (public.is_member());


--
-- Name: credentials credentials_sel_auth; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY credentials_sel_auth ON public.credentials FOR SELECT TO authenticated USING ((public.is_member() AND (deleted_at IS NULL)));


--
-- Name: credentials credentials_upd_auth; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY credentials_upd_auth ON public.credentials FOR UPDATE TO authenticated USING (public.is_member()) WITH CHECK (public.is_member());


--
-- Name: document_attachments; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.document_attachments ENABLE ROW LEVEL SECURITY;

--
-- Name: document_attachments document_attachments_del_admin; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY document_attachments_del_admin ON public.document_attachments FOR DELETE TO authenticated USING (public.is_admin());


--
-- Name: document_attachments document_attachments_ins_auth; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY document_attachments_ins_auth ON public.document_attachments FOR INSERT TO authenticated WITH CHECK (public.is_member());


--
-- Name: document_attachments document_attachments_sel_auth; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY document_attachments_sel_auth ON public.document_attachments FOR SELECT TO authenticated USING ((public.is_member() AND (deleted_at IS NULL)));


--
-- Name: document_attachments document_attachments_upd_auth; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY document_attachments_upd_auth ON public.document_attachments FOR UPDATE TO authenticated USING (public.is_member()) WITH CHECK (public.is_member());


--
-- Name: equipment; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.equipment ENABLE ROW LEVEL SECURITY;

--
-- Name: equipment equipment_del_admin; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY equipment_del_admin ON public.equipment FOR DELETE TO authenticated USING (public.is_admin());


--
-- Name: equipment equipment_ins_auth; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY equipment_ins_auth ON public.equipment FOR INSERT TO authenticated WITH CHECK (public.is_member());


--
-- Name: equipment equipment_sel_auth; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY equipment_sel_auth ON public.equipment FOR SELECT TO authenticated USING ((public.is_member() AND (deleted_at IS NULL)));


--
-- Name: equipment equipment_upd_auth; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY equipment_upd_auth ON public.equipment FOR UPDATE TO authenticated USING (public.is_member()) WITH CHECK (public.is_member());


--
-- Name: members; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.members ENABLE ROW LEVEL SECURITY;

--
-- Name: sites; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.sites ENABLE ROW LEVEL SECURITY;

--
-- Name: sites sites_del_admin; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY sites_del_admin ON public.sites FOR DELETE TO authenticated USING (public.is_admin());


--
-- Name: sites sites_ins_auth; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY sites_ins_auth ON public.sites FOR INSERT TO authenticated WITH CHECK (public.is_member());


--
-- Name: sites sites_sel_auth; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY sites_sel_auth ON public.sites FOR SELECT TO authenticated USING ((public.is_member() AND (deleted_at IS NULL)));


--
-- Name: sites sites_upd_auth; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY sites_upd_auth ON public.sites FOR UPDATE TO authenticated USING (public.is_member()) WITH CHECK (public.is_member());


--
-- Name: swms; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.swms ENABLE ROW LEVEL SECURITY;

--
-- Name: swms swms_del_admin; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY swms_del_admin ON public.swms FOR DELETE TO authenticated USING (public.is_admin());


--
-- Name: swms swms_ins_auth; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY swms_ins_auth ON public.swms FOR INSERT TO authenticated WITH CHECK (public.is_member());


--
-- Name: swms swms_sel_auth; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY swms_sel_auth ON public.swms FOR SELECT TO authenticated USING ((public.is_member() AND (deleted_at IS NULL)));


--
-- Name: swms swms_upd_auth; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY swms_upd_auth ON public.swms FOR UPDATE TO authenticated USING (public.is_member()) WITH CHECK (public.is_member());


--
-- Name: workers; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.workers ENABLE ROW LEVEL SECURITY;

--
-- Name: workers workers_del_admin; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY workers_del_admin ON public.workers FOR DELETE TO authenticated USING (public.is_admin());


--
-- Name: workers workers_ins_auth; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY workers_ins_auth ON public.workers FOR INSERT TO authenticated WITH CHECK (public.is_member());


--
-- Name: workers workers_sel_auth; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY workers_sel_auth ON public.workers FOR SELECT TO authenticated USING ((public.is_member() AND (deleted_at IS NULL)));


--
-- Name: workers workers_upd_auth; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY workers_upd_auth ON public.workers FOR UPDATE TO authenticated USING (public.is_member()) WITH CHECK (public.is_member());


--
-- Name: zones; Type: ROW SECURITY; Schema: public; Owner: -
--

ALTER TABLE public.zones ENABLE ROW LEVEL SECURITY;

--
-- Name: zones zones_del_admin; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY zones_del_admin ON public.zones FOR DELETE TO authenticated USING (public.is_admin());


--
-- Name: zones zones_ins_auth; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY zones_ins_auth ON public.zones FOR INSERT TO authenticated WITH CHECK (public.is_member());


--
-- Name: zones zones_sel_auth; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY zones_sel_auth ON public.zones FOR SELECT TO authenticated USING ((public.is_member() AND (deleted_at IS NULL)));


--
-- Name: zones zones_upd_auth; Type: POLICY; Schema: public; Owner: -
--

CREATE POLICY zones_upd_auth ON public.zones FOR UPDATE TO authenticated USING (public.is_member()) WITH CHECK (public.is_member());


--
-- Name: SCHEMA public; Type: ACL; Schema: -; Owner: -
--



--
-- Name: FUNCTION _default_admin_on_signup(); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public._default_admin_on_signup() FROM PUBLIC;


--
-- Name: FUNCTION _default_admins(); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public._default_admins() FROM PUBLIC;


--
-- Name: FUNCTION access_requests_list(); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.access_requests_list() FROM PUBLIC;
GRANT ALL ON FUNCTION public.access_requests_list() TO authenticated;


--
-- Name: FUNCTION approve_request(p_id uuid, p_role text); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.approve_request(p_id uuid, p_role text) FROM PUBLIC;
GRANT ALL ON FUNCTION public.approve_request(p_id uuid, p_role text) TO authenticated;


--
-- Name: FUNCTION get_my_access(); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.get_my_access() FROM PUBLIC;
GRANT ALL ON FUNCTION public.get_my_access() TO authenticated;


--
-- Name: FUNCTION is_admin(); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.is_admin() FROM PUBLIC;
GRANT ALL ON FUNCTION public.is_admin() TO authenticated;


--
-- Name: FUNCTION is_member(); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.is_member() FROM PUBLIC;
GRANT ALL ON FUNCTION public.is_member() TO authenticated;


--
-- Name: FUNCTION reject_request(p_id uuid); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.reject_request(p_id uuid) FROM PUBLIC;
GRANT ALL ON FUNCTION public.reject_request(p_id uuid) TO authenticated;


--
-- Name: FUNCTION remove_member(p_email text); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.remove_member(p_email text) FROM PUBLIC;
GRANT ALL ON FUNCTION public.remove_member(p_email text) TO authenticated;


--
-- Name: FUNCTION request_access(p_name text); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.request_access(p_name text) FROM PUBLIC;
GRANT ALL ON FUNCTION public.request_access(p_name text) TO authenticated;


--
-- Name: FUNCTION set_member(p_email text, p_role text); Type: ACL; Schema: public; Owner: -
--

REVOKE ALL ON FUNCTION public.set_member(p_email text, p_role text) FROM PUBLIC;
GRANT ALL ON FUNCTION public.set_member(p_email text, p_role text) TO authenticated;


--
-- Name: TABLE app_state; Type: ACL; Schema: public; Owner: -
--

GRANT SELECT,INSERT,DELETE,UPDATE ON TABLE public.app_state TO authenticated;


--
-- Name: TABLE audit_log; Type: ACL; Schema: public; Owner: -
--

GRANT SELECT,INSERT,DELETE,UPDATE ON TABLE public.audit_log TO authenticated;


--
-- Name: SEQUENCE audit_log_id_seq; Type: ACL; Schema: public; Owner: -
--

GRANT SELECT,USAGE ON SEQUENCE public.audit_log_id_seq TO authenticated;


--
-- Name: TABLE certificate_files; Type: ACL; Schema: public; Owner: -
--

GRANT SELECT,INSERT,DELETE,UPDATE ON TABLE public.certificate_files TO authenticated;


--
-- Name: TABLE credentials; Type: ACL; Schema: public; Owner: -
--

GRANT SELECT,INSERT,DELETE,UPDATE ON TABLE public.credentials TO authenticated;


--
-- Name: TABLE document_attachments; Type: ACL; Schema: public; Owner: -
--

GRANT SELECT,INSERT,DELETE,UPDATE ON TABLE public.document_attachments TO authenticated;


--
-- Name: TABLE equipment; Type: ACL; Schema: public; Owner: -
--

GRANT SELECT,INSERT,DELETE,UPDATE ON TABLE public.equipment TO authenticated;


--
-- Name: TABLE sites; Type: ACL; Schema: public; Owner: -
--

GRANT SELECT,INSERT,DELETE,UPDATE ON TABLE public.sites TO authenticated;


--
-- Name: TABLE swms; Type: ACL; Schema: public; Owner: -
--

GRANT SELECT,INSERT,DELETE,UPDATE ON TABLE public.swms TO authenticated;


--
-- Name: TABLE workers; Type: ACL; Schema: public; Owner: -
--

GRANT SELECT,INSERT,DELETE,UPDATE ON TABLE public.workers TO authenticated;


--
-- Name: TABLE zones; Type: ACL; Schema: public; Owner: -
--

GRANT SELECT,INSERT,DELETE,UPDATE ON TABLE public.zones TO authenticated;


--
-- PostgreSQL database dump complete
--

-- Private Storage bucket for project, safety, inspection and contract files.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('construction-documents', 'construction-documents', false, 10485760,
  array['application/pdf','image/png','image/jpeg','image/webp','text/csv','application/vnd.ms-excel','application/vnd.openxmlformats-officedocument.spreadsheetml.sheet','application/msword','application/vnd.openxmlformats-officedocument.wordprocessingml.document'])
on conflict (id) do update set file_size_limit=excluded.file_size_limit, allowed_mime_types=excluded.allowed_mime_types;

drop policy if exists construction_documents_c14_select on storage.objects;
drop policy if exists construction_documents_c14_insert on storage.objects;
drop policy if exists construction_documents_c14_delete on storage.objects;
create policy construction_documents_c14_select on storage.objects for select to authenticated using (bucket_id='construction-documents');
create policy construction_documents_c14_insert on storage.objects for insert to authenticated with check (bucket_id='construction-documents' and (storage.foldername(name))[1]='construction');
create policy construction_documents_c14_delete on storage.objects for delete to authenticated using (bucket_id='construction-documents' and (owner_id=auth.uid()::text or public.is_admin()));
