import app from "../src/backend/app.js";

export default function handler(req, res) {
  const url = new URL(req.url, "http://vercel.local");
  const apiPath = url.searchParams.get("__path");
  if (apiPath) {
    url.searchParams.delete("__path");
    const query = url.searchParams.toString();
    req.url = `/api/${apiPath.replace(/^\/+/, "")}${query ? `?${query}` : ""}`;
  }
  return app(req, res);
}
