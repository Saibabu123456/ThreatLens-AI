// FastAPI returns errors in two shapes:
//   1. HTTPException -> { detail: "Some message" }
//   2. Pydantic validation (422) -> { detail: [{ loc, msg, type }, ...] }
// This normalizes both into a single human-readable string for toasts/banners.
export function extractErrorMessage(error, fallback = "Something went wrong. Please try again.") {
  if (!error) return fallback;

  // Network-level failure (backend unreachable, CORS block, timeout, etc.)
  if (error.request && !error.response) {
    return "Could not reach the server. Check your connection and that the API is running.";
  }

  const detail = error.response?.data?.detail;

  if (typeof detail === "string" && detail.trim()) {
    return detail;
  }

  if (Array.isArray(detail) && detail.length > 0) {
    return detail
      .map((item) => {
        const field = Array.isArray(item.loc) ? item.loc[item.loc.length - 1] : "field";
        return `${field}: ${item.msg}`;
      })
      .join(" | ");
  }

  if (error.message) {
    return error.message;
  }

  return fallback;
}
