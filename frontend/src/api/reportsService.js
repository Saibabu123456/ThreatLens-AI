import axiosClient from "./axiosClient";

// GET /api/reports/latest -> IncidentReportResponse
export async function getLatestReport() {
  const response = await axiosClient.get("/api/reports/latest");
  return response.data;
}
