import os, sys, json, requests

try:
    from dotenv import load_dotenv
    load_dotenv()
except ImportError:
    pass

BASE = "https://api.paj.cash/pub/v2"
KEY = os.environ["PAJ_API_KEY"]
H = {"x-api-key": KEY, "Content-Type": "application/json"}

# candidate paths, {id} gets replaced. First one that returns 200 wins.
CANDIDATES = [
    "/offramp/{id}",
    "/offramp/status/{id}",
    "/offramp/{id}/status",
    "/order/{id}",
    "/transaction/{id}",
    "/transactions/{id}",
]

def probe(pid):
    print(f"\n=== {pid} ===")
    for path in CANDIDATES:
        url = BASE + path.replace("{id}", pid)
        try:
            r = requests.get(url, headers=H, timeout=10)
        except Exception as e:
            print(f"{path:28} -> request error: {e}")
            continue
        print(f"{path:28} -> {r.status_code}  {r.text[:300]}")
        if r.status_code == 200:
            print(f"\n✅ WORKING PATH: {path}")
            try:
                print(json.dumps(r.json(), indent=2)[:1500])
            except ValueError:
                pass
            return path
    print("❌ none of the candidate paths worked")

for pid in sys.argv[1:]:
    probe(pid)