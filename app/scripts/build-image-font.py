# Builds the font of the post images from the Archivo variable font in node_modules.
# The output is a static font (weight 800, width 125%), so that the image renderer draws the
# same pixels on every device, and a table of advance widths for the line breaks.
# Run from app/: python3 scripts/build-image-font.py
# A new output changes the images. Then also change RENDERER_VERSION in src/image/render.ts.
import io, json
from fontTools.ttLib import TTFont
from fontTools.varLib.instancer import instantiateVariableFont
from fontTools.merge import Merger

FILES = "node_modules/@fontsource-variable/archivo/files"
SUBSETS = ["latin", "latin-ext"]
AXES = {"wght": 800, "wdth": 125}

statics = []
for subset in SUBSETS:
    font = TTFont(f"{FILES}/archivo-{subset}-wdth-normal.woff2")
    font.flavor = None
    static = instantiateVariableFont(font, AXES, inplace=False)
    buffer = io.BytesIO()
    static.save(buffer)
    statics.append(io.BytesIO(buffer.getvalue()))

merged = Merger().merge(statics)
merged["name"].setName("Archivo Image", 1, 3, 1, 0x409)
merged["name"].setName("Archivo Image", 4, 3, 1, 0x409)
merged["name"].setName("ArchivoImage", 6, 3, 1, 0x409)
merged.save("src/image/archivo-image.ttf")

# Advance widths in thousandths of the font size, for each character in the font.
font = TTFont("src/image/archivo-image.ttf")
units = font["head"].unitsPerEm
hmtx = font["hmtx"]
widths = {str(code): round(hmtx[glyph][0] * 1000 / units) for code, glyph in font.getBestCmap().items()}
with open("src/image/widths.json", "w") as out:
    json.dump(widths, out, separators=(",", ":"), sort_keys=True)
print(f"{len(widths)} characters, {units} units per em")
