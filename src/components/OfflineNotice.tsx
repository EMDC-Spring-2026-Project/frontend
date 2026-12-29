import { useEffect, useState } from "react";
import { Alert } from "@mui/material";
import { useAuthStore } from "../store/primary_stores/authStore";

/** Tells a signed-in user that the device has lost its connection. */
export default function OfflineNotice() {
  const { isAuthenticated, role } = useAuthStore();
  const [offline, setOffline] = useState(() => !navigator.onLine);

  useEffect(() => {
    const update = () => setOffline(!navigator.onLine);
    window.addEventListener("online", update);
    window.addEventListener("offline", update);
    return () => {
      window.removeEventListener("online", update);
      window.removeEventListener("offline", update);
    };
  }, []);

  if (!offline || !isAuthenticated) return null;

  return (
    <Alert
      severity="warning"
      sx={{ position: "sticky", top: 0, zIndex: "tooltip", borderRadius: 0 }}
    >
      {role?.user_type === 3
        ? "You're offline. Scores you type are kept on this device, but they aren't sent until you're back online and press Save or Submit."
        : "You're offline. Changes can't be saved until you're back online."}
    </Alert>
  );
}
