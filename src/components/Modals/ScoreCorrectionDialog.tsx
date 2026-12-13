import { useState } from "react";
import { Button, Dialog, DialogActions, DialogContent, DialogContentText, DialogTitle, TextField } from "@mui/material";
import { useScoreCorrectionStore } from "../../store/scoreCorrectionStore";

function CorrectionForm() {
  const finish = useScoreCorrectionStore((state) => state.finish);
  const [name, setName] = useState("");
  const [reason, setReason] = useState("");
  const valid = name.trim().length > 0 && reason.trim().length > 0;
  return (
    <Dialog open onClose={() => finish(null)} fullWidth maxWidth="sm" aria-labelledby="score-correction-title">
      <form onSubmit={(event) => {
        event.preventDefault();
        if (valid) finish({ correction_name: name.trim(), correction_reason: reason.trim() });
      }}>
        <DialogTitle id="score-correction-title">Record a score correction</DialogTitle>
        <DialogContent>
          <DialogContentText>
            This contest is closed or its results are published. Your name, reason, and the score changes will be recorded when you save.
          </DialogContentText>
          <TextField autoFocus required fullWidth margin="normal" label="Your full name" value={name}
            onChange={(event) => setName(event.target.value)} inputProps={{ maxLength: 120 }} />
          <TextField required fullWidth margin="normal" multiline minRows={3} label="Reason for correction" value={reason}
            onChange={(event) => setReason(event.target.value)} inputProps={{ maxLength: 500 }}
            helperText={`${reason.length}/500 characters`} />
        </DialogContent>
        <DialogActions>
          <Button onClick={() => finish(null)}>Cancel</Button>
          <Button type="submit" variant="contained" disabled={!valid}>Save correction</Button>
        </DialogActions>
      </form>
    </Dialog>
  );
}

export default function ScoreCorrectionDialog() {
  const request = useScoreCorrectionStore((state) => state.requests[0]);
  // Each queued request gets a fresh form, with no details copied from another.
  return request ? <CorrectionForm key={request.id} /> : null;
}
