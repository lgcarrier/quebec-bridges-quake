import math
LAT0, LON0 = 46.7450, -71.2880
KY = 111132.0
KX = 111320.0*math.cos(math.radians(LAT0))
def enu(lat, lon):
    # x east, y north (meters)
    return ((lon-LON0)*KX, (lat-LAT0)*KY)
