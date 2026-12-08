import { createApp } from "./server.js";

const port = Number(process.env.PORT) || 3000;
const app = createApp();
app.listen(port, () => {
  console.log(`RepairTrack is running at http://localhost:${port}`);
});
