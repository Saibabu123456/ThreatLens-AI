import axiosClient from "./axiosClient";

// GET /api/dashboard/trends -> TrendsResponse
export async function getTrends() {
  const response = await axiosClient.get("/api/dashboard/trends");
  return response.data;
}

// GET /api/health -> { status, model_loaded }  (public, no auth required)
export async function getHealth() {
  const response = await axiosClient.get("/api/health");
  return response.data;
}
