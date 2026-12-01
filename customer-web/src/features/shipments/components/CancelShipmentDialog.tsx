import { useEffect, useRef, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { X, TriangleAlert } from "lucide-react";
import { Button } from "@/components/ui/button";
import { errorMessage } from "@/lib/format";
import { useAuth } from "@/features/auth/AuthProvider";
import { cancelShipment } from "../api";
import type { CancellationResponse, CancellationStatus } from "../types";
import styles from "../pages/shipments-management.module.css";
import dialogStyles from "./cancellation.module.css";
const intents = new Map<string, { key: string; reason: string }>();
export const cancellationMessage = (status: CancellationStatus) =>
  ({
    NONE: "Chưa yêu cầu hủy",
    REQUESTED: "Yêu cầu hủy đang được xử lý",
    UNKNOWN: "Chưa xác định được kết quả hủy. Vui lòng làm mới để kiểm tra.",
    CONFIRMED: "Vận đơn đã được hủy",
    REJECTED: "Yêu cầu hủy đã bị từ chối. Vận đơn chưa được hủy.",
  })[status];
export function CancelShipmentDialog({
  shipmentId,
  trackingCode,
  status,
  open,
  onClose,
  onResult,
  onRequested,
}: {
  shipmentId: number;
  trackingCode: string;
  status: CancellationStatus;
  open: boolean;
  onClose: () => void;
  onResult?: (result: CancellationResponse) => void;
  onRequested?: () => void;
}) {
  const { account } = useAuth();
  const client = useQueryClient();
  const dialog = useRef<HTMLDialogElement>(null);
  const requestLock = useRef(false);
  const [reason, setReason] = useState("");
  const [result, setResult] = useState<CancellationResponse | null>(null);
  const intentId = `${account?.id}:${shipmentId}`;
  const intent = intents.get(intentId);
  const mutation = useMutation({
    mutationFn: () => {
      onRequested?.();
      const existing = intents.get(intentId) ?? {
        key: crypto.randomUUID(),
        reason: reason.trim(),
      };
      intents.set(intentId, existing);
      return cancelShipment(shipmentId, existing.reason, existing.key);
    },
    retry: false,
    onSuccess: async (data) => {
      setResult(data);
      onResult?.(data);
      await Promise.all(
        [
          ["shipments", account?.id],
          ["shipment", account?.id, shipmentId],
          ["dashboard", account?.id],
          ["payments", account?.id],
        ].map((queryKey) => client.invalidateQueries({ queryKey })),
      );
    },
    onError: async () => {
      await client.invalidateQueries({
        queryKey: ["shipment", account?.id, shipmentId],
      });
    },
    onSettled: () => {
      requestLock.current = false;
    },
  });
  useEffect(() => {
    setReason(intents.get(intentId)?.reason ?? "");
    setResult(null);
    mutation.reset();
  }, [intentId]); // one intent survives closing the dialog and network uncertainty
  useEffect(() => {
    if (open && !dialog.current?.open) dialog.current?.showModal();
    else if (!open && dialog.current?.open) dialog.current.close();
  }, [open]);
  const locked =
    mutation.isPending ||
    Boolean(intent) ||
    status !== "NONE" ||
    Boolean(result);
  return (
    <dialog
      ref={dialog}
      className={`${styles.dialog} ${dialogStyles.modal}`}
      onCancel={(event) => {
        if (mutation.isPending) event.preventDefault();
        else onClose();
      }}
      onClose={onClose}
      aria-labelledby="cancel-title"
    >
      <button
        className={styles.dialogClose}
        onClick={onClose}
        disabled={mutation.isPending}
        aria-label="Đóng"
      >
        <X />
      </button>
      <span className={styles.dialogIcon}>
        <TriangleAlert />
      </span>
      <h2 id="cancel-title">Yêu cầu hủy vận đơn</h2>
      <p className={styles.dialogIntro}>
        Vận đơn <strong>{trackingCode}</strong>. Hệ thống sẽ kiểm tra điều kiện
        hủy và trả kết quả thực tế.
      </p>
      <label className={styles.reasonField} htmlFor="cancel-reason">
        Lý do hủy (bắt buộc)
        <textarea
          id="cancel-reason"
          maxLength={500}
          required
          value={reason}
          disabled={locked}
          onChange={(e) => setReason(e.target.value)}
          aria-describedby="cancel-warning"
        />
      </label>
      <p id="cancel-warning" className={styles.dialogIntro}>
        Sau khi gửi, bạn không thể thay đổi lý do của yêu cầu này. Kết quả chưa
        xác định không có nghĩa vận đơn đã hủy. Thanh toán và hoàn tiền có trạng
        thái riêng; chưa có xác nhận tự hoàn tiền.
      </p>
      {mutation.error && (
        <p role="alert">
          {errorMessage(mutation.error)} Kết quả có thể chưa xác định. Kiểm tra
          lại vận đơn hoặc thử lại cùng yêu cầu.
        </p>
      )}
      {result && (
        <p role="status">{cancellationMessage(result.cancellationStatus)}</p>
      )}
      {status !== "NONE" && !result && (
        <p role="status">{cancellationMessage(status)}</p>
      )}
      <div className={styles.dialogActions}>
        <Button
          variant="outline"
          onClick={onClose}
          disabled={mutation.isPending}
        >
          Đóng
        </Button>
        {status === "NONE" && !result && (
          <Button
            disabled={
              mutation.isPending || !reason.trim() || reason.trim().length > 500
            }
            onClick={() => {
              if (!requestLock.current) {
                requestLock.current = true;
                mutation.mutate();
              }
            }}
          >
            {mutation.isPending
              ? "Đang gửi…"
              : intent
                ? "Thử lại cùng yêu cầu"
                : "Gửi yêu cầu hủy"}
          </Button>
        )}
      </div>
    </dialog>
  );
}
