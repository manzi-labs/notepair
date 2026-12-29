import { Dialog } from "@base-ui/react/dialog";
import { Button } from "@/components/ui/button";
import { stem } from "./files";
import { useNotes } from "./useNotes";

const count = (n: number, thing: string) => `${n} ${thing}${n === 1 ? "" : "s"}`;

export function UpdateLinksDialog() {
  const { relink, actions } = useNotes();
  if (!relink) return null;
  const dismiss = () => actions.patch({ relink: undefined });
  return (
    <Dialog.Root open onOpenChange={(open) => !open && dismiss()}>
      <Dialog.Portal>
        <Dialog.Backdrop className="fixed inset-0 z-[70] bg-black/40" />
        <Dialog.Popup className="fixed top-1/2 left-1/2 z-[71] w-[min(92vw,26rem)] -translate-x-1/2 -translate-y-1/2 border bg-background p-5 text-sm shadow-xl">
          <Dialog.Title className="mb-2 text-lg font-medium">Update links?</Dialog.Title>
          <Dialog.Description className="break-words text-muted-foreground">
            {count(relink.links, "link")} in {count(relink.notes, "note")} no longer{" "}
            {relink.links === 1 ? "leads" : "lead"} to the right place since you renamed or moved{" "}
            <strong className="text-foreground">{stem(relink.from)}</strong>.
          </Dialog.Description>
          <div className="mt-5 flex flex-wrap justify-end gap-2">
            <Button variant="ghost" onClick={dismiss}>
              Don't update
            </Button>
            <Button
              variant="outline"
              onClick={() => {
                actions.configure({ relink: "always" });
                actions.relink();
              }}
            >
              Always update
            </Button>
            <Button onClick={actions.relink}>Update</Button>
          </div>
        </Dialog.Popup>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
