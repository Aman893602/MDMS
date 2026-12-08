export default function Feedback({ message, onClose }: {
  message: { text: string; error: boolean } | null;
  onClose?: () => void;
}) {
  return message ? <div className={`mdms-notice mdms-feedback ${message.error ? 'mdms-notice-error' : ''}`} role={message.error ? 'alert' : 'status'}>
    <span>{message.text}</span>
    {onClose && <button type="button" className="mdms-button" aria-label="Dismiss message" onClick={onClose}>Dismiss</button>}
  </div> : null;
}
