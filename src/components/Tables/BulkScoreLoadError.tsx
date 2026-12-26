import { Alert, Button, Container } from "@mui/material";
import ArrowBackIcon from "@mui/icons-material/ArrowBack";
import { useNavigate } from "react-router-dom";
import theme from "../../theme";

export default function BulkScoreLoadError({
  message, onRetry,
}: { message: string; onRetry: () => void }) {
  const navigate = useNavigate();
  return (
    <Container maxWidth="lg" sx={{ mt: 2 }}>
      <Button
        onClick={() => navigate(-1)}
        startIcon={<ArrowBackIcon />}
        sx={{ textTransform: "none", color: theme.palette.success.dark, mb: 1 }}
      >
        Back to Judging Dashboard
      </Button>
      <Alert severity="error" action={<Button onClick={onRetry}>Try again</Button>}>
        {message}
      </Alert>
    </Container>
  );
}
