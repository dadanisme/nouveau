-- Allow deleting an empty workspace that still owns its default categories.
--
-- Why: `create_workspace` seeds 16 default categories and `categories.workspace_id` is a
-- RESTRICT foreign key, so `DELETE /rest/v1/workspaces?id=eq.<id>` failed with 409 / 23503 even for a
-- brand-new workspace nobody used. Mobile and web both surface 23503 as "still has data".
--
-- What: a BEFORE DELETE trigger on `public.workspaces` that
--   1. locks the workspace's `categories` rows (FOR UPDATE) so a concurrent insert of a transaction
--      cannot slip in between the check and the delete,
--   2. raises 23503 ('workspace still has transactions') when the workspace has any `transactions`
--      or `receipt_proofs`, so those still block the delete exactly as before,
--   3. otherwise deletes the workspace's `categories` so the workspace delete can go through.
--
-- This file documents what is already applied in Supabase (it was applied by hand, not through the
-- CLI). Re-running it is safe: the function is replaced and the trigger is dropped and recreated.

CREATE OR REPLACE FUNCTION public.cleanup_empty_workspace_before_delete()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  PERFORM 1
  FROM public.categories
  WHERE workspace_id = OLD.id
  FOR UPDATE;

  IF EXISTS (SELECT 1 FROM public.transactions WHERE workspace_id = OLD.id)
     OR EXISTS (SELECT 1 FROM public.receipt_proofs WHERE workspace_id = OLD.id) THEN
    RAISE EXCEPTION 'workspace still has transactions'
      USING ERRCODE = '23503';
  END IF;

  DELETE FROM public.categories WHERE workspace_id = OLD.id;

  RETURN OLD;
END;
$$;

DROP TRIGGER IF EXISTS workspaces_cleanup_empty_categories_before_delete ON public.workspaces;

CREATE TRIGGER workspaces_cleanup_empty_categories_before_delete
  BEFORE DELETE ON public.workspaces
  FOR EACH ROW
  EXECUTE FUNCTION public.cleanup_empty_workspace_before_delete();
