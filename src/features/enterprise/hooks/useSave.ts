import { useRef, useState } from 'react';
import { useRevalidator } from 'react-router-dom';

export default function useSave() {
  const lock = useRef(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ text: string; error: boolean } | null>(null);
  const revalidator = useRevalidator();
  async function run(work: () => Promise<unknown>, success: string, onSuccess?: () => void) {
    if (lock.current) return;
    lock.current = true;
    setBusy(true);
    setMessage(null);
    try {
      await work();
      setMessage({ text: success, error: false });
      onSuccess?.();
      await revalidator.revalidate();
      window.dispatchEvent(new Event('mdms:notifications-updated'));
    } catch (error) {
      setMessage({ text: error instanceof Error ? error.message : 'Unable to save changes.', error: true });
    } finally { lock.current = false; setBusy(false); }
  }
  return { busy, message, run, clear: () => setMessage(null) };
}
