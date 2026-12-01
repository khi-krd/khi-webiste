#!/bin/sh
# Read-only backup of everything the About page shows. Never writes to the DB.
set -eu
B="$1"
mkdir -p "$B/images" "$B/rendered"
cd "$B"
PSQL='docker exec -i khi-postgres-1 sh -c "psql -U \$POSTGRES_USER -d \$POSTGRES_DB -At"'
docker exec khi-postgres-1 sh -c 'pg_dump -U $POSTGRES_USER -d $POSTGRES_DB --data-only --column-inserts -t about_pages -t team_members -t partners -t site_settings -t static_texts' > about-tables-data.sql
docker exec khi-postgres-1 sh -c 'pg_dump -U $POSTGRES_USER -d $POSTGRES_DB -Fc -t about_pages -t team_members -t partners -t site_settings -t static_texts' > about-tables.dump
docker exec khi-postgres-1 sh -c 'pg_dump -U $POSTGRES_USER -d $POSTGRES_DB --schema-only -t about_pages -t team_members -t partners' > about-tables-schema.sql
for t in about_pages team_members partners site_settings; do
  echo "select coalesce(json_agg(row_to_json(x) order by x.id), '[]'::json) from $t x;" | eval "$PSQL" > "$t.json"
done
echo "select coalesce(json_agg(row_to_json(x)), '[]'::json) from static_texts x where x::text like '%About.%';" | eval "$PSQL" > static_texts-about.json
for l in ckb ku; do curl -sf "http://127.0.0.1:8080/api/v1/text-blocks?locale=$l" > "text-blocks-$l.json"; done
curl -sf 'http://127.0.0.1:8080/api/v1/about?page=0&size=50' > api-about.json
curl -sf http://127.0.0.1:8080/api/v1/about/team > api-about-team.json
curl -sf http://127.0.0.1:8080/api/v1/about/partners > api-about-partners.json
curl -sf http://127.0.0.1:3000/about > rendered/about-ckb.html || curl -s -L http://127.0.0.1:3000/ckb/about > rendered/about-ckb.html
curl -sf http://127.0.0.1:3000/ku/about > rendered/about-ku.html
cat about_pages.json team_members.json partners.json site_settings.json | grep -oE 'https://[^"\\ ]+\.(jpg|JPG|jpeg|JPEG|png|PNG|webp|ttf)' | sort -u > image-urls.txt
while read -r u; do curl -sf -o "images/$(basename "$u")" "$u" || echo "FAILED $u"; done < image-urls.txt
sha256sum about-tables-data.sql about-tables.dump about-tables-schema.sql *.json images/* rendered/* > SHA256SUMS
