// Cross-platform alerts.
//
// React Native Web's `Alert.alert` is a silent no-op, so any error surfaced
// through it on the web preview simply disappears. These helpers use the
// browser's native dialogs on web and RN's Alert on native, so messages are
// always visible on both.

import { Alert, Platform } from "react-native";

export function showAlert(title: string, message?: string): void {
  if (Platform.OS === "web") {
    // eslint-disable-next-line no-alert
    window.alert(message ? `${title}\n\n${message}` : title);
    return;
  }
  Alert.alert(title, message);
}

interface ConfirmOptions {
  confirmText?: string;
  cancelText?: string;
  destructive?: boolean;
  onConfirm: () => void;
}

export function showConfirm(
  title: string,
  message: string,
  { confirmText = "OK", cancelText = "Cancel", destructive = false, onConfirm }: ConfirmOptions,
): void {
  if (Platform.OS === "web") {
    // eslint-disable-next-line no-alert
    if (window.confirm(`${title}\n\n${message}`)) onConfirm();
    return;
  }
  Alert.alert(title, message, [
    { text: cancelText, style: "cancel" },
    {
      text: confirmText,
      style: destructive ? "destructive" : "default",
      onPress: onConfirm,
    },
  ]);
}
