import { useState } from "react";
import { isAxiosError } from "axios";
import { api } from "@/lib/api";

/** Uploads a file to a WhatsApp group via /whatsapp-groups/<id>/send-media/, then
 * lets the caller refresh that group's messages. Mirrors useAttachmentUpload. */
export function useGroupAttachmentUpload(groupId: number | null, onSent: () => void) {
  const [attaching, setAttaching] = useState(false);

  async function upload(file: File) {
    if (!groupId) return;
    setAttaching(true);
    const formData = new FormData();
    formData.append("file", file);
    try {
      await api.post(`/whatsapp-groups/${groupId}/send-media/`, formData);
      onSent();
    } catch (err) {
      const detail = isAxiosError(err) ? err.response?.data?.detail : undefined;
      alert(detail || "Could not send this attachment.");
    } finally {
      setAttaching(false);
    }
  }

  return { attaching, upload };
}
