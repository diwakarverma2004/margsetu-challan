from common import clear_cookie, reply

def main(req):
    return reply({"signedOut": True}, cookie=clear_cookie())
