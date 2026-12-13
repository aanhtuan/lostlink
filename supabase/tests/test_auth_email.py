import html
import os
import re
import secrets
import time
import uuid
from urllib.parse import parse_qs, urlparse

import httpx
from test_workflow import KEY, URL, request

MAIL_URL = os.getenv("LOSTLINK_TEST_MAIL_URL", "http://127.0.0.1:56324")
assert MAIL_URL in ("http://127.0.0.1:56324", "http://127.0.0.1:57324", "http://127.0.0.1:59324")


def mail_link(email, subject):
    for _ in range(20):
        messages = httpx.get(MAIL_URL + "/api/v1/messages").json()[
            "messages"
        ]
        for message in messages:
            if subject.lower() in message["Subject"].lower() and any(
                to["Address"] == email for to in message["To"]
            ):
                detail = httpx.get(
                    MAIL_URL + "/api/v1/message/" + message["ID"]
                ).json()
                links = re.findall(r'href="([^"]+)"', detail["HTML"])
                link = next(
                    (html.unescape(x) for x in links if "/auth/v1/verify?" in x), None
                )
                if link:
                    return link
        time.sleep(0.1)
    raise AssertionError("Local verification email not delivered")


def test_signup_verify_recover_password():
    email = f"auth-{uuid.uuid4().hex[:12]}@example.test"
    password = secrets.token_urlsafe(18)
    signup = request(
        "/auth/v1/signup",
        method="POST",
        body={
            "email": email,
            "password": password,
            "data": {"display_name": "Auth integration"},
        },
    )
    assert signup.is_success
    assert not signup.json().get("access_token")
    assert not request(
        "/auth/v1/token?grant_type=password",
        method="POST",
        body={"email": email, "password": password},
    ).is_success
    verified = httpx.get(mail_link(email, "Confirm"), follow_redirects=False)
    assert verified.status_code in (302, 303)
    logged = request(
        "/auth/v1/token?grant_type=password",
        method="POST",
        body={"email": email, "password": password},
    )
    assert logged.is_success
    recover = request("/auth/v1/recover", method="POST", body={"email": email})
    assert recover.is_success
    restored = httpx.get(mail_link(email, "Reset"), follow_redirects=False)
    fragment = parse_qs(urlparse(restored.headers["location"]).fragment)
    assert "access_token" in fragment
    new_password = secrets.token_urlsafe(18)
    updated = httpx.put(
        URL + "/auth/v1/user",
        headers={
            "apikey": KEY,
            "Authorization": "Bearer " + fragment["access_token"][0],
        },
        json={"password": new_password},
    )
    assert updated.is_success
    assert not request(
        "/auth/v1/token?grant_type=password",
        method="POST",
        body={"email": email, "password": password},
    ).is_success
    assert request(
        "/auth/v1/token?grant_type=password",
        method="POST",
        body={"email": email, "password": new_password},
    ).is_success
