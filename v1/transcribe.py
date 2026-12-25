import os, sys, time
from pathlib import Path
import requests

base = os.environ["MANNI_API_URL"]
if not base.startswith(("https://", "http://127.0.0.1:")):
    raise ValueError("Use HTTPS")
key = os.environ["MANNI_API_KEY"]


def api(path, **options):
    headers = options.pop("headers", {})
    headers["Authorization"] = "Bearer " + key
    response = requests.request(
        "POST" if options else "GET", base + "/v1/" + path,
        headers=headers, timeout=30, allow_redirects=False, **options)
    if not 200 <= response.status_code < 300:
        raise RuntimeError(f"HTTP {response.status_code}")
    return response.json()


audio = Path(sys.argv[1] if len(sys.argv) > 1 else "audio.wav")
upload = api("uploads", data=audio.read_bytes(),
             headers={"Content-Type": "audio/wav"})["upload_id"]
job = api("transcriptions", json={"upload_id": upload},
          headers={"Idempotency-Key": upload})
path = "transcriptions/" + job["job_id"]
for _ in range(120):
    status = api(path)["status"]
    if status in ("succeeded", "partial"):
        if status == "partial":
            print(status, file=sys.stderr)
        print(api(path + "/result")["text"])
        break
    if status not in ("queued", "processing"):
        raise RuntimeError(status)
    time.sleep(5)
else:
    raise TimeoutError(job["job_id"])
