import { ConfirmModal } from "./ui.jsx";

/** The picture an empty frame asks for, found in the document the deck was made from. The person decides. */
export default function FigureOffer({ figure, busy, error, onUse, onOther, onClose }) {
  return (
    <ConfirmModal title={`${figure.name} from your document`} body={figure.caption} confirmLabel={busy ? "Adding…" : "Use this picture"} busy={busy} error={error} onCancel={onClose} onConfirm={onUse}>
      <div data-figure-offer className="mt-3">
        <img src={figure.url} alt={figure.caption} width={figure.width} height={figure.height} className="max-h-64 w-full rounded-lg border border-line bg-white object-contain" />
        <button type="button" disabled={busy} onClick={onOther} className="mt-3 text-[12.5px] font-medium text-ember underline-offset-2 hover:underline disabled:opacity-40">Choose another picture</button>
      </div>
    </ConfirmModal>
  );
}
