"""Richtet ein frisches Test-Home-Assistant auf 127.0.0.1:8123 ein (nur erfundene Daten). Nie gegen das echte Haus."""
import asyncio, aiohttp, json, time
B="http://127.0.0.1:8123"
async def main():
  async with aiohttp.ClientSession() as s:
    r=await (await s.post(B+"/api/onboarding/users",json=dict(client_id=B+"/",name="Test",username="test",password="test1234",language="de"))).json()
    t=await (await s.post(B+"/auth/token",data=dict(grant_type="authorization_code",code=r["auth_code"],client_id=B+"/"))).json()
    H={"Authorization":"Bearer "+t["access_token"]}
    for st in ("core_config","analytics"): print((await s.post(B+"/api/onboarding/"+st,headers=H,json={})).status)
    print((await s.post(B+"/api/onboarding/integration",headers=H,json=dict(client_id=B+"/",redirect_uri=B+"/"))).status)
    f=await (await s.post(B+"/api/config/config_entries/flow",headers=H,json={"handler":"dingo_stempeluhr"})).json(); print(f.get("type"))
    if f.get("type")=="form": print((await (await s.post(B+"/api/config/config_entries/flow/"+f["flow_id"],headers=H,json={})).json()).get("type"))
    ws=await s.ws_connect(B+"/api/websocket"); await ws.receive(); await ws.send_json({"type":"auth","access_token":t["access_token"]}); await ws.receive()
    n=0
    async def akt(a,d):
      nonlocal n; n+=1
      await ws.send_json({"id":n,"type":"dingo_stempeluhr/aktion","aktion":a,"daten":d}); m=await ws.receive_json(); print(a,m); return m["result"]
    reg=dict(ab="2026-01-01",basis="woche",minuten=2400,tage=[0,1,2,3,4],pausen_modus="dienst",pausen=[])
    for p,j,tg in (("Alex","Café am Markt",True),("Alex","Bürodienst Nord",False),("Sam","Gärtnerei",True)):
      await akt("profil_speichern",dict(name=j,person=p,trinkgeld=tg,regelungen=[reg],urlaub=dict(tage=30,jahre={}),geteilt=True))
asyncio.run(main())
