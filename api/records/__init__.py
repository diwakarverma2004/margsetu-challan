from common import identity, reply, table

def main(req):
    user = identity(req)
    if not user:
        return reply({"error": "Please sign in."}, 401)
    if user["role"] != "citizen":
        return reply({"error": "Citizen access required."}, 403)
    uid = user["id"]
    rows = table().query_entities("PartitionKey eq @owner", parameters={"owner": uid})
    records = [dict(reference=r["RowKey"], **{k:r[k] for k in
               ("vehicle","violation","location","amount","issued")}) for r in rows]
    return reply(dict(citizen=uid, records=sorted(records, key=lambda r: r["issued"], reverse=True)))
