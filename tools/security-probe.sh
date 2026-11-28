A=localhost:4010
H=(-H 'Content-Type: application/json' -H 'X-Requested-With: pulse')
rm -f /tmp/ca /tmp/cc
curl -s -c /tmp/ca "${H[@]}" -X POST $A/api/auth/login -d '{"email":"admin1@example.com","password":"Sandbox-Pass-2026!"}' >/dev/null
curl -s -c /tmp/cc "${H[@]}" -X POST $A/api/auth/login -d '{"email":"client1@example.com","password":"Sandbox-Pass-2026!"}' >/dev/null
ME=$(curl -s -b /tmp/cc "${H[@]}" $A/api/auth/me)
echo "me fields: $(echo $ME | python3 -c 'import sys,json; d=json.load(sys.stdin); u=d.get("user",d); print(sorted(u.keys()))')"
OTHER=$(curl -s -b /tmp/ca "${H[@]}" $A/api/admin/users | python3 -c 'import sys,json; me="'$(echo $ME | python3 -c 'import sys,json; d=json.load(sys.stdin); print(d.get("user",d)["id"])')'"; print([u["id"] for u in json.load(sys.stdin)["users"] if u["id"]!=me][0])')
OTX=$(curl -s -b /tmp/ca "${H[@]}" "$A/api/transactions?userId=$OTHER" | python3 -c 'import sys,json; t=json.load(sys.stdin)["transactions"]; print(t[0]["id"] if t else "none")')
t(){ printf "%-58s -> " "$1"; shift; curl -s -o /tmp/out -w "%{http_code}" "$@"; echo "  $(head -c 70 /tmp/out | tr '\n' ' ')"; }
echo "== AS A LOGGED-IN CLIENT (should all be refused: 401/403/404)"
for p in /api/admin/users /api/admin/admins /api/admin/users/$OTHER /api/transactions /api/transactions/pending /api/audit /api/transactions/$OTX/evidence /api/admin/controls /api/admin/email /api/trades; do t "GET $p" -b /tmp/cc "${H[@]}" $A$p; done
t "POST approve other's tx" -b /tmp/cc "${H[@]}" -X POST $A/api/transactions/$OTX/approve
t "PATCH own role -> admin" -b /tmp/cc "${H[@]}" -X PATCH $A/api/users/me -d '{"role":"admin"}'
t "PATCH other user's profile" -b /tmp/cc "${H[@]}" -X PATCH $A/api/users/$OTHER -d '{"name":"hacked"}'
echo "== NOT LOGGED IN"
for p in /api/auth/me /api/transactions/mine /api/sessions /api/notifications /api/admin/users /api/kyc; do t "GET $p" "${H[@]}" $A$p; done
echo "== NO CSRF HEADER (state change from another site)"
t "POST withdrawal w/o X-Requested-With" -b /tmp/cc -H 'Content-Type: application/json' -X POST $A/api/transactions -d '{"type":"withdrawal","amount":1}'
echo "== still am I a client?"; curl -s -b /tmp/cc "${H[@]}" $A/api/auth/me | python3 -c 'import sys,json; d=json.load(sys.stdin); print("role:",d.get("user",d).get("role"))'
echo "== response headers"; curl -sI $A/health | grep -iE "strict-transport|x-content-type|x-frame|content-security|x-powered" 
