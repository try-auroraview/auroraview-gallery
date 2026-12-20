import { useEffect } from 'react';
import { AgentToastViewport, type AgentToastRecord } from '@auroraview/agent-ui';

interface ToastProps {
  message: string;
  isVisible: boolean;
  onHide: () => void;
  type?: 'success' | 'error';
}

export function Toast({ message, isVisible, onHide, type = 'success' }: ToastProps) {
  useEffect(() => {
    if (!isVisible) return;
    const timer = setTimeout(onHide, 2800);
    return () => clearTimeout(timer);
  }, [isVisible, onHide]);

  const toasts: AgentToastRecord[] = isVisible && message
    ? [
        {
          id: 'gallery-toast',
          title: message,
          tone: type === 'error' ? 'danger' : 'success',
          durationMs: 2800,
        },
      ]
    : [];

  return <AgentToastViewport toasts={toasts} onDismiss={onHide} />;
}
