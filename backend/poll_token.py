import json
import time
import requests
import urllib3

urllib3.disable_warnings()

tenant_id = "06a4b8ce-0fc1-428f-9750-77aa1e0b021e"
client_id = "a09ce5e1-9df0-4b8e-8075-a98a208a5fc7"

# 1. Request new device code
device_code_url = f"https://login.microsoftonline.com/{tenant_id}/oauth2/v2.0/devicecode"
data = {
    "client_id": client_id,
    "scope": "offline_access https://graph.microsoft.com/Mail.Read https://graph.microsoft.com/User.Read",
}

res = requests.post(device_code_url, data=data, verify=False)
if res.status_code != 200:
    print(f"Error requesting device code: {res.text}")
    exit(1)

info = res.json()
user_code = info["user_code"]
device_code = info["device_code"]
interval = info.get("interval", 5)

print(f"=== DEVICE LOGIN REQUIRED ===", flush=True)
print(f"URL:  https://login.microsoft.com/device", flush=True)
print(f"CODE: {user_code}", flush=True)
print("Waiting for authentication in browser...", flush=True)

# 2. Poll token endpoint
token_url = f"https://login.microsoftonline.com/{tenant_id}/oauth2/v2.0/token"
poll_data = {
    "client_id": client_id,
    "grant_type": "urn:ietf:params:oauth:grant-type:device_code",
    "device_code": device_code,
}

start_time = time.time()
while time.time() - start_time < 900:
    t_res = requests.post(token_url, data=poll_data, verify=False)
    t_json = t_res.json()

    if t_res.status_code == 200:
        print("SUCCESS! Token received!")
        with open("D:/CRM/backend/graph_token.json", "w") as f:
            json.dump(t_json, f, indent=2)
        print("Token saved to D:/CRM/backend/graph_token.json")
        break
    elif t_json.get("error") == "authorization_pending":
        time.sleep(interval)
    elif t_json.get("error") == "slow_down":
        time.sleep(interval + 5)
    else:
        print(f"Authentication failed: {t_json}")
        break
