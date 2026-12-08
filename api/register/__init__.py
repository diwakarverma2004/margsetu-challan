import secrets
import uuid
from azure.core.exceptions import ResourceExistsError
from common import credentials, email_key, password_hash, reply, session_token, table
import os

def main(req):
    entry = credentials(req)
    if not entry:
        return reply({"error": "Enter a valid email and a password of 8–128 characters."}, 400)
    email, password = entry
    if email == os.environ["OFFICER_EMAIL"].strip().lower():
        return reply({"error": "This email is reserved."}, 409)
    salt = secrets.token_hex(16)
    uid = uuid.uuid4().hex
    entity = {"PartitionKey": "citizen", "RowKey": email_key(email), "userId": uid,
              "salt": salt, "passwordHash": password_hash(password, salt)}
    try:
        table("Users").create_entity(entity)
    except ResourceExistsError:
        return reply({"error": "Account already exists. Sign in instead."}, 409)
    return reply({"role": "citizen", "citizen": uid, "session": session_token(uid, "citizen")}, 201)
