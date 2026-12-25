import { readFile } from "node:fs/promises";
import { setTimeout as wait } from "node:timers/promises";

const { MANNI_API_URL: base, MANNI_API_KEY: key } = process.env;
if (!/^https:\/\/[^/]+$|^http:\/\/127\.0\.0\.1:\d+$/.test(base ?? "") || !key)
  throw Error("Set MANNI_API_URL and MANNI_API_KEY");
async function api(path, body, headers = {}) {
  const response = await fetch(base + "/v1/" + path, {
    method: body ? "POST" : "GET", body,
    headers: { Authorization: "Bearer " + key, ...headers },
    redirect: "error", signal: AbortSignal.timeout(30000),
  });
  if (!response.ok) throw Error("HTTP " + response.status);
  return response.json();
}
const file = await readFile(process.argv[2] ?? "audio.wav");
const { upload_id } = await api("uploads", file, { "Content-Type": "audio/wav" });
const { job_id } = await api("transcriptions", JSON.stringify({ upload_id }), {
  "Idempotency-Key": upload_id, "Content-Type": "application/json",
});
const path = "transcriptions/" + job_id;
for (let i = 0; i < 120; i++) {
  const { status } = await api(path);
  if (["succeeded", "partial"].includes(status)) {
    if (status === "partial") console.error(status);
    console.log((await api(path + "/result")).text);
    process.exitCode = 0;
    break;
  }
  if (!["queued", "processing"].includes(status)) throw Error(status);
  if (i === 119) throw Error("Timeout " + job_id);
  await wait(5000);
}
