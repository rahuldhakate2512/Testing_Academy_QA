import app from "./app.js";

const port = Number(process.env.PORT || 3004);
app.listen(port, "127.0.0.1", () => {
  console.log(`Backend listening on http://127.0.0.1:${port}`);
});
