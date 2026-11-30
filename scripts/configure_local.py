"""Write ignored local environment files from this project's Supabase status; never print keys."""

import json
import secrets
import subprocess
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
status = json.loads(
    subprocess.check_output(
        ["npx", "supabase", "status", "-o", "json"], cwd=ROOT, stderr=subprocess.DEVNULL
    )
)
app = ROOT / "apps/mobile/.env"
app.write_text(
    f"EXPO_PUBLIC_SUPABASE_URL={status['API_URL']}\nEXPO_PUBLIC_SUPABASE_ANON_KEY={status['ANON_KEY']}\nEXPO_PUBLIC_API_URL=http://127.0.0.1:8008\n"
)
service = ROOT / "services/ai/.env"
service.write_text(
    f"SUPABASE_URL={status['API_URL']}\nSUPABASE_ANON_KEY={status['ANON_KEY']}\nSUPABASE_SERVICE_ROLE_KEY={status['SERVICE_ROLE_KEY']}\nDATABASE_URL={status['DB_URL']}\nWORKER_DATABASE_ROLE=lostlink_worker\nWORKER_STORAGE_TOKEN={secrets.token_urlsafe(32)}\nAPI_URL=http://127.0.0.1:8008\nALLOWED_ORIGINS=http://localhost:8081,http://127.0.0.1:8081\nMODEL_ID=google/siglip2-base-patch16-224\nMODEL_REVISION=75de2d55ec2d0b4efc50b3e9ad70dba96a7b2fa2\nMODEL_ENABLED=true\n"
)
for path in (app, service):
    path.chmod(0o600)
print("Wrote ignored app/API environment files for local LostLink only.")
