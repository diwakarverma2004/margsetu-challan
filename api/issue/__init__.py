import re
from datetime import datetime, timezone
from azure.core.exceptions import ResourceExistsError
from common import ID, RATES, identity, reply, table

def main(req):
    user = identity(req)
    if not user:
        return reply({"error": "Please sign in."}, 401)
    if user["role"] != "officer":
        return reply({"error": "Officer access required."}, 403)
    try:
        data = req.get_json()
        owner, vehicle, violation, location, ref = [data[k].strip() for k in
            ("citizen", "vehicle", "violation", "location", "reference")]
        vehicle = vehicle.upper()
        if not (ID.fullmatch(owner) and re.fullmatch(r"[A-Z0-9 -]{4,16}", vehicle)
                and violation in RATES and 2 <= len(location) <= 100
                and re.fullmatch(r"[a-f0-9-]{36}", ref)):
            raise ValueError()
    except (AttributeError, TypeError, KeyError, ValueError):
        return reply({"error": "Check the citizen ID, vehicle, location and violation."}, 400)
    citizens = table("Users").query_entities(
        "userId eq @citizen", parameters={"citizen": owner})
    if not any(citizens):
        return reply({"error": "Citizen portal ID was not found."}, 404)
    record = dict(PartitionKey=owner, RowKey=ref, vehicle=vehicle, violation=violation,
                  location=location, amount=RATES[violation], officer=user["id"],
                  issued=datetime.now(timezone.utc).isoformat())
    client = table()
    try:
        client.create_entity(record)
    except ResourceExistsError:
        old = client.get_entity(owner, ref)
        if any(old[k] != record[k] for k in ("vehicle","violation","location","officer")):
            return reply({"error": "Reference already used. Start a new notice."}, 409)
    return reply({"reference": ref}, 201)
