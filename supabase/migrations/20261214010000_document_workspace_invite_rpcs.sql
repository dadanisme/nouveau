-- Documentation only. This file records the live definitions of the two workspace invite RPCs
-- (read from the production database on 2026-12-14). It is NOT meant to change anything there:
-- running it re-creates the same functions with the same bodies.
--
-- What the invite flow really does:
--   * create_workspace_invite stores a pending row in public.workspace_invites and returns the
--     token to the owner's app. No email or HTTP request is sent: public.workspace_invites has no
--     triggers, and the pg_net, http and pg_cron extensions are not installed.
--   * accept_workspace_invite matches the signed-in user's email against the invite, so the
--     invitee accepts from Settings > Workspaces > Invitations (phone app) or by opening
--     https://app.nouveau.my.id/invite?token=<token> / pasting the token (web).
--
-- scripts/check-workspace-invite.ts fails if these RPCs go missing or start making network calls.

CREATE OR REPLACE FUNCTION public.create_workspace_invite(workspace_id uuid, email text, expires_in_hours integer DEFAULT 168)
 RETURNS TABLE(id uuid, token text, expires_at timestamp with time zone)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  caller        uuid := auth.uid();
  is_owner      boolean;
  norm_email    text := lower(trim(email));
  generated     text;
  generated_exp timestamptz;
  invite_id     uuid;
BEGIN
  IF caller IS NULL THEN
    RAISE EXCEPTION 'not authenticated';
  END IF;

  IF norm_email = '' OR norm_email !~ '^[^@]+@[^@]+\.[^@]+$' THEN
    RAISE EXCEPTION 'invalid email';
  END IF;

  IF expires_in_hours <= 0 OR expires_in_hours > 24 * 30 THEN
    RAISE EXCEPTION 'expires_in_hours must be between 1 and 720';
  END IF;

  -- Owner check
  SELECT EXISTS (
    SELECT 1 FROM public.workspaces w
    WHERE w.id = create_workspace_invite.workspace_id AND w.owner_id = caller
  ) INTO is_owner;
  IF NOT is_owner THEN
    RAISE EXCEPTION 'only the workspace owner can invite';
  END IF;

  -- Reject if invitee is already a member
  IF EXISTS (
    SELECT 1 FROM public.workspace_members m
    JOIN public.users u ON u.id = m.user_id
    WHERE m.workspace_id = create_workspace_invite.workspace_id
      AND lower(u.email) = norm_email
  ) THEN
    RAISE EXCEPTION 'user is already a member';
  END IF;

  generated     := encode(extensions.gen_random_bytes(32), 'hex');
  generated_exp := now() + (expires_in_hours || ' hours')::interval;

  INSERT INTO public.workspace_invites (
    workspace_id, email, invited_by, token, status, expires_at
  ) VALUES (
    create_workspace_invite.workspace_id, norm_email, caller, generated, 'pending', generated_exp
  )
  RETURNING workspace_invites.id INTO invite_id;

  RETURN QUERY SELECT invite_id, generated, generated_exp;
END;
$function$;

CREATE OR REPLACE FUNCTION public.accept_workspace_invite(token text)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  caller        uuid := auth.uid();
  caller_email  text;
  inv           public.workspace_invites%ROWTYPE;
BEGIN
  IF caller IS NULL THEN
    RAISE EXCEPTION 'not authenticated';
  END IF;

  SELECT lower(u.email) INTO caller_email FROM public.users u WHERE u.id = caller;
  IF caller_email IS NULL THEN
    RAISE EXCEPTION 'caller has no email';
  END IF;

  -- Look up + lock the invite row to prevent concurrent acceptance.
  SELECT * INTO inv FROM public.workspace_invites WHERE workspace_invites.token = accept_workspace_invite.token FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'invite not found';
  END IF;

  IF inv.status <> 'pending' THEN
    RAISE EXCEPTION 'invite is %', inv.status;
  END IF;

  IF inv.expires_at <= now() THEN
    UPDATE public.workspace_invites SET status = 'expired' WHERE id = inv.id;
    RAISE EXCEPTION 'invite expired';
  END IF;

  IF lower(inv.email) <> caller_email THEN
    RAISE EXCEPTION 'invite was sent to a different email';
  END IF;

  -- Idempotency: if the user is already a member (e.g. they were added via a
  -- previous invite that was deleted), just mark this invite accepted.
  INSERT INTO public.workspace_members (workspace_id, user_id, role)
  VALUES (inv.workspace_id, caller, 'member')
  ON CONFLICT (workspace_id, user_id) DO NOTHING;

  UPDATE public.workspace_invites
     SET status      = 'accepted',
         accepted_at = now(),
         accepted_by = caller
   WHERE id = inv.id;

  RETURN inv.workspace_id;
END;
$function$;
