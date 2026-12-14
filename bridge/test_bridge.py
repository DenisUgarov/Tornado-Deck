import struct, bridge as b
raw = struct.pack("<9d", 32, 34.9, 135, 0, 1, 66900, 27.3, 8200, 76) + b"FenixA320 CFM".ljust(256, b"\0") + b"A320".ljust(32, b"\0")
d = b.parse(raw); assert d["title"] == "FenixA320 CFM" and d["ground"] and d["cg"] == 27.3 and d["weight"] == 66900, d
assert b.parse(raw[:50]) is None and b.parse(struct.pack("<9d", *[0] * 9) + bytes(288)) is None
for folder, want in (("FNX_320_CFM", "A320"), ("FlyByWire_A320_NEO", "A20N"), ("HorizonSim_B787_9_AAL", "B789"), ("inibuilds-aircraft-a350-1000", "A35K"), ("Asobo_B787_10", "B78X"), ("Headwind_A330neo_Delta", "A339")):
    got = b.info_for(rf"SimObjects\Airplanes\{folder}\aircraft.CFG")[0]; print("OK " if got == want else "НЕТ", folder, got)
assert b.find_cfg("..\\..\\x") == []
print("dll:", b.dll_path())
l = b.Link()
try: print("чтение:", l.read())
except OSError as e: print("без симулятора:", e)
