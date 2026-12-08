import base64
import hashlib
import hmac
import json
import os
import re
import secrets
import time
from http.cookies import SimpleCookie
from azure.data.tables import TableClient
import azure.functions as func

ID = re.compile(r"[0-9a-f]{32}")
EMAIL = re.compile(r"[^\s@]+@[^\s@]+\.[^\s@]+")
RATES = {"Helmet violation": 500, "Signal violation": 1000, "Parking violation": 200}
SESSION_SECONDS = 8 * 60 * 60

def table(name="Challans"):
    return TableClient.from_connection_string(os.environ["CHALLAN_STORAGE"], name)

def reply(body, status=200, cookie=None):
    headers = {"Cache-Control": "no-store"}
    if cookie:
        headers["Set-Cookie"] = cookie
    return func.HttpResponse(json.dumps(body), status_code=status, mimetype="application/json", headers=headers)

def password_hash(password, salt):
    return hashlib.pbkdf2_hmac("sha256", password.encode(), bytes.fromhex(salt), 210000).hex()

def email_key(email):
    return hashlib.sha256(email.encode()).hexdigest()

def session_token(uid, role):
    payload = base64.urlsafe_b64encode(json.dumps({"id": uid, "role": role,
        "exp": int(time.time()) + SESSION_SECONDS}, separators=(",", ":")).encode()).decode().rstrip("=")
    signature = hmac.new(os.environ["SESSION_SECRET"].encode(), payload.encode(), hashlib.sha256).hexdigest()
    return f"{payload}.{signature}"

def clear_cookie():
    return "margsetu_session=; HttpOnly; Secure; Path=/; Max-Age=0"

def identity(req):
    try:
        session = req.headers.get("x-margsetu-session", "")
        authorization = req.headers.get("authorization", "")
        if session:
            token = session
        elif authorization.startswith("Bearer "):
            token = authorization[7:]
        else:
            cookies = SimpleCookie()
            cookies.load(req.headers.get("cookie", ""))
            token = cookies["margsetu_session"].value
        payload, signature = token.rsplit(".", 1)
        expected = hmac.new(os.environ["SESSION_SECRET"].encode(), payload.encode(), hashlib.sha256).hexdigest()
        if not hmac.compare_digest(signature, expected):
            return None
        data = json.loads(base64.urlsafe_b64decode(payload + "=" * (-len(payload) % 4)))
        if data["exp"] <= time.time() or data["role"] not in ("officer", "citizen"):
            return None
        if data["role"] == "officer" and data["id"] != "officer":
            return None
        if data["role"] == "citizen" and not ID.fullmatch(data["id"]):
            return None
        return data
    except (KeyError, ValueError, TypeError, OSError):
        return None

def credentials(req):
    try:
        data = req.get_json()
        email, password = data["email"].strip().lower(), data["password"]
        if not EMAIL.fullmatch(email) or len(email) > 254 or not 8 <= len(password) <= 128:
            return None
        return email, password
    except (ValueError, KeyError, AttributeError, TypeError):
        return None
