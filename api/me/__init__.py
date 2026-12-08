from common import identity, reply

def main(req):
    user = identity(req)
    return reply({"authenticated": bool(user), "role": user["role"] if user else None})
