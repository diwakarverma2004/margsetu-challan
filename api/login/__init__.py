import hmac
import os
from azure.core.exceptions import ResourceNotFoundError
from common import credentials, email_key, password_hash, reply, session_token, table

def main(req):
    entry = credentials(req)
    if not entry:
        return reply({"error": "Enter a valid email and password."}, 400)
    email, password = entry
    if email == os.environ["OFFICER_EMAIL"].strip().lower():
        if hmac.compare_digest(password, os.environ["OFFICER_PASSWORD"]):
            return reply({"role": "officer", "session": session_token("officer", "officer")})
    else:
        try:
            user = table("Users").get_entity("citizen", email_key(email))
            if hmac.compare_digest(password_hash(password, user["salt"]), user["passwordHash"]):
                uid = user["userId"]
                return reply({"role": "citizen", "citizen": uid, "session": session_token(uid, "citizen")})
        except ResourceNotFoundError:
            pass
    return reply({"error": "Email or password is incorrect."}, 401)
