import axiosClient from "./axiosClient";

// GET /api/logs -> LogEntry[]
export async function getLogs() {
  const response = await axiosClient.get("/api/logs");
  return response.data;
}

// GET /api/alerts -> Alert[]
export async function getAlerts() {
  const response = await axiosClient.get("/api/alerts");
  return response.data;
}
