import { useEffect, useState, type FormEvent } from "react";
import { Box, Button, TextField, Typography } from "@mui/material";
import Modal from "./Modal";
import { useScoreCorrectionStore } from "../../store/scoreCorrectionStore";

// Limits enforced by the server.
const MAX_NAME_LENGTH = 120;
const MAX_REASON_LENGTH = 500;

/** Asks who is changing a closed contest's score, and why. */
export default function ScoreCorrectionModal() {
  const { pending, confirm, cancel } = useScoreCorrectionStore();
  const [name, setName] = useState("");
  const [reason, setReason] = useState("");

  useEffect(() => {
    if (pending) {
      setName("");
      setReason("");
    }
  }, [pending]);

  const canSubmit = name.trim() !== "" && reason.trim() !== "";

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    if (canSubmit) confirm({ name: name.trim(), reason: reason.trim() });
  };

  return (
    <Modal open={pending !== null} handleClose={cancel} title="Score Correction">
      <Box
        component="form"
        onSubmit={handleSubmit}
        sx={{ width: "100%", display: "flex", flexDirection: "column", gap: 2 }}
      >
        <Typography sx={{ fontSize: "0.95rem" }}>
          This contest is closed. To change a score, enter your name and the reason. Both are
          kept on record.
        </Typography>
        <TextField
          label="Your name"
          value={name}
          onChange={(event) => setName(event.target.value)}
          slotProps={{ htmlInput: { maxLength: MAX_NAME_LENGTH } }}
          required
          autoFocus
          fullWidth
        />
        <TextField
          label="Reason for the change"
          value={reason}
          onChange={(event) => setReason(event.target.value)}
          slotProps={{ htmlInput: { maxLength: MAX_REASON_LENGTH } }}
          helperText={`${reason.length}/${MAX_REASON_LENGTH}`}
          required
          multiline
          minRows={3}
          fullWidth
        />
        <Box sx={{ display: "flex", justifyContent: "center", gap: 2 }}>
          <Button onClick={cancel} variant="outlined" color="inherit" sx={{ textTransform: "none" }}>
            Cancel
          </Button>
          <Button
            type="submit"
            variant="contained"
            color="success"
            disabled={!canSubmit}
            sx={{ textTransform: "none" }}
          >
            Save correction
          </Button>
        </Box>
      </Box>
    </Modal>
  );
}
