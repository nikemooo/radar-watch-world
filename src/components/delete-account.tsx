import { useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { deleteMyAccount } from "@/lib/account.functions";
import { Button } from "@/components/ui/button";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { useI18n } from "@/lib/i18n";

/** Settings card: permanently delete the account (required by the App Store). */
export function DeleteAccount() {
  const { locale } = useI18n();
  const sv = locale === "sv";
  const navigate = useNavigate();
  const remove = useServerFn(deleteMyAccount);
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);

  const text = sv
    ? {
        title: "Radera konto",
        body: "Raderar ditt konto och alla dina radars, larm och inställningar permanent. En aktiv prenumeration avslutas direkt. Det går inte att ångra.",
        button: "Radera mitt konto",
        confirmTitle: "Radera kontot permanent?",
        confirmBody: "All din data tas bort och kan inte återställas. En aktiv prenumeration avslutas direkt utan återbetalning.",
        cancel: "Avbryt",
        confirm: "Ja, radera allt",
        done: "Ditt konto har raderats.",
        fail: "Det gick inte att radera kontot.",
      }
    : {
        title: "Delete account",
        body: "Permanently deletes your account and all your radars, alerts and settings. An active subscription is cancelled immediately. This cannot be undone.",
        button: "Delete my account",
        confirmTitle: "Delete your account permanently?",
        confirmBody: "All your data is removed and cannot be restored. An active subscription is cancelled immediately without a refund.",
        cancel: "Cancel",
        confirm: "Yes, delete everything",
        done: "Your account has been deleted.",
        fail: "Could not delete the account.",
      };

  const run = async () => {
    setBusy(true);
    try {
      const res = await remove({ data: { confirm: true } });
      if ("error" in res) {
        toast.error(res.error || text.fail);
        setBusy(false);
        return;
      }
      await supabase.auth.signOut().catch(() => undefined);
      toast.success(text.done);
      setOpen(false);
      navigate({ to: "/", replace: true });
    } catch {
      toast.error(text.fail);
      setBusy(false);
    }
  };

  return (
    <section className="panel space-y-3 p-5">
      <h2 className="text-lg font-medium">{text.title}</h2>
      <p className="text-sm text-muted-foreground">{text.body}</p>
      <Button variant="outline" className="border-destructive text-destructive" onClick={() => setOpen(true)}>
        {text.button}
      </Button>
      <AlertDialog open={open} onOpenChange={(v) => !busy && setOpen(v)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{text.confirmTitle}</AlertDialogTitle>
            <AlertDialogDescription>{text.confirmBody}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={busy}>{text.cancel}</AlertDialogCancel>
            <Button variant="destructive" disabled={busy} onClick={run}>
              {text.confirm}
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </section>
  );
}
