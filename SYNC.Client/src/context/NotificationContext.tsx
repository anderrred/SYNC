
import {
  createContext,
  useCallback,
  useContext,
  useState,
  type ReactNode,
} from 'react';
import { CheckCircle2, XCircle, X } from 'lucide-react';

type NotificationType = 'success' | 'error';

interface Notification {
  id: number;
  type: NotificationType;
  message: string;
}

interface NotificationContextType {
  showSuccess: (message: string) => void;
  showError: (message: string) => void;
}

const NotificationContext =
  createContext<NotificationContextType | undefined>(undefined);

export function NotificationProvider({
  children,
}: {
  children: ReactNode;
}) {
  const [notifications, setNotifications] = useState<Notification[]>([]);

  const removeNotification = useCallback((id: number) => {
    setNotifications((previous) =>
      previous.filter((notification) => notification.id !== id)
    );
  }, []);

  const showNotification = useCallback(
    (type: NotificationType, message: string) => {
      const id = Date.now() + Math.random();

      setNotifications((previous) => [
        ...previous,
        { id, type, message },
      ]);

      window.setTimeout(() => {
        removeNotification(id);
      }, 4000);
    },
    [removeNotification]
  );

  const showSuccess = useCallback(
    (message: string) => showNotification('success', message),
    [showNotification]
  );

  const showError = useCallback(
    (message: string) => showNotification('error', message),
    [showNotification]
  );

  return (
    <NotificationContext.Provider value={{ showSuccess, showError }}>
      {children}

      <div
        className="fixed right-4 top-4 z-[100] flex w-[calc(100%-2rem)] max-w-sm flex-col gap-3"
        aria-live="polite"
        aria-atomic="false"
      >
        {notifications.map((notification) => {
          const isSuccess = notification.type === 'success';

          return (
            <div
              key={notification.id}
              role={isSuccess ? 'status' : 'alert'}
              className={`flex items-start gap-3 rounded-2xl border p-4 shadow-lg ${
                isSuccess
                  ? 'border-green-200 bg-green-50 text-green-800'
                  : 'border-red-200 bg-red-50 text-red-800'
              }`}
            >
              {isSuccess ? (
                <CheckCircle2 className="mt-0.5 shrink-0" size={20} />
              ) : (
                <XCircle className="mt-0.5 shrink-0" size={20} />
              )}

              <p className="flex-1 text-sm font-medium">
                {notification.message}
              </p>

              <button
                type="button"
                onClick={() => removeNotification(notification.id)}
                className="shrink-0 rounded-lg p-1 opacity-70 transition hover:bg-black/5 hover:opacity-100"
                aria-label="Zamknij powiadomienie"
              >
                <X size={16} />
              </button>
            </div>
          );
        })}
      </div>
    </NotificationContext.Provider>
  );
}

export function useNotification() {
  const context = useContext(NotificationContext);

  if (!context) {
    throw new Error(
      'useNotification musi być używany wewnątrz NotificationProvider.'
    );
  }

  return context;
}
