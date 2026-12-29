import { Dialog } from "@base-ui/react/dialog";
import { Button } from "@/components/ui/button";
import { stem } from "./files";
import { useNotes } from "./useNotes";

const Name = ({ path }: { path: string }) => <strong className="text-foreground">{stem(path)}</strong>;

export function ConfirmDialog() {
  const { confirm, tabs, actions } = useNotes();
  if (!confirm) return null;
  const dismiss = () => actions.patch({ confirm: undefined });
  const answer = (action: () => void) => () => {
    dismiss();
    action();
  };
  const path =
    confirm.kind === "close"
      ? (tabs.find((t) => t.id === confirm.tab)?.path ?? "")
      : confirm.kind === "remove"
        ? confirm.path
        : confirm.from;
  return (
    <Dialog.Root open onOpenChange={(open) => !open && dismiss()}>
      <Dialog.Portal>
        <Dialog.Backdrop className="fixed inset-0 z-[70] bg-black/40" />
        <Dialog.Popup className="fixed top-1/2 left-1/2 z-[71] w-[min(92vw,26rem)] -translate-x-1/2 -translate-y-1/2 border bg-background p-5 text-sm shadow-xl">
          <Dialog.Title className="mb-2 text-lg font-medium">
            {{ close: "Save changes?", remove: "Delete note?", merge: "Merge notes?" }[confirm.kind]}
          </Dialog.Title>
          <Dialog.Description className="break-words text-muted-foreground">
            {confirm.kind === "close" ? (
              <>
                <Name path={path} /> has changes that aren't saved.
              </>
            ) : confirm.kind === "remove" ? (
              <>
                <Name path={path} /> will move to the vault's trash, here and on your other devices.
              </>
            ) : (
              <>
                <Name path={path} /> will be added to the end of <Name path={confirm.to} />, then moved to the
                vault's trash.
              </>
            )}
          </Dialog.Description>
          <div className="mt-5 flex flex-wrap justify-end gap-2">
            <Button variant="ghost" onClick={dismiss}>
              Cancel
            </Button>
            {confirm.kind === "close" ? (
              <>
                <Button variant="outline" onClick={answer(() => actions.close(confirm.tab, "discard"))}>
                  Discard
                </Button>
                <Button onClick={answer(() => actions.close(confirm.tab, "save"))}>Save</Button>
              </>
            ) : confirm.kind === "remove" ? (
              <Button variant="destructive" onClick={answer(() => actions.remove(path))}>
                Delete
              </Button>
            ) : (
              <Button onClick={answer(() => actions.merge(path, confirm.to))}>Merge</Button>
            )}
          </div>
        </Dialog.Popup>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
