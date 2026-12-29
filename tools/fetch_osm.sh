#!/bin/bash
# Fetch OpenStreetMap extracts (ODbL) used to bake the world. Output in tools/raw (not shipped).
set -e
cd "$(dirname "$0")/raw"
UA="quebec-bridges-game/0.1 (github.com/lgcarrier)"
BB="46.709,-71.3406,46.781,-71.2354"
q() { curl -s --max-time 180 -A "$UA" --data-urlencode "data=$2" https://overpass-api.de/api/interpreter -o "$1"; echo "$1 $(stat -c%s "$1")"; sleep 2; }
q water.json "[out:json][timeout:120];(way[natural=coastline]($BB);way[natural=water]($BB);relation[natural=water]($BB);way[waterway=riverbank]($BB););out geom;"
q buildings.json "[out:json][timeout:170];way[building]($BB);out geom tags;"
q roads.json "[out:json][timeout:120];way[highway~\"^(motorway|motorway_link|trunk|trunk_link|primary|primary_link|secondary|secondary_link|tertiary|residential|unclassified|service)$\"]($BB);out geom tags;"
q green.json "[out:json][timeout:120];(way[landuse~\"^(forest|grass|meadow|recreation_ground)$\"]($BB);way[natural~\"^(wood|scrub|cliff|bare_rock|beach|sand)$\"]($BB);relation[landuse=forest]($BB);relation[natural=wood]($BB);way[leisure~\"^(park|golf_course)$\"]($BB););out geom tags;"
q rail.json "[out:json][timeout:120];way[railway=rail]($BB);out geom tags;"
q tall.json "[out:json][timeout:170];(way[building][\"building:levels\"~\"^([1-9][0-9])$\"](46.73,-71.36,46.87,-71.17);way[building][height~\"^([3-9][0-9]|[1-9][0-9][0-9])(\\.[0-9]+)?$\"](46.73,-71.36,46.87,-71.17);relation[building][height~\"^([3-9][0-9]|[1-9][0-9][0-9])(\\.[0-9]+)?$\"](46.73,-71.36,46.87,-71.17););out geom tags;"
