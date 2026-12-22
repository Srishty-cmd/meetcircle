import { useEffect, useState } from "react";
import api from "../api/client";

// Chat files are private: they need the login token, which <img src> cannot send.
// So fetch the bytes with the API client and show them from a temporary local URL.
function useBlobUrl(path, enabled = true) {
  const [url, setUrl] = useState(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (!enabled) return undefined;
    let objectUrl = null;
    let cancelled = false;
    api
      .get(path, { responseType: "blob" })
      .then((res) => {
        if (cancelled) return;
        objectUrl = URL.createObjectURL(res.data);
        setUrl(objectUrl);
      })
      .catch(() => !cancelled && setFailed(true));
    return () => {
      cancelled = true;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [path, enabled]);

  return { url, failed };
}

function PdfLink({ path, name }) {
  const [busy, setBusy] = useState(false);

  const download = async () => {
    setBusy(true);
    try {
      const res = await api.get(path, { responseType: "blob" });
      const href = URL.createObjectURL(res.data);
      const link = document.createElement("a");
      link.href = href;
      link.download = name || "document.pdf";
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(href);
    } finally {
      setBusy(false);
    }
  };

  return (
    <button type="button" className="chat-file-attachment" onClick={download} disabled={busy}>
      ⬇️ {busy ? "Downloading..." : `Download PDF: ${name}`}
    </button>
  );
}

export default function SecureMedia({ message }) {
  const isPdf = message.fileType === "pdf";
  const { url, failed } = useBlobUrl(message.fileUrl, !isPdf);

  if (isPdf) return <PdfLink path={message.fileUrl} name={message.originalFileName} />;
  if (failed) return <em>Attachment unavailable</em>;
  if (!url) return <em>Loading attachment...</em>;
  if (message.fileType === "image") return <img src={url} alt={message.originalFileName || "attachment"} className="chat-img-attachment" />;
  if (message.fileType === "video") return <video src={url} controls className="chat-video-attachment" />;
  return null;
}
