import axiosClient from "./axiosClient";

// POST /api/scan  (multipart/form-data, field name "file")
// Backend returns a ScanResponse: hashes, indicators, risk_assessment, ml_prediction, etc.
export async function scanFile(file, { onUploadProgress } = {}) {
  const formData = new FormData();
  formData.append("file", file);

  const response = await axiosClient.post("/api/scan", formData, {
    headers: { "Content-Type": "multipart/form-data" },
    onUploadProgress,
  });
  return response.data;
}
