"""Provision synthetic LOCAL-only demo identities; private credentials stay ignored."""

import json
import os
import secrets
import uuid
from pathlib import Path

import httpx
import psycopg
from dotenv import dotenv_values

root = Path(__file__).resolve().parents[1]
demo_names = {
    "owner": "Minh",
    "claimant": "An",
    "outsider": "Linh",
    "admin": "Quản trị LostLink",
}
legacy_names = {
    "owner": "Minh · Người nhặt",
    "claimant": "An · Người mất",
    "outsider": "Linh · Người dùng khác",
}


def write_account_markdown(accounts):
    """Keep the requested local demo login reference outside version control."""
    account_path = root / "accound.md"
    lines = [
        "# Tài khoản demo LostLink (local)",
        "",
        "Đăng nhập: http://localhost:8081 hoặc http://127.0.0.1:8081.",
        "Tệp được scripts/seed_demo.py tạo lại từ tài khoản demo local.",
        "",
        "| Tên | Vai trò tài khoản | Email | Mật khẩu |",
        "| --- | --- | --- | --- |",
    ]
    for identity, account in accounts.items():
        role = "Quản trị viên" if identity == "admin" else "Người dùng"
        lines.append(
            f"| {demo_names[identity]} | {role} | `{account['email']}` "
            f"| `{account['password']}` |"
        )
    account_path.touch(mode=0o600, exist_ok=True)
    account_path.chmod(0o600)
    account_path.write_text("\n".join(lines) + "\n")


fixture_env = os.getenv("LOSTLINK_TEST_ENV")
fixture_accounts = os.getenv("LOSTLINK_TEST_ACCOUNTS")
if bool(fixture_env) != bool(fixture_accounts):
    raise SystemExit("Set both fixture environment and fixture account paths.")
cfg = dotenv_values(fixture_env or root / "services/ai/.env")
url = cfg["SUPABASE_URL"]
expected_urls = ("http://127.0.0.1:57321",) if fixture_env else (
    "http://127.0.0.1:56321", "http://localhost:56321"
)
assert url in expected_urls, "Local LostLink only"
path = Path(fixture_accounts) if fixture_accounts else root / "artifacts/local-demo.json"
if path.exists():
    accounts = json.loads(path.read_text())
    updated = 0
    # Change only known synthetic labels, preserving custom names and credentials.
    with psycopg.connect(cfg["DATABASE_URL"]) as db:
        for identity, old_name in legacy_names.items():
            account = accounts[identity]
            updated += db.execute(
                """update auth.users
                   set raw_user_meta_data = jsonb_set(
                     raw_user_meta_data, '{display_name}', to_jsonb(%s::text))
                   where id = %s and email = %s
                     and raw_user_meta_data->>'display_name' = %s""",
                (demo_names[identity], account["id"], account["email"], old_name),
            ).rowcount
            updated += db.execute(
                """update public.profiles set display_name = %s
                   where id = %s and display_name = %s
                     and exists(select 1 from auth.users u
                       where u.id = profiles.id and u.email = %s)""",
                (demo_names[identity], account["id"], old_name, account["email"]),
            ).rowcount
    print(f"Updated {updated} legacy demo display-name fields.")
    if not fixture_accounts:
        write_account_markdown(accounts)
    print("Existing synthetic credentials retained in the private account file.")
    if not fixture_accounts:
        print("Local login reference saved privately in accound.md")
    raise SystemExit(0)
path.parent.mkdir(parents=True, exist_ok=True)
output = {}
headers = {
    "apikey": cfg["SUPABASE_SERVICE_ROLE_KEY"],
    "Authorization": "Bearer " + cfg["SUPABASE_SERVICE_ROLE_KEY"],
}
for role, name in demo_names.items():
    email = f"{role}.{uuid.uuid4().hex[:8]}@lostlink.example.test"
    password = secrets.token_urlsafe(18)
    response = httpx.post(
        url + "/auth/v1/admin/users",
        headers=headers,
        json={
            "email": email,
            "password": password,
            "email_confirm": True,
            "user_metadata": {"display_name": name},
        },
        timeout=20,
    )
    response.raise_for_status()
    output[role] = {"id": response.json()["id"], "email": email, "password": password}
with psycopg.connect(cfg["DATABASE_URL"], autocommit=True) as db:
    db.execute(
        "insert into public.admins(user_id) values(%s) on conflict do nothing",
        (output["admin"]["id"],),
    )
path.write_text(json.dumps(output, indent=2) + "\n")
path.chmod(0o600)
if not fixture_accounts:
    write_account_markdown(output)
print("Created four synthetic local users; credentials saved privately.")
