"""Faux services pour tester sans réseau : itinéraires, altitudes, adresses, météo, points utiles, tuiles."""
import json, math, random, time, urllib.parse as U, base64
PNG = base64.b64decode('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mN8+OD/fwAJJgPcnJ9xNwAAAABJRU5ErkJggg==')
def alt(x, y): return 40 + 80 * math.exp(-(((x - 2.343) * .658 * 111195 / 400) ** 2 + ((y - 48.8867) * 111195 / 400) ** 2)) + 3 * math.sin(x * 900)
def answer(url, post=''):
    q = U.parse_qs(U.urlparse(url).query)
    if 'brouter.de' in url:
        P = [list(map(float, p.split(','))) for p in q['lonlats'][0].split('|')]; c = []
        for a, b in zip(P, P[1:]):
            for i in range(31): t = i / 30; x = a[0] + (b[0] - a[0]) * t; y = a[1] + (b[1] - a[1]) * t; c.append([x, y, alt(x, y)])
        m = [['Longitude', 'Latitude', 'Elevation', 'Distance', 'WayTags']] + [['0', '0', '0', '100', t] for t in ('highway=residential surface=asphalt', 'highway=steps', 'highway=path surface=ground')]
        return 'application/json', json.dumps({'features': [{'geometry': {'coordinates': c}, 'properties': {'messages': m}}]})
    if 'altimetrie' in url: return 'application/json', json.dumps({'elevations': [round(alt(float(x), float(y)), 2) for x, y in zip(q['lon'][0].split('|'), q['lat'][0].split('|'))]})
    if 'geocodage/search' in url: return 'application/json', json.dumps({'features': [{'geometry': {'coordinates': [2.343, 48.8867]}, 'properties': {'toponym': 'Butte Montmartre', 'postcode': ['75018'], 'city': ['Paris']}}]})
    if 'geocodage/reverse' in url: return 'application/json', json.dumps({'features': [{'properties': {'city': 'Paris', 'district': 'Paris 18e Arrondissement'}}]})
    if 'overpass' in url: return 'application/json', json.dumps({'elements': [{'lat': 48.8867, 'lon': 2.343, 'tags': {'amenity': 'drinking_water', 'name': 'Fontaine'}}]})
    if 'open-meteo' in url:
        n = int(time.time()) // 3600 * 3600; h = 340
        return 'application/json', json.dumps({'hourly': {'time': [n + 3600 * i for i in range(h)], 'temperature_2m': [7.6] * h, 'precipitation_probability': [40] * h, 'weather_code': [61] * h, 'wind_speed_10m': [12] * h}})
    return 'image/png', PNG
