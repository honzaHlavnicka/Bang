export type NotificationMessage = { id: number; text: string };

let nextNotificationId = 1;
let listeners: ((messages: NotificationMessage[]) => void)[] = [];
let messages: NotificationMessage[] = [];
const timeouts = new Map<number, ReturnType<typeof setTimeout>>();

function emit() {
  const snapshot = [...messages];
  listeners.forEach((l) => l(snapshot));
}

export function removeNotification(id: number) {
  const timer = timeouts.get(id);
  if (timer !== undefined) {
    clearTimeout(timer);
    timeouts.delete(id);
  }
  const prevLen = messages.length;
  messages = messages.filter((m) => m.id !== id);
  if (messages.length !== prevLen) {
    emit();
  }
}

export function notify(text: string) {
  const msg: NotificationMessage = { id: nextNotificationId++, text };
  messages = [...messages, msg];
  emit();

  // Fallback auto-remove po 1.5s pro případ, že onAnimationEnd neproběhne (např. tab na pozadí)
  const timer = setTimeout(() => {
    removeNotification(msg.id);
  }, 1500);
  timeouts.set(msg.id, timer);
}

export function subscribe(
  listener: (messages: NotificationMessage[]) => void
): () => void {
  listeners.push(listener);
  listener([...messages]);
  return () => {
    listeners = listeners.filter((l) => l !== listener);
  };
}
